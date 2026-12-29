import { useEffect, useLayoutEffect, useRef, useState, type CSSProperties, type PointerEvent as Press, type ReactNode } from 'react';
import { flushSync } from 'react-dom';
import { ends, halves, lay, sideOf, sides, team, type Laid, type Side } from '../../shared/domino.ts';
import { listed } from '../../shared/texto.ts';
import type { DominoPrize, DominoView, RoomView } from '../../shared/types.ts';
import { camera, chain, landing, type Mat, type Spot } from './cadena.ts';
import { ChatButton } from './Chat.tsx';
import { Dorso, Ficha, spoken, warmTiles } from './Ficha.tsx';
import { ReactionBar, useFaces } from './fx.tsx';
import { Hoja } from './Hoja.tsx';
import { Corona, Listo } from './Iconos.tsx';
import { Micro, Oido } from './Microfono.tsx';
import { act, serverNow } from './net.ts';
import { ding, knock, rattle, slap, tap } from './sound.ts';
import { Avatar, brief, byId, Clave, enMano, nameOf, Num } from './ui.tsx';
import { Comparte } from './Vivo.tsx';
import './domino.css';

type Rect = Pick<DOMRect, 'left' | 'top' | 'width' | 'height'>;
/** En qué lado de la mesa cae cada puesto, contando desde el de abajo. El turno va a la derecha. */
const WHERE: Record<number, string[]> = { 2: ['abajo', 'arriba'], 3: ['abajo', 'derecha', 'izquierda'], 4: ['abajo', 'derecha', 'arriba', 'izquierda'] };
const ROW = ['izquierda', 'arriba', 'derecha', 'abajo'];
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
  const [w, h] = size ?? [0, 0], most = Math.round(Math.min(h * 0.17, w * 0.105, enMano(r) ? 54 : 84));
  /** Por dónde dobla la cadena sale de la forma de la mesa. A media mano no cambia por unos píxeles, que las fichas saltarían; al girar el móvil, sí. */
  const cut = useRef<{ key: number; mat: Mat }>({ key: -1, mat: { w: 1, h: 1 } }), ready = w > 40 && h > 40;
  if (ready && (cut.current.key !== v.key || Math.abs(Math.log((w / h / cut.current.mat.w) * cut.current.mat.h)) > 0.35)) cut.current = { key: v.key, mat: { w: w / most, h: h / most } };
  const { mat } = cut.current, cam = ready ? camera(line, w, h, most, mat) : null, spots = cam ? chain(line, mat) : [];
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
            const s = landing(line, picked, side, mat);
            return <button key={side} data-lado={side} className={`dm-hueco ${hot === side ? 'cerca' : ''}`} style={at(s)} aria-label={may.length > 1 ? `Ponerla junto al ${ends(line)![side]}` : 'Ponerla'} onClick={() => choose(side)}><Ficha a={s.a} b={s.b} up={s.up} /></button>;
          })}
        </div>
      )}
    </div>
  );
}

// ───────── Mis fichas ─────────

/** Cuántas caben en una fila y cuántas de ellas en su tamaño: móvil acostado, pantalla ancha y tableta. En un móvil de pie, 9 y 7. */
const FITS: [string, number, number][] = [['(min-width: 620px) and (max-height: 480px)', 14, 8.2], ['(min-width: 900px)', 14, 12], ['(min-width: 620px)', 10, 8.6]];
const fits = () => FITS.findIndex(([q]) => matchMedia(q).matches);
/** Cómo se reparten mis `n` fichas: más juntas cuando no caben en su tamaño, y en dos filas cuando ya no acertaría el dedo. `at` da la columna, contada desde el centro, y la fila. */
function useRack(n: number) {
  const [fit, set] = useState(fits);
  useEffect(() => { const f = () => set(fits()); addEventListener('resize', f); return () => removeEventListener('resize', f); }, []);
  const [, one, wide] = FITS[fit] ?? ['', 9, 7], rows = n > one ? 2 : 1, cols = Math.ceil(n / rows), long = (row: number) => (row < rows - 1 ? cols : n - cols * (rows - 1));
  const k = Math.min(rows > 1 ? 0.8 : 1, wide / Math.max(cols, 1));
  return { rows, cols, long, k, span: Math.max(7, cols * k), at: (i: number): [number, number] => { const row = Math.floor(i / cols); return [(i % cols) - (long(row) - 1) / 2, row]; } };
}

interface Grab { t: number; id: number; x: number; y: number; at: number; moved: boolean; el: HTMLElement }

/** Mi atril. Un toque levanta la ficha y otro la pone; también se arrastra a la mesa, o de un lado a otro para ordenarla. */
function Atril({ r, hand, turn, may, picked, pick, hover, play, well }: {
  r: RoomView; hand: number[]; turn: boolean; may: (t: number) => Side[]; picked: number | null; pick: (t: number | null) => void;
  /** Por dónde va el dedo con la ficha: dice sobre qué lado caería. */
  hover: (x: number, y: number, t: number) => Side | null; play: (t: number, s: Side, from: Rect) => void;
  /** De dónde salen las que se roban. */
  well: () => Rect | null;
}) {
  const v = r.domino!, box = useRef<HTMLDivElement>(null), grab = useRef<Grab | null>(null);
  const [order, setOrder] = useState<{ key: number; list: number[] }>({ key: -1, list: [] });
  const [held, setHeld] = useState<number | null>(null);
  const [no, setNo] = useState<{ t: number; at: number } | null>(null);
  // Como vinieron al repartir, igual que en una mesa: ordenarlas es cosa de cada quien. Tampoco se marca cuáles sirven.
  const list = order.key === v.key ? order.list.filter((t) => hand.includes(t)) : hand;
  const all = [...list, ...hand.filter((t) => !list.includes(t))];
  const deal = r.phase === 'deal', late = deal ? gone(r) : 0, fit = useRack(all.length), drew = v.drew?.tile ?? null;
  const step = () => box.current!.querySelector<HTMLElement>('.dm-regla')!.offsetWidth || 52;
  const rect = (t: number): Rect => box.current!.querySelector(`[data-t="${t}"]`)!.getBoundingClientRect();

  // Si la ficha que se lleva en el dedo se juega sola, porque se acabó el tiempo, el dedo queda libre.
  const lost = held !== null && !hand.includes(held);
  useEffect(() => { if (grab.current && !hand.includes(grab.current.t)) grab.current = null; if (lost) { setHeld(null); hover(-1, -1, -1); } }, [hand.join()]);

  // La que se roba sale del pozo boca abajo y se voltea al llegar a su sitio.
  useLayoutEffect(() => {
    const from = drew === null ? null : well(), el = from && box.current!.querySelector<HTMLElement>(`[data-t="${drew}"]`);
    if (!from || !el) return;
    const to = el.getBoundingClientRect();
    el.style.setProperty('--dx', `${from.left + from.width / 2 - to.left - to.width / 2}px`);
    el.style.setProperty('--dy', `${from.top + from.height / 2 - to.top - to.height / 2}px`);
  }, [drew]);

  /** Desde qué altura la ficha ya va a la mesa y no a otro sitio del atril. */
  const high = (g: Grab) => g.el.offsetHeight * 0.55 + fit.at(g.at)[1] * (g.el.offsetHeight + 8);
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
    const wide = step(), tier = g.el.offsetHeight + 8, [x0, row0] = fit.at(g.at);
    if (dy > -high(g)) {
      const row = Math.max(0, Math.min(fit.rows - 1, row0 + Math.round(dy / tier))), n = fit.long(row);
      const to = row * fit.cols + Math.max(0, Math.min(n - 1, Math.round(x0 + dx / wide + (n - 1) / 2)));
      if (to !== now) {
        const next = all.filter((t) => t !== g.t);
        next.splice(to, 0, g.t);
        flushSync(() => setOrder({ key: v.key, list: next }));
        now = to;
      }
    }
    const [x, row] = fit.at(now);
    g.el.style.setProperty('--mx', `${dx - (x - x0) * wide}px`);
    g.el.style.setProperty('--my', `${dy - (row - row0) * tier}px`);
    hover(e.clientX, e.clientY, g.t);
  };
  const up = (e: Press<HTMLElement>) => {
    const g = grab.current;
    if (!g || g.id !== e.pointerId) return;
    grab.current = null;
    if (!g.moved) return e.type === 'pointerup' ? touch(g.t) : undefined;
    const side = e.type === 'pointerup' && e.clientY - g.y < -high(g) ? hover(e.clientX, e.clientY, g.t) : null;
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
    <div className={`dm-fichas ${turn ? 'toca' : ''} ${held !== null ? 'con-una' : ''} ${fit.rows > 1 ? 'doble' : ''}`} ref={box} style={{ '--k': fit.k.toFixed(3), '--c': fit.span.toFixed(2), '--n': Math.max(1, fit.cols) } as CSSProperties}>
      <i className="dm-regla" aria-hidden />
      {fit.rows > 1 && <i className="dm-grada" aria-hidden />}
      {/* Siempre en el mismo orden en la página: si se moviera la ficha que se arrastra, el navegador soltaría el dedo. Su sitio lo dicen --x y --y. */}
      {[...hand].sort((a, b) => b - a).map((t) => {
        const [a, b] = halves(t), i = all.indexOf(t), [x, row] = fit.at(i), up2 = fit.rows - 1 - row;
        return (
          <button key={t} data-t={t} className={`${picked === t ? 'alzada' : ''} ${held === t ? 'cogida' : ''} ${deal ? 'llega' : ''} ${t === drew ? 'roba' : ''} ${up2 ? 'detras' : ''}`} aria-label={spoken(t)} aria-pressed={picked === t}
            style={{ '--x': x, '--y': up2, '--d': `${1950 + i * 120 - late}ms` } as CSSProperties} onPointerDown={down(t)} onPointerMove={move} onPointerUp={up} onPointerCancel={up} onLostPointerCapture={up} onContextMenu={(e) => e.preventDefault()}
            onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); touch(t); } }}>
            <span key={no?.t === t ? no.at : 0} className={no?.t === t ? 'niega' : ''}><Ficha a={a} b={b} />{(deal || t === drew) && <Dorso />}</span>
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

function Puesto({ r, i, at, fan, face }: { r: RoomView; i: number; at: string; fan: (el: HTMLElement | null) => void; face: ReactNode }) {
  const v = r.domino!, p = byId(r, v.seats[i]), playing = r.phase === 'tile' && v.turn === i, over = r.phase === 'count', n = v.left[i], drew = v.drew?.seat === i ? v.drew.k : 0;
  return (
    <div className={`dm-puesto en-${at} par-${sideOf(v.pairs, i)} ${playing || drew ? 'toca' : ''} ${v.passed === i ? 'pasa' : ''} ${over && v.end!.team === sideOf(v.pairs, i) ? 'gana' : ''}`}>
      <div className="dm-cara"><Avatar r={r} p={p} />{playing && <Aro r={r} />}{p && <Oido r={r} p={p} />}{face}</div>
      <b>{brief(r, p, enMano(r) ? 10 : 14)}</b>
      <div className="dm-mano" ref={fan} aria-label={`${n} fichas`} style={n > 7 ? { '--k': (7 / n).toFixed(3) } as CSSProperties : undefined}>{r.phase !== 'deal' && !over && Array.from({ length: n }, (_, k) => <i key={k} className={drew && k === n - 1 ? 'nueva' : ''} />)}</div>
      {v.passed === i && <em>Paso</em>}
      {drew > 0 && <em key={drew}>{drew > 1 ? `Roba ${drew}` : 'Roba'}</em>}
    </div>
  );
}

/** Lo que no se repartió, boca abajo a un lado: de aquí roba quien no lleva. */
function Pozo({ r, at, pile }: { r: RoomView; at: string; pile: (el: HTMLElement | null) => void }) {
  const { pool } = r.domino!, n = Math.ceil(pool / 3);
  return (
    <div className={`dm-pozo en-${at} ${pool ? '' : 'seco'}`} aria-label={`Quedan ${pool} en el pozo`}>
      <div className="dm-monton" ref={pile} style={r.phase === 'deal' ? { animationDelay: `${2900 - gone(r)}ms` } : undefined}>
        {Array.from({ length: n }, (_, k) => <Dorso key={k} style={{ transform: `rotate(${(k - (n - 1) / 2) * 17}deg)` }} />)}
        <strong key={pool}>{pool}</strong>
      </div>
      <b>Pozo</b>
    </div>
  );
}
/** La que roba otra persona cruza la mesa boca abajo hasta su mano. */
function Robo({ from, to }: { from: () => Rect | null; to: () => Rect | null }) {
  const ref = useRef<HTMLElement>(null);
  useLayoutEffect(() => {
    const el = ref.current!, a = from(), b = to(), c = el.getBoundingClientRect();
    if (!a || !b) return;
    for (const [name, x] of [['--ax', a.left + a.width / 2 - c.left], ['--ay', a.top + a.height / 2 - c.top], ['--bx', b.left + b.width / 2 - c.left], ['--by', b.top + b.height / 2 - c.top]] as const) el.style.setProperty(name, `${x}px`);
    el.dataset.va = '';
  }, []);
  return <i className="dm-robo" ref={ref} aria-hidden><Dorso /></i>;
}

/** Cómo se llama cada lado: en parejas, nosotros y ellos para quien juega y sus nombres para quien mira; sin parejas, cada quien por el suyo. */
const sideName = (r: RoomView, side: number, me: number) => {
  const name = (i: number) => brief(r, byId(r, r.domino!.seats[i]), 9);
  if (!r.domino!.pairs) return side === me ? 'Tú' : name(side);
  return me >= 0 ? (team(me) === side ? 'Nosotros' : 'Ellos') : listed([name(side), name(side + 2)]);
};

/** El marcador, en una placa de latón. Al tocarlo sale la libreta. */
function Placa({ r, me, marks }: { r: RoomView; me: number; marks: number[] }) {
  const v = r.domino!, [open, setOpen] = useState(false), first = me >= 0 ? sideOf(v.pairs, me) : 0, all = marks.map((_, i) => (first + i) % marks.length), wide = { '--l': all.length } as CSSProperties;
  // Quien no juega ve los nombres de cada pareja: largos no caben en el teléfono, y se recortan los dos por igual.
  const tag = (side: number) => { const s = sideName(r, side, me); return me >= 0 || !v.pairs || s.length < (enMano(r) ? 14 : 25) ? s : [side, side + 2].map((i) => { const x = brief(r, byId(r, v.seats[i]), 9); return x.length > 7 ? `${x.slice(0, 5)}…` : x; }).join(' y '); };
  const cell = (side: number) => <span key={side} className={`par-${side}`}><small>{tag(side)}</small><b><Num value={marks[side]} /></b></span>, goal = <i key="a"><small>a</small>{v.goal}</i>;
  return (
    <>
      <button className={`dm-placa ${all.length > 2 ? 'varios' : ''}`} style={wide} onClick={() => { tap(); setOpen(true); }} aria-label="Ver la libreta">{all.length > 2 ? [...all.map(cell), goal] : [cell(all[0]), goal, cell(all[1])]}</button>
      <Hoja open={open} close={() => setOpen(false)} title="Libreta">
        <div className="dm-libreta" style={wide}>
          <header>{all.map((s) => <b key={s} className={`par-${s}`}>{sideName(r, s, me)}</b>)}</header>
          <ol>{(v.sheet.length ? v.sheet : [[]]).map((x, i) => <li key={i}>{all.map((s) => <span key={s}>{x[s] || '–'}</span>)}</li>)}</ol>
          <footer>{all.map((s) => <b key={s}>{marks[s]}</b>)}</footer>
        </div>
      </Hoja>
    </>
  );
}

// ───────── Repartir y contar ─────────

/** Dar agua: las veintiocho boca abajo se revuelven en el centro y luego van a cada puesto; las que sobran, al pozo. */
function Reparto({ r, source, well }: { r: RoomView; source: (seat: number) => { rect: Rect } | null; well: () => Rect | null }) {
  const box = useRef<HTMLDivElement>(null), [late] = useState(() => gone(r)), v = r.domino!, n = v.seats.length, dealt = n * 7;
  useLayoutEffect(() => {
    const b = box.current!.getBoundingClientRect();
    ([...box.current!.children] as HTMLElement[]).forEach((el, i) => {
      const to = i < dealt ? source(i % n)?.rect : well();
      if (!to) return;
      el.style.setProperty('--tx', `${to.left + to.width / 2 - b.left - b.width / 2}px`);
      el.style.setProperty('--ty', `${to.top + to.height / 2 - b.top - b.height / 2}px`);
    });
    if (late < 900) rattle(1600 - late);
    const deals = Array.from({ length: 7 }, (_, k) => setTimeout(() => slap(false, 0.16), 1800 + k * 150 - late));
    return () => deals.forEach(clearTimeout);
  }, []);
  return (
    <div className="dm-reparto" ref={box} aria-label={`Mano ${v.hand}`}>
      {Array.from({ length: 28 }, (_, i) => {
        const go = (k: number) => { const a = (luck(i, k) + i / 28) * Math.PI * 2, d = 0.25 + Math.sqrt(luck(i, k + 9)) * 0.75; return { [`--x${k}`]: `${(Math.cos(a) * d * 36).toFixed(1)}%`, [`--y${k}`]: `${(Math.sin(a) * d * 34).toFixed(1)}%`, [`--r${k}`]: `${Math.round(luck(i, k + 20) * 520 - 260)}deg` }; };
        return <i key={i} style={{ ...go(0), ...go(1), ...go(2), ...go(3), '--a': `${-late}ms`, '--d': `${(i < dealt ? 1750 + Math.floor(i / n) * 150 + (i % n) * Math.round(112 / n) : 2560 + (i - dealt) * 34) - late}ms` } as CSSProperties}><Dorso /></i>;
      })}
    </div>
  );
}

/** Al acabar la mano se destapa todo y se suma. */
function Cuenta({ r, me }: { r: RoomView; me: number }) {
  const v = r.domino!, e = v.end!, mine = me >= 0 ? r.players.find((p) => p.id === r.me) : undefined, top = Math.max(...v.marks), last = top >= v.goal && v.marks.filter((x) => x === top).length === 1;
  const side = (i: number) => sideOf(v.pairs, i), won = (i: number) => Number(side(i) === e.team), prizes = v.won;
  // Primero quien ganó: en parejas, una detrás de otra; si no, según lo que le quedó a cada quien.
  const order = v.pairs ? [0, 2, 1, 3].map((k) => ((e.team ?? team(e.seat)) + k) % 4) : v.seats.map((_, i) => i).sort((a, b) => won(b) - won(a) || e.count[a] - e.count[b]);
  return (
    <section className="dm-cuenta" role="status">
      <div className={`dm-destape ${v.pairs ? '' : 'sueltos'}`}>
        {order.map((i, k) => { const p = byId(r, v.seats[i]); return (
          <div key={i} className={`par-${side(i)} ${won(i) ? 'gana' : ''} ${v.hands![i].length > 7 ? 'muchas' : ''}`} style={{ '--k': k } as CSSProperties}>
            <span><Avatar r={r} p={p} />{p?.done && <i className="sello"><Listo /></i>}</span><b>{brief(r, p, 10)}</b>
            <div>{v.hands![i].length ? v.hands![i].map((t) => { const [a, b] = halves(t); return <Ficha key={t} a={a} b={b} />; }) : <Corona />}</div><strong>{e.count[i]}</strong>
          </div>
        ); })}
      </div>
      {prizes.length > 0 && <p className="dm-extras">{prizes.map((x, k) => <span key={k} className={`par-${side(x.seat)}`}>{PRIZES[x.kind].replace(/[¡!]/g, '')} <b>+{x.points}</b></span>)}</p>}
      <p className={`dm-total ${e.team === null ? '' : `par-${e.team}`}`}>{e.team === null ? <span>{e.kind === 'domino' ? 'Nadie anota' : 'Igualados: nadie anota'}</span> : <><span>{sideName(r, e.team, me)}</span><b>+{e.points}</b></>}</p>
      {/* Con el teléfono acostado la cuenta tapa la barra de abajo: el micrófono pasa aquí. */}
      {r.me && <div className="dm-sigue"><Micro r={r} como="junto" />{mine && <button className={`btn ${mine.done ? 'blanco' : 'mango'}`} disabled={mine.done} onClick={() => { tap(); act({ type: 'seen' }); }}><i className="dm-gasta" style={{ animationDuration: `${r.total}ms`, animationDelay: `${-gone(r)}ms`, animationPlayState: r.paused === null ? 'running' : 'paused' }} />{last ? 'Ver el podio' : 'Otra mano'}</button>}</div>}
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
  const v: DominoView = r.domino!, me = r.me ? v.seats.indexOf(r.me) : -1, seated = me >= 0, bottom = seated ? me : 0, people = v.seats.length;
  const where = (i: number) => WHERE[people][(i - bottom + people) % people];
  const fans = useRef<(HTMLElement | null)[]>([]), pile = useRef<HTMLElement | null>(null), launch = useRef<{ n: number; rect: Rect } | null>(null), root = useRef<HTMLElement>(null);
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

  const drawn = v.drew ? `${v.n}-${v.drew.seat}-${v.drew.k}` : '';
  useEffect(() => { if (drawn) { const t = setTimeout(() => { slap(false, 0.3); if (v.drew!.seat === me) navigator.vibrate?.(12); }, 430); return () => clearTimeout(t); } }, [drawn]);

  const well = () => pile.current?.getBoundingClientRect() ?? null;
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
  const say = turn ? (v.must !== null ? `Abres con el ${spoken(v.must).toLowerCase()}` : picked !== null && may(picked).length > 1 ? '¿Por qué lado?' : 'Te toca')
    : r.phase === 'deal' ? (v.hand > 1 || !v.sheet.length ? `Mano ${v.hand}` : 'Se reparte otra vez') : v.passed === me && seated ? 'No llevas: pasas' : v.drew ? (v.drew.seat === me ? 'No llevas: robas' : `Roba ${nameOf(r, v.seats[v.drew.seat])}`) : r.phase === 'tile' && !mine ? `Juega ${nameOf(r, v.seats[v.turn!])}` : !seated && r.me ? 'Esperas tu puesto' : '';
  // Alrededor de la mesa, de izquierda a derecha. El pozo ocupa un lado que queda libre.
  const round: [string, ReactNode][] = v.seats.map((_, i) => i).filter((i) => !seated || i !== me).map((i) => [where(i), <Puesto key={i} r={r} i={i} at={where(i)} fan={(el) => { fans.current[i] = el; }} face={v.seats[i] ? face(v.seats[i]!) : null} />]);
  if (people < 4) { const at = people === 2 ? 'derecha' : 'arriba'; round.push([at, <Pozo key="pozo" r={r} at={at} pile={(el) => { pile.current = el; }} />]); }
  round.sort((a, b) => ROW.indexOf(a[0]) - ROW.indexOf(b[0]));
  return (
    <main ref={root} className={`dm piel oscura ${seated ? 'dm-mia' : enMano(r) ? 'dm-mira' : 'dm-tv'} dm-de-${people} ${v.marks.length > 2 ? 'dm-varios' : ''} ${turn ? 'dm-toca' : ''} ${turn && s <= 5 ? 'dm-apura' : ''} ${over ? 'dm-fin' : ''}`}>
      <i className="dm-pano-fondo" aria-hidden />
      <header className="dm-alto">{menu}<Placa r={r} me={me} marks={marks} />{r.mira ? <Comparte r={r} /> : r.me ? <ChatButton room write /> : <Clave code={r.code} />}</header>
      <div className="dm-puestos">{round.map(([, x]) => x)}</div>
      <Cadena r={r} line={line} picked={picked} may={picked === null ? [] : may(picked)} hot={hot} choose={(side) => { const el = root.current!.querySelector(`[data-t="${picked}"]`); if (picked !== null && el) play(picked, side, el.getBoundingClientRect()); }} source={source} />
      {r.phase === 'deal' && <Reparto key={v.key} r={r} source={source} well={well} />}
      {v.drew && v.drew.seat !== me && <Robo key={drawn} from={well} to={() => fans.current[v.drew!.seat]?.getBoundingClientRect() ?? null} />}
      {enMano(r) && <p className={`dm-aviso ${say ? '' : 'nada'}`} role="status"><span key={say}>{say}{turn && <b>{s}</b>}</span></p>}
      {seated && (
        <section className="dm-atril">
          <i className="dm-mecha">{turn && <u key={r.endsAt} style={{ animationDuration: `${r.total}ms`, animationDelay: `${-gone(r)}ms` }} />}</i>
          <Atril r={r} hand={over ? [] : hand} turn={turn} may={may} picked={picked} pick={pick} hover={hover} play={play} well={well} />
        </section>
      )}
      {enMano(r) && <footer className={`dm-bajo ${r.mira ? 'vi-abajo' : ''}`}><ReactionBar r={r} caras={false} /></footer>}
      {prize && prize.n === v.n && <p key={v.won.length} className={`dm-premio par-${sideOf(v.pairs, prize.seat)}`} role="status">{PRIZES[prize.kind]}<b>+{prize.points}</b></p>}
      {over && act1 === 0 && <Titulo r={r} />}
      {over && act1 > 0 && <Cuenta r={r} me={me} />}
    </main>
  );
}
