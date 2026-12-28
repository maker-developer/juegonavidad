import { drop, GATE, GOAL, HOME, mates, options, play, RING, SAFE, spent, square, walls, type Board, type Hand, type Option } from '../../shared/parchis.ts';

/** Un final posible de la tirada, y la primera jugada que lleva a él. `used`: cuántos pasos se cuentan por el camino. */
export interface End { first: Option; board: Board; used: number }

/** Dos tableros iguales: da lo mismo qué ficha de un color sea cada una. */
const sign = (b: Board) => b.at.map((row) => [...row].sort((x, y) => x - y).join()).join('|');

/** Todos los finales que tiene la tirada, según en qué orden y con qué fichas se cuente. Los iguales, una vez. */
export function finals(b: Board, c: number, h: Hand): End[] {
  const ends = new Map<string, End>(), seen = new Set<string>();
  const go = (board: Board, hand: Hand, first: Option | null, used: number) => {
    const key = `${sign(board)}/${hand.left}/${hand.bonus}/${hand.wall}`;
    if (seen.has(key)) return;
    seen.add(key);
    const all = spent(hand) ? [] : options(board, c, hand);
    if (all.length) for (const o of all) { const next = play(board, hand, o, used); go(next.board, next.hand, first ?? o, used + o.go.n); }
    else if (!spent(hand)) go(board, drop(hand), first, used);
    else if (first) { const s = sign(board), was = ends.get(s); if (!was || was.used < used) ends.set(s, { first, board, used }); }
  };
  go(b, h, null, 0);
  return [...ends.values()];
}
/** Lo que se hace cuando no hay nada que elegir: solo se puede una cosa, o todos los caminos acaban igual. */
export function only(b: Board, c: number, h: Hand): Option | null {
  const now = options(b, c, h);
  if (now.length === 1) return now[0];
  const all = finals(b, c, h);
  return all.length === 1 ? all[0].first : null;
}

/** Cuántas fichas de otro bando vienen detrás, a tiro de una tirada. */
function chased(b: Board, c: number, s: number): number {
  const here = square(c, s);
  if (!here || SAFE.has(here)) return 0;
  let n = 0;
  b.at.forEach((row, k) => { if (!mates(b.pairs, k, c)) for (const x of row) { const at = square(k, x), far = at && (here - at + RING) % RING; if (far && far <= 12 && x + far <= GATE) n += far <= 6 ? 1 : 0.6; } });
  return n;
}
/** Lo bien que queda un tablero para un color: cuánto lleva andado su bando, lo expuesto que está y cuánto les falta a los demás. */
function worth(b: Board, c: number): number {
  let n = 0;
  b.at.forEach((row, k) => {
    const ours = mates(b.pairs, k, c);
    for (const s of row) {
      if (!ours) { n -= s * 0.55; continue; }
      n += s + (s === GOAL ? 14 : s > GATE ? 8 : s === HOME ? -16 : SAFE.has(square(k, s)) ? 5 : 0) - chased(b, k, s) * (4 + s * 0.24);
    }
    if (ours) n += walls(b, k).length * 4;
  });
  return n;
}
/** La jugada que hace el juego por quien no llega a tiempo o se quedó sin señal: la que deja mejor el tablero. */
export function think(b: Board, c: number, h: Hand): Option {
  return finals(b, c, h).reduce((a, x) => (worth(x.board, c) > worth(a.board, c) ? x : a)).first;
}
