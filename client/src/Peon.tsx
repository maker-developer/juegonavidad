import type { CSSProperties } from 'react';
import { memo } from 'react';
import { FULL, NUMBERS, ringAt } from './tablon.ts';
import './peon.css';

/* Lo que se mueve en el parchís: las cuatro fichas, las seis caras del dado y los cuatro tableros, uno por cada color que puede quedar abajo a la derecha. */
const ART = import.meta.glob<string>('./parchis/*.webp', { eager: true, import: 'default', query: '?url' });
export const art = (k: string) => ART[`./parchis/${k}.webp`];

export const Peon = ({ c, className = '', style }: { c: number; className?: string; style?: CSSProperties }) => <img className={`pa-peon ${className}`} src={art(`ficha-${c}`)} alt="" draggable={false} style={style} />;
export const Cara = ({ n, className = '' }: { n: number; className?: string }) => <img className={`pa-cara ${className}`} src={art(`dado-${n}`)} alt={String(n)} draggable={false} />;

const EXITS = new Set([5, 22, 39, 56]);
/** Los números van aparte del dibujo: así se leen derechos desde cualquier color y nítidos en cualquier pantalla. */
const Numeros = memo(function Numeros({ seat }: { seat: number }) {
  return (
    <svg className="pa-numeros" viewBox={`${-FULL / 2} ${-FULL / 2} ${FULL} ${FULL}`} aria-hidden>
      {NUMBERS.map((n) => { const [x, y] = ringAt(n, seat).mark; return <text key={n} x={x} y={y + 0.17} className={EXITS.has(n) ? 'claro' : ''}>{n}</text>; })}
    </svg>
  );
});

/** El tablero vacío, con el color de quien mira abajo a la derecha. Dentro, un `em` es una casilla. */
export const Tabla = ({ seat }: { seat: number }) => <><img className="pa-tabla" src={art(`tablero-${seat}`)} alt="" draggable={false} /><Numeros seat={seat} /></>;

let warm = false;
/** Se piden antes de que hagan falta. */
export function warmPieces(seat: number) {
  if (!warm) for (const k of [...[0, 1, 2, 3].map((c) => `ficha-${c}`), ...[1, 2, 3, 4, 5, 6].map((n) => `dado-${n}`)]) new Image().src = art(k);
  warm = true;
  new Image().src = art(`tablero-${seat}`);
}
