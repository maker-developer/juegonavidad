import { useEffect, useLayoutEffect, useRef, useState, type CSSProperties, type PointerEvent as Press, type ReactNode } from 'react';
import { ARRIVE, COLORS, EAT, FLY, GATE, GOAL, HOME, options, PACE, play, square, type Hand, type Option } from '../../shared/parchis.ts';
import { listed } from '../../shared/texto.ts';
import type { ParchisView, RoomView } from '../../shared/types.ts';
import { ChatButton } from './Chat.tsx';
import { Dice, Throw } from './Dice.tsx';
import { Burst, ReactionBar, useFaces } from './fx.tsx';
import { Oido } from './Microfono.tsx';
import { act, serverNow } from './net.ts';
import { Cara, Peon, Tabla, warmPieces } from './Peon.tsx';
import { ding, knock, swoop, tap, toc, win } from './sound.ts';
import { FULL, homeAt, layout, placeAt, spot, type Point } from './tablon.ts';
import { calm } from './transicion.ts';
import { Avatar, brief, byId, Clave, enMano, nameOf } from './ui.tsx';
import { Comparte } from './Vivo.tsx';
import './parchis.css';

/** Lo que ya corrió del reloj, para que una animación entre por donde va. */
const gone = (r: RoomView) => Math.max(0, r.total - (r.paused ?? r.endsAt - serverNow()));
const put = ([x, y]: Point) => `translate3d(${x.toFixed(3)}em, ${y.toFixed(3)}em, 0)`;
const far = (a: Point, b: Point) => Math.hypot(a[0] - b[0], a[1] - b[1]);
const handOf = (v: ParchisView): Hand => ({ left: v.left, bonus: v.bonus === null ? [] : [v.bonus], wall: v.wall });
/** De quién son las fichas que se mueven: en parejas, con las suyas ya en la meta, las del color de enfrente. */
const mover = (v: ParchisView) => (v.turn === null ? -1 : v.pairs && v.at[v.turn].every((s) => s === GOAL) ? (v.turn + 2) % 4 : v.turn);

// ───────── Adónde se puede ir ─────────

interface Goal { to: number; n: number; /** Lo que pone la marca: un dado, los dos juntos o un premio. */ label: number; both: boolean; eats: boolean; at: Point; tag: Point }

/** Adónde puede ir una ficha: con cada dado, con el premio o con los dos dados de una vez. `only`, si ya se escogió con cuál. */
function goalsOf(v: ParchisView, who: number, i: number, seat: number, all: Option[], only: number | null): Goal[] {
  const hand = handOf(v), out: Goal[] = [];
  const add = (o: Option, first: Option) => {
    const { go } = o;
    if (out.some((g) => g.to === go.to)) return;
    const next = play(v, hand, first, 1e9).board, end = o === first ? next : play(next, { left: [go.n], bonus: [], wall: false }, { go, uses: [0] }, 1e9 + 1).board;
    const at = layout(end.at, end.since, seat, v.tokens)[who][go.i], { at: mid, wide } = placeAt(who, go.to, seat);
    // La marca va por fuera del camino; si ahí ya hay otra, por dentro.
    const side = (k: number): Point => [mid[0] + wide[0] * 1.42 * k, mid[1] + wide[1] * 1.42 * k], tag = out.some((g) => far(g.tag, side(1)) < 1.5) ? side(-1) : side(1);
    out.push({ to: go.to, n: first.go.n, label: o === first ? go.n : first.go.n + go.n, both: o !== first, eats: !!go.eats, at, tag });
  };
  const mine = all.filter((o) => v.at[who][o.go.i] === v.at[who][i]);
  for (const o of mine) if (only === null || only === o.go.n) add(o, o);
  if (only === null && v.bonus === null && v.left.length === 2) for (const o of mine) {
    if (o.go.eats || o.go.to === GOAL) continue;
    const next = play(v, hand, o, 1e9), more = options(next.board, who, next.hand).find((x) => next.board.at[who][x.go.i] === o.go.to);
    if (more) add({ ...more, go: { ...more.go, i: o.go.i } }, o);
  }
  return out;
}

// ───────── Las casas ─────────

/** El tiempo que queda, alrededor de la foto. */
const Aro = ({ r }: { r: RoomView }) => (
  <svg key={r.endsAt} className="pa-aro" viewBox="0 0 100 100" aria-hidden><circle cx="50" cy="50" r="46" /><circle cx="50" cy="50" r="46" pathLength={100} style={{ animationDuration: `${r.total}ms`, animationDelay: `${-gone(r)}ms`, animationPlayState: r.paused === null ? 'running' : 'paused' }} /></svg>
);
const PLAYING = new Set(['throw', 'tumble', 'move', 'walk', 'stuck', 'burn']);

/** Un dado que rueda y se para en lo que salió. */
function Saque({ n, best, late }: { n: number; best: boolean; late: number }) {
  const [face, setFace] = useState(late > 1300 ? n : (n % 6) + 1), [still, setStill] = useState(late > 1300);
  useEffect(() => {
    if (still) return;
    const t = setInterval(() => setFace((f) => (f % 6) + 1), 95), end = setTimeout(() => { clearInterval(t); setFace(n); setStill(true); toc(2, 0.2); }, Math.max(0, 1300 - late) + (n % 3) * 70);
    return () => { clearInterval(t); clearTimeout(end); };
  }, []);
  return <i className={`pa-saque ${still ? (best ? 'pa-mejor' : 'pa-menos') : 'pa-rueda'}`}><Cara n={face} /></i>;
}

/** Una casa del tablero: la foto en su aro, el nombre en la placa y, en parejas, la ficha del color con el que va. */
export function Casa({ r, c, seat, face, children }: { r: RoomView; c: number; seat: number; face?: ReactNode; children?: ReactNode }) {
  const v = r.parchis!, p = byId(r, v.seats[c]), h = homeAt(c, seat), on = v.turn === c && PLAYING.has(r.phase), best = v.first ? Math.max(...v.first) : 0;
  return (
    <div className={`pa-casa ${p ? '' : 'pa-sola'} ${on ? 'pa-turna' : ''} ${v.won !== null && (v.pairs ? c % 2 : c) === v.won ? 'pa-campeona' : ''}`} style={{ left: `${h.x + FULL / 2}em`, top: `${6.5 * h.out + FULL / 2}em` }}>
      <span className="pa-foto" style={{ top: `${-0.68 * h.out}em` }}>
        {p && <Avatar r={r} p={p} />}{on && (r.phase === 'throw' || r.phase === 'move') && <Aro r={r} />}{p && <Oido r={r} p={p} />}{face}
        {r.phase === 'first' && v.first && p && <Saque key={v.key} n={v.first[c]} best={v.first[c] === best} late={gone(r)} />}
      </span>
      {p && <b className="pa-nombre" style={{ top: `${2.66 * h.out}em` }}><span>{brief(r, p, 11)}</span>{v.pairs && <Peon c={(c + 2) % 4} />}</b>}
      {children}
    </div>
  );
}

// ───────── El tablero ─────────

/** El tablero con sus fichas. `move` manda la jugada; si no es mi turno, solo se mira. */
function Tablon({ r, seat, live, die, picked, pick, send }: {
  r: RoomView; seat: number; live: boolean; die: number | null; picked: number | null; pick: (i: number | null) => void; send: (i: number, g: Goal) => void;
}) {
  const v = r.parchis!, who = mover(v), face = useFaces(true), box = useRef<HTMLDivElement>(null);
  const spots = layout(v.at, v.since, seat, v.tokens), was = useRef(spots), seen = useRef('');
  const all = live ? options(v, who, handOf(v)) : [], can = (i: number) => (live ? goalsOf(v, who, i, seat, all, die) : []);
  const goals = picked === null ? [] : can(picked);
  const [hot, setHot] = useState<number | null>(null);
  const [no, setNo] = useState<{ i: number; k: number } | null>(null);
  /** Una ficha soltada con el dedo se queda donde cayó aunque el servidor todavía la esté contando. */
  const [held, setHeld] = useState<{ i: number; c: number; to: number; at: Point } | null>(null);
  const drag = useRef<{ id: number; i: number; x: number; y: number; moved: boolean; again: boolean } | null>(null);
  const token = (c: number, i: number) => box.current!.querySelector<HTMLElement>(`[data-f="${c}-${i}"]`);
  useEffect(() => { setHot(null); }, [picked, v.n]);
  useEffect(() => {
    if (!held) return;
    if (v.at[held.c][held.i] === held.to || r.phase === 'throw' || v.turn !== held.c && who !== held.c) return setHeld(null);
    const t = setTimeout(() => setHeld(null), 4000);
    return () => clearTimeout(t);
  }, [held, v.n, r.phase]);

  // La última jugada, casilla a casilla.
  useLayoutEffect(() => {
    const before = was.current, m = v.last, id = `${v.key}-${m?.n}`;
    was.current = spots;
    if (!m || seen.current === id) return;
    seen.current = id;
    if (r.phase !== 'walk' && r.phase !== 'burn') return;
    const late = gone(r), el = token(m.c, m.i), end = spots[m.c][m.i], start = before[m.c]?.[m.i] ?? end, still = calm(), carried = held?.c === m.c && held.i === m.i;
    const at = (ms: number, f: () => void) => { if (ms >= late - 60) setTimeout(f, Math.max(0, ms - late)); };
    const fly = (x: HTMLElement | null, from: Point, to: Point, wait: number, ms: number) => {
      if (!x?.animate || still) return;
      const mid: Point = [(from[0] + to[0]) / 2, (from[1] + to[1]) / 2 - 1.6], time = { duration: ms, delay: wait - late, fill: 'backwards' as const };
      x.animate([{ transform: put(from), zIndex: 90, easing: 'cubic-bezier(.3,.6,.6,1)' }, { transform: put(mid), zIndex: 90, easing: 'cubic-bezier(.4,0,.7,.4)' }, { transform: put(to), zIndex: 90 }], time);
      x.firstElementChild?.animate([{ transform: 'none' }, { transform: 'scale(2) rotate(-250deg)' }, { transform: 'rotate(-360deg)' }], time);
    };
    if (r.phase === 'burn') { fly(el, start, end, 650, 900); at(650, () => swoop()); at(1500, () => toc(0, 0.3)); return; }
    const out = m.from === HOME, n = out ? 1 : m.to - m.from, each = out ? 420 : PACE(n), walk = n * each;
    if (el?.animate && !still && !carried) {
      const path = [start, ...Array.from({ length: n - 1 }, (_, k) => spot(m.c, m.from + k + 1, seat, v.tokens)), end];
      el.animate(path.map((p) => ({ transform: put(p), zIndex: 80, easing: 'cubic-bezier(.45,.1,.5,.9)' })), { duration: walk, delay: -late, fill: 'backwards' });
      const up = out ? 1.5 : n > 7 ? 0.34 : 0.5;
      el.firstElementChild!.animate([{ transform: 'none', easing: 'cubic-bezier(.2,.7,.5,1)' }, { transform: `translateY(${-up}em) scale(${out ? 1.7 : 1.22})`, easing: 'cubic-bezier(.5,0,.8,.3)' }, { transform: 'none' }], { duration: each, iterations: n, delay: -late });
    }
    if (!carried) for (let k = 1; k <= n; k++) at(k * each, () => toc(out ? 3 : k, k === n ? 0.3 : 0.16));
    if (m.eats) {
      fly(token(m.eats.c, m.eats.i), before[m.eats.c]?.[m.eats.i] ?? spot(m.eats.c, m.eats.from, seat, v.tokens), spots[m.eats.c][m.eats.i], walk, FLY - 90);
      at(walk, () => { swoop(); if (r.me && v.seats[m.eats!.c] === r.me) navigator.vibrate?.([30, 60, 30]); });
      at(walk + FLY - 90, () => toc(0, 0.26));
    } else if (m.to === GOAL) at(walk, win);
  });

  const where = (e: { clientX: number; clientY: number }): Point => { const b = box.current!.getBoundingClientRect(), u = b.width / FULL; return [(e.clientX - b.left) / u - FULL / 2, (e.clientY - b.top) / u - FULL / 2]; };
  /** Mi ficha más cercana al dedo. */
  const near = (p: Point) => v.at[who].map((s, i) => ({ i, d: s === GOAL ? 99 : far(spots[who][i], p) })).sort((a, b) => a.d - b.d)[0];
  const aim = (p: Point, list = goals, reach = 1.5) => list.map((g, k) => ({ k, d: Math.min(far(g.at, p), far(g.tag, p)) })).filter((x) => x.d < reach).sort((a, b) => a.d - b.d)[0];
  const refuse = (i: number) => { pick(null); setNo({ i, k: Date.now() }); navigator.vibrate?.(14); };
  const choose = (i: number, g: Goal) => { tap(); send(i, g); };
  /** Se escogió una ficha: si solo puede ir a un sitio, va; si no puede, lo dice. */
  const touch = (i: number) => { const g = can(i); if (!g.length) return refuse(i); if (g.length === 1) return choose(i, g[0]); tap(); pick(i); };

  const down = (e: Press) => {
    if (!live || e.button || drag.current) return;
    const p = where(e), g = aim(p), f = near(p);
    if (g && (f.d > 1.25 || g.d <= f.d)) { setHot(g.k); drag.current = { id: e.pointerId, i: -1, x: e.clientX, y: e.clientY, moved: false, again: false }; }
    else if (f.d < 1.5) { drag.current = { id: e.pointerId, i: f.i, x: e.clientX, y: e.clientY, moved: false, again: picked === f.i }; if (can(f.i).length) pick(f.i); }
    else return pick(null);
    try { e.currentTarget.setPointerCapture(e.pointerId); } catch { /* sin captura */ }
  };
  const move = (e: Press) => {
    const s = drag.current;
    if (!s || s.id !== e.pointerId) return;
    if (s.i < 0) return setHot(aim(where(e))?.k ?? null);
    if (!s.moved && Math.hypot(e.clientX - s.x, e.clientY - s.y) < 9) return;
    const el = token(who, s.i), list = can(s.i);
    if (!el || !list.length) return;
    s.moved = true;
    // El dedo la lleva un poco más abajo, para que se vea dónde va a caer.
    const p = where(e), at: Point = [p[0], p[1] - (e.pointerType === 'mouse' ? 0 : 1.7)];
    el.classList.add('pa-cogida');
    el.style.transform = put(at);
    setHot(aim(at, list, 2.1)?.k ?? null);
  };
  const up = (e: Press) => {
    const s = drag.current;
    if (!s || s.id !== e.pointerId) return;
    drag.current = null;
    if (e.type === 'pointercancel') { back(s.i); return setHot(null); }
    if (s.i < 0) { const g = aim(where(e)); if (g && picked !== null) choose(picked, goals[g.k]); return setHot(null); }
    if (!s.moved) return s.again ? pick(null) : touch(s.i);
    const list = can(s.i), g = hot === null ? undefined : list[hot];
    setHot(null);
    if (!g) return back(s.i);
    const el = token(who, s.i);
    el?.classList.remove('pa-cogida');
    if (el) el.style.transform = put(g.at);
    setHeld({ c: who, i: s.i, to: g.to, at: g.at });
    toc(3, 0.3);
    send(s.i, g);
  };
  const back = (i: number) => { const el = i < 0 ? null : token(who, i); if (!el) return; el.classList.remove('pa-cogida'); el.style.transform = put(spots[who][i]); };

  const m = r.phase === 'walk' ? v.last : null, hit = m && (m.eats || m.to === GOAL) ? spots[m.c][m.i] : null, when = m ? { animationDelay: `${(m.from === HOME ? 420 : (m.to - m.from) * PACE(m.to - m.from)) - gone(r)}ms` } : undefined;
  return (
    <div className={`pa-tablon ${live ? 'pa-vivo' : ''}`} ref={box} role="group" aria-label="Tablero" onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={up}>
      <Tabla seat={seat} />
      {COLORS.map((_, c) => <Casa key={c} r={r} c={c} seat={seat} face={v.seats[c] ? face(v.seats[c]!) : null} />)}
      <div className="pa-centro">
        {v.at.map((row, c) => row.map((s, i) => {
          const mine = live && c === who && s !== GOAL, at = held && held.c === c && held.i === i ? held.at : spots[c][i], shake = no && live && c === who && no.i === i;
          const cls = `pa-ficha ${mine && picked === i ? 'pa-alzada' : ''} ${v.won !== null && s === GOAL ? 'pa-baila' : ''}`, style = { transform: put(at), zIndex: 20 + Math.round(at[1] + 10), '--i': i } as CSSProperties;
          const inside = <span key={shake ? no.k : 0} className={shake ? 'pa-niega' : ''}><u /><Peon c={c} /></span>;
          return mine ? <button key={`${c}-${i}`} data-f={`${c}-${i}`} className={cls} style={style} aria-pressed={picked === i} aria-label={`Ficha ${i + 1}, ${s === HOME ? 'en casa' : s > GATE ? `a ${GOAL - s} de la meta` : `en la casilla ${square(c, s)}`}`} onClick={(e) => { if (!e.detail) touch(i); }}>{inside}</button>
            : <i key={`${c}-${i}`} data-f={`${c}-${i}`} className={cls} style={style}>{inside}</i>;
        }))}
        {goals.map((g, k) => (
          <button key={g.to} className={`pa-meta ${g.eats ? 'pa-come' : ''} ${hot === k ? 'pa-cerca' : ''}`} style={{ transform: put(g.at) }} aria-label={g.to === GOAL ? `A la meta, con ${g.label}` : g.to > GATE ? `A ${GOAL - g.to} de la meta, con ${g.label}` : `A la casilla ${square(who, g.to)}, con ${g.label}`} onClick={(e) => { if (!e.detail && picked !== null) choose(picked, g); }}>
            <i>{!g.eats && <Peon c={who} />}</i><em style={{ transform: put([g.tag[0] - g.at[0], g.tag[1] - g.at[1]]) }}><Valor n={g.label} die={!g.both && v.bonus === null} /></em>
          </button>
        ))}
        {hit && <b key={m!.n} className={`pa-golpe ${m!.eats ? 'pa-come' : ''}`} style={{ transform: put(hit) }}><i style={when} /><i style={when} /><strong style={when}>+{m!.eats ? EAT : ARRIVE}</strong></b>}
      </div>
    </div>
  );
}

/** El premio que se está contando: 20 por comer o 10 por llegar. */
const prizeOf = (r: RoomView) => { const v = r.parchis!; return r.phase === 'walk' ? (v.last!.count >= ARRIVE ? v.last!.count : null) : v.bonus; };

/** Lo que se cuenta: la cara de un dado, o una moneda con el número cuando no cabe en uno. */
const Valor = ({ n, die }: { n: number; die: boolean }) => (die && n < 7 ? <Cara n={n} /> : <b className="pa-moneda">{n}</b>);

// ───────── Los dados ─────────

/** La bandeja: los dados en la mano, rodando o como cayeron, y debajo lo que falta por contar. */
function Bandeja({ r, turn, live, die, setDie }: { r: RoomView; turn: boolean; live: boolean; die: number | null; setDie: (n: number) => void }) {
  const v = r.parchis!, blank = v.dice === 2 ? [1, 1] : [1], shown = ['move', 'walk', 'stuck'].includes(r.phase), left = [...v.left], prize = prizeOf(r);
  const dice = r.phase === 'first' ? <Dice key={`sale-${v.key}`} values={blank} held /> : r.phase === 'throw' ? (turn ? <Throw key={`tiro-${v.n}`} values={blank} go={() => act({ type: 'roll' })} /> : <Dice key={`mano-${v.n}-${v.turn}`} values={blank} held />)
    : v.roll && r.phase === 'tumble' ? <Dice key={`rueda-${v.n}`} values={v.roll} rolling /> : v.roll && r.phase !== 'crown' ? <Dice key={`quieto-${v.turn}-${v.streak}`} values={v.roll} /> : null;
  return (
    <section className={`pa-bandeja con-${v.dice}`}>
      <i className="pa-cubeta" aria-hidden />
      {dice}
      {shown && v.roll && <div className="pa-cuenta" key={`${v.turn}-${v.streak}-${v.roll.join()}`}>
        {prize !== null && <span key={`premio-${prize}`}><b className="pa-moneda">{prize}</b></span>}
        {v.roll.map((raw, k) => {
          // Con un dado, el seis cuenta siete cuando ya no queda ninguna en casa.
          const n = !left.includes(raw) && raw === 6 && left.includes(7) ? 7 : raw, at = left.indexOf(n), now = at >= 0;
          if (now) left.splice(at, 1);
          return <button key={k} className={`${now ? '' : 'pa-usado'} ${now && die === n && live ? 'pa-elegido' : ''}`} disabled={!live || !now || v.bonus !== null} aria-pressed={die === n} aria-label={`Contar ${n}`} onClick={() => setDie(n)}><Valor n={n} die /></button>;
        })}
      </div>}
    </section>
  );
}

// ───────── La mesa ─────────

/** Los segundos que quedan. */
function useSeconds(r: RoomView, on: boolean) {
  const left = () => Math.ceil(Math.max(0, r.paused ?? r.endsAt - serverNow()) / 1000), [s, set] = useState(left);
  useEffect(() => {
    if (!on) return;
    set(left());
    const t = setInterval(() => set(left()), 200);
    return () => clearInterval(t);
  }, [r.endsAt, r.paused, on]);
  return s;
}

/** Lo que hace quien tiene el turno: en la TV va debajo de su nombre. */
function verbOf(r: RoomView): string {
  const v = r.parchis!;
  switch (r.phase) {
    case 'throw': case 'tumble': return v.streak && r.phase === 'throw' ? 'Repite' : 'Tira';
    case 'move': case 'walk': return prizeOf(r) !== null ? `Cuenta ${prizeOf(r)}` : 'Mueve';
    case 'stuck': return 'No puede mover';
    case 'burn': return v.dice === 2 ? '¡Tres dobles!' : '¡Tres seises!';
    default: return '';
  }
}
/** Lo que pasa, en una línea. Con un nombre largo se dice con menos palabras: al lado está la ficha de su color. `told`: ya se vio quién sacó más. */
function sayOf(r: RoomView, me: boolean, told: boolean): string {
  const v = r.parchis!, called = (c: number) => brief(r, byId(r, v.seats[c])), name = v.turn === null ? '' : called(v.turn), verb = verbOf(r), prize = prizeOf(r);
  if (r.phase === 'first') return !told ? '¿Quién empieza?' : r.me && v.seats[v.turn!] === r.me ? 'Empiezas' : `Empieza ${name}`;
  if (!me) return r.phase === 'stuck' ? (name.length > 6 ? 'No puede mover' : `${name} no puede mover`) : verb.startsWith('Cuenta') ? `${name} cuenta ${prize}` : verb.startsWith('¡') ? verb : verb && `${verb} ${name}`;
  if (r.phase === 'move' || r.phase === 'walk') return prize !== null ? verb : mover(v) !== v.turn ? `${called(mover(v)).length > 6 ? 'Por' : 'Mueve por'} ${called(mover(v))}` : r.phase === 'walk' && v.last!.auto ? 'Te toca' : 'Mueve';
  return ({ Repite: 'Repites', Tira: 'Te toca', 'No puede mover': 'No puedes mover' } as Record<string, string>)[verb] ?? verb;
}

/** Los dados de la salida ya se pararon. */
function useTold(r: RoomView) {
  const [told, set] = useState(false), on = r.phase === 'first';
  useEffect(() => {
    if (!on) return set(false);
    const t = setTimeout(() => set(true), Math.max(0, 1750 - gone(r)));
    return () => clearTimeout(t);
  }, [on, r.parchis!.key]);
  return told;
}

/** En la TV, a la izquierda: de quién es el turno y qué hace. */
function Turno({ r, at }: { r: RoomView; at: number | null }) {
  const v = r.parchis!, p = at === null ? undefined : byId(r, v.seats[at]);
  if (r.phase === 'crown') return null;
  if (!p) return <section className="pa-turno pa-quien" role="status"><b>¿Quién empieza?</b></section>;
  const verb = r.phase === 'first' ? 'Empieza' : verbOf(r), other = mover(v) !== v.turn ? byId(r, v.seats[mover(v)]) : undefined;
  return (
    <section className="pa-turno" data-de={at!} role="status">
      <span className="pa-foto"><Avatar r={r} p={p} />{(r.phase === 'throw' || r.phase === 'move') && <Aro r={r} />}<Peon c={at!} /></span>
      <b>{p.name}</b><em key={verb}>{verb}{r.phase === 'move' && other && prizeOf(r) === null && ` por ${brief(r, other, 10)}`}</em>
    </section>
  );
}

/** Quién ganó, a lo grande. */
function Gana({ r }: { r: RoomView }) {
  const v = r.parchis!, ids = [...new Set((v.pairs ? [v.won!, v.won! + 2] : [v.won!]).map((c) => v.seats[c]).filter(Boolean))] as string[], me = !!r.me && ids.includes(r.me);
  useEffect(() => { win(); navigator.vibrate?.(me ? [40, 60, 40, 60, 90] : 20); }, []);
  return (
    <div className="pa-gana" role="status"><u />
      <p>{ids.map((id) => <Avatar key={id} r={r} p={byId(r, id)} />)}</p>
      <strong>{me ? (ids.length > 1 ? '¡Ganamos!' : '¡Ganaste!') : '¡Parchís!'}</strong>{(!me || ids.length > 1) && <span>{listed(ids.map((id) => nameOf(r, id)))}</span>}
      <Burst />
    </div>
  );
}

export function Parchis({ r, menu }: { r: RoomView; menu: ReactNode }) {
  const v = r.parchis!, own = useRef(-1);
  // Quien lleva dos colores porque su pareja se fue sigue viendo la mesa desde su sitio.
  if (!r.me || v.seats[own.current] !== r.me) own.current = r.me ? v.seats.indexOf(r.me) : -1;
  const seated = own.current >= 0, hand = enMano(r), seat = seated ? own.current : 0, turn = seated && v.turn !== null && v.seats[v.turn] === r.me && PLAYING.has(r.phase);
  const [picked, pick] = useState<number | null>(null);
  const [die, setDie] = useState<number | null>(null);
  const [sent, setSent] = useState('');
  const now = `${v.key}-${v.n}`, live = turn && r.phase === 'move' && r.paused === null && sent !== now, mine = turn && (r.phase === 'throw' || r.phase === 'move') && r.paused === null;
  useEffect(() => warmPieces(seat), [seat]);
  useEffect(() => { pick(null); setDie(null); }, [now, r.phase === 'move']);
  useEffect(() => {
    if (!sent) return;
    // Si el servidor no la quiso, se puede volver a mover.
    const t = setTimeout(() => setSent(''), 4000);
    return () => clearTimeout(t);
  }, [sent]);
  const s = useSeconds(r, mine);
  useEffect(() => { if (mine) ding(); }, [turn && r.phase === 'throw', turn && r.phase === 'move' && v.bonus === null && v.left.length === v.dice]);
  useEffect(() => { if (r.phase === 'stuck') { const t = setTimeout(knock, 120); return () => clearTimeout(t); } }, [r.phase, v.n]);
  const told = useTold(r), say = !seated && r.me && r.phase === 'first' && !told ? 'Esperas tu puesto' : sayOf(r, turn, told), at = v.turn !== null && (r.phase !== 'first' || told) ? v.turn : null;
  return (
    <main className={`pa piel oscura ${seated ? 'pa-juega' : r.mira ? 'pa-publico' : hand ? 'pa-mira' : 'pa-tv'} ${mine ? 'pa-toca' : ''} ${mine && s <= 5 ? 'pa-apura' : ''} ${r.phase === 'crown' ? 'pa-fin' : ''}`} data-de={v.turn ?? undefined}>
      <header className="pa-alto">
        {hand ? menu : <div className="pa-menu">{menu}</div>}
        {hand ? <p className={`pa-placa ${say ? '' : 'pa-nada'}`} role="status">{at !== null && <Peon key={at} c={at} />}<span key={say}>{say}</span>{mine && <b>{s}</b>}</p>
          : <Turno key={at ?? 'nadie'} r={r} at={at} />}
        {r.mira ? <Comparte r={r} /> : r.me ? <ChatButton room write /> : <Clave code={r.code} />}
      </header>
      <Tablon r={r} seat={seat} live={live} die={die} picked={picked} pick={pick} send={(i, g) => { setSent(now); act({ type: 'hop', i, count: g.n, n: v.n, ...(g.both && { both: true }) }); }} />
      <Bandeja r={r} turn={turn && r.paused === null} live={live} die={die} setDie={(n) => { tap(); pick(null); setDie(die === n ? null : n); }} />
      {hand && <footer className={`pa-bajo ${r.mira ? 'vi-abajo' : ''}`}><ReactionBar r={r} caras={false} /></footer>}
      {r.phase === 'crown' && v.won !== null && <Gana r={r} />}
    </main>
  );
}
