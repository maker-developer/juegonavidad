/**
 * El tablero del parchís: 68 casillas en círculo, un pasillo de siete para cada color y la meta en el centro. Los colores van en el orden
 * del turno, que es también el de las casillas: amarillo, azul, rojo y verde.
 *
 * Cada ficha se cuenta por los pasos que lleva: 0 en su casa, 1 en su salida, 64 en el seguro que hay delante de su pasillo, del 65 al 71
 * dentro del pasillo y 72 en la meta.
 */
export const RING = 68, HOME = 0, GATE = 64, GOAL = 72;
export const COLORS = ['Amarillo', 'Azul', 'Rojo', 'Verde'];
/** Lo que se cuenta por comer y por llegar. */
export const EAT = 20, ARRIVE = 10;
/** Con cuál se sale de casa. */
export const FIVE = 5;
/** Las cuatro salidas y los ocho seguros: aquí no se come. */
export const SAFE: ReadonlySet<number> = new Set([5, 12, 17, 22, 29, 34, 39, 46, 51, 56, 63, 68]);

/** El número pintado en la casilla, o 0 si la ficha no está en el círculo. */
export const square = (c: number, s: number) => (s > HOME && s <= GATE ? ((4 + 17 * c + s - 1) % RING) + 1 : 0);
/** Cada casilla con su nombre: las del círculo son de todos, y las del pasillo, de un solo color. La casa y la meta no son casillas. */
export const cell = (c: number, s: number) => (s === HOME || s === GOAL ? 0 : square(c, s) || 100 * (c + 1) + s - GATE);
/** ¿Van juntos? En parejas, con el color de enfrente. */
export const mates = (pairs: boolean, a: number, b: number) => a === b || (pairs && (a + b) % 2 === 0);

/** Los pasos de cada ficha de cada color, y en qué jugada llegó cada una a donde está. Un color sin nadie no tiene fichas. */
export interface Board { at: number[][]; since: number[][]; pairs: boolean }
export type Token = [color: number, i: number];
export interface Go { c: number; i: number; from: number; to: number; /** Lo que se cuenta. */ n: number; eats: Token | null }
/** Lo que queda por contar en esta tirada: los premios, que van antes, y los dados. `wall`: con esta tirada hay que abrir la barrera. */
export interface Hand { left: number[]; bonus: number[]; wall: boolean }
/** Una jugada posible, y qué dados gasta. Sin ninguno, es un premio. */
export interface Option { go: Go; uses: number[] }

/** Quién hay en una casilla, por orden de llegada. */
export function crowd(b: Board, at: number): Token[] {
  const list: Token[] = [];
  if (at) b.at.forEach((row, c) => row.forEach((s, i) => { if (cell(c, s) === at) list.push([c, i]); }));
  return list.length > 1 ? list.sort((x, y) => b.since[x[0]][x[1]] - b.since[y[0]][y[1]]) : list;
}
const barrier = (list: Token[]) => list.length > 1 && list[0][0] === list[1][0];
/** Las fichas en la meta de quien lleva el color `c`; en parejas, las de los dos colores. */
export const inGoal = (at: number[][], pairs: boolean, c: number) => at.filter((_, x) => (pairs ? x % 2 === c % 2 : x === c)).flat().filter((s) => s === GOAL).length;
/** Las barreras de un color en el círculo, por los pasos a los que están. */
export const walls = (b: Board, c: number) => [...new Set(b.at[c].filter((s, i, row) => s > HOME && s <= GATE && row.indexOf(s) !== i))];

/** Adónde llega una ficha contando `n`, o nada si no puede: una barrera no se salta, en una casilla caben dos y a la meta se llega justo. */
export function walk(b: Board, c: number, i: number, n: number): Go | null {
  const from = b.at[c][i], to = from + n;
  if (from === HOME || to > GOAL) return null;
  for (let s = from + 1; s <= to && s < GOAL; s++) if (barrier(crowd(b, cell(c, s)))) return null;
  const there = to < GOAL ? crowd(b, cell(c, to)) : [];
  if (there.length > 1) return null;
  const eats = there.length && !mates(b.pairs, there[0][0], c) && !SAFE.has(cell(c, to)) ? there[0] : null;
  return { c, i, from, to, n, eats };
}
/** Sale una ficha de casa. Si la salida está llena y hay alguna de otro bando, se come a la última que llegó. */
export function exit(b: Board, c: number): Go | null {
  const i = b.at[c].indexOf(HOME), there = crowd(b, cell(c, 1));
  if (i < 0) return null;
  const rival = there.length > 1 ? there.filter((t) => !mates(b.pairs, t[0], c)).pop() : null;
  return there.length > 1 && !rival ? null : { c, i, from: HOME, to: 1, n: FIVE, eats: rival ?? null };
}

/**
 * Todo lo que se puede hacer ahora. Lo que obliga va delante: primero se cuentan los premios; con un cinco se sale, también si lo suman
 * los dos dados; y si toca repetir, se abre la barrera. Dos fichas en la misma casilla dan lo mismo: sale una.
 */
export function options(b: Board, c: number, h: Hand): Option[] {
  const mine = b.at[c].map((s, i) => i).filter((i, _, all) => all.findIndex((j) => b.at[c][j] === b.at[c][i]) === i);
  if (h.bonus.length) return mine.flatMap((i) => { const go = walk(b, c, i, h.bonus[0]); return go ? [{ go, uses: [] }] : []; });
  const five = h.left.indexOf(FIVE), both = h.left.length === 2 && h.left[0] + h.left[1] === FIVE, out = five >= 0 || both ? exit(b, c) : null;
  if (out) return [{ go: out, uses: five >= 0 ? [five] : [0, 1] }];
  const all = mine.flatMap((i) => h.left.flatMap((n, k) => { const go = h.left.indexOf(n) === k ? walk(b, c, i, n) : null; return go ? [{ go, uses: [k] }] : []; }));
  if (h.wall) { const w = walls(b, c), open = all.filter((o) => w.includes(o.go.from)); if (open.length) return open; }
  return all;
}
/** El tablero y lo que falta por contar después de una jugada. `when` ordena las llegadas. */
export function play(b: Board, h: Hand, { go, uses }: Option, when: number): { board: Board; hand: Hand } {
  const put = (rows: number[][], [c, i]: Token, x: number) => rows.map((row, k) => (k === c ? row.map((v, j) => (j === i ? x : v)) : row));
  let at = put(b.at, [go.c, go.i], go.to), since = put(b.since, [go.c, go.i], when);
  if (go.eats) { at = put(at, go.eats, HOME); since = put(since, go.eats, when); }
  const bonus = [...(go.eats ? [EAT] : go.to === GOAL ? [ARRIVE] : []), ...(uses.length ? h.bonus : h.bonus.slice(1))];
  return { board: { ...b, at, since }, hand: { left: h.left.filter((_, k) => !uses.includes(k)), bonus, wall: h.wall && !walls(b, go.c).includes(go.from) } };
}
/** Se acabó lo que había por contar, o lo que queda no lo puede contar ninguna ficha. */
export const drop = (h: Hand): Hand => (h.bonus.length ? { ...h, bonus: h.bonus.slice(1) } : { ...h, left: [] });
export const spent = (h: Hand) => !h.left.length && !h.bonus.length;

/** Lo que tarda en cada paso, en milisegundos: el servidor espera lo mismo que se ve andar. */
export const PACE = (n: number) => (n > 7 ? 82 : 145);
/** Lo que se ve además de andar: la que se comen vuela a su casa, y la que llega se celebra. */
export const FLY = 850, CHEER = 650, LAND = 160;
export const stride = (go: { from: number; to: number; eats: unknown }) => (go.from === HOME ? 420 : (go.to - go.from) * PACE(go.to - go.from)) + LAND + (go.eats ? FLY : 0) + (go.to === GOAL ? CHEER : 0);
