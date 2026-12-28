import { blown, drawn, moves, owed, play, sameKey, start, type Draughts, type Side, type Style } from '../../shared/damas.ts';
import type { Action, Award, DueloView } from '../../shared/types.ts';
import type { Table } from '../mesa.ts';
import { Duelo, type Step } from './index.ts';

/** Damas: las clásicas, de 8 × 8, o las internacionales, de 10 × 10. Comer es obligado; y, si se quiere, a la ficha que no come se la sopla. */
export class Damas extends Duelo<Draughts> {
  readonly label = 'damas';
  size: Style = 8;
  /** Que nadie avise de lo que hay que comer: si se le pasa, el rival puede soplarle la ficha. */
  blow = false;
  /** Con qué tablero y con qué regla va esta partida. */
  private rule = { size: 8 as Style, blow: false };
  /** Las fichas que debían comer en la última jugada, y si quien juega todavía puede soplar. */
  private due: number[] = [];
  private chance = false;
  private puff: DueloView['puff'] = null;
  constructor(t: Table) { super(t, 5); }

  protected fresh() { return start(this.t.phase === 'lobby' || !this.m ? this.size : this.rule.size); }
  protected fresher() {
    if (!this.m!.moves) this.rule = { size: this.size, blow: this.blow };
    Object.assign(this, { due: [], chance: false, puff: null });
  }
  protected name(p: Draughts) { return sameKey(p); }
  protected step(p: Draughts, { path }: Extract<Action, { type: 'piece' }>): Step<Draughts> | null {
    if (path.length < 2 || path.length > 30) return null;
    const m = moves(p, this.rule.blow).find((x) => x.path.length === path.length && x.path.every((s, i) => s === path[i]));
    if (!m) return null;
    const pos = play(p, m), to = path[path.length - 1];
    return { pos, path: m.path, eats: m.eats, crown: pos.board[to] !== p.board[path[0]] };
  }
  /** Sin damas moviéndose solas, no se vuelve a ninguna posición de antes. */
  protected fixed(p: Draughts) { return p.quiet === 0; }
  protected verdict(p: Draughts, times: number) {
    const rival: Side = p.turn ? 0 : 1;
    // Sin jugadas se pierde. Si queda algo que soplar, todavía se puede abrir sitio.
    if (!moves(p, this.rule.blow).length && !(this.chance && this.due.length)) return { won: rival, end: [...p.board].some((x) => (p.turn ? 'nN' : 'bB').includes(x)) ? ('bloqueo' as const) : ('vacio' as const) };
    const why = drawn(p, times);
    return why && { won: null, end: why };
  }
  protected played(_side: Side, was: Draughts, s: Step<Draughts>) {
    this.puff = null;
    this.chance = this.rule.blow;
    this.due = this.rule.blow ? owed(was, { path: s.path, eats: s.eats }) : [];
  }
  /** Soplar: se señala la ficha que debía comer. Si acierta, la quita y juega; si no, perdió la ocasión. */
  protected special(side: Side, a: Action) {
    const m = this.m!;
    if (a.type !== 'blow' || !this.chance || a.n !== m.n || !Number.isInteger(a.at)) return;
    const p = m.pos.board[a.at];
    if (!p || !(side ? 'bB' : 'nN').includes(p)) return;
    const ok = this.due.includes(a.at);
    this.chance = false;
    this.due = [];
    m.n++;
    this.puff = { n: m.n, at: a.at, p, ok };
    if (ok) {
      this.remove(a.at, p, blown(m.pos, a.at));
      m.deeds[side].blows++;
    }
    this.again();
  }

  protected keep() { return { size: this.size, blow: this.blow, rule: this.rule, due: this.due, chance: this.chance, puff: this.puff }; }
  protected recall(x: unknown) { if (x) Object.assign(this, x); }
  protected extra() {
    const on = this.t.phase !== 'lobby' && !!this.m, { size, blow } = on ? this.rule : this;
    return { size, blow, chance: on && this.t.phase === 'think' && this.chance, puff: on ? this.puff : null };
  }

  awards(): Award[] {
    const n = (one: string, more: string) => (x: number) => `${x} ${x === 1 ? one : more}`;
    return [
      ...this.best('comer', 'Buen diente', (d) => d.eaten, n('ficha', 'fichas')),
      ...this.best('cadena', 'De una sola vez', (d) => (d.chain > 1 ? d.chain : 0), n('ficha', 'fichas')),
      ...this.best('corona', 'Coronó', (d) => d.crowned, n('dama', 'damas')),
      ...this.best('lince', 'Buen ojo', (d) => d.blows, n('soplo', 'soplos')),
    ];
  }
}
