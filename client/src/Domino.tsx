import { useEffect, useLayoutEffect, useRef, useState, type CSSProperties, type PointerEvent as Press, type ReactNode } from 'react';
import { flushSync } from 'react-dom';
import { ends, halves, lay, sides, team, type Laid, type Side } from '../../shared/domino.ts';
import type { DominoPrize, DominoView, RoomView } from '../../shared/types.ts';
import { camera, chain, landing, type Spot } from './cadena.ts';
import { ChatButton } from './Chat.tsx';
import { Dorso, Ficha, spoken, warmTiles } from './Ficha.tsx';
import { ReactionBar, useFaces } from './fx.tsx';
import { Hoja } from './Hoja.tsx';
import { Corona, Listo } from './Iconos.tsx';
import { Oido } from './Microfono.tsx';
import { act, serverNow } from './net.ts';
import { ding, knock, rattle, slap, tap } from './sound.ts';
import { Avatar, brief, byId, Clave, nameOf, Num } from './ui.tsx';
import './domino.css';

type Rect = Pick<DOMRect, 'left' | 'top' | 'width' | 'height'>;
const WHERE = ['abajo', 'derecha', 'arriba', 'izquierda'];
const PRIZES: Record<DominoPrize['kind'], string> = { capicua: '¡Capicúa!', salida: 'Pase de salida', corrido: 'Paso corrido' };
/** Un azar que siempre sale igual para la misma ficha. */
const luck = (i: number, k: number) => { const x = Math.sin(i * 12.9898 + k * 78.233) * 43758.5453; return x - Math.floor(x); };
/** Lo que ya corrió del reloj, para que una animación entre por donde va. */
const gone = (r: RoomView) => Math.max(0, r.total - (r.paused ?? r.endsAt - serverNow()));

// ───────── La cadena ─────────

/** Las fichas puestas, vistas desde la distancia justa. `source` dice de dónde sale volando cada una. */
function Cadena({ r, line, picked, may, hot, choose, source }: {
  r: RoomView; line: Laid[]; picked: number | null; may: Side[]; hot: Side | null; choose: (s: Side) => void; source: (seat: number) => { rect: Rect; mine: boolean } | null;
}) {
  const v = r.domino!, box = useRef<HTMLDivElement>(null);
  const [size, setSize] = useState<[number, number] | null>(null);
  useLayoutEffect(() => {
    const el = box.current!, f = () => setSize((was) => (was && was[0] === el.clientWidth && was[1] === el.clientHeight ? was : [el.clientWidth, el.clientHeight]));
    f();
    addEventListener('resize', f);
    const ro = 'ResizeObserver' in window ? new ResizeObserver(f) : null;
    ro?.observe(el);
    return () => { removeEventListener('resize', f); ro?.disconnect(); };
  }, []);
  /** Cuáles ya estaban puestas al llegar: esas no vuelan. */
  const seen = useRef({ key: -1, n: -1, flown: new Set<number>() });
  const newest = line.reduce((n, t) => Math.max(n, t[3]), -1);
  if (seen.current.key !== v.key) seen.current = { key: v.key, n: newest, flown: new Set() };
  const [w, h] = size ?? [0, 0], most = Math.round(Math.min(h * 0.17, w * 0.105, r.me ? 54 : 84));
  const cam = w > 40 && h > 40 ? camera(line, w, h, most) : null;
  const spots = cam ? chain(line, cam.R).sort((a, b) => a.n - b.n) : [];
  const at = (s: Pick<Spot, 'x' | 'y' | 'up'>): CSSProperties => ({ left: (s.x - (s.up ? 0.5 : 1)) * most, top: (s.y - (s.up ? 1 : 0.5)) * most });

  useLayoutEffect(() => {
    const { n, flown } = seen.current;
    for (const s of spots) {
      if (s.n <= n || flown.has(s.n)) continue;
      flown.add(s.n);
      const el = box.current!.querySelector<HTMLElement>(`[data-n="${s.n}"]`), shade = box.current!.querySelector<HTMLElement>(`[data-s="${s.n}"]`), from = source(s.seat);
      if (!el || !shade) continue;
      const to = el.getBoundingClientRect(), k = to.width / el.offsetWidth || 1, hard = r.phase === 'count' && s.n === newest;
      const top = Math.max(s.a, s.b), spin = s.up ? (s.a === top ? 0 : 180) : s.a === top ? 90 : -90;
      const set = (name: string, x: string) => el.style.setProperty(name, x);
      if (from) {
        const { rect, mine } = from;
        set('--dx', `${(rect.left + rect.width / 2 - to.left - to.width / 2) / k}px`);
        set('--dy', `${(rect.top + rect.height / 2 - to.top - to.height / 2) / k}px`);
        set('--ds', String(mine ? rect.height / 2 / (most * k) : 0.5));
        set('--dr', `${spin + (mine ? 0 : luck(s.n, 3) * 40 - 20)}deg`);
      }
      el.dataset.vuela = shade.dataset.vuela = hard ? 'fuerte' : from?.mine ? 'mia' : '';
      setTimeout(() => {
        slap(hard);
        if (from?.mine) navigator.vibrate?.(hard ? [30, 30, 60] : 14);
        // El último golpe hace saltar la mesa: cada ficha según lo lejos que le quede.
        if (hard && box.current) for (const o of spots) if (o.n !== s.n) {
          const e = box.current.querySelector<HTMLElement>(`[data-n="${o.n}"]`), far = Math.hypot(o.x - s.x, o.y - s.y);
          if (e) { e.style.setProperty('--lejos', `${Math.round(far * 26)}ms`); e.style.setProperty('--salto', String(Math.max(0.12, 0.62 - far * 0.045))); e.dataset.salta = ''; }
        }
      }, hard ? 560 : 400);
    }
    seen.current.n = Math.max(n, newest);
  });

  return (
    <div className="dm-pano" ref={box}>
      {cam && (
        <div className="dm-cadena" style={{ '--u': `${most}px`, transform: `scale(${(cam.u / most).toFixed(4)}) translate(${(-cam.x * most).toFixed(2)}px, ${(-cam.y * most).toFixed(2)}px)` } as CSSProperties}>
          {spots.map((s) => <u key={s.n} data-s={s.n} className={s.up ? 'alta' : 'larga'} style={at(s)} />)}
          {spots.map((s) => (
            <div key={s.n} data-n={s.n} className={`dm-puesta ${s.n === newest && r.phase !== 'count' ? 'ultima' : ''}`} style={{ ...at(s), zIndex: 20 + Math.round(s.y * 2), '--g': `${(luck(s.n, 1) * 1.3 - 0.65).toFixed(2)}deg` } as CSSProperties}><Ficha a={s.a} b={s.b} up={s.up} /></div>
          ))}
          {picked !== null && may.map((side) => {
            const s = landing(line, picked, side, cam.R);
            return <button key={side} data-lado={side} className={`dm-hueco ${hot === side ? 'cerca' : ''}`} style={at(s)} aria-label={may.length > 1 ? `Ponerla junto al ${ends(line)![side]}` : 'Ponerla'} onClick={() => choose(side)}><Ficha a={s.a} b={s.b} up={s.up} /></button>;
          })}
        </div>
      )}
    </div>
  );
}

// ───────── Mis fichas ─────────

interface Grab { t: number; id: number; x: number; y: number; at: number; moved: boolean; el: HTMLElement }

/** Mi atril. Un toque levanta la ficha y otro la pone; también se arrastra a la mesa, o de un lado a otro para ordenarla. */
function Atril({ r, hand, turn, may, picked, pick, hover, play }: {
  r: RoomView; hand: number[]; turn: boolean; may: (t: number) => Side[]; picked: number | null; pick: (t: number | null) => void;
  /** Por dónde va el dedo con la ficha: dice sobre qué lado caería. */
  hover: (x: number, y: number, t: number) => Side | null; play: (t: number, s: Side, from: Rect) => void;
}) {
  const v = r.domino!, box = useRef<HTMLDivElement>(null), grab = useRef<Grab | null>(null);
  const [order, setOrder] = useState<{ key: number; list: number[] }>({ key: -1, list: [] });
  const [held, setHeld] = useState<number | null>(null);
  const [no, setNo] = useState<{ t: number; at: number } | null>(null);
  // De mayor a menor hasta que la persona las ordene a su gusto.
  const list = order.key === v.key ? order.list.filter((t) => hand.includes(t)) : [...hand].sort((a, b) => b - a);
  const all = [...list, ...hand.filter((t) => !list.includes(t))];
  const deal = r.phase === 'deal', late = deal ? gone(r) : 0;
  const step = () => box.current!.querySelector<HTMLElement>('.dm-regla')!.offsetWidth || 52;
  const rect = (t: number): Rect => box.current!.querySelector(`[data-t="${t}"]`)!.getBoundingClientRect();

  // Si la ficha que se lleva en el dedo se juega sola, porque se acabó el tiempo, el dedo queda libre.
  const lost = held !== null && !hand.includes(held);
  useEffect(() => { if (grab.current && !hand.includes(grab.current.t)) grab.current = null; if (lost) { setHeld(null); hover(-1, -1, -1); } }, [hand.join()]);

  const down = (t: number) => (e: Press<HTMLElement>) => {
    const old = grab.current;
    // Con otro dedo ya puesto en una ficha no se coge una segunda.
    if (e.button || (old && old.el.isConnected && old.el.hasPointerCapture?.(old.id))) return;
    try { e.currentTarget.setPointerCapture(e.pointerId); } catch { /* sin captura también se puede */ }
    grab.current = { t, id: e.pointerId, x: e.clientX, y: e.clientY, at: all.indexOf(t), moved: false, el: e.currentTarget };
  };
  const move = (e: Press<HTMLElement>) => {
    const g = grab.current;
    if (!g || g.id !== e.pointerId) return;
    const dx = e.clientX - g.x, dy = e.clientY - g.y;
    if (!g.moved) {
      if (Math.hypot(dx, dy) < 8) return;
      g.moved = true;
      flushSync(() => { setHeld(g.t); pick(may(g.t).length ? g.t : null); });
    }
    let now = all.indexOf(g.t);
    const wide = step();
    if (dy > -g.el.offsetHeight * 0.55) {
      const to = Math.max(0, Math.min(all.length - 1, g.at + Math.round(dx / wide)));
      if (to !== now) {
        const next = all.filter((t) => t !== g.t);
        next.splice(to, 0, g.t);
        flushSync(() => setOrder({ key: v.key, list: next }));
        now = to;
      }
    }
    g.el.style.setProperty('--mx', `${dx - (now - g.at) * wide}px`);
    g.el.style.setProperty('--my', `${dy}px`);
    hover(e.clientX, e.clientY, g.t);
  };
  const up = (e: Press<HTMLElement>) => {
    const g = grab.current;
    if (!g || g.id !== e.pointerId) return;
    grab.current = null;
    if (!g.moved) return e.type === 'pointerup' ? touch(g.t) : undefined;
    const side = e.type === 'pointerup' && e.clientY - g.y < -g.el.offsetHeight * 0.55 ? hover(e.clientX, e.clientY, g.t) : null;
    const from = rect(g.t);
    g.el.style.removeProperty('--mx');
    g.el.style.removeProperty('--my');
    setHeld(null);
    hover(-1, -1, g.t);
    if (side !== null) play(g.t, side, from);
    else pick(null);
  };
  const touch = (t: number) => {
    const s = may(t);
    if (turn && !s.length) { setNo({ t, at: Date.now() }); navigator.vibrate?.([10, 30, 10]); return; }
    if (!turn) return pick(null);
    if (picked !== t) { tap(); return pick(t); }
    if (s.length === 1) play(t, s[0], rect(t));
    else pick(null);
  };
  return (
    <div className={`dm-fichas ${turn ? 'toca' : ''} ${held !== null ? 'con-una' : ''}`} ref={box} style={{ '--n': all.length } as CSSProperties}>
      <i className="dm-regla" aria-hidden />
      {/* Siempre en el mismo orden en la página: si se moviera la ficha que se arrastra, el navegador soltaría el dedo. Su sitio lo dice --i. */}
      {[...hand].sort((a, b) => b - a).map((t) => {
        const [a, b] = halves(t), s = may(t), i = all.indexOf(t);
        return (
          <button key={t} data-t={t} className={`${turn && !s.length ? 'no' : ''} ${picked === t ? 'alzada' : ''} ${held === t ? 'cogida' : ''} ${deal ? 'llega' : ''}`} aria-label={spoken(t)} aria-pressed={picked === t}
            style={{ '--i': i, '--d': `${1950 + i * 120 - late}ms` } as CSSProperties} onPointerDown={down(t)} onPointerMove={move} onPointerUp={up} onPointerCancel={up} onLostPointerCapture={up} onContextMenu={(e) => e.preventDefault()}
            onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); touch(t); } }}>
            <span key={no?.t === t ? no.at : 0} className={no?.t === t ? 'niega' : ''}><Ficha a={a} b={b} />{deal && <Dorso />}</span>
          </button>
        );
      })}
    </div>
  );
}

// ───────── Los puestos ─────────

/** El tiempo que queda, alrededor de la foto. */
const Aro = ({ r }: { r: RoomView }) => (
  <svg key={r.endsAt} className="dm-aro" viewBox="0 0 100 100" aria-hidden><circle cx="50" cy="50" r="46" /><circle cx="50" cy="50" r="46" pathLength={100} style={{ animationDuration: `${r.total}ms`, animationDelay: `${-gone(r)}ms`, animationPlayState: r.paused === null ? 'running' : 'paused' }} /></svg>
);

function Puesto({ r, i, at, fan, face }: { r: RoomView; i: number; at: number; fan: (el: HTMLElement | null) => void; face: ReactNode }) {
  const v = r.domino!, p = byId(r, v.seats[i]), playing = r.phase === 'tile' && v.turn === i, over = r.phase === 'count';
  return (
    <div className={`dm-puesto en-${WHERE[at]} par-${team(i)} ${playing ? 'toca' : ''} ${v.passed === i ? 'pasa' : ''} ${over && v.end!.team === team(i) ? 'gana' : ''}`}>
      <div className="dm-cara"><Avatar r={r} p={p} />{playing && <Aro r={r} />}{p && <Oido r={r} p={p} />}{face}</div>
      <b>{brief(r, p, r.me ? 10 : 14)}</b>
      <div className="dm-mano" ref={fan} aria-label={`${v.left[i]} fichas`}>{r.phase !== 'deal' && !over && Array.from({ length: v.left[i] }, (_, k) => <i key={k} />)}</div>
      {v.passed === i && <em>Paso</em>}
    </div>
  );
}

/** Cómo se llama cada pareja: para quien juega, nosotros y ellos; para quien mira, sus nombres. */
const pairName = (r: RoomView, side: number, me: number) => (me >= 0 ? (team(me) === side ? 'Nosotros' : 'Ellos') : [side, side + 2].map((i) => brief(r, byId(r, r.domino!.seats[i]), 9)).join(' y '));

/** El marcador, en una placa de latón. Al tocarlo sale la libreta. */
function Placa({ r, me, marks }: { r: RoomView; me: number; marks: number[] }) {
  const v = r.domino!, [open, setOpen] = useState(false), first = me >= 0 ? team(me) : 0, both = [first, 1 - first];
  const cell = (side: number) => <span className={`par-${side}`}><small>{pairName(r, side, me)}</small><b><Num value={marks[side]} /></b></span>;
  return (
    <>
      <button className="dm-placa" onClick={() => { tap(); setOpen(true); }} aria-label="Ver la libreta">{cell(both[0])}<i><small>a</small>{v.goal}</i>{cell(both[1])}</button>
      <Hoja open={open} close={() => setOpen(false)} title="Libreta">
        <div className="dm-libreta">
          <header>{both.map((s) => <b key={s} className={`par-${s}`}>{pairName(r, s, me)}</b>)}</header>
          <ol>{v.sheet.map((x, i) => <li key={i}>{both.map((s) => <span key={s}>{x[s] || '–'}</span>)}</li>)}{!v.sheet.length && <li><span>–</span><span>–</span></li>}</ol>
          <footer>{both.map((s) => <b key={s}>{marks[s]}</b>)}</footer>
        </div>
      </Hoja>
    </>
  );
}

// ───────── Repartir y contar ─────────

/** Dar agua: las veintiocho boca abajo se revuelven en el centro y luego van a cada puesto. */
function Reparto({ r, place, source }: { r: RoomView; place: (i: number) => number; source: (seat: number) => { rect: Rect } | null }) {
  const box = useRef<HTMLDivElement>(null), [late] = useState(() => gone(r)), v = r.domino!;
  useLayoutEffect(() => {
    const b = box.current!.getBoundingClientRect();
    ([...box.current!.children] as HTMLElement[]).forEach((el, i) => {
      const to = source(i % 4)?.rect;
      if (!to) return;
      el.style.setProperty('--tx', `${to.left + to.width / 2 - b.left - b.width / 2}px`);
      el.style.setProperty('--ty', `${to.top + to.height / 2 - b.top - b.height / 2}px`);
    });
    if (late < 900) rattle(1600 - late);
    const deals = Array.from({ length: 7 }, (_, k) => setTimeout(() => slap(false, 0.16), 1800 + k * 150 - late));
    return () => deals.forEach(clearTimeout);
  }, []);
  void place;
  return (
    <div className="dm-reparto" ref={box} aria-label={`Mano ${v.hand}`}>
      {Array.from({ length: 28 }, (_, i) => {
        const go = (k: number) => { const a = (luck(i, k) + i / 28) * Math.PI * 2, d = 0.25 + Math.sqrt(luck(i, k + 9)) * 0.75; return { [`--x${k}`]: `${(Math.cos(a) * d * 36).toFixed(1)}%`, [`--y${k}`]: `${(Math.sin(a) * d * 34).toFixed(1)}%`, [`--r${k}`]: `${Math.round(luck(i, k + 20) * 520 - 260)}deg` }; };
        return <i key={i} style={{ ...go(0), ...go(1), ...go(2), ...go(3), '--a': `${-late}ms`, '--d': `${1750 + Math.floor(i / 4) * 150 + (i % 4) * 28 - late}ms` } as CSSProperties}><Dorso /></i>;
      })}
    </div>
  );
}

/** Al acabar la mano se destapa todo y se suma. */
function Cuenta({ r, me }: { r: RoomView; me: number }) {
  const v = r.domino!, e = v.end!, mine = me >= 0 ? r.players.find((p) => p.id === r.me) : undefined, last = Math.max(...v.marks) >= v.goal && v.marks[0] !== v.marks[1];
  const order = [0, 1, 2, 3].map((k) => ((e.team ?? team(e.seat)) + [0, 2, 1, 3][k]) % 4), prizes = v.won;
  return (
    <section className="dm-cuenta" role="status">
      <div className="dm-destape">
        {order.map((i, k) => { const p = byId(r, v.seats[i]); return (
          <div key={i} className={`par-${team(i)} ${team(i) === e.team ? 'gana' : ''}`} style={{ '--k': k } as CSSProperties}>
            <span><Avatar r={r} p={p} />{p?.done && <i className="sello"><Listo /></i>}</span><b>{brief(r, p, 10)}</b>
            <div>{v.hands![i].length ? v.hands![i].map((t) => { const [a, b] = halves(t); return <Ficha key={t} a={a} b={b} />; }) : <Corona />}</div><strong>{e.count[i]}</strong>
          </div>
        ); })}
      </div>
      {prizes.length > 0 && <p className="dm-extras">{prizes.map((x, k) => <span key={k} className={`par-${team(x.seat)}`}>{PRIZES[x.kind].replace(/[¡!]/g, '')} <b>+{x.points}</b></span>)}</p>}
      <p className={`dm-total ${e.team === null ? '' : `par-${e.team}`}`}>{e.team === null ? <span>Igualados: nadie anota</span> : <><span>{pairName(r, e.team, me)}</span><b>+{e.points}</b></>}</p>
      {mine && <button className={`btn ${mine.done ? 'blanco' : 'mango'}`} disabled={mine.done} onClick={() => { tap(); act({ type: 'seen' }); }}><i className="dm-gasta" style={{ animationDuration: `${r.total}ms`, animationDelay: `${-gone(r)}ms`, animationPlayState: r.paused === null ? 'running' : 'paused' }} />{last ? 'Ver el podio' : 'Otra mano'}</button>}
    </section>
  );
}

/** El título grande: ¡Dominó!, ¡Tranque! o ¡Capicúa!, con quien lo hizo. */
function Titulo({ r }: { r: RoomView }) {
  const v = r.domino!, e = v.end!, who = byId(r, v.seats[e.seat]), cap = v.won.some((x) => x.kind === 'capicua');
  return <div className={`dm-titulo ${e.kind}`} aria-hidden><u />{e.kind === 'domino' && <Avatar r={r} p={who} />}<strong>{cap ? '¡Capicúa!' : e.kind === 'domino' ? '¡Dominó!' : '¡Tranque!'}</strong><span>{e.kind === 'domino' ? who?.name : 'Nadie puede jugar'}</span></div>;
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

export function Domino({ r, menu }: { r: RoomView; menu: ReactNode }) {
  const v: DominoView = r.domino!, me = r.me ? v.seats.indexOf(r.me) : -1, seated = me >= 0, bottom = seated ? me : 0;
  const place = (i: number) => (i - bottom + 4) % 4;
  const fans = useRef<(HTMLElement | null)[]>([]), launch = useRef<{ n: number; rect: Rect } | null>(null), root = useRef<HTMLElement>(null);
  const [sent, setSent] = useState<{ key: number; n: number; tile: number; side: Side } | null>(null);
  const [picked, pick] = useState<number | null>(null);
  const [hot, setHot] = useState<Side | null>(null);
  const face = useFaces(true);
  useEffect(warmTiles, []);

  // Mi jugada se ve al instante; la mesa del servidor llega un momento después y es la misma.
  const mine = sent && sent.key === v.key && sent.n === v.n && r.phase === 'tile' && v.turn === me ? sent : null;
  const line = !mine ? v.line : ((t) => (mine.side ? [...v.line, t] : [t, ...v.line]))(lay(mine.tile, mine.side, v.line, me, v.n));
  const hand = (v.mine ?? []).filter((t) => t !== mine?.tile);
  const turn = seated && r.phase === 'tile' && v.turn === me && !mine && r.paused === null;
  useEffect(() => {
    if (!mine) return;
    // Si el servidor no la quiso, la ficha vuelve al atril.
    const t = setTimeout(() => setSent(null), 4000);
    return () => clearTimeout(t);
  }, [mine]);
  useEffect(() => { pick(null); setHot(null); }, [v.key, v.n, r.phase === 'tile']);
  const e = ends(v.line), same = !!e && e[0] === e[1];
  const may = (t: number): Side[] => { if (!turn || (v.must !== null && t !== v.must)) return []; const s = sides(t, v.line); return same && s.length ? [1] : s; };
  const s = useSeconds(r, turn);
  useEffect(() => { if (turn) ding(); }, [turn]);
  useEffect(() => { if (r.phase === 'pass') { const t = setTimeout(() => { knock(); if (v.passed === me) navigator.vibrate?.([18, 90, 18]); }, 180); return () => clearTimeout(t); } }, [r.phase, v.passed]);

  const source = (seat: number) => {
    if (seat === me && launch.current) return { rect: launch.current.rect, mine: true };
    // El reparto mide nada más entrar, cuando esta pantalla todavía no tiene su referencia.
    const el = seat === me ? (root.current ?? document).querySelector('.dm-fichas') : fans.current[seat];
    if (!el) return null;
    const b = el.getBoundingClientRect();
    return { rect: b, mine: false };
  };
  const play = (tile: number, side: Side, rect: Rect) => {
    launch.current = { n: v.n, rect };
    setSent({ key: v.key, n: v.n, tile, side });
    pick(null);
    setHot(null);
    act({ type: 'tile', tile, side, n: v.n });
  };
  /** Sobre qué lado caería la ficha que lleva el dedo; fuera del paño, sobre ninguno. */
  const hover = (x: number, y: number, t: number): Side | null => {
    const s = may(t), felt = root.current!.querySelector('.dm-pano')!.getBoundingClientRect();
    let best: Side | null = null, near = Infinity;
    if (s.length && y > 0 && y < felt.bottom + 10) for (const el of root.current!.querySelectorAll<HTMLElement>('.dm-hueco')) {
      const b = el.getBoundingClientRect(), d = Math.hypot(b.left + b.width / 2 - x, b.top + b.height / 2 - y);
      if (d < near) [near, best] = [d, Number(el.dataset.lado) as Side];
    }
    setHot(best);
    return best;
  };

  const over = r.phase === 'count' && !!v.end;
  // Primero el golpe y el título; luego se destapan las manos, y al final suben los puntos.
  const [act1, setAct] = useState(0);
  useEffect(() => {
    if (!over) return setAct(0);
    const late = gone(r), at = [2300, 4300].map((ms, i) => setTimeout(() => setAct(i + 1), Math.max(0, ms - late)));
    return () => at.forEach(clearTimeout);
  }, [over, v.key]);
  const marks = over && act1 < 2 ? v.end!.marks : v.marks;
  const prize = r.phase === 'pass' ? v.won[v.won.length - 1] : undefined;
  const say = turn ? (v.must !== null ? 'Abres con el doble seis' : picked !== null && may(picked).length > 1 ? '¿Por qué lado?' : 'Te toca')
    : r.phase === 'deal' ? (v.hand > 1 || !v.sheet.length ? `Mano ${v.hand}` : 'Se reparte otra vez') : v.passed === me && seated ? 'No llevas: pasas' : r.phase === 'tile' && !mine ? `Juega ${nameOf(r, v.seats[v.turn!])}` : !seated && r.me ? 'Esperas tu puesto' : '';
  const others = [0, 1, 2, 3].filter((i) => !seated || i !== me).sort((a, b) => place(b) - place(a));
  return (
    <main ref={root} className={`dm piel oscura ${r.me ? (seated ? 'dm-mia' : 'dm-mira') : 'dm-tv'} ${turn ? 'dm-toca' : ''} ${turn && s <= 5 ? 'dm-apura' : ''} ${over ? 'dm-fin' : ''}`}>
      <i className="dm-pano-fondo" aria-hidden />
      <header className="dm-alto">{menu}<Placa r={r} me={me} marks={marks} />{r.me ? <ChatButton room write /> : <Clave code={r.code} />}</header>
      <div className="dm-puestos">{others.map((i) => <Puesto key={i} r={r} i={i} at={place(i)} fan={(el) => { fans.current[i] = el; }} face={v.seats[i] ? face(v.seats[i]!) : null} />)}</div>
      <Cadena r={r} line={line} picked={picked} may={picked === null ? [] : may(picked)} hot={hot} choose={(side) => { const el = root.current!.querySelector(`[data-t="${picked}"]`); if (picked !== null && el) play(picked, side, el.getBoundingClientRect()); }} source={source} />
      {r.phase === 'deal' && <Reparto key={v.key} r={r} place={place} source={source} />}
      {r.me && <p className={`dm-aviso ${say ? '' : 'nada'}`} role="status"><span key={say}>{say}{turn && <b>{s}</b>}</span></p>}
      {seated && (
        <section className="dm-atril">
          <i className="dm-mecha">{turn && <u key={r.endsAt} style={{ animationDuration: `${r.total}ms`, animationDelay: `${-gone(r)}ms` }} />}</i>
          <Atril r={r} hand={over ? [] : hand} turn={turn} may={may} picked={picked} pick={pick} hover={hover} play={play} />
        </section>
      )}
      {r.me && <footer className="dm-bajo"><ReactionBar r={r} caras={false} /></footer>}
      {prize && prize.n === v.n && <p key={v.won.length} className={`dm-premio par-${team(prize.seat)}`} role="status">{PRIZES[prize.kind]}<b>+{prize.points}</b></p>}
      {over && act1 === 0 && <Titulo r={r} />}
      {over && act1 > 0 && <Cuenta r={r} me={me} />}
    </main>
  );
}
