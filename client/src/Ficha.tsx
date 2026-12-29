import type { CSSProperties } from 'react';
import { halves } from '../../shared/domino.ts';
import './ficha.css';

// Van en su propia carpeta y sin meterlas en el código: quien no juegue al dominó no las baja.
const PHOTOS = import.meta.glob<string>('./domino/*.webp', { eager: true, import: 'default', query: '?url&no-inline' });
export const piece = (k: string) => PHOTOS[`./domino/${k}.webp`];

/** Los puntos de cada mitad. El dos, el tres y el seis giran con la ficha; la luz, no: por eso van aparte de pie y tumbados. */
const pip = (n: number, up: boolean) => (n ? { backgroundImage: `url(${piece(`pip${n}${n === 2 || n === 3 || n === 6 ? (up ? 'v' : 'h') : ''}`)})` } : undefined);

/** Una ficha boca arriba. `a` es la mitad de arriba o de la izquierda. Su tamaño sale de `--u`, el lado de media ficha. */
export const Ficha = ({ a, b, up = true, className = '' }: { a: number; b: number; up?: boolean; className?: string }) => (
  <span className={`dm-ficha ${up ? 'alta' : 'larga'} ${className}`}><img src={piece(up ? 'ficha-v' : 'ficha-h')} alt="" draggable={false} /><i style={pip(a, up)} /><i style={pip(b, up)} /></span>
);
export const Dorso = ({ up = true, style, className = '' }: { up?: boolean; style?: CSSProperties; className?: string }) => (
  <span className={`dm-ficha ${up ? 'alta' : 'larga'} ${className}`} style={style}><img src={piece(up ? 'dorso-v' : 'dorso-h')} alt="" draggable={false} /></span>
);

const NAMES = ['blanco', 'uno', 'dos', 'tres', 'cuatro', 'cinco', 'seis'];
/** Cómo se lee una ficha en voz alta. */
export const spoken = (t: number) => { const [a, b] = halves(t); return a === b ? `Doble ${NAMES[a]}` : `${NAMES[a][0].toUpperCase()}${NAMES[a].slice(1)} y ${NAMES[b]}`; };
/** Trae todo lo de la mesa antes de repartir, para que nada salga a medias. */
export const warmTiles = () => { for (const src of Object.values(PHOTOS)) new Image().src = src; };
