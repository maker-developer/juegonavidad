import { memo, type CSSProperties } from 'react';
import type { Game } from '../../shared/types.ts';
import './escaque.css';

/* Las piezas del ajedrez, las fichas de las damas y sus tableros. Dentro del tablero, un `em` es una casilla. */
const ART = import.meta.glob<string>(['./ajedrez/*.webp', './damas/*.webp'], { eager: true, import: 'default', query: '?url' });
export type Board = Extract<Game, 'damas' | 'ajedrez'>;
const art = (game: Board, k: string) => ART[`./${game}/${k}.webp`];
/** De la letra del tablero a su dibujo. */
export const figure = (game: Board, p: string) => (game === 'ajedrez' ? `${p < 'a' ? 'w' : 'b'}${p.toUpperCase()}` : `${p === 'b' || p === 'B' ? 'b' : 'r'}${p < 'a' ? 'd' : 'f'}`);
/** La pieza más sencilla de cada color: un peón o una ficha. */
export const pawn = (game: Board, side: number) => (game === 'ajedrez' ? 'Pp'[side] : 'bn'[side]);

/** Una pieza de pie en su casilla: los pies quedan en el punto donde se ponga. */
export const Figura3 = ({ game, p, className = '', style }: { game: Board; p: string; className?: string; style?: CSSProperties }) => <img className={`es-pieza es-${game} ${className}`} src={art(game, figure(game, p))} alt="" draggable={false} style={style} />;
/** La campana que tapa una pieza. */
export const Campana = ({ className = '' }: { className?: string }) => <img className={`es-pieza es-ajedrez ${className}`} src={art('ajedrez', 'campana')} alt="" draggable={false} />;

/** Las letras y los números del marco, aparte del dibujo: se leen derechos desde los dos lados. */
const Letras = memo(function Letras({ turned }: { turned: boolean }) {
  return <>{Array.from({ length: 8 }, (_, i) => { const k = turned ? 7 - i : i; return [<span key={`c${i}`} className="es-letra" style={{ transform: `translate(${i}em, 7.75em)` }} aria-hidden><b>{'abcdefgh'[k]}</b></span>, <span key={`f${i}`} className="es-letra" style={{ transform: `translate(-.75em, ${7 - i}em)` }} aria-hidden><b>{k + 1}</b></span>]; })}</>;
});

/** El tablero vacío. Ocupa la caja donde se ponga; `n`, las casillas de cada lado. */
export const Tablero = ({ game, n, turned = false }: { game: Board; n: number; turned?: boolean }) => <><img className="es-tablero" src={art(game, `tablero-${n}`)} alt="" draggable={false} />{game === 'ajedrez' && <div className="es-campo"><Letras turned={turned} /></div>}</>;

const warm = new Set<string>();
/** Se piden antes de que hagan falta. */
export function warmBoard(game: Board, n: number) {
  for (const k of [`tablero-${n}`, ...(game === 'ajedrez' ? [...'PNBRQKpnbrqk'] : [...'bBnN']).map((p) => figure(game, p))]) {
    if (warm.has(game + k)) continue;
    warm.add(game + k);
    new Image().src = art(game, k);
  }
  if (!warm.has('campana')) { warm.add('campana'); new Image().src = art('ajedrez', 'campana'); }
}

type Spot = readonly [x: number, y: number];
/** Un trozo de tablero con unas piezas, para las reglas. Las casillas se cuentan desde abajo a la izquierda. `go`: adónde puede ir; `hit`: lo que puede comer; `from`: de dónde viene; `hot`: el rey que no tiene salida. */
export function Tablita({ game, w, h = w, set, go = [], hit = [], from = [], hot }: { game: Board; w: number; h?: number; set: readonly (readonly [x: number, y: number, p: string])[]; go?: readonly Spot[]; hit?: readonly Spot[]; from?: readonly (readonly [x: number, y: number, p: string])[]; hot?: Spot }) {
  const at = ([x, y]: Spot) => ({ transform: `translate(${x + 0.5}em, ${h - y - 0.5}em)` });
  return (
    <span className="es-tablita" style={{ '--w': w, '--h': h, '--k': Math.max(w, h), backgroundImage: `url(${art(game, 'tablero-8')})` } as CSSProperties} aria-hidden>
      {hot && <u className="es-arde" style={at(hot)} />}
      {from.map(([x, y, p]) => <u key={`d${x}${y}`} className="es-antes" style={at([x, y])}><Figura3 game={game} p={p} /></u>)}
      {go.map(([x, y]) => <u key={`v${x}${y}`} className="es-va" style={at([x, y])} />)}
      {hit.map(([x, y]) => <u key={`c${x}${y}`} className="es-come" style={at([x, y])} />)}
      {[...set].sort((a, b) => b[1] - a[1]).map(([x, y, p]) => <u key={`${p}${x}${y}`} style={at([x, y])}><Figura3 game={game} p={p} /></u>)}
    </span>
  );
}
