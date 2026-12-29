import { rank, square } from '../../shared/cuadrado.ts';

const count = (list: number[], r: number) => list.filter((c) => rank(c) === r).length;

/** Qué cambiaría la mano de quien no está, para no dejar a su pareja sin jugar: junta el número que más tiene y suelta lo que menos le sirve. */
export function trade(hand: number[], table: number[], rnd: () => number): { take: number; give: number } | null {
  if (square(hand)) return null;
  const mine = [...new Set(hand.map(rank))];
  // Con lo mismo en la mano, el número que además esté en la mesa.
  const want = mine.map((r) => ({ r, n: count(hand, r), up: count(table, r) })).sort((a, b) => b.n - a.n || b.up - a.up || rnd() - 0.5)[0];
  const spare = (keep: number) => hand.filter((c) => rank(c) !== keep).sort((a, b) => count(hand, rank(a)) - count(hand, rank(b)) || rnd() - 0.5)[0];
  const card = table.find((c) => rank(c) === want.r);
  if (card !== undefined) return { take: card, give: spare(want.r) };
  if (want.n > 1) return null;
  // Con cuatro distintas, a veces empieza por una pareja que esté en la mesa.
  const pair = table.find((c) => count(table, rank(c)) > 1);
  return pair !== undefined ? { take: pair, give: hand[Math.floor(rnd() * 4)] } : null;
}
