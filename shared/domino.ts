/** Lo que el servidor y los móviles calculan igual en el dominó. Una ficha es un número: 64 es el seis-cuatro y 0, el doble blanco. */
export const SET: number[] = Array.from({ length: 7 }, (_, a) => Array.from({ length: a + 1 }, (_, b) => a * 10 + b)).flat();
export const HAND = 7;
export const halves = (t: number): [number, number] => [Math.floor(t / 10), t % 10];
export const pips = (t: number) => Math.floor(t / 10) + (t % 10);
export const sum = (hand: number[]) => hand.reduce((n, t) => n + pips(t), 0);
export const isDouble = (t: number) => t % 11 === 0;

/** Una ficha en la mesa, leída de izquierda a derecha: sus dos mitades, el puesto de quien la puso y en qué jugada. */
export type Laid = [number, number, number, number];
/** El extremo izquierdo de la mesa y el derecho. */
export type Side = 0 | 1;
export const ends = (line: Laid[]): [number, number] | null => (line.length ? [line[0][0], line[line.length - 1][1]] : null);
/** Por qué extremos entra una ficha. Con la mesa vacía, da igual. */
export function sides(t: number, line: Laid[]): Side[] {
  const e = ends(line);
  if (!e) return [1];
  const h = halves(t);
  return ([0, 1] as Side[]).filter((s) => h.includes(e[s]));
}
/** Cómo queda la ficha: la mitad que casa, pegada al extremo. */
export function lay(t: number, side: Side, line: Laid[], seat: number, n: number): Laid {
  const [a, b] = halves(t), e = ends(line);
  if (!e) return [a, b, seat, n];
  const far = a === e[side] ? b : a;
  return side ? [e[1], far, seat, n] : [far, e[0], seat, n];
}
/** La pareja de un puesto: enfrente se sienta la otra mitad. */
export const team = (seat: number): 0 | 1 => (seat % 2) as 0 | 1;
/** Con quién suma puntos un puesto: con su pareja o, si no las hay, consigo. */
export const sideOf = (pairs: boolean, seat: number) => (pairs ? team(seat) : seat);
/** De cuatro se juega en parejas, y a quien está sin nadie más lo acompañan robots. Entre dos o tres, cada quien por su cuenta. */
export const inPairs = (people: number) => people < 2 || people > 3;
