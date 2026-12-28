import { cell, COLORS, GATE, GOAL, HOME, square } from '../../shared/parchis.ts';

/**
 * El tablero del parchís, medido en casillas: una casilla es de 2 × 1, los brazos de 6 × 8, las casas de 7 × 7 y la meta de 4 × 4.
 * El (0, 0) es el centro, `x` crece a la derecha e `y` hacia abajo. Son las mismas medidas con que se hornea el tablero en `arte/parchis.py`.
 *
 * Cada quien ve su casa abajo a la derecha. Los demás colores siguen el turno hacia la izquierda del reloj: a la derecha arriba, a la
 * izquierda arriba y a la izquierda abajo. `seat` es el color de quien mira; quien solo mira ve el amarillo en ese sitio.
 */
export const FRAME = 0.72, FULL = 20 + 2 * FRAME;
/** Lo que mide una ficha de lado a lado. */
export const DISC = 1.06;
export type Point = [x: number, y: number];

/** En qué esquina cae un color: 0 abajo a la derecha, 1 arriba a la derecha, 2 arriba a la izquierda, 3 abajo a la izquierda. */
export const corner = (c: number, seat: number) => (c - seat + COLORS.length) % COLORS.length;
/** Un cuarto de vuelta a la izquierda, `k` veces. */
const turn = ([x, y]: Point, k: number): Point => { for (; k > 0; k--) [x, y] = [y, -x]; return [x + 0, y + 0]; };

/** Una casilla: su centro, hacia dónde se ponen dos fichas juntas (y hacia fuera del brazo) y dónde va pintado su número. */
export interface Place { at: Point; wide: Point; mark: Point }
/** Las diecisiete primeras del círculo, vistas desde el amarillo; las demás son las mismas, giradas. */
const BASE: Place[] = Array.from({ length: 17 }, (_, i) => {
  if (i < 7) return { at: [2, 9.5 - i], wide: [1, 0], mark: [2.7, 9.5 - i] };
  // Las de dentro están cortadas en diagonal: su centro queda un poco más cerca del brazo.
  if (i === 7) return { at: [1.78, 2.5], wide: [1, 0], mark: [2.29, 2.76] };
  if (i === 8) return { at: [2.5, 1.78], wide: [0, 1], mark: [2.72, 2.31] };
  const x = i < 16 ? i - 5.5 : 9.5, y = i < 16 ? 2 : 0;
  return { at: [x, y], wide: [0, 1], mark: [x, y + 0.7] };
});
/** La casilla del círculo que lleva ese número. */
export function ringAt(n: number, seat: number): Place {
  const i = (n - 1 - 17 * seat + 68) % 68, { at, wide, mark } = BASE[i % 17], k = Math.floor(i / 17);
  return { at: turn(at, k), wide: turn(wide, k), mark: turn(mark, k) };
}
/** La casilla del círculo o del pasillo en la que está una ficha con esos pasos. */
export function placeAt(c: number, s: number, seat: number): Place {
  if (s <= GATE) return ringAt(square(c, s), seat);
  const k = corner(c, seat), at = turn([0, 9.5 - (s - GATE)], k);
  return { at, wide: turn([1, 0], k), mark: at };
}

/** El centro de la casa de un color, y hacia qué lado tiene la placa con el nombre: 1 abajo, −1 arriba. */
export function homeAt(c: number, seat: number) {
  const k = corner(c, seat), x = k < 2 ? 6.5 : -6.5, out = k === 0 || k === 3 ? 1 : -1;
  return { x, y: 6.5 * out - 0.68 * out, plate: 6.5 * out + 2.66 * out, out };
}
/** Los huecos de la casa: cuatro, uno en cada esquina de la bandeja. Con dos fichas, los de abajo. */
const NEST: Point[] = [[-2.35, 1.62], [2.35, 1.62], [-2.35, -1.62], [2.35, -1.62]];
/** Los sitios de la meta, por orden de llegada, vistos desde el amarillo. */
const DONE: Record<number, Point[]> = { 2: [[-0.55, 1.4], [0.55, 1.4]], 4: [[0, 1.5], [-0.97, 1.5], [0.97, 1.5], [0, 0.7]] };

/** Dónde va una ficha según los pasos que lleva. `nth` es la que hace en su casa o en la meta; `pair`, si comparte casilla, −1 o 1. */
export function spot(c: number, s: number, seat: number, many: number, nth = 0, pair = 0): Point {
  const k = corner(c, seat);
  if (s === HOME) { const h = homeAt(c, seat), [x, y] = NEST[nth]; return [h.x + x, h.y + y]; }
  if (s === GOAL) return turn(DONE[many][nth], k);
  const { at: [x, y], wide } = placeAt(c, s, seat);
  // El primero en llegar se queda siempre del mismo lado, mire quien mire.
  const w = Math.abs(wide[0]) > 0.5 ? [1, 0] : [0, 1], d = 0.52 * pair;
  return [x + w[0] * d, y + w[1] * d];
}

/** El sitio de cada ficha: las que comparten casilla se apartan, y en la meta se colocan por orden de llegada. */
export function layout(at: number[][], since: number[][], seat: number, many: number): Point[][] {
  const crowd = new Map<number, [number, number][]>();
  at.forEach((row, c) => row.forEach((s, i) => { const k = cell(c, s); if (k) crowd.set(k, [...(crowd.get(k) ?? []), [c, i]]); }));
  const when = (c: number, i: number) => since[c]?.[i] ?? 0;
  for (const list of crowd.values()) list.sort((a, b) => when(...a) - when(...b));
  return at.map((row, c) => row.map((s, i) => {
    if (s === HOME) return spot(c, s, seat, many, i);
    if (s === GOAL) return spot(c, s, seat, many, row.map((x, j) => [x, j]).filter(([x]) => x === GOAL).map(([, j]) => j).sort((a, b) => when(c, a) - when(c, b) || a - b).indexOf(i));
    const list = crowd.get(cell(c, s))!;
    return spot(c, s, seat, many, 0, list.length > 1 ? (list[0][0] === c && list[0][1] === i ? -1 : 1) : 0);
  }));
}

/** Los números pintados. */
export const NUMBERS = Array.from({ length: 68 }, (_, i) => i + 1);
