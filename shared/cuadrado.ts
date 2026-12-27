/** Lo que comparten el servidor y las pantallas de El cuadrado. */

/** Una carta es un número: el palo cada trece y, con mucha gente, una segunda baraja desde el 52. */
export const RANKS = ['A', '2', '3', '4', '5', '6', '7', '8', '9', '10', 'J', 'Q', 'K'] as const;
export type Suit = 'picas' | 'corazones' | 'treboles' | 'diamantes';
export const SUITS: Suit[] = ['picas', 'corazones', 'treboles', 'diamantes'];
export const rank = (c: number) => c % 13;
export const suit = (c: number): Suit => SUITS[Math.floor(c / 13) % 4];
export const spoken = (c: number) => `${{ A: 'as', J: 'jota', Q: 'reina', K: 'rey' }[RANKS[rank(c)] as string] ?? RANKS[rank(c)]} de ${suit(c)}`;
export const red = (c: number) => suit(c) === 'corazones' || suit(c) === 'diamantes';

/** Cuatro del mismo número. */
export const square = (hand: readonly number[]) => hand.length === 4 && hand.every((c) => rank(c) === rank(hand[0]));

/** Los gestos: uno de ellos, el que cada pareja escoge en secreto, quiere decir «lo tengo». */
export const SIGNS = [
  { k: 'guino', name: 'Guiño' }, { k: 'cejas', name: 'Cejas' }, { k: 'lengua', name: 'Lengua' },
  { k: 'beso', name: 'Beso' }, { k: 'silbido', name: 'Silbido' }, { k: 'bostezo', name: 'Bostezo' },
] as const;

/** Los puestos van de dos en dos: 0 con 1, 2 con 3… Sin parejas, cada puesto es su propio lado. */
export const sideOf = (pairs: boolean, seat: number) => (pairs ? seat >> 1 : seat);
export const mate = (seat: number) => seat ^ 1;
/** Con quién se juega: en parejas desde cuatro; entre dos o tres, cada quien por su cuenta, salvo que se quieran robots. */
export const inPairs = (people: number, robots: boolean) => people < 2 || people > 3 || robots;
/** Los puestos que hacen falta en la mesa. */
export const seatsFor = (people: number, robots: boolean) => (inPairs(people, robots) ? Math.max(4, people + (people % 2)) : people);
/** Cada punto es un lado del cuadrado: con cuatro se cierra. */
export const SIDES = 4;
