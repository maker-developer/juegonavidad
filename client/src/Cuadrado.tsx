import { useEffect, useLayoutEffect, useRef, useState, type CSSProperties, type PointerEvent as Press, type ReactNode } from 'react';
import { crew, mates, rank, RANKS, red, sideOf, SIDES, SIGNS, square } from '../../shared/cuadrado.ts';
import { listed } from '../../shared/texto.ts';
import type { RoomView } from '../../shared/types.ts';
import { ChatButton } from './Chat.tsx';
import { ReactionBar, useFaces } from './fx.tsx';
import { Gesto } from './Gestos.tsx';
import { Hoja } from './Hoja.tsx';
import { Listo } from './Iconos.tsx';
import { CuatroCartas, Tijeras } from './IconosJuego.tsx';
import { Micro, Oido } from './Microfono.tsx';
import { Carta, Dorso } from './Naipe.tsx';
import { act, serverNow, socket } from './net.ts';
import { Lados } from './Lados.tsx';
import { bop, flick, four as chord, tap } from './sound.ts';
import { calm } from './transicion.ts';
import { Avatar, brief, byId, Clave, enMano, names } from './ui.tsx';
import { Comparte } from './Vivo.tsx';
import './cuadrado.css';

type Rect = Pick<DOMRect, 'left' | 'top' | 'width' | 'height'>;
/** Un cambio mío que el servidor todavía no ha contestado: el que hace `k`, qué cojo, qué dejo, y de dónde a dónde. */
interface Op { k: number; key: number; take: number; give: number; at: number; i: number }
/** Un gesto que se está viendo. */
interface Seen { id: string; sign: number; key: string }
/** Una carta que otra persona se lleva de la mesa. */
interface Ghost { n: number; c: number; from: Rect; to: Rect }

const gone = (r: RoomView) => Math.max(0, r.total - (r.paused ?? r.endsAt - serverNow()));
const LOOK = 2400;

/** Quiénes forman un lado: la pareja, el trío que queda con gente impar, o una sola persona. */
const crewOf = (r: RoomView, side: number) => { const { pairs, seats } = r.cuadrado!; return crew(pairs, side, seats.length).map((i) => seats[i]).filter((id): id is string => !!id); };
function sideName(r: RoomView, side: number, me: number) {
  const v = r.cuadrado!, mine = me >= 0 && sideOf(v.pairs, me, v.seats.length) === side;
  if (v.pairs && me >= 0 && v.marks.length === 2) return mine ? 'Nosotros' : 'Ellos';
  return mine && !v.pairs ? 'Tú' : listed(crewOf(r, side).map((id) => brief(r, byId(r, id), 8)));
}
function useSeconds(r: RoomView, on: boolean) {
  const left = () => Math.ceil(Math.max(0, r.paused ?? r.endsAt - serverNow()) / 1000), [s, set] = useState(left);
  useEffect(() => { if (!on) return; set(left()); const t = setInterval(() => set(left()), 200); return () => clearInterval(t); }, [r.endsAt, r.paused, on]);
  return s;
}
function useSigns(me: string | null) {
  const [list, set] = useState<Seen[]>([]);
  useEffect(() => {
    const hear = (x: Seen) => {
      set((l) => [...l.filter((o) => o.id !== x.id), x]);
      setTimeout(() => set((l) => l.filter((o) => o.key !== x.key)), LOOK);
      if (x.id !== me) bop(x.sign);
    };
    socket.on('gesto', hear);
    return () => { socket.off('gesto', hear); };
  }, [me]);
  return (id: string | null) => list.find((x) => x.id === id);
}

// ───────── El marcador ─────────

function Placa({ r, me, marks }: { r: RoomView; me: number; marks: number[] }) {
  const v = r.cuadrado!, [open, setOpen] = useState(false), first = me >= 0 ? sideOf(v.pairs, me, v.seats.length) : 0, all = marks.map((_, i) => (first + i) % marks.length), two = all.length === 2;
  return (
    <>
      <button className={`cu-placa ${two ? '' : 'cu-muchos'}`} style={{ '--l': all.length } as CSSProperties} onClick={() => { tap(); setOpen(true); }} aria-label={`Marcador: ${all.map((s) => `${sideName(r, s, me)}, ${marks[s]}`).join('; ')}. Se juega a ${v.goal}`}>
        {all.map((s) => <span key={s} className={`par-${s}`}>{two && (me >= 0 || !v.pairs) && <small>{sideName(r, s, me)}</small>}<Lados n={marks[s]} goal={two ? v.goal : SIDES} /></span>)}
      </button>
      <Hoja open={open} close={() => setOpen(false)} title={`A ${v.goal} puntos`}>
        <ol className="cu-tanteo">
          {[...all].sort((a, b) => marks[b] - marks[a]).map((s) => <li key={s} className={`par-${s}`}><span>{crewOf(r, s).map((id) => <Avatar key={id} r={r} p={byId(r, id)} />)}</span><b>{names(r, crewOf(r, s))}</b><Lados n={marks[s]} goal={v.goal} /></li>)}
        </ol>
      </Hoja>
    </>
  );
}

// ───────── La gente ─────────

function Silla({ r, i, seen, face, hold, big, max = 9 }: { r: RoomView; i: number; seen?: Seen; face: ReactNode; hold: (el: HTMLElement | null) => void; big?: boolean; /** Las letras del nombre que caben. */ max?: number }) {
  const v = r.cuadrado!, p = byId(r, v.seats[i]), e = r.phase === 'show' ? v.end : null, side = sideOf(v.pairs, i, v.seats.length);
  return (
    <div className={`cu-silla par-${side} ${big ? 'cu-mate' : ''} ${e && e.by === i ? 'cu-grita' : ''} ${e && e.of === i && e.kind !== 'falso' && e.kind !== 'fallo' ? 'cu-tenia' : ''}`}>
      <div className="cu-cara" ref={hold}>
        <Avatar r={r} p={p} />
        {p && <Oido r={r} p={p} />}
        {seen && r.phase === 'swap' && <i key={seen.key} className="cu-gesto"><Gesto n={seen.sign} big /></i>}
        {r.phase === 'sign' && p?.done && <i className="cu-lista"><Listo /></i>}
        {face}
      </div>
      <b>{brief(r, p, enMano(r) ? max : 11)}</b>
      {e && v.hands && <span className={`cu-mini ${square(v.hands[i]) ? 'cu-cuatro' : ''}`} aria-label={`Tenía ${v.hands[i].map((c) => RANKS[rank(c)]).join(', ')}`}>{v.hands[i].map((c) => <i key={c} className={red(c) ? 'cu-roja' : ''}>{RANKS[rank(c)]}</i>)}</span>}
    </div>
  );
}

// ───────── La mesa ─────────

/** El rato que le queda a la mesa: el filo de oro se va gastando. */
const Filo = ({ r }: { r: RoomView }) => (
  <svg className="cu-filo" viewBox="0 0 234 314" aria-hidden focusable="false">
    <path d="M117 4H206a24 24 0 0 1 24 24V286a24 24 0 0 1-24 24H28A24 24 0 0 1 4 286V28A24 24 0 0 1 28 4z" />
    {r.phase === 'swap' && <path key={r.endsAt} pathLength={100} style={{ animationDuration: `${r.total}ms`, animationDelay: `${-gone(r)}ms`, animationPlayState: r.paused === null ? undefined : 'paused' }} d="M117 4H206a24 24 0 0 1 24 24V286a24 24 0 0 1-24 24H28A24 24 0 0 1 4 286V28A24 24 0 0 1 28 4z" />}
  </svg>
);
const center = (b: Rect): [number, number] => [b.left + b.width / 2, b.top + b.height / 2];
/** Trae una carta a su sitio desde donde estaba, con un poco de vuelo. */
function fly(el: Element | null | undefined, from: Rect | null | undefined, ms = 330) {
  if (!(el instanceof HTMLElement) || !from || !el.animate) return;
  const to = el.getBoundingClientRect(), [ax, ay] = center(from), [bx, by] = center(to), dx = ax - bx, dy = ay - by, s = from.width / (to.width || 1);
  el.style.zIndex = '30';
  const run = el.animate([
    { transform: `translate3d(${dx}px, ${dy}px, 0) scale(${s})` },
    { transform: `translate3d(${dx * 0.42}px, ${dy * 0.42 - 16}px, 0) scale(${((s + 1) / 2) * 1.12}) rotate(${dx > 0 ? 7 : -7}deg)`, offset: 0.45 },
    { transform: 'none' },
  ], { duration: ms, easing: 'cubic-bezier(.32, .72, .3, 1)' });
  run.onfinish = run.oncancel = () => { el.style.zIndex = ''; };
}

/** Los cuatro huecos de la mesa. Las cartas nuevas salen del mazo y se voltean; las que nadie quiso se van. */
function Mesa({ r, table, aim, press, slots, ghosts }: { r: RoomView; table: number[]; aim: number | null; press?: (e: Press<HTMLElement>, at: number) => void; slots: (el: HTMLElement | null, at: number) => void; ghosts: Ghost[] }) {
  const v = r.cuadrado!, was = useRef<{ id: string; table: number[] }>({ id: '', table: [] }), id = `${v.key}-${v.lap}`;
  const [out, setOut] = useState<{ id: string; table: number[] } | null>(null);
  useLayoutEffect(() => {
    const old = was.current;
    was.current = { id, table };
    if (old.id === id || !old.table.length || old.id.split('-')[0] !== String(v.key) || calm()) return;
    setOut(old);
    const t = setTimeout(() => setOut(null), 460);
    return () => clearTimeout(t);
  });
  // Cada carta suena al caer.
  useEffect(() => { if (!table.length || gone(r) > 900) return; const all = [0, 1, 2, 3].map((k) => setTimeout(() => flick(0.2), 190 + k * 75)); return () => all.forEach(clearTimeout); }, [id]);
  return (
    <div className="cu-centro">
      <i className="cu-mazo" aria-hidden><Dorso /><Dorso /><Dorso /></i>
      <div className="cu-cuadro">
        <Filo r={r} />
        {[0, 1, 2, 3].map((at) => {
          const c = table[at], x = at % 2, y = at >> 1;
          return (
            <span key={at} className="cu-hoyo">
              {c !== undefined && (
                <button key={id} ref={(el) => slots(el, at)} data-at={at} className={aim === at ? 'cu-mira' : ''} disabled={!press} onPointerDown={press && ((e) => press(e, at))} onClick={press && ((e) => { if (!e.detail) press(e as unknown as Press<HTMLElement>, at); })}>
                  <span className="cu-nueva" style={{ '--fx': -1.5 - x, '--fy': 0.75 - y * 1.5, '--d': `${120 + at * 75}ms` } as CSSProperties}><Carta c={c} /><Dorso /></span>
                </button>
              )}
              {out && out.table[at] !== undefined && <span key={out.id} className="cu-fuera" style={{ '--fx': 1.5 + (1 - x), '--fy': 0.75 - y * 1.5, '--d': `${at * 30}ms` } as CSSProperties} aria-hidden><Carta c={out.table[at]} /></span>}
            </span>
          );
        })}
      </div>
      <i className={`cu-monte n${Math.min(3, v.lap - 1)}`} aria-hidden><Dorso /><Dorso /><Dorso /></i>
      {ghosts.map((g) => { const [ax, ay] = center(g.from), [bx, by] = center(g.to); return <span key={g.n} className="cu-lleva" aria-hidden style={{ left: g.from.left, top: g.from.top, '--c': `${g.from.width}px`, '--mx': `${bx - ax}px`, '--my': `${by - ay}px`, '--ms': (g.to.width * 0.42) / g.from.width } as CSSProperties}><Carta c={g.c} /></span>; })}
    </div>
  );
}

// ───────── La seña ─────────

function Acuerdo({ r, me }: { r: RoomView; me: number }) {
  const v = r.cuadrado!, us = mates(true, me, v.seats.length), who = us.map((i) => brief(r, byId(r, v.seats[i]), us.length > 1 ? 8 : 10)).join(' o '), ready = !v.key || !!byId(r, r.me)?.done, s = useSeconds(r, true), first = v.round < 2;
  return (
    <section className="cu-acuerdo">
      <h2>{first ? 'Escojan su seña' : 'Su seña'}</h2>
      <p>{first ? <>Hazla cuando juntes cuatro iguales: <span>{who} gritará.</span></> : v.sign !== null && `Sigue siendo ${SIGNS[v.sign].name.toLowerCase()}, si no la cambian.`}</p>
      <div role="radiogroup" aria-label="Seña secreta">
        {SIGNS.map((x, i) => <button key={x.k} role="radio" aria-checked={v.sign === i} disabled={ready} onClick={() => { if (v.sign === i) return; tap(); act({ type: 'sign', value: i }); }}><span><Gesto n={i} big />{v.sign === i && <i><Listo /></i>}</span><b>{x.name}</b></button>)}
      </div>
      <button className={`btn grande ${ready ? 'blanco' : 'mango'}`} disabled={ready} onClick={() => { tap(); act({ type: 'seen' }); }}>{ready ? 'Esperando…' : 'Listo'}<b className="cu-seg">{s}</b></button>
    </section>
  );
}

// ───────── Cómo acabó ─────────

const TITLE = { cuadrado: '¡Cuadrado!', corte: '¡Corto!', falso: '¡No era!', fallo: '¡Falló!', nadie: 'Nadie las juntó' } as const;
/** Lo que pasó, en una frase, y quién se lleva el punto. */
function verdict(r: RoomView, me: number): [string, string] {
  const v = r.cuadrado!, e = v.end!, who = (i: number) => (i === me ? 'tú' : brief(r, byId(r, v.seats[i]), 12)), by = who(e.by), of = who(e.of), my = me >= 0 ? sideOf(v.pairs, me, v.seats.length) : -1, three = v.pairs && e.by >= 0 && mates(true, e.by, v.seats.length).length > 1;
  const up = (s: string) => s[0].toUpperCase() + s.slice(1), plus = e.gain.length > 1 ? (v.pairs ? (e.gain.includes(my) ? 'para ustedes y las demás parejas' : 'para cada pareja rival') : 'para cada rival') : e.gain[0] === my ? (v.pairs ? 'para ustedes' : 'para ti') : e.gain.length ? `para ${names(r, crewOf(r, e.gain[0]))}` : '';
  const text = {
    cuadrado: v.pairs ? `${up(of)} las ${e.of === me ? 'juntaste' : 'juntó'} y ${by} lo ${e.by === me ? 'viste' : 'vio'}` : `${up(by)} ${e.by === me ? 'juntaste' : 'juntó'} las cuatro`,
    corte: `${up(by)} le ${e.by === me ? 'viste' : 'vio'} la seña a ${e.of === me ? 'ti' : of}`,
    falso: v.pairs ? `${up(by)} ${e.by === me ? 'gritaste' : 'gritó'}, pero ${three ? 'no las tenía nadie' : `${of} no las ${e.of === me ? 'tenías' : 'tenía'}`}` : `${up(by)} ${e.by === me ? 'gritaste' : 'gritó'} sin tenerlas`,
    fallo: `${up(by)} ${e.by === me ? 'cortaste' : 'cortó'} y no había nada`,
    nadie: 'Se reparte otra vez',
  }[e.kind];
  return [text.replace(/ a ti$/, ' a ti').replace(/^Tú le viste la seña/, 'Le viste la seña').replace(/^(.*) le vio la seña a ti$/, '$1 te vio la seña').replace(/^Tú /, '').replace(/^./, (x) => x.toUpperCase()), plus];
}
/** Cuántas del mismo número hay en una mano. */
const alike = (hand: number[]) => Math.max(...hand.map((c) => hand.filter((x) => rank(x) === rank(c)).length));
/** La mano que se enseña: la que tenía las cuatro y, si nadie las tenía, la que estaba más cerca. */
function shown(r: RoomView) {
  const v = r.cuadrado!, e = v.end!, n = v.seats.length;
  if (e.of < 0) return null;
  const all = e.kind === 'falso' && v.pairs ? mates(true, e.by, n) : e.kind === 'fallo' ? crew(v.pairs, sideOf(v.pairs, e.of, n), n) : [e.of];
  return all.map((i) => v.hands![i]).reduce((a, b) => (alike(b) > alike(a) ? b : a));
}
function Final({ r, me, act1 }: { r: RoomView; me: number; act1: number }) {
  const v = r.cuadrado!, e = v.end!, hand = shown(r), [text, plus] = verdict(r, me), good = e.kind === 'cuadrado' || e.kind === 'corte';
  // La seña descubierta se enseña: esa pareja tendrá que buscarse otra.
  const sign = e.sign !== null ? <span className="cu-delata"><Gesto n={e.sign} big /></span> : null;
  return (
    <section className={`cu-final cu-${e.kind} ${act1 ? 'cu-ve' : ''}`} role="status">
      <h2>{e.by >= 0 && <span className={`par-${sideOf(v.pairs, e.by, v.seats.length)}`}><Avatar r={r} p={byId(r, v.seats[e.by])} /></span>}{TITLE[e.kind]}</h2>
      {hand && <div className={`cu-fila ${good ? 'cu-oro' : 'cu-gris'}`}>{hand.map((c, i) => <span key={c} style={{ '--d': `${i * 110}ms` } as CSSProperties}><Carta c={c} /><Dorso /></span>)}{sign}</div>}
      <p>{text}{plus && <b className={`par-${e.gain[0]}`}>+1 {plus}</b>}</p>
    </section>
  );
}

// ───────── La pantalla ─────────

export function Cuadrado({ r, menu }: { r: RoomView; menu: ReactNode }) {
  const v = r.cuadrado!, me = r.me ? v.seats.indexOf(r.me) : -1, seated = me >= 0, live = r.phase === 'swap' && r.paused === null, over = r.phase === 'show' && !!v.end, my = seated ? sideOf(v.pairs, me, v.seats.length) : -1, us = seated ? mates(v.pairs, me, v.seats.length) : [];
  const [ops, setOps] = useState<Op[]>([]);
  const [picked, pick] = useState<number | null>(null);
  const [aim, setAim] = useState<number | null>(null);
  const [cutting, setCutting] = useState(false);
  const [note, setNote] = useState<{ text: string; bad: number | null; n: number } | null>(null);
  const [ghosts, setGhosts] = useState<Ghost[]>([]);
  const [sent, setSent] = useState<{ i: number; at: number } | null>(null);
  const cards = useRef<(HTMLElement | null)[]>([]), slots = useRef<(HTMLElement | null)[]>([]), faces = useRef<(HTMLElement | null)[]>([]);
  const face = useFaces(true), seen = useSigns(r.me), rivals = v.marks.map((_, s) => s).filter((s) => s !== my);

  // Lo mío se ve al instante. Cuando el servidor contesta, su mesa ya lo trae, o la carta vuelve a mi mano.
  const mine = v.mine ?? [], table = [...(v.table ?? [])], hand = [...mine];
  const wait = ops.filter((o) => o.key === v.key && o.k > v.tries);
  for (const o of wait) if (table[o.at] === o.take && hand[o.i] === o.give) { table[o.at] = o.give; hand[o.i] = o.take; }
  const got = seated && square(hand) && live;
  const say = (text: string, bad: number | null = null) => setNote({ text, bad, n: Date.now() });
  useEffect(() => {
    const lost = ops.find((o) => o.key === v.key && o.k <= v.tries && !mine.includes(o.take) && !ops.some((x) => x.k > o.k && x.give === o.take));
    if (lost && live) { say('Se la llevaron', lost.i); navigator.vibrate?.([20, 40, 20]); }
    if (wait.length !== ops.length) setOps(wait);
  }, [v.tries, v.key]);
  useEffect(() => { if (!wait.length) return; const t = setTimeout(() => setOps([]), 4000); return () => clearTimeout(t); }, [ops]);
  useEffect(() => { if (!note) return; const t = setTimeout(() => setNote(null), 1700); return () => clearTimeout(t); }, [note]);
  useEffect(() => { pick(null); setAim(null); setCutting(false); setNote(null); setSent(null); setGhosts([]); }, [v.key, r.phase]);
  useEffect(() => { setAim(null); }, [v.lap]);
  useEffect(() => { if (cutting) { const t = setTimeout(() => setCutting(false), 6000); return () => clearTimeout(t); } }, [cutting]);
  useEffect(() => { if (sent) { const t = setTimeout(() => setSent(null), 1000); return () => clearTimeout(t); } }, [sent]);
  useEffect(() => { if (got) { chord(); navigator.vibrate?.([30, 40, 30, 40, 80]); pick(null); } }, [got]);

  // Las cartas vuelan de donde estaban a donde están ahora.
  const shown = useRef<{ key: number; lap: number; table: number[]; hand: number[]; n: number } | null>(null);
  useLayoutEffect(() => {
    const was = shown.current;
    shown.current = { key: v.key, lap: v.lap, table, hand, n: v.n };
    if (!was || was.key !== v.key || r.phase !== 'swap' || calm()) return;
    const box = (el: HTMLElement | null | undefined) => el?.getBoundingClientRect();
    hand.forEach((c, i) => { const at = c === was.hand[i] ? -1 : was.table.indexOf(c); if (at >= 0) { fly(cards.current[i], box(slots.current[at])); flick(0.4); } });
    if (was.lap !== v.lap) return;
    table.forEach((c, at) => {
      if (c === was.table[at]) return;
      const i = was.hand.indexOf(c);
      if (i >= 0) return fly(slots.current[at], box(cards.current[i]));
      const from = v.last?.at === at ? box(faces.current[v.last.seat]) : undefined, slot = box(slots.current[at]);
      if (!from || !slot) return;
      flick(0.22);
      fly(slots.current[at], from, 380);
      if (hand.includes(was.table[at])) return;
      const g: Ghost = { n: v.last!.n, c: was.table[at], from: slot, to: from };
      setGhosts((l) => [...l.filter((x) => x.n !== g.n), g]);
      setTimeout(() => setGhosts((l) => l.filter((x) => x.n !== g.n)), 420);
    });
  });

  const change = (i: number, at: number) => {
    if (!live || table[at] === undefined || hand[i] === undefined) return;
    if (got) return say('Ya las tienes', i);
    const op: Op = { k: v.tries + wait.length + 1, key: v.key, take: table[at], give: hand[i], at, i };
    setOps([...wait, op]);
    act({ type: 'swap', take: op.take, give: op.give });
    navigator.vibrate?.(10);
    pick(null); setAim(null); setNote(null);
  };
  /** Un toque escoge; arrastrar la carta hasta otra las cambia. */
  const press = (e: Press<HTMLElement>, from: 'mano' | 'mesa', k: number) => {
    if (!live || e.button > 0) return;
    if (from === 'mesa' && picked !== null) return change(picked, k);
    if (from === 'mano' && aim !== null) return change(k, aim);
    const choose = () => { tap(0.08); if (from === 'mano') { pick(picked === k ? null : k); setAim(null); } else { setAim(aim === k ? null : k); pick(null); } };
    // Con el teclado no hay nada que arrastrar.
    if (e.type !== 'pointerdown') return choose();
    const el = e.currentTarget, x = e.clientX, y = e.clientY, id = e.pointerId;
    let moved = false;
    const over = (ev: PointerEvent) => {
      const list = from === 'mano' ? slots.current : cards.current;
      let best = -1, near = 1e9;
      list.forEach((o, i) => { if (!o) return; const b = o.getBoundingClientRect(), d = Math.hypot(b.left + b.width / 2 - ev.clientX, b.top + b.height / 2 - ev.clientY); if (d < b.height * 0.72 && d < near) [best, near] = [i, d]; });
      return best;
    };
    const mark = (i: number) => { for (const o of [...slots.current, ...cards.current]) o?.classList.toggle('cu-cerca', o === (from === 'mano' ? slots.current : cards.current)[i]); };
    const move = (ev: PointerEvent) => {
      if (ev.pointerId !== id) return;
      if (!moved && Math.hypot(ev.clientX - x, ev.clientY - y) < 9) return;
      if (!moved) { moved = true; el.classList.add('cu-cogida'); tap(0.06); }
      el.style.transform = `translate3d(${ev.clientX - x}px, ${ev.clientY - y}px, 0)`;
      mark(over(ev));
    };
    const end = (ev: PointerEvent) => {
      if (ev.pointerId !== id) return;
      removeEventListener('pointermove', move); removeEventListener('pointerup', end); removeEventListener('pointercancel', end);
      const hit = moved && ev.type === 'pointerup' ? over(ev) : -1, at = moved ? el.getBoundingClientRect() : null;
      mark(-1);
      el.classList.remove('cu-cogida');
      el.style.transform = '';
      if (!moved) { if (ev.type === 'pointerup') choose(); return; }
      if (hit >= 0) latest.current(from === 'mano' ? k : hit, from === 'mano' ? hit : k); else fly(el, at, 260);
    };
    addEventListener('pointermove', move); addEventListener('pointerup', end); addEventListener('pointercancel', end);
  };
  // Al soltar la carta la mesa puede ser otra: se cambia con la de ese momento.
  const latest = useRef(change);
  latest.current = change;

  const gesture = (i: number) => {
    if (!live || (sent && Date.now() - sent.at < 1000)) return;
    // Hacer la seña de verdad sin tenerlas solo confunde a la propia pareja.
    if (i === v.sign && !got) return say('Esa es su seña: guárdala');
    tap(); setSent({ i, at: Date.now() });
    act({ type: 'gesture', value: i });
  };
  const shout = () => {
    if (!live) return;
    if (v.pairs && got) return say(us.length > 1 ? 'Lo gritan los tuyos. Haz la seña' : `Lo grita ${brief(r, byId(r, v.seats[us[0]]), 10)}. Haz la seña`);
    tap(); navigator.vibrate?.(40);
    act({ type: 'square', key: v.key });
  };
  const cut = (side: number) => { if (!live) return; tap(); navigator.vibrate?.(40); setCutting(false); act({ type: 'cut', side, key: v.key }); };

  // Primero el grito; luego se destapa la mano, y al final sube el punto.
  const [act1, setAct] = useState(0);
  useEffect(() => {
    if (!over) return setAct(0);
    const late = gone(r), at = [900, 2300].map((ms, i) => setTimeout(() => setAct(i + 1), Math.max(0, ms - late)));
    return () => at.forEach(clearTimeout);
  }, [over, v.key]);
  const marks = over && act1 < 2 ? v.end!.marks : v.marks;
  const aviso = !live ? '' : note ? note.text : got ? (v.pairs ? '¡Las tienes! Haz su seña' : '¡Las tienes! ¡Grítalo!') : cutting ? '¿A quién le viste la seña?' : picked !== null ? 'Toca la que quieres' : aim !== null ? '¿Cuál dejas?' : !seated ? (r.me ? 'Entras en la próxima ronda' : '') : v.round < 2 && v.lap < 3 && !v.tries ? 'Cambia una tuya por una de la mesa' : '';

  const silla = (i: number, extra: { big?: boolean; max?: number } = {}) => <Silla key={v.seats[i] ?? i} r={r} i={i} seen={seen(v.seats[i])} face={v.seats[i] ? face(v.seats[i]!) : null} hold={(el) => { faces.current[i] = el; }} {...extra} />;
  const seats = v.seats.map((_, i) => i), target = (s: number) => live && cutting && s !== my;
  const pareja = (s: number) => {
    const all = crew(v.pairs, s, v.seats.length), look = `cu-pareja par-${s} ${all.length > 2 ? 'cu-trio' : ''}`;
    return target(s) ? <button key={s} className={`${look} cu-blanco`} onClick={() => cut(s)} aria-label={`Cortar a ${names(r, crewOf(r, s))}`}>{all.map((i) => silla(i, { max: 6 }))}<i className="cu-corta"><Tijeras /></i></button>
      : <div key={s} className={look}>{all.map((i) => silla(i, { max: 6 }))}{!enMano(r) && <Lados n={marks[s]} goal={v.goal} />}</div>;
  };
  // Mi pareja, enfrente; en un trío, las otras dos personas. Con cuatro, los rivales a los lados; con más, cada pareja junta.
  let people: ReactNode;
  if (!enMano(r)) { const all = v.marks.map((_, s) => s); people = [0, 1].map((k) => <div key={k} className="cu-ala">{all.filter((s) => s % 2 === k).map(pareja)}</div>); }
  else if (!v.pairs) people = seats.filter((i) => i !== me).map((i) => silla(i));
  else if (seated && v.seats.length === 4) people = [silla(rivals[0] * 2), silla(us[0], { big: true }), silla(rivals[0] * 2 + 1)];
  else { const list = rivals.map(pareja); if (seated) list.splice(1, 0, us.length > 1 ? <div key="us" className="cu-mios">{us.map((i) => silla(i, { big: true, max: 6 }))}</div> : silla(us[0], { big: true })); people = list; }

  return (
    <main className={`cu piel oscura ${seated ? 'cu-mia' : enMano(r) ? 'cu-mira-solo' : 'cu-tv'} cu-de-${v.seats.length} ${v.pairs ? 'cu-pares' : 'cu-solos'} ${v.pairs && v.seats.length % 2 ? 'cu-impar' : ''} ${enMano(r) && v.marks.length > (seated ? 3 : 2) && v.pairs ? 'cu-dosfilas' : ''} cu-en-${r.phase} ${got ? 'cu-lo-tiene' : ''}`}>
      <i className="cu-pano" aria-hidden />
      <header className="cu-alto">{menu}{enMano(r) ? <Placa r={r} me={me} marks={marks} /> : <h1>{r.phase === 'sign' ? 'Se acuerdan las señas' : `Ronda ${v.round}`}</h1>}{r.mira ? <Comparte r={r} /> : r.me ? <ChatButton room write /> : <Clave code={r.code} />}</header>
      <div className="cu-gente">{people}</div>
      {over ? <Final key={`fin${v.key}`} r={r} me={me} act1={act1} />
        : r.phase === 'sign' ? (seated && v.pairs ? <Acuerdo r={r} me={me} /> : <section className="cu-senas" aria-hidden>{SIGNS.map((x, i) => <span key={x.k} style={{ '--d': `${i * 0.18}s` } as CSSProperties}><Gesto n={i} big /></span>)}</section>)
          : <Mesa r={r} table={table} aim={aim} press={seated ? (e, at) => press(e, 'mesa', at) : undefined} slots={(el, at) => { slots.current[at] = el; }} ghosts={ghosts} />}
      {enMano(r) && <p className={`cu-aviso ${aviso ? '' : 'cu-nada'} ${got && !note ? 'cu-vivo' : ''} ${note?.bad !== undefined && note ? 'cu-mal' : ''}`} role="status"><span key={aviso + (note?.n ?? '')}>{aviso}</span></p>}
      {seated && r.phase !== 'sign' && (
        <div className={`cu-mano ${got ? 'cu-cuatro' : ''}`} key={`mano${v.key}`}>
          {hand.map((c, i) => (
            <button key={i} ref={(el) => { cards.current[i] = el; }} disabled={!live} aria-pressed={picked === i} className={`${picked === i ? 'cu-alzada' : ''} ${note?.bad === i ? 'cu-niega' : ''}`} style={{ '--i': i } as CSSProperties} onPointerDown={(e) => press(e, 'mano', i)} onClick={(e) => { if (!e.detail) press(e as unknown as Press<HTMLElement>, 'mano', i); }}>
              <span><Carta c={c} /><Dorso /></span>
            </button>
          ))}
        </div>
      )}
      {enMano(r) && (over && seated ? <footer className="cu-bajo cu-sigue"><button className="btn mango" disabled={act1 < 2 || !!byId(r, r.me)?.done} onClick={() => { tap(); act({ type: 'seen' }); }}>{byId(r, r.me)?.done ? 'Esperando…' : 'Seguir'}</button><ReactionBar r={r} caras={false} /></footer>
        : seated && r.phase === 'swap' ? (
          <footer className="cu-bajo">
            {v.pairs && <div className="cu-gestos" role="group" aria-label="Gestos">{SIGNS.map((x, i) => <button key={x.k} className={`${v.sign === i ? 'cu-secreta' : ''} ${sent?.i === i ? 'cu-va' : ''}`} aria-label={v.sign === i ? `${x.name}, su seña` : x.name} onClick={() => gesture(i)}><span key={sent?.i === i ? sent.at : 0}><Gesto n={i} /></span></button>)}</div>}
            <div className="cu-gritos">
              {v.pairs && <button className={`cu-grito cu-corto ${cutting ? 'cu-abierto' : ''}`} onClick={() => { if (rivals.length === 1) cut(rivals[0]); else { tap(); setCutting(!cutting); } }}><Tijeras /><span>¡Corto!</span></button>}
              <Micro r={r} />
              <button className="cu-grito cu-todo" onClick={shout}><CuatroCartas /><span>¡Cuadrado!</span></button>
            </div>
          </footer>
        ) : <footer className={`cu-bajo ${r.mira ? 'vi-abajo' : ''}`}><ReactionBar r={r} caras={false} /></footer>)}
    </main>
  );
}
