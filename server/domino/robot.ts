import { ends, halves, isDouble, pips, SET, sides, type Laid, type Side } from '../../shared/domino.ts';

/** Lo que un robot sabe: sus fichas, la mesa, cuántas le quedan a cada quien y a qué números pasó. Nunca lo que hay en las otras manos. */
export interface Sight { seat: number; hand: number[]; line: Laid[]; left: number[]; voids: number[][] }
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

/** Reparte lo que no se ve de una forma posible: a nadie le toca un número al que ya pasó. */
function guess(s: Sight, unseen: number[], rnd: () => number): number[] {
  for (let tries = 0; ; tries++) {
    const room = s.left.map((n, i) => (i === s.seat ? 0 : n)), hands = [0, 0, 0, 0];
    const may = (seat: number, t: number) => room[seat] > 0 && (tries > 11 || !HALF[t].some((x) => s.voids[seat].includes(x)));
    const deck = unseen.map((t) => ({ t, k: [0, 1, 2, 3].filter((x) => x !== s.seat && !HALF[t].some((h) => s.voids[x].includes(h))).length + rnd() * 0.9 })).sort((a, b) => a.k - b.k);
    let ok = true;
    for (const { t } of deck) {
      const who = [0, 1, 2, 3].filter((x) => may(x, t));
      if (!who.length) { ok = false; break; }
      let at = rnd() * who.reduce((n, x) => n + room[x], 0);
      const seat = who.find((x) => (at -= room[x]) < 0) ?? who[0];
      hands[seat] |= 1 << t;
      room[seat]--;
    }
    if (ok) return hands;
  }
}

/** Termina la mano a ojo y dice cuánto gana o pierde la pareja `mine`. */
function play(hands: number[], l: number, r: number, turn: number, mine: number, rnd: () => number): number {
  for (let still = 0; still < 4; turn = (turn + 1) % 4) {
    let can = hands[turn] & (WITH[l] | WITH[r]);
    if (!can) { still++; continue; }
    still = 0;
    let best = 0, top = -1;
    for (; can; can &= can - 1) { const i = 31 - Math.clz32(can & -can), w = WORTH[i] + rnd() * 5; if (w > top) [best, top] = [i, w]; }
    const [a, b] = HALF[best];
    const right = a === r || b === r, left = a === l || b === l;
    if (right && (!left || rnd() < 0.5)) r = a === r ? b : a; else l = a === l ? b : a;
    hands[turn] &= ~(1 << best);
    if (!hands[turn]) { const got = weigh(hands[0]) + weigh(hands[1]) + weigh(hands[2]) + weigh(hands[3]) + 12; return turn % 2 === mine ? got : -got; }
  }
  const [us, them] = [weigh(hands[mine]) + weigh(hands[mine + 2]), weigh(hands[1 - mine]) + weigh(hands[3 - mine])];
  return us === them ? 0 : us < them ? us + them + 12 : -(us + them + 12);
}

/** Imagina repartos posibles, termina cada uno y se queda con la jugada que mejor sale. */
export function think(s: Sight, rnd: () => number, deals = 32): Move {
  const list = moves(s.hand, s.line);
  if (list.length < 2) return list[0];
  const seen = new Set([...s.hand, ...s.line.map(([a, b]) => Math.max(a, b) * 10 + Math.min(a, b))]);
  const unseen = SET.filter((t) => !seen.has(t)).map((t) => AT.get(t)!);
  const mine = s.hand.reduce((m, t) => m | (1 << AT.get(t)!), 0), open = ends(s.line);
  const score = list.map(() => 0);
  for (let d = 0; d < deals; d++) {
    const hands = guess(s, unseen, rnd);
    hands[s.seat] = mine;
    for (const [i, { tile, side }] of list.entries()) {
      const at = AT.get(tile)!, [a, b] = HALF[at], now = [...hands];
      now[s.seat] &= ~(1 << at);
      let [l, r] = open ?? [a, b];
      if (open) { if (side) r = a === r ? b : a; else l = a === l ? b : a; }
      score[i] += now[s.seat] ? play(now, l, r, (s.seat + 1) % 4, s.seat % 2, rnd) : now.reduce((n, h) => n + weigh(h), 12);
    }
  }
  return list[score.indexOf(Math.max(...score))];
}

/** Los dobles de una mano: con cinco o más se vuelve a repartir. */
export const doubles = (hand: number[]) => hand.filter(isDouble).length;
