import type { Action, Award, ParchisMove, ParchisView } from '../../shared/types.ts';
import { drop, GATE, GOAL, HOME, inGoal, mates, options, play, spent, stride, walls, type Board, type Hand, type Option, type Token } from '../../shared/parchis.ts';
import type { Player } from '../game.ts';
import type { Edge, Engine, Table } from '../mesa.ts';
import { only, think } from './jugada.ts';

/** `away`: lo que se espera a quien está sin señal. `gone`: a quien no está. `back`: después de una caída. */
const T = { first: 4400, throw: 15000, move: 20000, away: 5000, gone: 1200, back: 30000, tumble: 1500, stuck: 1250, burn: 2600, crown: 4600 };
/** Tras tantos turnos seguidos sin hacer nada, a esa persona se le espera menos. */
const ASLEEP = 2;
/** Con un dado y todas en casa, las veces que se prueba a sacar el cinco. */
const TRIES = 3;
/** El segundo en llegar se sienta enfrente. */
const CHAIRS = [0, 2, 1, 3];

interface Match {
  /** Cambia con cada partida. `n` cambia con cada tirada y con cada ficha que se mueve. */
  key: number; n: number;
  board: Board; hand: Hand;
  turn: number;
  /** Lo que sacó cada color para ver quién sale. */
  first: number[];
  roll: number[] | null;
  /** Cuántas veces seguidas le ha tocado repetir, y si le toca otra vez. */
  streak: number; again: boolean;
  /** Con un dado: cuántas veces ha probado a salir en este turno. */
  tries: number;
  /** La última ficha que movió en este turno: con la tercera seguida vuelve a casa. */
  mover: Token | null;
  /** Se escogió contar los dos dados con la misma ficha: al acabar con uno, sigue con el otro. */
  both: boolean;
  last: ParchisMove | null;
  /** En qué punto está el turno, para seguir por ahí si el servidor se cae. */
  stage: 'tira' | 'mueve' | 'gana';
}
interface Saved { seats: (string | null)[]; bench: string[]; dice: 1 | 2; tokens: 2 | 4; pairs: boolean; wish: boolean; key: number; m: Match | null }

/**
 * Parchís. Se sale con un cinco, dos fichas del mismo color hacen barrera, comer cuenta veinte y llegar, diez. Con dos dados se repite con
 * dobles y también se sale si suman cinco; con uno, se repite con el seis, que vale siete cuando no queda ninguna en casa. A la tercera
 * seguida, la última ficha que se movió vuelve a casa.
 * Lo que no tiene elección lo mueve el juego: cada quien decide solo cuando hay algo que decidir.
 */
export class Parchis implements Engine {
  readonly label = 'parchis';
  readonly edges: Edge[] = [];
  readonly champion = null;
  readonly queue = true;
  private t: Table;
  dice: 1 | 2 = 2;
  tokens: 2 | 4 = 4;
  /** Si, de cuatro, se quiere jugar en parejas. */
  wish = false;
  /** Si esta partida va en parejas. */
  private pairs = false;
  private seats: (string | null)[] = [null, null, null, null];
  /** Quienes esperan puesto, por orden. */
  private bench: string[] = [];
  private key = 0;
  private m: Match | null = null;
  /** Cómo estaba el tablero al empezar el turno, por si se anula. */
  private base: Board | null = null;
  private naps = new Map<string, number>();
  private hurried = false;
  private falls = 0;

  constructor(t: Table) { this.t = t; }

  // ───────── Los colores ─────────

  /** Pone al día los puestos. En la sala, quien llega ocupa el primero libre; con la partida empezada, espera a la siguiente. */
  private sit(lobby = this.t.phase === 'lobby') {
    const here = new Set(this.t.players.map((p) => p.id));
    if (lobby) this.seats = this.seats.map((id, i) => (id && here.has(id) && this.seats.indexOf(id) === i ? id : null));
    this.bench = this.bench.filter((id) => here.has(id) && !this.seats.includes(id));
    for (const p of this.t.players) if (!this.seats.includes(p.id) && !this.bench.includes(p.id)) this.bench.push(p.id);
    if (!lobby) return;
    for (const i of CHAIRS) if (!this.seats[i] && this.bench.length) this.seats[i] = this.bench.shift()!;
    this.face();
  }
  /** De dos, siempre enfrente: con otro color, una de las dos personas correría más peligro que la otra. */
  private face(keep?: number) {
    const taken = [0, 1, 2, 3].filter((i) => this.seats[i]);
    if (taken.length !== 2 || (taken[0] + taken[1]) % 2 === 0) return;
    const stay = keep ?? taken[0], other = taken.find((i) => i !== stay)!;
    this.seats[(stay + 2) % 4] = this.seats[other];
    this.seats[other] = null;
  }
  /** Otras parejas: el primer color se queda y los otros tres dan una vuelta. */
  swirl() {
    this.sit();
    const [a, b, c, d] = this.seats;
    this.seats = [a, c, d, b];
    this.face();
  }
  /** Alguien escoge color; quien lo tenía pasa al suyo. */
  move(id: string, at: number) {
    this.sit();
    const from = this.seats.indexOf(id);
    if (!Number.isInteger(at) || at < 0 || at > 3 || from === at || (from < 0 && !this.bench.includes(id))) return;
    const other = this.seats[at];
    this.seats[at] = id;
    if (from >= 0) this.seats[from] = other;
    else this.bench = this.bench.flatMap((x) => (x === id ? other ?? [] : x));
    this.face(at);
  }
  free(at: number) { this.sit(); return at >= 0 && at < 4 && this.seats[at] === null; }

  /** Quien juega con ese color. En parejas, si alguien se va, su pareja lleva los dos. */
  private at(c: number): Player | undefined { return this.t.get(this.seats[c]); }
  private seatOf(id: string) { return this.seats.indexOf(id); }
  /** Los colores con fichas en la mesa. */
  private get colors() { return [0, 1, 2, 3].filter((c) => this.m?.board.at[c].length); }
  private side(c: number) { return this.pairs ? c % 2 : c; }
  /** Entre cuántos bandos se juega con esta gente. */
  camps(people: Player[]) { return new Set(people.flatMap((p) => { const c = this.seatOf(p.id); return c < 0 ? [] : this.side(c); })).size; }
  /** Lo que lleva andado un bando. */
  private walked(side: number) { return this.m ? this.m.board.at.reduce((n, row, c) => (this.side(c) === side ? n + row.reduce((a, s) => a + s, 0) : n), 0) : 0; }
  private tally() { for (const p of this.t.players) { const c = this.seatOf(p.id); p.in = c >= 0; p.score = c < 0 ? 0 : this.walked(this.side(c)); } }
  private home(c: number) { return this.m!.board.at[c].every((s) => s === GOAL); }
  /** De quién son las fichas que se mueven: con las suyas ya en la meta, tira por su pareja. */
  private who(c: number) { return this.pairs && this.home(c) ? (c + 2) % 4 : c; }

  // ───────── La partida ─────────

  start() {
    this.seats = [0, 1, 2, 3].map((i) => this.seats[i] ?? null);
    this.sit(true);
    // Se juega con quienes están. A quien se le fue la señal se le guarda sitio entre quienes esperan.
    const here = (id: string | null): id is string => !!this.t.get(id)?.connected, away = this.seats.filter((id) => id && !here(id)) as string[], wait = this.bench.filter(here);
    this.bench = this.bench.filter((id) => !here(id));
    this.seats = this.seats.map((id) => (here(id) ? id : null));
    for (const i of CHAIRS) if (!this.seats[i] && wait.length) this.seats[i] = wait.shift()!;
    this.bench = [...wait, ...away, ...this.bench];
    this.face();
    this.pairs = this.wish && this.seats.every(Boolean);
    this.naps.clear();
    this.falls = 0;
    const in4 = (f: (c: number) => number[]) => [0, 1, 2, 3].map((c) => (this.seats[c] ? f(c) : []));
    const board: Board = { at: in4(() => Array(this.tokens).fill(HOME)), since: in4(() => Array(this.tokens).fill(0)), pairs: this.pairs };
    // Cada quien tira un dado, y sale el más alto. Si empatan arriba, tiran otra vez.
    let first: number[], top: number;
    do { first = this.seats.map((id) => (id ? this.die() : 0)); top = Math.max(...first); } while (first.filter((x) => x === top).length > 1);
    this.m = { key: ++this.key, n: 0, board, hand: { left: [], bonus: [], wall: false }, turn: first.indexOf(top), first, roll: null, streak: 0, again: false, tries: 0, mover: null, both: false, last: null, stage: 'tira' };
    this.base = structuredClone(board);
    this.t.deltas = [];
    this.tally();
    this.t.save();
    this.t.go('first', T.first, () => this.turn(this.m!.turn));
  }
  private die() { return 1 + Math.floor(this.t.rnd() * 6); }

  /** Le toca a un color. */
  private turn(c: number) {
    const m = this.m!;
    Object.assign(m, { turn: c, streak: 0, again: false, tries: 0, mover: null, both: false, roll: null, hand: { left: [], bonus: [], wall: false } });
    this.base = structuredClone(m.board);
    this.throw();
  }
  private next() {
    const c = this.m!.turn, all = this.colors;
    this.turn(all.find((x) => x > c) ?? all[0]);
  }

  /** Cuánto se espera a quien le toca. */
  private wait(full: number, back: boolean) {
    const p = this.at(this.m!.turn);
    this.hurried = !p?.connected || (this.naps.get(p.id) ?? 0) >= ASLEEP;
    return !p ? T.gone : back ? T.back : this.hurried ? T.away : full;
  }
  private doze() { const p = this.at(this.m!.turn); if (p) this.naps.set(p.id, (this.naps.get(p.id) ?? 0) + 1); }
  private throw(back = false) {
    this.m!.stage = 'tira';
    this.t.save();
    this.t.go('throw', this.wait(T.throw, back), () => { this.doze(); this.roll(); });
  }
  private roll() {
    const m = this.m!, two = this.dice === 2, roll = two ? [this.die(), this.die()] : [this.die()];
    m.roll = roll;
    m.n++;
    m.tries++;
    m.again = two ? roll[0] === roll[1] : roll[0] === 6;
    m.streak = m.again ? m.streak + 1 : 0;
    const p = this.at(m.turn), who = this.who(m.turn);
    if (p && m.again) p.stats.doubles++;
    if (m.streak === 3) return this.t.go('tumble', T.tumble, () => this.burn());
    // Con un dado, el seis cuenta siete cuando ya no queda ninguna en casa.
    m.hand = { left: !two && roll[0] === 6 && !m.board.at[who].includes(HOME) ? [7] : [...roll], bonus: [], wall: m.again && walls(m.board, who).length > 0 };
    m.stage = 'mueve';
    this.t.save();
    this.t.go('tumble', T.tumble, () => this.choose());
  }
  /** La tercera seguida: la última que movió vuelve a casa, salvo que ya esté en su pasillo o en la meta. */
  private burn() {
    const m = this.m!, [c, i] = m.mover ?? [0, 0], from = m.mover ? m.board.at[c][i] : HOME;
    m.again = false;
    m.hand = { left: [], bonus: [], wall: false };
    m.last = null;
    if (from > HOME && from <= GATE) {
      m.board.at[c][i] = HOME;
      m.board.since[c][i] = ++m.n;
      m.last = { n: m.n, c, i, from, to: HOME, count: 0, eats: null, auto: true };
      this.tally();
    }
    this.t.go('burn', T.burn, () => this.next());
  }

  /** Lo que queda por contar: si hay algo que decidir, decide quien tiró; si no, se mueve solo. */
  private choose(back = false) {
    const m = this.m!, who = this.who(m.turn);
    m.stage = 'mueve';
    if (spent(m.hand)) return this.close();
    const all = options(m.board, who, m.hand), same = m.both && !m.hand.bonus.length ? all.find((o) => o.go.c === m.mover![0] && o.go.i === m.mover![1]) : undefined;
    m.both = false;
    if (!all.length) {
      const { bonus } = m.hand;
      m.hand = drop(m.hand);
      // Ningún dado sirvió, o no hay quien cuente el premio: se ve un momento y se sigue.
      return this.t.go('stuck', bonus.length || m.last?.n !== m.n ? T.stuck : T.stuck * 0.7, () => this.choose());
    }
    if (same) return this.hop(same, false);
    const one = only(m.board, who, m.hand);
    if (one) return this.hop(one, true);
    this.t.save();
    this.t.go('move', this.wait(T.move, back), () => { this.doze(); this.hop(think(m.board, who, m.hand), true); });
  }
  private hop(o: Option, auto: boolean) {
    const m = this.m!, { c, i, from, to, n, eats } = o.go, p = this.at(m.turn);
    const lost = eats ? m.board.at[eats[0]][eats[1]] : 0;
    m.n++;
    Object.assign(m, play(m.board, m.hand, o, m.n));
    m.mover = [c, i];
    m.last = { n: m.n, c, i, from, to, count: n, eats: eats && { c: eats[0], i: eats[1], from: lost }, auto };
    if (eats) {
      if (p) p.stats.bites++;
      const q = this.at(eats[0]);
      if (q) q.stats.bitten++;
    }
    this.tally();
    const won = this.home(c) && (!this.pairs || this.home((c + 2) % 4));
    if (won) m.stage = 'gana';
    this.t.save();
    this.t.go('walk', stride(o.go), () => (won ? this.crown() : this.choose()));
  }
  /** Se acabó la tirada: repite, prueba otra vez a salir o le toca a quien sigue. */
  private close() {
    const m = this.m!, who = this.who(m.turn);
    const { stats } = this.at(m.turn) ?? {};
    if (stats && !m.again && walls(m.board, who).length) stats.walls++;
    if (m.again) return this.throw();
    if (this.dice === 1 && m.tries < TRIES && m.streak === 0 && !m.mover && m.board.at[who].every((s) => s === HOME || s === GOAL)) return this.throw();
    this.next();
  }
  private crown() { this.t.go('crown', T.crown, () => this.t.toPodium()); }

  // ───────── Lo que hace cada quien ─────────

  act(p: Player, a: Action) {
    const { m } = this;
    if (!m || this.seats[m.turn] !== p.id) return;
    if (a.type === 'roll' && this.t.phase === 'throw') {
      this.naps.delete(p.id);
      this.roll();
    } else if (a.type === 'hop' && this.t.phase === 'move' && a.n === m.n) {
      // `n` dice con qué tablero se eligió: un toque que llega tarde no mueve otra cosa.
      const who = this.who(m.turn), row = m.board.at[who];
      const o = options(m.board, who, m.hand).find((x) => row[x.go.i] === row[a.i] && x.go.n === a.count);
      if (!o) return;
      this.naps.delete(p.id);
      m.both = a.both === true && m.hand.left.length === 2 && !m.hand.bonus.length;
      this.hop(row[a.i] === HOME ? o : { ...o, go: { ...o.go, i: a.i } }, false);
    }
  }
  draft() { /* Aquí nadie escribe. */ }
  /** A quien le toca se le fue la señal, o volvió: se le espera menos o se le da su tiempo entero. */
  check() {
    const { phase } = this.t;
    if (!this.m || (phase !== 'throw' && phase !== 'move')) return;
    const p = this.at(this.m.turn), awake = !!p?.connected && (this.naps.get(p.id) ?? 0) < ASLEEP;
    if (this.hurried !== awake) return;
    if (phase === 'throw') this.throw();
    else this.choose();
  }
  done() { return false; }
  busy() { return false; }

  /** Quien se va recoge sus fichas. En parejas las lleva su pareja, que juega con los dos colores. */
  left(id: string) {
    const { m } = this;
    if (!m) return;
    const mine = [0, 1, 2, 3].filter((c) => this.seats[c] === id);
    for (const c of mine) {
      const mate = this.pairs ? this.at((c + 2) % 4) : undefined;
      this.seats[c] = mate?.id ?? null;
      if (!mate) { m.board.at[c] = []; m.board.since[c] = []; if (this.base) { this.base.at[c] = []; this.base.since[c] = []; } }
    }
    this.sit();
    this.tally();
    if (m.stage === 'gana' || !mine.includes(m.turn)) return;
    if (this.seats[m.turn]) return this.check();
    this.next();
  }
  /** El turno se repite desde el principio. */
  annul() {
    const { m } = this;
    if (!m || m.stage === 'gana') return;
    if (this.base) m.board = structuredClone(this.base);
    m.last = null;
    m.n++;
    this.tally();
    this.turn(m.turn);
  }
  finish() { this.t.toPodium(); }
  /** Si hay gente esperando, entra por quienes iban detrás. */
  reset() {
    this.seats = this.seats.map((id, i) => (this.seats.indexOf(id) === i ? id : null));
    const order = [0, 1, 2, 3].filter((c) => this.at(c)).sort((a, b) => this.walked(this.side(a)) - this.walked(this.side(b))), best = order.length ? this.side(order[order.length - 1]) : -1;
    const wait = this.bench.filter((id) => this.t.get(id)?.connected);
    for (const c of order.filter((x) => this.side(x) !== best).slice(0, wait.length)) {
      const next = wait.shift()!;
      this.bench = [...this.bench.filter((id) => id !== next), this.seats[c]!];
      this.seats[c] = next;
    }
    this.m = null;
    this.base = null;
    this.pairs = false;
  }
  rescue() {
    if (++this.falls > 3 || !this.m) return this.finish();
    if (this.m.stage === 'gana') return this.crown();
    this.annul();
  }

  /** Primero quien llevó todas a la meta; después, quien haya andado más. En parejas, el puesto es de las dos personas. Quien se fue ya no compite. */
  place(id: string) {
    const c = this.seatOf(id), mine = this.walked(this.side(c));
    return c < 0 ? 0 : 1 + new Set(this.colors.filter((x) => this.at(x)).map((x) => this.side(x)).filter((s) => this.walked(s) > mine)).size;
  }
  /** Cuántas fichas le faltan a alguien por llegar, y cuántas llegaron; en parejas, entre los dos colores. */
  missing(id: string) { return this.tokensOf(id).length - this.arrived(id); }
  arrived(id: string) { const c = this.seatOf(id); return c < 0 || !this.m ? 0 : inGoal(this.m.board.at, this.pairs, c); }
  private tokensOf(id: string) { const c = this.seatOf(id); return c < 0 || !this.m ? [] : this.colors.filter((x) => this.side(x) === this.side(c)).flatMap((x) => this.m!.board.at[x]); }
  /** A quién le toca tirar, y un número que cambia en cada turno. */
  get playing(): { id: string; n: string } | null { const { m } = this, id = m && this.seats[m.turn]; return m && id ? { id, n: `${m.key}-${m.n}` } : null; }

  // ───────── Copia de seguridad ─────────

  save(): Saved { return structuredClone({ seats: this.seats, bench: this.bench, dice: this.dice, tokens: this.tokens, pairs: this.pairs, wish: this.wish, key: this.key, m: this.m }); }
  mark() { return null; }
  load(x: unknown) {
    const s = x as Saved | null | undefined;
    if (!s?.seats) return;
    Object.assign(this, structuredClone(s));
    this.base = this.m && structuredClone(this.m.board);
  }
  /** La partida sigue donde estaba, con unos segundos de más para que vuelvan todos. */
  resume() {
    const { m } = this;
    if (!m) return this.start();
    if (m.stage === 'gana') return this.crown();
    if (m.stage === 'mueve') return this.choose(true);
    this.throw(true);
  }

  // ───────── Lo que ve cada quien ─────────

  view(): ParchisView {
    this.sit();
    const { m } = this, lobby = this.t.phase === 'lobby', on = lobby ? null : m, sitting = this.seats.filter(Boolean).length;
    return {
      seats: [...this.seats], bench: [...this.bench], dice: this.dice, tokens: this.tokens, wish: this.wish, pairs: lobby ? this.wish && sitting === 4 : this.pairs,
      key: on?.key ?? 0, n: on?.n ?? 0, at: on?.board.at ?? this.seats.map((id) => (id ? Array(this.tokens).fill(HOME) : [])), since: on?.board.since ?? [],
      turn: on && this.t.phase !== 'podium' ? on.turn : null, first: on && this.t.phase === 'first' ? on.first : null,
      roll: on?.roll ?? null, left: on?.hand.left ?? [], bonus: on?.hand.bonus[0] ?? null, wall: !!on?.hand.wall, streak: on?.streak ?? 0,
      last: on?.last ?? null, won: on?.stage === 'gana' ? this.side(on.last?.c ?? on.turn) : null,
    };
  }

  awards(): Award[] {
    const people = this.t.players.filter((p) => this.seatOf(p.id) >= 0);
    const best = (icon: Award['icon'], title: string, value: (p: Player) => number, one: string, more: string) => {
      const top = [...people].sort((a, b) => value(b) - value(a))[0], n = top ? value(top) : 0;
      return n > 0 ? [{ icon, title, id: top.id, detail: `${n} ${n === 1 ? one : more}` }] : [];
    };
    return [
      ...best('comer', 'Buen diente', (p) => p.stats.bites, 'ficha comida', 'fichas comidas'),
      ...best('comido', 'Vuelta a casa', (p) => p.stats.bitten, 'ficha perdida', 'fichas perdidas'),
      ...best('muro', 'No pasa nadie', (p) => p.stats.walls, 'turno con barrera', 'turnos con barrera'),
      ...best('dobles', 'Dados de la suerte', (p) => p.stats.doubles, 'tirada repetida', 'tiradas repetidas'),
    ];
  }
}
