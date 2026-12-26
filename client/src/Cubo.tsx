import { useLayoutEffect, useRef, useState, type CSSProperties, type PointerEvent } from 'react';
import { clack } from './sound.ts';
import { ABC, LETTER } from './tirada.ts';
import { calm } from './transicion.ts';

/* Los dados sin 3D, para los aparatos que no lo tienen. */
const PIPS: Record<number, number[]> = { 1: [5], 2: [1, 9], 3: [1, 5, 9], 4: [1, 3, 7, 9], 5: [1, 3, 5, 7, 9], 6: [1, 3, 4, 6, 7, 9] };
/** Dónde va cada cara del cubo, y cómo se gira para que quede de frente. Las opuestas suman siete. */
const PLACE: Record<number, string> = { 1: '', 2: 'rotateX(90deg)', 3: 'rotateY(90deg)', 4: 'rotateY(-90deg)', 5: 'rotateX(-90deg)', 6: 'rotateY(180deg)' };
const SHOW: Record<number, [number, number]> = { 1: [0, 0], 2: [-90, 0], 3: [0, -90], 4: [0, 90], 5: [90, 0], 6: [0, 180] };
const spin = (v: number, x = 0, y = 0) => `rotateX(${SHOW[v][0] + x}deg) rotateY(${SHOW[v][1] + y}deg)`;

/** De dónde salen los dados, en píxeles: donde los soltó el dedo. Sin tirada propia entran desde abajo. */
let toss: { x: number; y: number } | null = null;

export function Cube({ value: v, fly, i, quiet }: { value: number; fly?: boolean; i: number; quiet?: boolean }) {
  // La letra que salió va en la cara del uno.
  const words = v >= LETTER, value = words ? 1 : v;
  const hop = useRef<HTMLSpanElement>(null);
  const cube = useRef<HTMLSpanElement>(null);
  const shade = useRef<HTMLSpanElement>(null);
  useLayoutEffect(() => {
    if (!fly || calm() || !hop.current?.animate) return;
    const em = parseFloat(getComputedStyle(hop.current!).fontSize);
    const from = toss ?? { x: (i ? 9 : -9) * em, y: 9 * em };
    const side = from.x > 0 ? -1 : 1;
    const ms = 1420 + i * 90;
    // Cae, bota dos veces y se queda quieto con la cara que decidió el servidor.
    const y = (v: string, offset: number, easing?: string, x = '0px') => ({ transform: `translate(${x}, ${v})`, offset, ...(easing ? { easing } : {}) });
    const run = [
      hop.current!.animate([
        y(`${from.y}px`, 0, 'cubic-bezier(.3,.1,.6,1)', `${from.x}px`), y('-3.4em', 0.24, 'cubic-bezier(.5,0,.9,.6)', `${from.x * 0.35}px`), y('0em', 0.46, 'cubic-bezier(.1,.5,.5,1)', `${from.x * 0.1}px`),
        y('-1.7em', 0.6, 'cubic-bezier(.5,0,.9,.6)'), y('0em', 0.74, 'cubic-bezier(.1,.5,.5,1)'), y('-.5em', 0.82, 'cubic-bezier(.5,0,.9,.6)'), y('0em', 0.9), y('0em', 1),
      ], { duration: ms, fill: 'backwards' }),
      cube.current!.animate([
        { transform: spin(value, 1080 - i * 180, side * (900 + i * 180)), easing: 'cubic-bezier(.2,.5,.35,1)' }, { transform: spin(value), offset: 0.9 }, { transform: spin(value) },
      ], { duration: ms, fill: 'backwards' }),
      shade.current!.animate([
        { transform: 'scale(.3)', opacity: 0 }, { transform: 'scale(.55)', opacity: 0.25, offset: 0.24 }, { transform: 'scale(1)', opacity: 1, offset: 0.46 },
        { transform: 'scale(.7)', opacity: 0.45, offset: 0.6 }, { transform: 'scale(1)', opacity: 1, offset: 0.74 }, { transform: 'scale(1)', opacity: 1 },
      ], { duration: ms, fill: 'backwards' }),
    ];
    const hits = quiet ? [] : [0.46, 0.74, 0.9].map((k, n) => setTimeout(() => clack(0.3 / (n + 1)), ms * k));
    return () => { run.forEach((a) => a.cancel()); hits.forEach(clearTimeout); };
  }, [fly]);
  return (
    <span className="die">
      <span className="shade" ref={shade} />
      <span className="hop" ref={hop}><span className="tilt"><span className="cube" ref={cube} style={{ transform: spin(value) }}>
        {[1, 2, 3, 4, 5, 6].map((f) => (
          <span key={f} className={`faz f${f}`} style={{ transform: `${PLACE[f]} translateZ(2em)` }}>
            {words ? <b>{ABC[(v - LETTER + (f - 1) * 5) % ABC.length]}</b> : PIPS[f].map((n) => <i key={n} style={{ gridArea: `${Math.ceil(n / 3)} / ${((n - 1) % 3) + 1}` }} />)}
          </span>
        ))}
      </span></span></span>
    </span>
  );
}

export const FlatDice = ({ values, rolling }: { values: number[]; rolling?: boolean }) => <>{values.map((v, i) => <Cube key={i} i={i} value={v} fly={rolling} />)}</>;

/** Los dados en la mano: se lanzan con el dedo, con un toque o con el botón. */
export function FlatThrow({ values, go: done }: { values: number[]; go: () => void }) {
  const [at, setAt] = useState<{ x: number; y: number } | null>(null);
  const [gone, setGone] = useState(false);
  const start = useRef<{ x: number; y: number; trail: { x: number; y: number; t: number }[] } | null>(null);
  const roll = (from: { x: number; y: number } | null) => {
    if (gone) return;
    setGone(true);
    toss = from;
    done();
  };
  // Un turno nuevo no hereda la tirada de otro.
  useLayoutEffect(() => { toss = null; }, []);
  const move = (e: PointerEvent) => {
    const s = start.current;
    if (!s || gone) return;
    s.trail = [...s.trail.filter((p) => e.timeStamp - p.t < 90), { x: e.clientX, y: e.clientY, t: e.timeStamp }];
    setAt({ x: e.clientX - s.x, y: e.clientY - s.y });
  };
  const drop = (e: PointerEvent) => {
    const s = start.current;
    start.current = null;
    if (!s || gone) return;
    const p = s.trail[0];
    const dt = Math.max(16, e.timeStamp - p.t);
    // Siguen un poco en la dirección en que iban.
    const go = (a: number, b: number, d: number) => Math.max(-260, Math.min(260, d + ((a - b) / dt) * 110));
    const end = { x: go(e.clientX, p.x, e.clientX - s.x), y: go(e.clientY, p.y, e.clientY - s.y) };
    const tapped = Math.hypot(e.clientX - s.x, e.clientY - s.y) < 12;
    setAt(tapped ? null : end);
    roll(tapped ? null : end);
  };
  const d = at ?? { x: 0, y: 0 };
  return (
    <>
      <div className={`hand ${start.current ? 'held' : ''} ${gone ? 'gone' : ''}`} style={{ '--dx': `${d.x}px`, '--dy': `${d.y}px`, '--rx': `${-d.y * 1.3}deg`, '--ry': `${d.x * 1.3}deg` } as CSSProperties}
        onPointerDown={(e) => { if (gone) return; try { e.currentTarget.setPointerCapture(e.pointerId); } catch { /* sin captura */ } start.current = { x: e.clientX, y: e.clientY, trail: [{ x: e.clientX, y: e.clientY, t: e.timeStamp }] }; setAt({ x: 0, y: 0 }); }}
        onPointerMove={move} onPointerUp={drop} onPointerCancel={() => { start.current = null; setAt(null); }}>
        <div className="dice"><FlatDice values={values} /></div>
      </div>
      <button className="btn grande tirar" disabled={gone} onClick={() => roll(null)}>¡Tirar!</button>
    </>
  );
}
