import { useEffect, useRef, useState, type ReactNode } from 'react';
import { calm } from './transicion.ts';
import './horno.css';

/*
 * Los iconos en 3D: fotos de piezas modeladas en `arte/`, recortadas a 160 px (a 400 las que también se ven grandes, con -g).
 * No gastan gráfica: son imágenes. Quien no pueda abrirlas ve el dibujo plano de siempre.
 */
const PHOTOS = import.meta.glob<string>('./horno/*.webp', { eager: true, import: 'default', query: '?url' });
export const photo = (k: string) => PHOTOS[`./horno/${k}.webp`];
const missing = new Set<string>();
const held = new Map<string, HTMLImageElement>();

/** Trae fotos antes de que hagan falta, para que salgan de golpe. Se quedan abiertas: la segunda vez no esperan nada. */
export function warmPhotos(...names: string[]) {
  return Promise.all(names.map((k) => {
    const src = photo(k), was = held.get(k);
    if (!src) return Promise.reject(new Error(k));
    const im = was ?? new Image();
    if (!was) { im.src = src; held.set(k, im); }
    return im.decode ? im.decode() : Promise.resolve();
  }));
}

/** Va guardando fotos de una en una, sin estorbar a lo que se está viendo. Con el ahorro de datos puesto, no trae nada por adelantado. */
export async function trickle(names: string[]) {
  if ((navigator as { connection?: { saveData?: boolean } }).connection?.saveData) return;
  for (const k of names) await new Promise((done) => { const im = new Image(); im.onload = im.onerror = done; im.src = photo(k) ?? ''; });
}

type Props = { k: string; plan: ReactNode; big?: boolean; className?: string; label?: string };
export function Pieza({ k, plan, big, className = '', label }: Props) {
  const file = big && photo(`${k}-g`) ? `${k}-g` : k;
  const src = photo(file);
  const [bad, setBad] = useState(() => !src || missing.has(file));
  if (bad) return <>{plan}</>;
  return <img className={`ico pieza ${className}`} src={src} alt={label ?? ''} aria-hidden={label ? undefined : true} draggable={false} decoding="sync" onError={() => { missing.add(file); setBad(true); }} />;
}

/**
 * Las que se mueven: una tira con todas las fotos, cuántas son, cuánto aire llevan alrededor, cuántas vueltas dan y en cuánto tiempo.
 * La primera foto es la pieza quieta, así que al acabar queda en su sitio.
 */
const STRIPS = {
  rueda: { n: 12, room: 1.08, turns: 2, ms: 950, slows: true },
  giro: { n: 12, room: 1, turns: 5, ms: 2600, slows: true },
  salto: { n: 16, room: 1.56, turns: 1, ms: 720, slows: false },
  charla: { n: 16, room: 1.04, turns: 1, ms: 760, slows: false },
};
export type Strip = keyof typeof STRIPS;

/** Se mueve cada vez que `go` cambia a otro número (cero es quieta). `last`: vueltas y milisegundos, si no son los de siempre. */
function Viva({ strip, go, big, last, ...rest }: Props & { strip: Strip; go: number; last?: [number, number] }) {
  const over = useRef<HTMLElement>(null);
  const { n, room, slows } = STRIPS[strip], [turns, ms] = last ?? [STRIPS[strip].turns, STRIPS[strip].ms];
  useEffect(() => {
    const el = over.current, file = big ? `${strip}-g` : strip;
    if (!go || !el?.animate || !photo(file) || calm()) return;
    let alive = true;
    const runs: Animation[] = [];
    warmPhotos(file).then(() => {
      if (!alive) return;
      el.style.backgroundImage = `url(${photo(file)})`;
      const all = n * turns;
      // Arranca de golpe y se va frenando: cada foto dura un poco más que la anterior.
      const at = (f: number) => (slows ? 1 - Math.sqrt(1 - f / all) : f / all);
      const shots = Array.from({ length: all + 1 }, (_, f) => ({ backgroundPosition: `${((f % n) / (n - 1)) * 100}% 0`, opacity: 1, offset: at(f), easing: 'steps(1, end)' }));
      runs.push(el.animate(shots, ms));
      const still = el.previousElementSibling;
      if (still) runs.push(still.animate([{ opacity: 0 }, { opacity: 0 }], ms));
    }).catch(() => {});
    return () => { alive = false; runs.forEach((a) => a.cancel()); };
  }, [go]);
  const out = `${(1 - room) * 50}%`;
  return <span className={`ico viva ${rest.className ?? ''}`} aria-hidden><Pieza k={rest.k} plan={rest.plan} big={big} /><b ref={over} style={{ left: out, top: out, width: `${room * 100}%`, height: `${room * 100}%`, backgroundSize: `${n * 100}% 100%` }} /></span>;
}

/** Un icono sobre su dibujo plano. Con `go`, el que tiene animación se mueve. */
export const pieza = (k: string, plan: ReactNode, strip?: Strip) => ({ big, className, go, last }: { big?: boolean; className?: string; go?: number; last?: [number, number] } = {}) => (
  strip && go !== undefined ? <Viva k={k} plan={plan} strip={strip} go={go} last={last} big={big} className={className} /> : <Pieza k={k} plan={plan} big={big} className={className} />
);
