import { ends, halves, isDouble, lay, SET, type Laid, type Side } from '../../shared/domino.ts';

/*
 * Dónde va cada ficha sobre el paño. La unidad es el lado de media ficha. La primera queda en el centro y la cadena sale hacia los dos
 * lados: por la derecha va bajando y por la izquierda subiendo, como una S. Los dobles van siempre cruzados, con la ficha de antes y con
 * la de después. Una ficha puesta no se mueve más: lo único que cambia es desde qué distancia se mira.
 */

/** `x`, `y`: el centro. `up`: de pie. `a` es la mitad de arriba o de la izquierda. */
export interface Spot { x: number; y: number; up: boolean; a: number; b: number; n: number; seat: number }
export interface Box { x0: number; y0: number; x1: number; y1: number }
/** El paño: cuántas medias fichas caben a lo ancho y a lo alto con las fichas en su tamaño mayor. */
export interface Mat { w: number; h: number }
type Put = Pick<Spot, 'x' | 'y' | 'up' | 'a' | 'b'>;

const grow = (b: Box, s: Pick<Spot, 'x' | 'y' | 'up'>): Box => {
  const [w, h] = s.up ? [0.5, 1] : [1, 0.5];
  return { x0: Math.min(b.x0, s.x - w), y0: Math.min(b.y0, s.y - h), x1: Math.max(b.x1, s.x + w), y1: Math.max(b.y1, s.y + h) };
};
export const bounds = (spots: Spot[]): Box => spots.reduce(grow, { x0: -0.5, y0: -0.5, x1: 0.5, y1: 0.5 });
/** Lo que asoma el canto por debajo de la última fila. */
const LIP = 0.3;
/** Cuánto mide media ficha para que ese hueco quepa en `w` × `h`. */
export const scale = (b: Box, w: number, h: number) => Math.min(w / (b.x1 - b.x0 + 0.3), h / (b.y1 - b.y0 + LIP + 0.3));

/** Uno de los dos brazos de la cadena, que va creciendo hacia fuera. */
class Arm {
  /** Por dónde sigue: el centro del borde libre de la última ficha, hacia qué lado corre la fila, si va subiendo o bajando, y si la última quedó de pie para doblar. */
  private x: number; private y = 0; private d: number; private v: number; private falls = false;
  /** La última es un doble. Va cruzado, así que la siguiente sale recta por su otro lado: en un doble no se dobla nunca. */
  private two: boolean;
  constructor(side: Side, first: Laid) {
    this.d = this.v = side ? 1 : -1;
    this.two = first[0] === first[1];
    this.x = this.d * (this.two ? 0.5 : 1);
  }
  /** `inner` es la mitad que casa y `outer`, la que queda abierta. `box` es lo que ya ocupa la mesa. */
  put(inner: number, outer: number, box: Box, mat: Mat): Put {
    const { v, two: after } = this;
    this.two = inner === outer;
    if (this.falls) {
      if (this.two) { this.y += v; return { x: this.x, y: this.y - v / 2, up: false, a: inner, b: outer }; }
      if (after) return this.drop(inner, outer);
      // La fila nueva, en sentido contrario.
      this.falls = false;
      this.d = -this.d;
      this.y += v / 2;
      this.x -= this.d / 2;
      return this.flat(inner, outer);
    }
    if (this.two) { this.x += this.d; return { x: this.x - this.d / 2, y: this.y, up: true, a: inner, b: outer }; }
    if (after || !this.turns(box, mat)) return this.flat(inner, outer);
    // Dobla desde la última mitad.
    this.falls = true;
    this.x -= this.d / 2;
    this.y += v / 2;
    return this.drop(inner, outer);
  }
  /** Sigue recta mientras sobre un cuarto del paño, que puede hacer falta para un doble. Después, entre seguir y doblar, lo que deje las fichas más grandes. */
  private turns(box: Box, mat: Mat) {
    const { x, y, d, v } = this;
    const on = grow(box, { x: x + d, y, up: false }), off = grow(grow(box, { x: x - d / 2, y: y + v * 1.5, up: true }), { x: x - d, y: y + v * 3, up: false });
    return Math.min(1.25, scale(off, mat.w, mat.h)) > scale(on, mat.w, mat.h) + 1e-6;
  }
  private flat(inner: number, outer: number): Put { this.x += 2 * this.d; return { x: this.x - this.d, y: this.y, up: false, a: this.d > 0 ? inner : outer, b: this.d > 0 ? outer : inner }; }
  private drop(inner: number, outer: number): Put { this.y += 2 * this.v; return { x: this.x, y: this.y - this.v, up: true, a: this.v > 0 ? inner : outer, b: this.v > 0 ? outer : inner }; }
}

/** Reparte la cadena en el orden en que se jugó: así, lo ya puesto no depende de lo que venga. */
export function chain(line: Laid[], mat: Mat): Spot[] {
  if (!line.length) return [];
  const order = line.map((_, i) => i).sort((i, j) => line[i][3] - line[j][3]), start = order[0], first = line[start];
  const arms = [new Arm(0, first), new Arm(1, first)], out: Spot[] = [{ x: 0, y: 0, up: first[0] === first[1], a: first[0], b: first[1], seat: first[2], n: first[3] }];
  let box = bounds(out);
  for (const i of order.slice(1)) {
    const [a, b, seat, n] = line[i], s = { ...(i > start ? arms[1].put(a, b, box, mat) : arms[0].put(b, a, box, mat)), seat, n };
    out.push(s);
    box = grow(box, s);
  }
  return out;
}
/** Dónde caería una ficha si se pone por ese lado. */
export function landing(line: Laid[], tile: number, side: Side, mat: Mat): Spot {
  const t = lay(tile, side, line, 0, 99);
  return chain(side ? [...line, t] : [t, ...line], mat).find((s) => s.n === 99)!;
}
/** El hueco que pide la mesa: lo puesto y lo que todavía pueda venir por cada lado, para que se vea dónde cae. */
export function room(line: Laid[], mat: Mat): Box {
  const e = ends(line), all = chain(line, mat);
  if (!e) return bounds(all);
  const left = SET.filter((t) => !line.some(([a, b]) => Math.max(a, b) * 10 + Math.min(a, b) === t));
  for (const side of [0, 1] as Side[]) for (const two of [true, false]) {
    const t = left.find((x) => isDouble(x) === two && halves(x).includes(e[side]));
    if (t !== undefined) all.push(landing(line, t, side, mat));
  }
  return bounds(all);
}
/** Desde dónde se mira la mesa: cuánto mide media ficha y qué punto queda en el centro. */
export function camera(line: Laid[], w: number, h: number, most: number, mat: Mat = { w: w / most, h: h / most }): { u: number; x: number; y: number } {
  const b = room(line, mat);
  return { u: Math.min(most, scale(b, w, h)), x: (b.x0 + b.x1) / 2, y: (b.y0 + b.y1 + LIP) / 2 };
}
