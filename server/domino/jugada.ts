import { ends, halves, isDouble, pips, SET, sideOf, sides, type Laid, type Side } from '../../shared/domino.ts';

/**
 * La jugada que hace el juego por alguien: se le acabó el tiempo, se quedó sin señal o se fue a media mano. Solo sabe lo que vería esa
 * persona: sus fichas, la mesa, cuántas le quedan a cada quien, a qué números pasó y si se va en parejas. Nunca las otras manos ni el pozo.
 */
export interface Sight { seat: number; hand: number[]; line: Laid[]; left: number[]; voids: number[][]; pairs?: boolean }
export interface Move { tile: number; side: Side }

const AT = new Map(SET.map((t, i) => [t, i]));
const HALF = SET.map(halves), PIPS = SET.map(pips), WORTH = SET.map((t) => pips(t) + (isDouble(t) ? 5 : 0));
/** Las siete fichas que llevan cada número, en un solo entero. */
const WITH = Array.from({ length: 7 }, (_, x) => HALF.reduce((m, h, i) => (h.includes(x) ? m | (1 << i) : m), 0));
const weigh = (m: number) => { let n = 0; for (; m; m &= m - 1) n += PIPS[31 - Math.clz32(m & -m)]; return n; };

export function moves(hand: number[], line: Laid[]): Move[] {
  const e = ends(line);
  return hand.flatMap((tile) => sides(tile, line).slice(0, e && e[0] === e[1] ? 1 : 2).map((side) => ({ tile, side })));
}

/** Reparte lo que no se ve de una forma posible: a nadie le toca un número al que ya pasó, y lo que sobra es el pozo. */
function guess(s: Sight, unseen: number[], rnd: () => number): { hands: number[]; pool: number[] } {
  const others = s.left.map((_, i) => i).filter((i) => i !== s.seat);
  for (let tries = 0; ; tries++) {
    const room = s.left.map((n, i) => (i === s.seat ? 0 : n)), hands = s.left.map(() => 0), pool: number[] = [];
    let spare = unseen.length - room.reduce((n, x) => n + x, 0), ok = true;
    const may = (seat: number, t: number) => room[seat] > 0 && (tries > 11 || !HALF[t].some((x) => s.voids[seat].includes(x)));
    const deck = unseen.map((t) => ({ t, k: others.filter((x) => !HALF[t].some((h) => s.voids[x].includes(h))).length + rnd() * 0.9 })).sort((a, b) => a.k - b.k);
    for (const { t } of deck) {
      const who = others.filter((x) => may(x, t)), n = who.reduce((sum, x) => sum + room[x], 0) + spare;
      if (!n) { ok = false; break; }
      let at = rnd() * n;
      const seat = who.find((x) => (at -= room[x]) < 0);
      if (seat === undefined && spare) { spare--; pool.splice(Math.floor(rnd() * (pool.length + 1)), 0, t); continue; }
      hands[seat ?? who[0]] |= 1 << t;
      room[seat ?? who[0]]--;
    }
    if (ok) return { hands, pool };
  }
}

/** Termina la mano a ojo y dice cuánto gana o pierde el puesto `me`, con su pareja si la tiene. */
function play(hands: number[], pool: number[], l: number, r: number, turn: number, me: number, pairs: boolean, rnd: () => number): number {
  const n = hands.length, rest = [...pool], mine = sideOf(pairs, me);
  for (let still = 0; still < n; turn = (turn + 1) % n) {
    const fits = WITH[l] | WITH[r];
    // Si nada de lo que queda casa, la mesa está trancada y no se vacía el pozo por gusto.
    if (rest.length && !(hands.reduce((m, h) => m | h, 0) & fits) && !rest.some((i) => (1 << i) & fits)) break;
    let can = hands[turn] & fits;
    while (!can && rest.length) { const i = 1 << rest.pop()!; hands[turn] |= i; can = i & fits; }
    if (!can) { still++; continue; }
    still = 0;
    let best = 0, top = -1;
    for (; can; can &= can - 1) { const i = 31 - Math.clz32(can & -can), w = WORTH[i] + rnd() * 5; if (w > top) [best, top] = [i, w]; }
    const [a, b] = HALF[best];
    const right = a === r || b === r, left = a === l || b === l;
    if (right && (!left || rnd() < 0.5)) r = a === r ? b : a; else l = a === l ? b : a;
    hands[turn] &= ~(1 << best);
    if (!hands[turn]) { const got = hands.reduce((sum, h) => sum + weigh(h), 12); return sideOf(pairs, turn) === mine ? got : -got; }
  }
  const totals: number[] = [];
  for (const [i, h] of hands.entries()) totals[sideOf(pairs, i)] = (totals[sideOf(pairs, i)] ?? 0) + weigh(h);
  const all = totals.reduce((sum, x) => sum + x, 12), best = Math.min(...totals.filter((_, i) => i !== mine));
  return totals[mine] === best ? 0 : totals[mine] < best ? all : -all;
}

/** Imagina repartos posibles, termina cada uno y se queda con la jugada que mejor sale. */
export function think(s: Sight, rnd: () => number, deals = 32): Move {
  const list = moves(s.hand, s.line), pairs = s.pairs ?? true;
  if (list.length < 2) return list[0];
  const seen = new Set([...s.hand, ...s.line.map(([a, b]) => Math.max(a, b) * 10 + Math.min(a, b))]);
  const unseen = SET.filter((t) => !seen.has(t)).map((t) => AT.get(t)!);
  const mine = s.hand.reduce((m, t) => m | (1 << AT.get(t)!), 0), open = ends(s.line);
  const score = list.map(() => 0);
  for (let d = 0; d < deals; d++) {
    const { hands, pool } = guess(s, unseen, rnd);
    hands[s.seat] = mine;
    for (const [i, { tile, side }] of list.entries()) {
      const at = AT.get(tile)!, [a, b] = HALF[at], now = [...hands];
      now[s.seat] &= ~(1 << at);
      let [l, r] = open ?? [a, b];
      if (open) { if (side) r = a === r ? b : a; else l = a === l ? b : a; }
      score[i] += now[s.seat] ? play(now, pool, l, r, (s.seat + 1) % now.length, s.seat, pairs, rnd) : now.reduce((n, h) => n + weigh(h), 12);
    }
  }
  return list[score.indexOf(Math.max(...score))];
}

/** Los dobles de una mano: con cinco o más se vuelve a repartir. */
export const doubles = (hand: number[]) => hand.filter(isDouble).length;
