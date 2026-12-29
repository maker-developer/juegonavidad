/**
 * Las reglas de las damas. Hay dos juegos: las clásicas, las españolas, de 8 × 8, y las internacionales, de 10 × 10. Las usan el servidor,
 * que decide, y cada móvil, para que la ficha responda al instante.
 *
 * Las casillas van fila por fila desde las blancas, de izquierda a derecha, contando también las que no se usan. Cada ficha es una letra:
 * b y n los peones blancos y negros, B y N las damas. Un punto es una casilla libre.
 */
export type Side = 0 | 1;
export type Style = 8 | 10;
/** `quiet`: jugadas seguidas solo con damas y sin comer, contando las de los dos. `thin`: las que van desde que alguien se quedó con una sola dama ante tres fichas o menos. */
export interface Draughts { board: string; turn: Side; quiet: number; thin: number }
/** `path`: por dónde pasa la ficha, con la casilla de donde sale y la de donde cae. `eats`: lo que se come, en orden. */
export interface DraughtsMove { path: number[]; eats: number[] }

export const sizeOf = (b: string): Style => (b.length === 64 ? 8 : 10);
export const sideOf = (p: string): Side | null => (p === '.' ? null : p === 'b' || p === 'B' ? 0 : 1);
export const isKing = (p: string) => p === 'B' || p === 'N';
/** Se juega en las casillas oscuras. En las clásicas, cada quien tiene una en su esquina derecha; en las internacionales, en la izquierda. */
export const usable = (n: Style, s: number) => ((s % n) + Math.floor(s / n)) % 2 === (n === 8 ? 1 : 0);

/** El principio: tres filas de peones cada quien, o cuatro. */
export function start(n: Style): Draughts {
  const rows = n === 8 ? 3 : 4;
  return { board: Array.from({ length: n * n }, (_, s) => (!usable(n, s) ? '.' : s < rows * n ? 'b' : s >= (n - rows) * n ? 'n' : '.')).join(''), turn: 0, quiet: 0, thin: 0 };
}

const LEFT_UP = [-1, 1] as const, RIGHT_UP = [1, 1] as const, LEFT_DOWN = [-1, -1] as const, RIGHT_DOWN = [1, -1] as const;
const ALL = [LEFT_UP, RIGHT_UP, LEFT_DOWN, RIGHT_DOWN];
const ahead = (side: Side) => (side ? [LEFT_DOWN, RIGHT_DOWN] : [LEFT_UP, RIGHT_UP]);
const hop = (n: number, s: number, [dx, dy]: readonly [number, number], k = 1) => { const x = (s % n) + dx * k, y = Math.floor(s / n) + dy * k; return x < 0 || x >= n || y < 0 || y >= n ? -1 : y * n + x; };

/** Todo lo que puede comer una ficha, con cada parada. `whole`: solo hasta el final de cada cadena. */
function chains(b: string, from: number, whole = true): DraughtsMove[] {
  const n = sizeOf(b), me = sideOf(b[from])!, king = isKing(b[from]), out: DraughtsMove[] = [];
  // El peón de las clásicas come solo hacia delante; el de las internacionales, también hacia atrás.
  const ways = king || n === 10 ? ALL : ahead(me);
  // La casilla de donde salió queda libre. Lo que ya comió sigue en la mesa hasta el final: no se salta dos veces, y estorba.
  const free = (s: number) => s >= 0 && (b[s] === '.' || s === from);
  const go = (s: number, path: number[], eats: number[]) => {
    let more = false;
    for (const d of ways) {
      let k = 1;
      if (king) while (free(hop(n, s, d, k))) k++;
      const prey = hop(n, s, d, k);
      if (prey < 0 || prey === from || sideOf(b[prey]) !== (me ? 0 : 1) || eats.includes(prey)) continue;
      for (let j = k + 1, q; free((q = hop(n, s, d, j))); j++) {
        more = true;
        go(q, [...path, q], [...eats, prey]);
        if (!king) break;
      }
    }
    if (eats.length && (!whole || !more)) out.push({ path, eats });
  };
  go(from, [from], []);
  return out;
}
const mine = (p: Draughts) => [...p.board].flatMap((x, s) => (sideOf(x) === p.turn ? [s] : []));
const kings = (b: string, m: DraughtsMove) => m.eats.filter((s) => isKing(b[s])).length;

/** Lo que hay que comer: la cadena más larga y, en las clásicas, si hay varias iguales, la que se lleva más damas. */
export function captures(p: Draughts): DraughtsMove[] {
  const all = mine(p).flatMap((s) => chains(p.board, s)), worth = (m: DraughtsMove) => m.eats.length * 100 + (p.board.length === 64 ? kings(p.board, m) : 0);
  const best = Math.max(...all.map(worth));
  return all.filter((m) => worth(m) === best);
}
/** Las jugadas sin comer. */
function steps(p: Draughts): DraughtsMove[] {
  const { board: b, turn } = p, n = sizeOf(b);
  return mine(p).flatMap((s) => (isKing(b[s]) ? ALL : ahead(turn)).flatMap((d) => {
    const out: DraughtsMove[] = [];
    for (let k = 1, q; (q = hop(n, s, d, k)) >= 0 && b[q] === '.'; k++) { out.push({ path: [s, q], eats: [] }); if (!isKing(b[s])) break; }
    return out;
  }));
}
/** Todas las jugadas que valen. Si se sopla, comer no se exige: se puede mover otra ficha, o parar a medias, y arriesgarse. */
export function moves(p: Draughts, blow = false): DraughtsMove[] {
  if (blow) return [...mine(p).flatMap((s) => chains(p.board, s, false)), ...steps(p)];
  const eat = captures(p);
  return eat.length ? eat : steps(p);
}
/** ¿Acaban igual? La misma ficha en el mismo sitio, con lo mismo comido, aunque pase por otras casillas. */
export const alike = (a: DraughtsMove, b: DraughtsMove) => a.path[0] === b.path[0] && a.path[a.path.length - 1] === b.path[b.path.length - 1] && a.eats.length === b.eats.length && a.eats.every((s) => b.eats.includes(s));

/** Una sola dama ante tres fichas o menos, con alguna dama entre ellas: 3, 2 o 1. Si no es el caso, 0. */
function lone(b: string) {
  const [w, k] = [0, 1].map((side) => [...b].filter((x) => sideOf(x) === side)), one = (x: string[]) => x.length === 1 && isKing(x[0]);
  const rest = one(w) ? k : one(k) ? w : [];
  return rest.length > 3 || !rest.some(isKing) ? 0 : rest.length;
}
/** Cómo queda el tablero. No comprueba la jugada: para eso está `moves`. */
export function play(p: Draughts, { path, eats }: DraughtsMove): Draughts {
  const n = sizeOf(p.board), b = [...p.board], from = path[0], to = path[path.length - 1], was = b[from];
  b[from] = '.'; for (const s of eats) b[s] = '.';
  // Se corona solo si se queda en la última fila: al comer de paso por ella, sigue de peón.
  b[to] = Math.floor(to / n) === (p.turn ? 0 : n - 1) ? was.toUpperCase() : was;
  const board = b.join(''), now = lone(board);
  return { board, turn: p.turn ? 0 : 1, quiet: isKing(was) && !eats.length ? p.quiet + 1 : 0, thin: now && now === lone(p.board) ? p.thin + 1 : 0 };
}

/** Las fichas que debían comer y no comieron, en la casilla donde están ahora: son las que se pueden soplar. */
export function owed(before: Draughts, m: DraughtsMove): number[] {
  const due = captures(before);
  if (due.some((d) => alike(d, m))) return [];
  return [...new Set(due.map((d) => (d.path[0] === m.path[0] ? m.path[m.path.length - 1] : d.path[0])))];
}
/** Quita la ficha soplada. */
export const blown = (p: Draughts, s: number): Draughts => ({ ...p, board: p.board.slice(0, s) + '.' + p.board.slice(s + 1), quiet: 0, thin: 0 });

export const sameKey = (p: Draughts) => p.board + p.turn;
/** Tablas sin que nadie las pida: tres veces la misma posición, 25 jugadas de cada quien solo con damas y sin comer, o un final que no se gana. */
export function drawn(p: Draughts, times = 1): 'repetida' | 'jugadas' | 'final' | null {
  const n = lone(p.board);
  return times >= 3 ? 'repetida' : p.quiet >= 50 ? 'jugadas' : (n === 3 && p.thin >= 32) || (n > 0 && n < 3 && p.thin >= 10) ? 'final' : null;
}
