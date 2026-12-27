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

/** Los puestos van de dos en dos: 0 con 1, 2 con 3… Con gente impar, quien sobra va con la última pareja y son tres. Sin parejas, cada puesto es su propio lado. */
export const sideOf = (pairs: boolean, seat: number, seats: number) => (pairs ? Math.min(seat >> 1, Math.max(0, (seats >> 1) - 1)) : seat);
/** Los puestos de un lado, y quienes acompañan a un puesto. */
export const crew = (pairs: boolean, side: number, seats: number) => Array.from({ length: seats }, (_, i) => i).filter((i) => sideOf(pairs, i, seats) === side);
export const mates = (pairs: boolean, seat: number, seats: number) => crew(pairs, sideOf(pairs, seat, seats), seats).filter((i) => i !== seat);
/** En parejas desde cuatro. Entre dos o tres, cada quien por su cuenta. */
export const inPairs = (people: number) => people > 3;
/** Cada punto es un lado del cuadrado: con cuatro se cierra. */
export const SIDES = 4;
