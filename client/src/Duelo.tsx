import { useEffect, useLayoutEffect, useMemo, useRef, useState, type CSSProperties, type PointerEvent as Press, type ReactNode } from 'react';
import { alike } from '../../shared/damas.ts';
import type { DueloEnd, DueloView, RoomView } from '../../shared/types.ts';
import { ChatButton } from './Chat.tsx';
import { after, checked, clockText, far, inkOf, isChess, loot, movesOf, reach, sideOf, spoken, spot, squareName, type Move, type Point } from './duelo.ts';
import { Campana, Figura3, pawn, Tablero, warmBoard, type Board } from './Escaque.tsx';
import { Burst, ReactionBar, useFaces } from './fx.tsx';
import { Cerrar, I, Sign } from './Iconos.tsx';
import { Oido } from './Microfono.tsx';
import { act, serverNow } from './net.ts';
import { alarm, crowned, gulp, knock, puff, tap, thud, tick, win } from './sound.ts';
import { ifSure } from './sure.tsx';
import { calm } from './transicion.ts';
import { Avatar, brief, byId, Clave, enMano, nameOf } from './ui.tsx';
import { Comparte } from './Vivo.tsx';
import './duelo.css';

const put = ([x, y]: Point) => `translate3d(${x.toFixed(3)}em, ${y.toFixed(3)}em, 0)`;
const rest = (r: RoomView) => Math.max(0, r.paused ?? r.endsAt - serverNow());
const gone = (r: RoomView) => Math.max(0, r.total - rest(r));
/** Lo alta que se ve cada pieza, en casillas: hasta dónde se la puede coger. */
const TALL: Record<string, number> = { p: 0.4, n: 0.62, b: 0.68, r: 0.5, q: 0.84, k: 0.94 };
const tallOf = (r: RoomView, p: string) => (isChess(r) ? TALL[p.toLowerCase()] ?? 0 : 0);
/** Lo que tarda en ir de una casilla a otra. */
const HOP = (d: number) => Math.min(420, 165 + 58 * d);

// ───────── Adónde se puede ir ─────────

/** Lo que pasa si la pieza elegida va ahí: la jugada entera, un paso de una cadena o, al coronar, las que se pueden escoger. */
type Way = { move: Move } | { step: number } | { pick: Move[] };
function wayTo(r: RoomView, v: DueloView, fits: Move[], trail: number[], s: number): Way | null {
  const next = fits.filter((m) => m.path[trail.length] === s);
  if (isChess(r)) return !next.length ? null : next.length > 1 ? { pick: next } : { move: next[0] };
  // Si se sopla, la ficha se queda en la mano después de comer: nadie avisa de si hay más.
  if (v.blow) { const one = next.find((m) => m.path.length === trail.length + 1); return !one ? null : one.eats.length ? { step: s } : { move: one }; }
  const list = next.length ? next : fits.filter((m) => m.path[m.path.length - 1] === s);
  return !list.length ? null : list.every((m) => alike(m, list[0])) ? { move: list[0] } : next.length ? { step: s } : null;
}

// ───────── El tablero ─────────

/** Lo que se está moviendo ahora mismo: cuánto tarda en llegar, lo que se come por el camino y si se corona. */
interface Scene { id: string; wait: number; fallen: { at: number; p: string; wait: number; to: Point }[]; crown: { i: number; p: string } | null }

/** El tablero con sus piezas. Si no es mi turno, solo se mira. */
function Mesa({ r, v, turned, live, trail, setTrail, held, send, choose, blowing, blow, children }: {
  r: RoomView; v: DueloView; turned: boolean; live: boolean; trail: number[] | null; setTrail: (t: number[] | null) => void;
  /** El peón que espera a que se escoja en qué se corona. */
  held: number | null; send: (m: Move) => void; choose: (list: Move[]) => void; blowing: boolean; blow: (s: number | null) => void; children?: ReactNode;
}) {
  const game = r.game as Board, chess = isChess(r), n = v.size, board = v.pos!.board, free = !chess && v.blow, box = useRef<HTMLDivElement>(null);
  const all = useMemo(() => (live ? movesOf(r, v) : []), [live, v.key, v.n]);
  const fits = trail ? all.filter((m) => trail.every((s, i) => m.path[i] === s)) : [], tail = trail ? trail[trail.length - 1] : -1;
  const goals = !trail || free || held !== null ? [] : [...new Set(fits.flatMap((m) => [m.path[trail.length], m.path[m.path.length - 1]]))].filter((s) => s !== undefined && s !== tail && wayTo(r, v, fits, trail, s))
    .map((s) => ({ s, eats: fits.some((m) => m.eats.length > 0 && (m.path[trail.length] === s || m.path[m.path.length - 1] === s)) }));
  const [hot, setHot] = useState<number | null>(null);
  const [no, setNo] = useState<{ s: number; k: number } | null>(null);
  const [must, setMust] = useState<{ list: number[]; k: number } | null>(null);
  const drag = useRef<{ id: number; s: number; x: number; y: number; moved: boolean; again: boolean } | null>(null);
  const at = (s: number) => spot(s, n, turned), id = `${v.key}-${v.n}`, mover = trail ? v.at.indexOf(trail[0]) : -1;
  // Lo que la ficha elegida ya se lleva comido a mitad de la cadena.
  const gulped = trail && trail.length > 1 ? fits[0]?.eats.slice(0, trail.length - 1) ?? [] : [];
  const piece = (i: number) => box.current!.querySelector<HTMLElement>(`[data-f="${i}"]`);
  useEffect(() => { setHot(null); setNo(null); setMust(null); drag.current = null; }, [id, live]);
  useEffect(() => { if (!must) return; const t = setTimeout(() => setMust(null), 1600); return () => clearTimeout(t); }, [must]);

  // La última jugada, de casilla en casilla. Lo que ya se movió con el dedo no se repite.
  const seen = useRef(''), was = useRef(v.at), ahead = useRef(0);
  const [scene, setScene] = useState<Scene | null>(null);
  useLayoutEffect(() => {
    const before = was.current, first = !seen.current, m = v.last;
    was.current = v.at;
    if (seen.current === id) return;
    seen.current = id;
    const skip = ahead.current, to = m ? m.path[m.path.length - 1] : -1, i = v.at.indexOf(to);
    ahead.current = 0;
    if (first || !m || before[i] !== m.path[0]) return setScene(null);
    const pts = m.path.slice(skip).map(at), el = piece(i), p = board[to], quiet = calm() || document.hidden, up = chess ? (p.toLowerCase() === 'n' ? 0.5 : 0.16) : m.eats.length ? 0.42 : 0.1;
    const legs = quiet ? pts.slice(1).map(() => 0) : pts.slice(1).map((x, k) => HOP(far(pts[k], x))), ends = legs.map((_, k) => legs.slice(0, k + 1).reduce((a, b) => a + b, 0)), wait = ends[ends.length - 1] ?? 0;
    if (wait && el?.animate) {
      el.animate(pts.map((x, k) => ({ transform: put(x), zIndex: 300, offset: k ? ends[k - 1] / wait : 0, easing: 'cubic-bezier(.45,.05,.4,1)' })), { duration: wait });
      el.firstElementChild!.animate([{ transform: 'none', offset: 0 }, ...legs.flatMap((ms, k) => [{ transform: `translateY(${-up}em) scale(${1 + up * 0.3})`, offset: (ends[k] - ms / 2) / wait }, { transform: 'none', offset: ends[k] / wait }])], { duration: wait });
    }
    const last = m.eats.length;
    for (let k = 0; k < Math.max(1, legs.length); k++) setTimeout(() => (last && (chess || k < last) ? gulp(k) : thud()), ends[k] ?? 0);
    if (r.me && m.eats.length && sideOf(r, m.eats[0].p) === v.seats.indexOf(r.me)) setTimeout(() => navigator.vibrate?.([24, 40, 24]), wait);
    // Lo comido vuela a la barra de quien se lo comió.
    const b = box.current!.getBoundingClientRect(), u = b.width / (n * 1.125), off = n / 16 + 0.5, bag = document.querySelector(`.ta-lado[data-lado="${1 - (sideOf(r, m.eats[0]?.p ?? 'P') ?? 0)}"] .ta-botin`)?.getBoundingClientRect();
    const goal: Point = bag ? [(bag.left + Math.min(30, bag.width / 2) - b.left) / u - off, (bag.top + bag.height / 2 - b.top) / u - off] : [n / 2, -1];
    setScene({ id, wait, crown: m.crown ? { i, p: chess ? pawn('ajedrez', sideOf(r, p)!) : p.toLowerCase() } : null, fallen: m.eats.map((x, k) => ({ ...x, wait: chess ? Math.max(0, wait - 50) : Math.max(0, (ends[Math.max(0, k - skip)] ?? 0) - 90), to: goal })) });
    if (m.crown) setTimeout(crowned, wait + 60);
  });
  const check = r.phase === 'think' || v.end === 'mate' ? checked(r, v) : null, now = scene?.id === id ? scene : null, blew = v.puff && v.puff.n === v.n ? v.puff : null;
  useEffect(() => { if (check !== null && r.phase === 'think') { const t = setTimeout(alarm, (now?.wait ?? 0) + 60); return () => clearTimeout(t); } }, [id, check]);
  useEffect(() => { if (blew) (blew.ok ? puff : knock)(); }, [id]);
  const cry = blew ? (blew.ok ? '¡Soplada!' : 'No debía comer') : r.phase !== 'think' || !now ? '' : check !== null ? '¡Jaque!' : now.crown ? (chess ? '¡Corona!' : '¡Dama!') : now.fallen.length > 1 ? `¡×${now.fallen.length}!` : '';

  // ── El dedo
  const where = (e: { clientX: number; clientY: number }): Point => { const b = box.current!.getBoundingClientRect(), u = b.width / (n * 1.125), off = n / 16 + 0.5; return [(e.clientX - b.left) / u - off, (e.clientY - b.top) / u - off]; };
  /** La pieza más cercana al dedo, mía o de la otra parte. */
  const near = (p: Point, mine = true) => v.at.map((s, i) => ({ i, s, d: s < 0 || (sideOf(r, board[s]) === v.turn) !== mine ? 99 : reach(p, at(i === mover ? tail : s), tallOf(r, board[s])) })).sort((a, b) => a.d - b.d)[0];
  /** La casilla adonde apunta. Con las marcas puestas, la marca más cercana; si no, la que tenga debajo. */
  const aim = (p: Point, wide = 0.74): { s: number; d: number } | undefined => {
    if (!trail) return;
    if (!free) return goals.map(({ s }) => ({ s, d: Math.min(far(at(s), p), board[s] === '.' ? 99 : reach(p, at(s), tallOf(r, board[s]))) })).filter((x) => x.d < wide).sort((a, b) => a.d - b.d)[0];
    const x = Math.round(p[0]), y = Math.round(p[1]);
    if (x < 0 || y < 0 || x >= n || y >= n) return;
    const s = turned ? y * n + (n - 1 - x) : (n - 1 - y) * n + x;
    return s === tail || (board[s] !== '.' && s !== trail[0]) ? undefined : { s, d: far([x, y], p) };
  };
  const can = (s: number) => all.some((m) => m.path[0] === s);
  /** Esa pieza no puede moverse. Si es porque otra tiene que comer, se ve cuál. */
  const refuse = (s: number) => {
    setNo({ s, k: Date.now() }); navigator.vibrate?.(14); knock();
    if (!free && all.some((m) => m.eats.length) && !chess) setMust({ list: [...new Set(all.map((m) => m.path[0]))], k: Date.now() });
  };
  /** Va a esa casilla. `carried`: ya está ahí, llevada con el dedo. */
  const go = (s: number, carried = false): boolean => {
    const w = trail && wayTo(r, v, fits, trail, s);
    if (!w) return false;
    if ('pick' in w) { choose(w.pick); if (carried) ahead.current = 1; return true; }
    if ('step' in w) { setTrail([...trail!, s]); if (!carried) hop(tail, s); else gulp(trail!.length - 1); return true; }
    ahead.current = carried ? w.move.path.length - 1 : trail!.length - 1;
    send(w.move);
    return true;
  };
  /** Un paso de una cadena que todavía no acaba. */
  const hop = (a: number, b: number) => {
    const el = piece(mover)?.firstElementChild, ms = HOP(far(at(a), at(b)));
    if (!calm()) el?.animate?.([{ transform: 'none' }, { transform: 'translateY(-.42em) scale(1.12)' }, { transform: 'none' }], { duration: ms });
    setTimeout(() => gulp(trail!.length - 1), ms * 0.8);
  };
  const touch = (s: number) => { if (!can(s)) { setTrail(null); return refuse(s); } tap(); setTrail([s]); };

  const down = (e: Press) => {
    if (!live || e.button || drag.current || held !== null) return;
    const p = where(e);
    if (blowing) { const f = near(p, false); return blow(f.d < 0.75 ? f.s : null); }
    const g = aim(p), f = near(p);
    if (g && (f.d > 0.5 || g.d <= f.d + 0.08)) { setHot(g.s); drag.current = { id: e.pointerId, s: -1, x: e.clientX, y: e.clientY, moved: false, again: false }; }
    else if (f.d < 0.85) {
      drag.current = { id: e.pointerId, s: f.s, x: e.clientX, y: e.clientY, moved: false, again: trail?.[0] === f.s };
      if (trail?.[0] !== f.s && can(f.s)) { tap(); setTrail([f.s]); }
    } else return setTrail(null);
    try { e.currentTarget.setPointerCapture(e.pointerId); } catch { /* sin captura */ }
  };
  const move = (e: Press) => {
    const s = drag.current;
    if (!s || s.id !== e.pointerId) return;
    if (s.s < 0) return setHot(aim(where(e))?.s ?? null);
    if (!s.moved && Math.hypot(e.clientX - s.x, e.clientY - s.y) < 8) return;
    const el = piece(v.at.indexOf(s.s));
    if (!el || trail?.[0] !== s.s) return;
    s.moved = true;
    // El dedo no la tapa: va un poco más arriba, y cae donde apuntan sus pies.
    const p = where(e), finger = e.pointerType !== 'mouse';
    el.classList.add('ta-cogida');
    el.style.transform = put([p[0], p[1] - (finger ? 0.42 : 0)]);
    setHot(aim([p[0], p[1] - (finger ? 0.24 : 0)], 1.05)?.s ?? null);
  };
  const up = (e: Press) => {
    const s = drag.current;
    if (!s || s.id !== e.pointerId) return;
    drag.current = null;
    const goal = hot, i = v.at.indexOf(s.s), el = s.s < 0 ? null : piece(i), back = () => { if (el) { el.classList.remove('ta-cogida'); el.style.transform = put(at(i === mover ? tail : s.s)); } };
    setHot(null);
    if (e.type === 'pointercancel') return back();
    if (s.s < 0) { const g = aim(where(e)); if (g && !go(g.s)) { setNo({ s: trail![0], k: Date.now() }); knock(); } return; }
    if (!s.moved) { if (!can(s.s)) { setTrail(null); refuse(s.s); } else if (s.again && trail!.length < 2) setTrail(null); return; }
    if (goal === null || !go(goal, true)) return back();
    el!.classList.remove('ta-cogida');
    el!.style.transform = put(at(goal));
  };

  const lit = v.last && (r.phase === 'think' || r.phase === 'over') ? [v.last.path[0], v.last.path[v.last.path.length - 1]] : [];
  const loser = r.phase === 'over' && chess && v.won !== null ? v.pos!.board.indexOf(v.won ? 'K' : 'k') : -1;
  return (
    <div className={`ta-mesa ${live ? 'ta-vivo' : ''} ${blowing ? 'ta-soplando' : ''}`} ref={box} role="group" aria-label="Tablero" onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={up}>
      <Tablero game={game} n={n} turned={turned} />
      <div className="es-campo">
        {lit.map((s, k) => <u key={`${id}-${k}`} className="ta-luz" style={{ transform: put(at(s)) }} />)}
        {trail && <u className="ta-luz ta-suya" style={{ transform: put(at(trail[0])) }} />}
        {check !== null && <u className="ta-jaque" key={`jaque-${id}`} style={{ transform: put(at(check)), animationDelay: `${now?.wait ?? 0}ms` }} />}
        {must?.list.map((s) => <u key={`${must.k}-${s}`} className="ta-debe" style={{ transform: put(at(s)) }} />)}
        {hot !== null && <u className="ta-caliente" style={{ transform: put(at(hot)) }} />}
        {v.at.map((s0, i) => {
          if (s0 < 0) return null;
          const mine = i === mover, s = mine ? held ?? tail : s0, p = board[s0], pt = at(s), shake = no?.s === s0 || (blew && !blew.ok && blew.at === s0) ? `no-${no?.k ?? id}` : '', new_ = now?.crown?.i === i ? now.crown.p : null;
          if (held !== null && s0 === held) return null;
          const cls = `ta-pieza ${mine ? 'ta-alzada' : ''} ${gulped.includes(s0) ? 'ta-tragada' : ''} ${loser === s0 ? 'ta-cae' : ''}`, style = { transform: put(pt), zIndex: 10 + Math.round(pt[1] * n + pt[0]) } as CSSProperties, wait = { animationDelay: `${now?.wait ?? 0}ms` };
          const inside = <span key={shake} className={shake ? 'ta-niega' : ''} style={loser === s0 ? { animationDelay: `${(now?.wait ?? 0) + 380}ms` } : undefined}><u />{new_ && <Figura3 key={`era-${id}`} game={game} p={new_} className="ta-era" style={wait} />}<Figura3 key={new_ ? `es-${id}` : 'es'} game={game} p={p} className={new_ ? 'ta-corona' : ''} style={new_ ? wait : undefined} /></span>;
          return live && sideOf(r, p) === v.turn ? <button key={i} data-f={i} className={cls} style={style} aria-pressed={mine} aria-label={spoken(r, v, s0)} onClick={(e) => { if (!e.detail) touch(s0); }}>{inside}</button> : <i key={i} data-f={i} className={cls} style={style}>{inside}</i>;
        })}
        {goals.map(({ s, eats }) => <button key={s} className={`ta-meta ${board[s] !== '.' ? 'ta-presa' : eats ? 'ta-come' : ''}`} style={{ transform: put(at(s)) }} aria-label={`A ${squareName(s, n)}${eats ? ', comiendo' : ''}`} onClick={(e) => { if (!e.detail) go(s); }}><i /></button>)}
        {now?.fallen.map((x) => { const f = at(x.at); return <i key={`${id}-${x.at}`} className="ta-pieza ta-caida" style={{ transform: put(f), '--x': `${(x.to[0] - f[0]).toFixed(2)}em`, '--y': `${(x.to[1] - f[1]).toFixed(2)}em` } as CSSProperties}><span style={{ animationDelay: `${x.wait}ms` }}><Figura3 game={game} p={x.p} /></span></i>; })}
        {blew?.ok && <i key={`soplo-${id}`} className="ta-pieza ta-soplada" style={{ transform: put(at(blew.at)) }}><span><Figura3 game={game} p={blew.p} /></span><s /><s /><s /></i>}
      </div>
      {cry && <b key={`grito-${id}`} className="ta-grito" style={{ animationDelay: `${now?.wait ?? 0}ms` }} role="status"><span>{cry}</span></b>}
      {children}
    </div>
  );
}

// ───────── Las barras de las dos personas ─────────

/** El reloj de una persona. A quien le toca se le va descontando; con poco tiempo, late. */
function Reloj({ r, v, side }: { r: RoomView; v: DueloView; side: number }) {
  const on = r.phase === 'think' && v.turn === side, left = on ? rest(r) : v.minutes ? v.left[side] ?? v.minutes * 60000 : 0, [, set] = useState(0), low = on && left < 20000, mine = on && r.me === v.seats[side];
  useEffect(() => {
    if (!on || r.paused !== null) return;
    const t = setInterval(() => set((n) => n + 1), left < 11000 ? 100 : 250);
    return () => clearInterval(t);
  }, [on, r.endsAt, r.paused, left < 11000]);
  const s = Math.ceil(left / 1000);
  useEffect(() => { if (mine && s <= 10 && s > 0 && r.paused === null) tick(); }, [mine && s <= 10 ? s : 0]);
  // Sin reloj solo sale al final de una espera muy larga.
  if (!v.minutes && !(on && left < 30000)) return null;
  return <time className={`ta-reloj ${low ? 'ta-apura' : ''}`} role="timer">{clockText(left)}</time>;
}

/** Lo que se ha comido, amontonado, y la ventaja que lleva. */
function Botin({ r, v, side }: { r: RoomView; v: DueloView; side: number }) {
  const { list, plus } = loot(r, v, side);
  return <p className="ta-botin" aria-label={list.length ? `Se ha comido ${list.length}` : undefined}>{list.map((p, i) => <i key={i} className={list[i - 1] && list[i - 1] !== p ? 'ta-otra' : ''}><Figura3 game={r.game as Board} p={p} /></i>)}{plus > 0 && <em>+{plus}</em>}</p>;
}

/** Una de las dos personas: su foto, su nombre, lo que se ha comido y su reloj. */
function Lado({ r, v, raw, side, low, face, tv, children }: { r: RoomView; v: DueloView; raw: DueloView; side: number; low: boolean; face: ReactNode; tv: boolean; children?: ReactNode }) {
  const p = byId(r, v.seats[side]), on = r.phase === 'think' && v.turn === side, known = r.phase !== 'fists';
  return (
    <div className={`ta-lado ${low ? 'ta-abajo' : 'ta-arriba'} ${on ? 'ta-turna' : ''} ${v.won === side ? 'ta-gano' : ''}`} data-lado={side}>
      <span className="ta-foto">{p && <Avatar r={r} p={p} />}{p && <Oido r={r} p={p} />}{face}{known && <i className="ta-color"><Figura3 game={r.game as Board} p={pawn(r.game as Board, side)} /></i>}</span>
      <div><b>{p ? (tv ? p.name : brief(r, p, 14)) : '—'}</b><Botin r={r} v={v} side={side} /></div>
      <Reloj r={r} v={raw} side={side} />
      {children}
    </div>
  );
}

// ───────── Quién lleva las blancas ─────────

/** Dos campanas, un peón blanco debajo de una y uno negro debajo de la otra. En las revanchas ya se sabe: cambian de color. */
function Manos({ r, v }: { r: RoomView; v: DueloView }) {
  const open = r.phase === 'colors', picks = r.phase === 'fists' && !!r.me && r.me === v.picker, game = r.game as Board, [sent, setSent] = useState<number | null>(null);
  const hands = v.hand !== null, own = v.seats.indexOf(v.picker), sideAt = (k: number) => (!hands ? k : k === v.hand ? own : 1 - own), seat = r.me ? v.seats.indexOf(r.me) : -1;
  useEffect(() => { if (open) { const t = setTimeout(() => (hands ? crowned : thud)(), hands ? 260 : 80); return () => clearTimeout(t); } }, [open]);
  const title = !open ? (picks ? 'Escoge una' : `${nameOf(r, v.picker)} escoge`) : seat >= 0 ? `Juegas con ${inkOf(r, seat)}` : `Empieza ${nameOf(r, v.seats[0])}`;
  return (
    <div className={`ta-manos ${open ? 'ta-abiertas' : ''} ${picks ? 'ta-escoge' : ''} ${open && !hands ? 'ta-directo' : ''}`}>
      <strong key={title} role="status">{title}</strong>
      <div>{[0, 1].map((k) => {
        const p = open ? byId(r, v.seats[sideAt(k)]) : undefined;
        return (
          <button key={k} disabled={!picks || sent !== null} className={`${sent === k || v.hand === k ? 'ta-esta' : ''}`} aria-label={k ? 'La de la derecha' : 'La de la izquierda'} onClick={() => { tap(); setSent(k); act({ type: 'hand', value: k }); }}>
            <i><u />{open && <Figura3 game={game} p={pawn(game, sideAt(k))} className="ta-tapada" />}{(!open || hands) && <Campana className="ta-campana" />}</i>
            {p && <span><Avatar r={r} p={p} /><b>{brief(r, p, 10)}</b></span>}
          </button>
        );
      })}</div>
      {!open && <progress className="ta-plazo" aria-hidden style={{ animationDuration: `${r.total}ms`, animationDelay: `${-gone(r)}ms`, animationPlayState: r.paused === null ? 'running' : 'paused' }} />}
    </div>
  );
}

// ───────── Cómo acabó ─────────

const DRAWS: Partial<Record<DueloEnd, string>> = { ahogado: 'Rey ahogado', material: 'Nadie puede dar mate', tiempo: 'Se acabó el tiempo', repetida: 'La misma posición tres veces', jugadas: 'Demasiadas jugadas sin comer', final: 'Un final que nadie gana', acuerdo: 'De acuerdo', corte: 'Partida cortada' };
function whyOf(r: RoomView, v: DueloView): string {
  const other = v.won === null ? '' : nameOf(r, v.seats[1 - v.won]);
  if (v.won === null) return DRAWS[v.end!] ?? '';
  return ({ mate: 'Jaque mate', tiempo: `A ${other} se le acabó el tiempo`, rendido: `${other} se rindió`, vacio: `${other} se quedó sin fichas`, bloqueo: `${other} no puede mover`, solo: `${other} se fue` } as Partial<Record<DueloEnd, string>>)[v.end!] ?? '';
}
/** Quién ganó, sobre el tablero, cuando ya se vio la última jugada. */
function Fin({ r, v }: { r: RoomView; v: DueloView }) {
  const me = !!r.me && v.won !== null && v.seats[v.won] === r.me, ids = (v.won === null ? v.seats : [v.seats[v.won]]).filter((x): x is string => !!x), late = v.end === 'mate' ? 1500 : 700;
  useEffect(() => { const t = setTimeout(() => { if (v.won === null) knock(); else win(); navigator.vibrate?.(me ? [40, 60, 40, 60, 90] : 20); }, late); return () => clearTimeout(t); }, []);
  return (
    <div className="ta-fin" role="status" style={{ '--d': `${late}ms` } as CSSProperties}><u />
      <p>{ids.map((id) => <Avatar key={id} r={r} p={byId(r, id)} />)}</p>
      <strong>{v.won === null ? '¡Tablas!' : me ? '¡Ganaste!' : v.end === 'mate' ? '¡Jaque mate!' : `¡Ganó ${brief(r, byId(r, ids[0]), 9)}!`}</strong>
      <span>{v.end === 'mate' && !me ? `Ganó ${nameOf(r, ids[0])}` : whyOf(r, v)}</span>
      {v.won !== null && <Burst />}
    </div>
  );
}

// ───────── Los botones ─────────

export const Bandera = () => <I><path d="M13 42V7" fill="none" stroke="currentColor" strokeWidth="5" strokeLinecap="round" /><path d="M15 8.500c6-3.500 11 2.500 21.500-.500 1.300-.4 2.500.600 2 2-1.300 3.500-3 5.500-3 8s1.700 4.500 3 8c.500 1.300-.500 2.300-1.700 2.500C28 30 22 24.500 15 28z" fill="currentColor" stroke="currentColor" strokeWidth="2.500" strokeLinejoin="round" /></I>;
export const Iguales = () => <Sign d="M10 17.500h28M10 30.500h28" w={7} />;
export const Devolver = () => <Sign d="M17.500 9 8.500 18l9 9M9.500 18H28a10.500 10.500 0 0 1 0 21H17" w={6} />;
export const Soplo = () => <Sign d="M6 18h21a6 6 0 1 0-6-6M6 26.500h31a5.500 5.500 0 1 1-5.500 5.500M6 35h15.500a4.500 4.500 0 1 1-4.500 4.500" w={4.800} />;

function Botones({ r, v, seat, live, blowing, setBlowing, open, close }: { r: RoomView; v: DueloView; seat: number; live: boolean; blowing: boolean; setBlowing: (x: boolean) => void; open: boolean; close: () => void }) {
  const claim = v.claim && live, busy = r.paused !== null, item = (icon: ReactNode, name: string, on: boolean, fn: () => void, more: { pressed?: boolean; label?: string } = {}) => <button disabled={!on || busy} aria-pressed={more.pressed} aria-label={more.label} onClick={() => { tap(); close(); fn(); }}>{icon}<span>{name}</span></button>;
  return (
    <div className={`ta-botones ${open ? 'ta-abierto' : ''}`}>
      {!isChess(r) && v.blow && item(<Soplo />, 'Soplar', live && v.chance, () => setBlowing(!blowing), { pressed: blowing, label: 'Soplar una ficha que debía comer' })}
      {item(<Devolver />, v.plea === seat ? 'Pedida' : 'Devolver', v.may[seat].undo, () => act({ type: 'undo' }), { label: 'Pedir que me devuelvan la jugada' })}
      {item(<Iguales />, claim ? 'Reclamar' : v.offer === seat ? 'Ofrecidas' : 'Tablas', claim || v.may[seat].draw, () => act({ type: 'draws' }), { label: claim ? 'Reclamar tablas' : 'Ofrecer tablas' })}
      {item(<Bandera />, 'Rendirse', r.phase === 'think', () => ifSure('¿Te rindes?', 'Rendirme', true, () => act({ type: 'resign' })))}
      <button className="ta-cierra" aria-label="Cerrar" onClick={close}><Cerrar /></button>
    </div>
  );
}

/** Lo que pide la otra persona: tablas, o que se le devuelva una jugada. */
function Pide({ r, v, seat }: { r: RoomView; v: DueloView; seat: number }) {
  const rival = byId(r, v.seats[1 - seat]), undo = v.plea === 1 - seat;
  if (!rival || r.phase !== 'think' || (!undo && v.offer !== 1 - seat)) return null;
  const say = (no: boolean) => { tap(); act(undo ? { type: 'undo', ...(no && { no }) } : { type: 'draws', ...(no && { no }) }); };
  return (
    <div className="ta-pide" role="alertdialog" aria-label={undo ? 'Pide que le devuelvas la jugada' : 'Ofrece tablas'} key={undo ? 'volver' : 'tablas'}>
      <Avatar r={r} p={rival} /><b>{undo ? '¿Le devuelves la jugada?' : 'Ofrece tablas'}</b>
      <button className="btn blanco" onClick={() => say(true)}>No</button><button className="btn verde" onClick={() => say(false)}>{undo ? 'Sí' : 'Acepto'}</button>
    </div>
  );
}

/** Quienes esperan para retar a quien gane. */
function Cola({ r, v }: { r: RoomView; v: DueloView }) {
  const next = v.bench.map((id) => byId(r, id)).filter((p) => p?.connected);
  return next.length ? <p className="ta-cola"><span>{r.me && next[0]!.id === r.me ? 'Vas después' : 'Después'}</span>{next.slice(0, 5).map((p) => <Avatar key={p!.id} r={r} p={p} />)}</p> : null;
}

// ───────── La mesa ─────────

export function Duelo({ r, menu }: { r: RoomView; menu: ReactNode }) {
  const raw = r.duelo!, chess = isChess(r), game = r.game as Board, hand = enMano(r), seat = r.me ? raw.seats.indexOf(r.me) : -1, seated = seat >= 0, face = useFaces(true);
  /** Mi jugada, puesta en la mesa sin esperar a que el servidor conteste. */
  const [guess, setGuess] = useState<DueloView | null>(null);
  const v = guess && guess.key === raw.key && guess.n === raw.n + 1 && r.phase === 'think' ? guess : raw, id = `${v.key}-${v.n}`;
  const [trail, setTrail] = useState<number[] | null>(null);
  const [crowns, setCrowns] = useState<Move[] | null>(null);
  const [blowing, setBlowing] = useState(false);
  const [more, setMore] = useState(false);
  const turn = seated && r.phase === 'think' && v.turn === seat, live = turn && r.paused === null;
  useEffect(() => warmBoard(game, v.size), [game, v.size]);
  useEffect(() => { setTrail(null); setCrowns(null); setBlowing(false); }, [id, live]);
  useEffect(() => { setMore(false); }, [r.phase]);
  useEffect(() => { if (!guess) return; const t = setTimeout(() => setGuess(null), 6000); return () => clearTimeout(t); }, [guess]);

  const send = (m: Move) => { setTrail(null); setCrowns(null); setGuess(after(r, v, m)); act({ type: 'piece', path: m.path, ...(m.promo && { promo: m.promo }), n: v.n }); };
  const done = trail && trail.length > 1 && !chess && v.blow ? movesOf(r, v).find((m) => m.path.length === trail.length && m.path.every((s, i) => s === trail[i])) : undefined;
  // En la mesa, cada quien ve su color abajo. Quien solo mira ve las blancas.
  const low = seated ? seat : 0, turned = seat === 1 && r.phase !== 'fists', faces = (side: number) => (v.seats[side] ? face(v.seats[side]!) : null);
  const say = r.phase !== 'think' || v.turn === null ? '' : blowing ? '¿Cuál debía comer?' : turn ? 'Te toca' : `Juega ${brief(r, byId(r, v.seats[v.turn]), 11)}`;
  return (
    <main className={`ta ta-${game} piel oscura ${seated ? 'ta-juega' : r.mira ? 'ta-publico' : hand ? 'ta-mira' : 'ta-tv'} ${turn ? 'ta-toca' : ''} ph-${r.phase}`} style={{ '--n': v.size } as CSSProperties}>
      <div className="ta-menu">{menu}</div>
      {hand && <p className={`ta-placa ${say ? '' : 'ta-nada'}`} role="status">{v.turn !== null && <i key={v.turn}><Figura3 game={game} p={pawn(game, v.turn)} /></i>}<span key={say}>{say}</span></p>}
      <div className="ta-charla">{r.mira ? <Comparte r={r} /> : r.me ? <ChatButton room write /> : <Clave code={r.code} />}</div>
      <Lado r={r} v={v} raw={raw} side={1 - low} low={false} tv={!hand} face={faces(1 - low)} />
      <Mesa key={`${v.key}-${turned}`} r={r} v={v} turned={turned} live={live} trail={trail} setTrail={setTrail} held={crowns ? crowns[0].path[1] : null} send={send} choose={setCrowns} blowing={blowing} blow={(s) => { setBlowing(false); if (s !== null) act({ type: 'blow', at: s, n: v.n }); }}>
        {(r.phase === 'fists' || r.phase === 'colors') && <Manos key={v.key} r={r} v={v} />}
        {crowns && (
          <div className="ta-coronar" onPointerDown={(e) => { e.stopPropagation(); if (e.target === e.currentTarget) { setCrowns(null); setTrail(null); } }}>
            <div role="group" aria-label="¿En qué se corona?">{crowns.map((m) => <button key={m.promo} aria-label={{ Q: 'Dama', R: 'Torre', B: 'Alfil', N: 'Caballo' }[m.promo!]} onClick={() => send(m)}><i><Figura3 game="ajedrez" p={seat ? m.promo!.toLowerCase() : m.promo!} /></i></button>)}</div>
          </div>
        )}
        {r.phase === 'over' && v.end && <Fin r={r} v={v} />}
      </Mesa>
      <Lado r={r} v={v} raw={raw} side={low} low tv={!hand} face={faces(low)}>{seated && <button className="ta-mas" aria-label="Más" aria-expanded={more} onClick={() => { tap(); setMore(true); }}><I><circle cx="10" cy="24" r="4.500" fill="currentColor" /><circle cx="24" cy="24" r="4.500" fill="currentColor" /><circle cx="38" cy="24" r="4.500" fill="currentColor" /></I></button>}</Lado>
      {seated ? <Botones r={r} v={v} seat={seat} live={live} blowing={blowing} setBlowing={setBlowing} open={more} close={() => setMore(false)} /> : <Cola r={r} v={v} />}
      {done && <div className="ta-pide ta-listo"><button className="btn verde" onClick={() => { tap(); setTrail(null); send(done); }}>Listo</button></div>}
      {seated && !done && <Pide r={r} v={v} seat={seat} />}
      {hand && <footer className={`ta-bajo ${r.mira ? 'vi-abajo' : ''}`}><ReactionBar r={r} caras={false} /></footer>}
    </main>
  );
}
