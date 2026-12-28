import { canMate, claim, ending, inCheck, moves, play, sameKey, START, type Chess, type Side } from '../../shared/ajedrez.ts';
import type { Action, Award, DueloEnd } from '../../shared/types.ts';
import type { Table } from '../mesa.ts';
import { Duelo, type Step } from './index.ts';

/** Ajedrez, con las reglas de la FIDE: enroque, comer al paso, coronar en lo que se quiera, y todas las tablas. */
export class Ajedrez extends Duelo<Chess> {
  readonly label = 'ajedrez';
  constructor(t: Table) { super(t, 10); }

  protected fresh() { return START; }
  protected name(p: Chess) { return sameKey(p); }
  protected step(p: Chess, { path, promo }: Extract<Action, { type: 'piece' }>): Step<Chess> | null {
    const [from, to] = path;
    // Quien corona sin decir en qué, corona dama.
    const all = path.length === 2 ? moves(p, from).filter((m) => m.to === to) : [], m = all.find((x) => x.promo === promo) ?? all[0];
    if (!m) return null;
    const passant = p.board[to] === '.' && p.board[from].toUpperCase() === 'P' && (to - from) % 8 !== 0;
    return { pos: play(p, m), path: [from, to], eats: passant ? [to + (p.turn ? 8 : -8)] : p.board[to] === '.' ? [] : [to], crown: !!m.promo };
  }
  /** Al enrocar, la torre salta al otro lado del rey. */
  protected shift(was: Chess, { path: [from, to] }: Step<Chess>, ids: number[]) {
    if (was.board[from].toUpperCase() !== 'K' || Math.abs(to - from) !== 2) return;
    const corner = to > from ? to + 1 : to - 2;
    ids[(from + to) / 2] = ids[corner];
    ids[corner] = -1;
  }
  protected fixed(p: Chess) { return p.half === 0; }
  protected verdict(p: Chess, times: number) {
    const end: DueloEnd | null = ending(p, times);
    return end && { won: end === 'mate' ? ((p.turn ? 0 : 1) as Side) : null, end };
  }
  protected claims(p: Chess, times: number) { return claim(p, times) !== null; }
  protected canWin(p: Chess, side: Side) { return canMate(p.board, side); }
  protected played(side: Side, _was: Chess, s: Step<Chess>) { if (inCheck(s.pos)) this.m!.deeds[side].checks++; }

  awards(): Award[] {
    const s = (n: number) => `${n} ${n === 1 ? 'vez' : 'veces'}`;
    return [
      ...this.best('comer', 'Buen diente', (d) => d.eaten, (n) => `${n} ${n === 1 ? 'pieza' : 'piezas'}`),
      ...this.best('golpe', '¡Jaque!', (d) => d.checks, s),
      ...this.best('remate', 'Peón coronado', (d) => d.crowned, s),
    ];
  }
}
