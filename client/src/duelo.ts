import * as chess from '../../shared/ajedrez.ts';
import * as damas from '../../shared/damas.ts';
import type { DueloEnd, DueloView, RoomView } from '../../shared/types.ts';
import { nameOf } from './ui.tsx';

/**
 * Lo que comparten las damas y el ajedrez en la pantalla: dónde cae cada casilla, adónde se puede ir y cómo queda la mesa después de mover.
 * Se mide en casillas, con el (0, 0) en el centro de la de arriba a la izquierda. `turned`: con las negras abajo.
 */
export type Point = [x: number, y: number];
/** Lo que ocupa el marco del tablero a cada lado, en casillas. Es el `FRAME` de `arte/ajedrez.py`. */
export const FRAME = 0.5;
export const spot = (s: number, n: number, turned: boolean): Point => { const x = s % n, y = Math.floor(s / n); return turned ? [n - 1 - x, y] : [x, n - 1 - y]; };
export const far = (a: Point, b: Point) => Math.hypot(a[0] - b[0], a[1] - b[1]);
/** Del punto al palo que va de los pies a la cabeza de una pieza: así se la coge por donde se la ve. */
export function reach(p: Point, foot: Point, tall: number) { const y = Math.max(foot[1] - tall, Math.min(foot[1], p[1])); return Math.hypot(p[0] - foot[0], p[1] - y); }

export const isChess = (r: RoomView) => r.game === 'ajedrez';
/** El color de cada quien. Las fichas oscuras de las damas son rojas. */
export const inkOf = (r: RoomView, side: number) => (side === 0 ? 'blancas' : isChess(r) ? 'negras' : 'rojas');
export const sideOf = (r: RoomView, p: string) => (isChess(r) ? chess.sideOf(p) : damas.sideOf(p));

/** Una jugada, como la entiende la mesa: por dónde pasa la pieza y lo que se come. */
export interface Move { path: number[]; eats: number[]; promo?: chess.Promo }
/** Todo lo que puede mover quien tiene el turno. */
export function movesOf(r: RoomView, v: DueloView): Move[] {
  if (!v.pos) return [];
  if (!isChess(r)) return damas.moves(v.pos as damas.Draughts, v.blow);
  const p = v.pos as chess.Chess;
  return chess.moves(p).map((m) => ({ path: [m.from, m.to], eats: eaten(p, m), ...(m.promo && { promo: m.promo }) }));
}
/** Al comer al paso, el peón que se come no está en la casilla adonde se va. */
function eaten(p: chess.Chess, m: chess.ChessMove): number[] {
  if (p.board[m.to] !== '.') return [m.to];
  return chess.kindOf(p.board[m.from]) === 'P' && (m.to - m.from) % 8 !== 0 ? [m.to + (p.turn ? 8 : -8)] : [];
}

/** La mesa después de esa jugada, sin esperar al servidor: es lo mismo que él va a decir. */
export function after(r: RoomView, v: DueloView, m: Move): DueloView {
  const p = v.pos!, from = m.path[0], to = m.path[m.path.length - 1];
  const pos = isChess(r) ? chess.play(p as chess.Chess, { from, to, promo: m.promo }) : damas.play(p as damas.Draughts, m);
  const castle = isChess(r) && chess.kindOf(p.board[from]) === 'K' && Math.abs(to - from) === 2, corner = to > from ? to + 1 : to - 2;
  return {
    ...v, n: v.n + 1, pos: pos as DueloView['pos'], at: v.at.map((s) => (m.eats.includes(s) ? -1 : s === from ? to : castle && s === corner ? (from + to) / 2 : s)),
    last: { path: m.path, eats: m.eats.map((at) => ({ at, p: p.board[at] })), crown: pos.board[to] !== p.board[from] }, eaten: v.eaten + m.eats.map((s) => p.board[s]).join(''),
    turn: v.turn === null ? null : v.turn ? 0 : 1, offer: v.offer === v.turn ? v.offer : null, plea: null, may: [{ draw: false, undo: false }, { draw: false, undo: false }], claim: false, chance: false, puff: null,
  };
}

/** El rey en jaque, si lo hay. */
export function checked(r: RoomView, v: DueloView): number | null {
  if (!isChess(r) || !v.pos) return null;
  const p = v.pos as chess.Chess;
  return chess.inCheck(p) ? chess.kingOf(p.board, p.turn) : null;
}

const WORTH: Record<string, number> = { P: 1, N: 3, B: 3, R: 5, Q: 9 };
/** Lo que se ha comido cada quien, de más a menos, y cuánto le saca a la otra parte. */
export function loot(r: RoomView, v: DueloView, side: number): { list: string[]; plus: number } {
  const own = [...v.eaten].filter((p) => sideOf(r, p) !== side), worth = (p: string) => WORTH[p.toUpperCase()] ?? 0;
  if (!isChess(r)) return { list: own, plus: 0 };
  // La ventaja se cuenta por lo que queda en el tablero: un peón coronado también vale.
  const have = (s: number) => [...(v.pos?.board ?? '')].reduce((a, p) => a + (p !== '.' && sideOf(r, p) === s ? worth(p) : 0), 0);
  return { list: own.sort((a, b) => worth(b) - worth(a)), plus: Math.max(0, have(side) - have(1 - side)) };
}

/** El reloj: minutos y segundos; con menos de diez segundos, también las décimas. */
export function clockText(ms: number): string {
  const t = Math.max(0, ms);
  if (t < 10000) return (Math.floor(t / 100) / 10).toFixed(1).replace('.', ',');
  const s = Math.ceil(t / 1000);
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
}

const KIND: Record<string, string> = { P: 'Peón', N: 'Caballo', B: 'Alfil', R: 'Torre', Q: 'Dama', K: 'Rey' };
/** Para quien no ve la pantalla: «Caballo en g1». */
export const spoken = (r: RoomView, v: DueloView, s: number) => `${isChess(r) ? KIND[v.pos!.board[s].toUpperCase()] : damas.isKing(v.pos!.board[s]) ? 'Dama' : 'Ficha'} en ${squareName(s, v.size)}`;
export const squareName = (s: number, n: number) => 'abcdefghij'[s % n] + (Math.floor(s / n) + 1);

const DRAWS: Partial<Record<DueloEnd, string>> = { ahogado: 'Rey ahogado', material: 'Nadie puede dar mate', tiempo: 'Se acabó el tiempo', repetida: 'La misma posición tres veces', jugadas: 'Demasiadas jugadas sin comer', final: 'Un final que nadie gana', acuerdo: 'De mutuo acuerdo', corte: 'Partida cortada' };
/** Cómo acabó, en pocas palabras. */
export function whyOf(r: RoomView, v: DueloView): string {
  if (v.won === null) return DRAWS[v.end!] ?? '';
  const lost = v.seats[1 - v.won], other = nameOf(r, lost);
  if (r.me && lost === r.me) return ({ mate: 'Jaque mate', tiempo: 'Se te acabó el tiempo', rendido: 'Te rendiste', vacio: 'Te quedaste sin fichas', bloqueo: 'No tienes adónde mover' } as Partial<Record<DueloEnd, string>>)[v.end!] ?? '';
  return ({ mate: 'Jaque mate', tiempo: `A ${other} se le acabó el tiempo`, rendido: `${other} se rindió`, vacio: `${other} se quedó sin fichas`, bloqueo: `${other} no puede mover`, solo: `${other} se fue` } as Partial<Record<DueloEnd, string>>)[v.end!] ?? '';
}
/** Lo mismo, para presumir: «Le gané a Ana, con jaque mate». */
export const HOW: Partial<Record<DueloEnd, string>> = { mate: 'con jaque mate', tiempo: 'contra el reloj', rendido: 'y se rindió', vacio: 'sin dejarle fichas', bloqueo: 'sin dejarle jugadas', solo: 'y se fue de la mesa' };
