/**
 * Las reglas del ajedrez, las de la FIDE. Las usan el servidor, que decide, y cada móvil, para que la pieza responda al instante.
 *
 * Las casillas van de 0 (a1) a 63 (h8), fila por fila desde las blancas. Cada pieza es una letra, como en las partidas escritas en inglés:
 * P peón, N caballo, B alfil, R torre, Q dama y K rey; las blancas en mayúscula y las negras en minúscula. Un punto es una casilla libre.
 */
export type Side = 0 | 1;
export type Kind = 'P' | 'N' | 'B' | 'R' | 'Q' | 'K';
export type Promo = 'Q' | 'R' | 'B' | 'N';
/** `castle`: los enroques que quedan, KQkq. `ep`: la casilla por donde se puede comer al paso, o -1. `half`: jugadas sin comer ni mover un peón, contando las de los dos. */
export interface Chess { board: string; turn: Side; castle: string; ep: number; half: number }
export interface ChessMove { from: number; to: number; promo?: Promo }

export const PROMOS: Promo[] = ['Q', 'R', 'B', 'N'];
export const START: Chess = { board: 'RNBQKBNRPPPPPPPP................................pppppppprnbqkbnr', turn: 0, castle: 'KQkq', ep: -1, half: 0 };

type Step = readonly [number, number];
const DIAGONAL: Step[] = [[1, 1], [1, -1], [-1, 1], [-1, -1]], STRAIGHT: Step[] = [[1, 0], [-1, 0], [0, 1], [0, -1]], AROUND = [...STRAIGHT, ...DIAGONAL];
const HOPS: Step[] = [[1, 2], [2, 1], [-1, 2], [-2, 1], [1, -2], [2, -1], [-1, -2], [-2, -1]];
const RAYS: Partial<Record<Kind, Step[]>> = { B: DIAGONAL, R: STRAIGHT, Q: AROUND };

export const sideOf = (p: string): Side | null => (p === '.' ? null : p < 'a' ? 0 : 1);
export const kindOf = (p: string) => p.toUpperCase() as Kind;
/** Esa pieza en su color. */
export const inked = (k: Kind, side: Side) => (side ? k.toLowerCase() : k);
/** La casilla que queda a tantas columnas y filas, o -1 si se sale del tablero. */
const at = (s: number, [dx, dy]: Step, k = 1) => { const x = (s & 7) + dx * k, y = (s >> 3) + dy * k; return x < 0 || x > 7 || y < 0 || y > 7 ? -1 : y * 8 + x; };
/** El nombre de una casilla: e4. */
export const nameOf = (s: number) => 'abcdefgh'[s & 7] + ((s >> 3) + 1);

/** ¿Alguna pieza de ese color ataca la casilla? */
export function attacked(b: string, s: number, by: Side): boolean {
  const mine = (k: Kind) => inked(k, by);
  // Los peones atacan hacia delante: los blancos están una fila más abajo que lo que atacan.
  for (const dx of [-1, 1]) { const q = at(s, [dx, by ? 1 : -1]); if (q >= 0 && b[q] === mine('P')) return true; }
  for (const h of HOPS) { const q = at(s, h); if (q >= 0 && b[q] === mine('N')) return true; }
  for (const d of AROUND) {
    for (let k = 1, q; (q = at(s, d, k)) >= 0; k++) {
      const p = b[q];
      if (p === '.') continue;
      if (p === mine('Q') || p === mine(d[0] && d[1] ? 'B' : 'R') || (k === 1 && p === mine('K'))) return true;
      break;
    }
  }
  return false;
}
export const kingOf = (b: string, side: Side) => b.indexOf(inked('K', side));
/** ¿Está en jaque quien juega? */
export const inCheck = (p: Chess, side: Side = p.turn) => attacked(p.board, kingOf(p.board, side), side ? 0 : 1);

function put(b: string, changes: [number, string][]) {
  const all = [...b];
  for (const [s, p] of changes) all[s] = p;
  return all.join('');
}

/** Cómo queda el tablero. No comprueba la jugada: para eso está `moves`. */
export function play(p: Chess, { from, to, promo }: ChessMove): Chess {
  const { board: b, turn } = p, piece = b[from], kind = kindOf(piece), up = turn ? -8 : 8;
  const changes: [number, string][] = [[from, '.'], [to, promo ? inked(promo, turn) : piece]];
  const passant = kind === 'P' && to === p.ep;
  if (passant) changes.push([to - up, '.']);
  // Al enrocar, la torre salta al otro lado del rey.
  if (kind === 'K' && Math.abs(to - from) === 2) changes.push(to > from ? [to + 1, '.'] : [to - 2, '.'], [(from + to) / 2, inked('R', turn)]);
  // Se pierde el enroque si se mueve el rey o la torre, o si comen esa torre.
  const lost = [from, to].map((s) => ({ 0: 'Q', 7: 'K', 56: 'q', 63: 'k', 4: 'KQ', 60: 'kq' })[s] ?? '').join('');
  return {
    board: put(b, changes), turn: turn ? 0 : 1, castle: [...p.castle].filter((c) => !lost.includes(c)).join(''),
    ep: kind === 'P' && Math.abs(to - from) === 16 ? from + up : -1, half: kind === 'P' || b[to] !== '.' ? 0 : p.half + 1,
  };
}

/** Todas las jugadas legales, o solo las de una casilla. */
export function moves(p: Chess, only?: number): ChessMove[] {
  const { board: b, turn } = p, rival: Side = turn ? 0 : 1, out: ChessMove[] = [];
  const add = (from: number, to: number) => {
    const m = { from, to };
    // No vale dejar al propio rey en jaque, ni al comer al paso, que quita dos piezas de la fila.
    const next = play(p, m);
    if (attacked(next.board, kingOf(next.board, turn), rival)) return;
    if (kindOf(b[from]) === 'P' && (to < 8 || to > 55)) for (const promo of PROMOS) out.push({ ...m, promo });
    else out.push(m);
  };
  for (let s = 0; s < 64; s++) {
    if ((only !== undefined && s !== only) || sideOf(b[s]) !== turn) continue;
    const kind = kindOf(b[s]);
    if (kind === 'P') {
      const up = turn ? -8 : 8, one = s + up;
      if (b[one] === '.') { add(s, one); if (s >> 3 === (turn ? 6 : 1) && b[one + up] === '.') add(s, one + up); }
      for (const dx of [-1, 1]) { const q = at(s, [dx, turn ? -1 : 1]); if (q >= 0 && (sideOf(b[q]) === rival || q === p.ep)) add(s, q); }
    } else if (kind === 'N' || kind === 'K') {
      for (const d of kind === 'N' ? HOPS : AROUND) { const q = at(s, d); if (q >= 0 && sideOf(b[q]) !== turn) add(s, q); }
    } else {
      for (const d of RAYS[kind]!) for (let k = 1, q; (q = at(s, d, k)) >= 0; k++) { if (sideOf(b[q]) !== turn) add(s, q); if (b[q] !== '.') break; }
    }
    if (kind !== 'K' || !p.castle || attacked(b, s, rival)) continue;
    // El rey no sale de un jaque enrocando, ni pasa por una casilla atacada. A la torre sí la pueden atacar.
    if (p.castle.includes(inked('K', turn)) && b[s + 1] === '.' && b[s + 2] === '.' && !attacked(b, s + 1, rival)) add(s, s + 2);
    if (p.castle.includes(inked('Q', turn)) && b[s - 1] === '.' && b[s - 2] === '.' && b[s - 3] === '.' && !attacked(b, s - 1, rival)) add(s, s - 2);
  }
  return out;
}

/** La misma posición: las mismas piezas, a quien le toca y las mismas jugadas posibles. Comer al paso solo cuenta si de verdad se puede. */
export function sameKey(p: Chess) {
  const ep = p.ep >= 0 && moves(p).some((m) => m.to === p.ep && kindOf(p.board[m.from]) === 'P') ? p.ep : '';
  return `${p.board}${p.turn}${p.castle}${ep}`;
}

/** ¿Le alcanza a ese color para dar mate, aunque la otra parte ayude? Si no, al caer la bandera son tablas. */
export function canMate(b: string, side: Side): boolean {
  const [mine, theirs] = [[...b].map((p, s) => ({ p, s })).filter((x) => sideOf(x.p) === side && kindOf(x.p) !== 'K'), [...b].map((p, s) => ({ p, s })).filter((x) => sideOf(x.p) === (side ? 0 : 1) && kindOf(x.p) !== 'K')];
  const has = (list: { p: string }[], kinds: string) => list.some((x) => kinds.includes(kindOf(x.p)));
  if (!mine.length) return false;
  if (has(mine, 'PRQ')) return true;
  if (has(mine, 'N')) return mine.length > 1 || has(theirs, 'PNBR');
  // Solo alfiles: hacen falta de los dos colores, o que un caballo o un peón rival tape al rey.
  const shade = ({ s }: { s: number }) => ((s & 7) + (s >> 3)) % 2, bishops = [...mine, ...theirs.filter((x) => kindOf(x.p) === 'B')];
  return has(theirs, 'PN') || bishops.some((x) => shade(x) !== shade(bishops[0]));
}

/** Cómo acaba la partida: jaque mate, rey ahogado, sin piezas para ganar, la misma posición cinco veces o setenta y cinco jugadas sin avanzar. */
export type ChessEnd = 'mate' | 'ahogado' | 'material' | 'repetida' | 'jugadas';
/** `times`: cuántas veces ha salido esta posición. Se mira al llegar el turno. */
export function ending(p: Chess, times = 1): ChessEnd | null {
  if (!moves(p).length) return inCheck(p) ? 'mate' : 'ahogado';
  if (!canMate(p.board, 0) && !canMate(p.board, 1)) return 'material';
  return times >= 5 ? 'repetida' : p.half >= 150 ? 'jugadas' : null;
}
/** Lo que quien juega puede reclamar como tablas: tres veces la misma posición, o cincuenta jugadas sin comer ni mover un peón. */
export const claim = (p: Chess, times = 1): 'repetida' | 'jugadas' | null => (times >= 3 ? 'repetida' : p.half >= 100 ? 'jugadas' : null);

/** De una posición escrita (FEN). */
export function fromFen(fen: string): Chess {
  const [rows, turn, castle, ep, half] = fen.split(' ');
  return {
    board: rows.split('/').reverse().map((r) => r.replace(/\d/g, (d) => '.'.repeat(+d))).join(''), turn: turn === 'b' ? 1 : 0, castle: castle === '-' ? '' : castle,
    ep: !ep || ep === '-' ? -1 : 'abcdefgh'.indexOf(ep[0]) + (+ep[1] - 1) * 8, half: +(half ?? 0),
  };
}
