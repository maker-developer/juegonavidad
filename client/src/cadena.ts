import { ends, lay, type Laid, type Side } from '../../shared/domino.ts';

/*
 * Dónde va cada ficha sobre el paño. La unidad es el lado de media ficha. La primera queda en el centro; la cadena sale hacia los dos
 * lados y, al llegar al borde, dobla: por la derecha baja y por la izquierda sube, como una S. Una ficha puesta no se mueve más:
 * lo único que cambia es desde qué distancia se mira.
 */

/** `x`, `y`: el centro. `up`: de pie. `a` es la mitad de arriba o de la izquierda. */
export interface Spot { x: number; y: number; up: boolean; a: number; b: number; n: number; seat: number }
export interface Box { x0: number; y0: number; x1: number; y1: number }

/** Uno de los dos brazos de la cadena, que va creciendo hacia fuera. */
class Arm {
  /** El borde de fuera de la última ficha, el centro de su fila, hacia dónde va y cuánto baja esa ficha desde el centro. */
  private edge: number; private y = 0; private d: number; private v: number; private tail: number;
  /** La columna y el borde de la ficha que dobla, si la última fue esa. */
  private bend: { x: number; y: number } | null = null;
  private R: number;
  constructor(side: Side, first: Laid, R: number) {
    this.d = this.v = side ? 1 : -1;
    const two = first[0] === first[1];
    this.edge = this.d * (two ? 0.5 : 1);
    this.tail = two ? 1 : 0.5;
    this.R = R;
  }
  /** `inner` es la mitad que casa y `outer`, la que queda abierta. */
  put(inner: number, outer: number): Pick<Spot, 'x' | 'y' | 'up' | 'a' | 'b'> {
    const two = inner === outer, { v } = this;
    if (this.bend) {
      const { x, y } = this.bend;
      this.bend = null;
      this.d = -this.d;
      this.y = y + v * (two ? 1 : 0.5);
      this.tail = two ? 1 : 0.5;
      this.edge = x + this.d * (two ? 0.5 : 1.5);
      return two ? { x, y: this.y, up: true, a: inner, b: outer } : this.flat(x + this.d * 0.5, inner, outer);
    }
    const { d } = this;
    if (two) {
      this.edge += d;
      this.tail = 1;
      return { x: this.edge - d / 2, y: this.y, up: true, a: inner, b: outer };
    }
    if (d * this.edge + 2 <= this.R) {
      this.edge += 2 * d;
      this.tail = 0.5;
      return this.flat(this.edge - d, inner, outer);
    }
    const x = this.edge - d / 2, y = this.y + v * (this.tail + 1);
    this.bend = { x, y: y + v };
    return { x, y, up: true, a: v > 0 ? inner : outer, b: v > 0 ? outer : inner };
  }
  private flat(x: number, inner: number, outer: number) { return { x, y: this.y, up: false, a: this.d > 0 ? inner : outer, b: this.d > 0 ? outer : inner }; }
}

/** Reparte la cadena. `R` es hasta dónde llega una fila a cada lado del centro; un doble puede pasarse una unidad. */
export function chain(line: Laid[], R: number): Spot[] {
  if (!line.length) return [];
  const start = line.reduce((best, t, i) => (t[3] < line[best][3] ? i : best), 0);
  const spot = (t: Laid, s: Pick<Spot, 'x' | 'y' | 'up' | 'a' | 'b'>): Spot => ({ ...s, seat: t[2], n: t[3] });
  const first = line[start], right = new Arm(1, first, R), left = new Arm(0, first, R);
  const out = [spot(first, { x: 0, y: 0, up: first[0] === first[1], a: first[0], b: first[1] })];
  for (const t of line.slice(start + 1)) out.push(spot(t, right.put(t[0], t[1])));
  for (const t of line.slice(0, start).reverse()) out.push(spot(t, left.put(t[1], t[0])));
  return out;
}
/** Dónde caería una ficha si se pone por ese lado. */
export function landing(line: Laid[], tile: number, side: Side, R: number): Spot {
  const t = lay(tile, side, line, 0, 99);
  return chain(side ? [...line, t] : [t, ...line], R).find((s) => s.n === 99)!;
}

export function bounds(spots: Spot[]): Box {
  const b = { x0: -0.5, y0: -0.5, x1: 0.5, y1: 0.5 };
  for (const s of spots) {
    const [w, h] = s.up ? [0.5, 1] : [1, 0.5];
    b.x0 = Math.min(b.x0, s.x - w); b.x1 = Math.max(b.x1, s.x + w); b.y0 = Math.min(b.y0, s.y - h); b.y1 = Math.max(b.y1, s.y + h);
  }
  return b;
}
/** El hueco que pide la mesa: lo puesto y lo que pueda venir después por cada lado, para que se vea dónde cae. */
export function room(line: Laid[], R: number): Box {
  const e = ends(line);
  if (!e) return bounds([]);
  const all = chain(line, R);
  for (const side of [0, 1] as Side[]) for (const other of [e[side], (e[side] + 1) % 7]) all.push(landing(line, Math.max(e[side], other) * 10 + Math.min(e[side], other), side, R));
  return bounds(all);
}

const memo = new Map<string, number>();
/** Cadenas de muestra, como acaban las partidas: unas crecen parejas y otras casi solo por un lado. */
const SAMPLES: Laid[][] = [[20, 10, 1], [20, 5, 3], [22, 12, 2], [22, 17, 0], [25, 12, 0], [25, 8, 2], [27, 14, 3], [27, 20, 1]].map(([n, from, k]) =>
  Array.from({ length: n }, (_, i) => { const at = Math.abs(i - from) * 2 + Number(i < from); return (i % 4 === k ? [1, 1, 0, at] : [1, 2, 0, at]) as Laid; }));
/** Lo larga que conviene cada fila para una mesa de `w` × `h`: la que deja más grandes las fichas hacia el final de la mano. */
export function reach(w: number, h: number): number {
  const key = (w / h).toFixed(2), was = memo.get(key);
  if (was) return was;
  let best = 6, top = 0;
  for (let R = 3; R <= 18; R++) {
    const all = SAMPLES.map((l) => scale(room(l, R), w, h)), u = all.reduce((n, x) => n + x, 0) / all.length + Math.min(...all);
    if (u > top) [best, top] = [R, u];
  }
  memo.set(key, best);
  return best;
}
/** Lo que asoma el canto por debajo de la última fila. */
const LIP = 0.3;
export const scale = (b: Box, w: number, h: number) => Math.min(w / (b.x1 - b.x0 + 0.3), h / (b.y1 - b.y0 + LIP + 0.3));

/** Desde dónde se mira la mesa: cuánto mide media ficha y qué punto queda en el centro. */
export function camera(line: Laid[], w: number, h: number, most: number): { R: number; u: number; x: number; y: number } {
  const R = reach(w, h), b = room(line, R), u = Math.min(most, scale(b, w, h));
  return { R, u, x: (b.x0 + b.x1) / 2, y: (b.y0 + b.y1 + LIP) / 2 };
}
