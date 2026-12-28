import { createHash } from 'node:crypto';
import type { Chess, ChessMove, Side } from '../../shared/ajedrez.ts';
import type { Draughts, DraughtsMove } from '../../shared/damas.ts';
import { CLOCKS, type Action, type Award, type DueloEnd, type DueloLast, type DueloView } from '../../shared/types.ts';
import type { Player } from '../game.ts';
import type { Edge, Engine, Table } from '../mesa.ts';

/** `idle`: lo que se espera por jugada sin reloj. `back`: lo mínimo que tiene quien piensa después de una caída. */
const T = { fists: 10000, colors: 3000, idle: 600000, back: 15000, over: 5600 };
/** Quien ofrece tablas y no se las aceptan no puede insistir hasta pasadas estas jugadas, contando las de los dos. */
const NAG = 10;
/** Las jugadas que se pueden devolver. */
const BACK = 8;

type Pos = Chess | Draughts;
/** Lo que hace una jugada: cómo queda el tablero, por dónde pasó la pieza, lo que se comió y si se coronó. */
export interface Step<P> { pos: P; path: number[]; eats: number[]; crown: boolean }
/** Lo que cada quien ha hecho en la partida, para los premios. */
export interface Deeds { eaten: number; checks: number; crowned: number; chain: number; blows: number; spent: number; moves: number }
const deeds = (): Deeds => ({ eaten: 0, checks: 0, crowned: 0, chain: 0, blows: 0, spent: 0, moves: 0 });

/** Lo que cambia con cada jugada, y vuelve atrás si se devuelve. `ids`: qué pieza hay en cada casilla, o -1. */
interface Frame<P> { pos: P; ids: number[]; seen: Record<string, number>; left: [number, number]; last: DueloLast | null; eaten: string; moves: number; deeds: [Deeds, Deeds] }
interface Match<P> extends Frame<P> {
  key: number;
  /** Cambia con cada cosa que pasa en el tablero: un toque que llega tarde no mueve otra pieza. */
  n: number;
  clock: number;
  offer: Side | null;
  /** En qué jugada ofreció tablas cada quien por última vez. */
  asked: [number, number];
  /** Quién pide que le devuelvan su última jugada, y en qué momento la pidió cada quien por última vez: una sola vez por jugada. */
  plea: Side | null; begged: [number, number];
  picker: string | null; hand: number | null;
  won: Side | null; end: DueloEnd | null;
  stage: 'manos' | 'color' | 'piensa' | 'acaba';
}
export interface Saved<P> { seats: (string | null)[]; bench: string[]; minutes: number; key: number; before: string[] | null; tally: Record<string, Record<string, number>>; stay: Record<string, number>; m: Match<P> | null; extra: unknown }

/**
 * Damas y ajedrez: dos personas con un tablero en medio, cada una con su reloj. Quien gana se queda, y quien espera reta.
 * Aquí está la mesa; las reglas de cada juego las pone su clase.
 */
export abstract class Duelo<P extends Pos> implements Engine {
  abstract readonly label: string;
  readonly edges: Edge[] = [];
  readonly champion = null;
  readonly queue = true;
  protected t: Table;
  /** Los minutos de cada quien, o cero: sin reloj. */
  minutes: number;
  /** Los dos sitios de la mesa; con la partida empezada, las blancas y las negras. */
  protected seats: (string | null)[] = [null, null];
  protected bench: string[] = [];
  private key = 0;
  protected m: Match<P> | null = null;
  /** Quiénes llevaron las blancas y las negras la última vez. */
  private before: string[] | null = null;
  /** Lo que se ha ganado hoy cada pareja, el uno al otro, y las partidas seguidas que lleva cada quien en la mesa. */
  private tally: Record<string, Record<string, number>> = {};
  private stay: Record<string, number> = {};
  private past: Frame<P>[] = [];
  private falls = 0;

  constructor(t: Table, minutes: number) { this.t = t; this.minutes = minutes; }

  // ───────── Lo que pone cada juego ─────────

  /** El tablero del principio. */
  protected abstract fresh(): P;
  /** La misma posición se llama igual. */
  protected abstract name(p: P): string;
  /** Hace esa jugada, si vale. */
  protected abstract step(p: P, a: Extract<Action, { type: 'piece' }>): Step<P> | null;
  /** ¿Se acabó, al llegarle el turno a quien juega? `won` es nulo si son tablas. */
  protected abstract verdict(p: P, times: number): { won: Side | null; end: DueloEnd } | null;
  /** ¿Quien juega puede reclamar tablas? */
  protected claims(_p: P, _times: number): boolean { return false; }
  /** Al caer la bandera, ¿a la otra parte le alcanzan las piezas para ganar? */
  protected canWin(_p: P, _side: Side): boolean { return true; }
  /** Lo propio de cada juego que hay que guardar, y lo que se ve. */
  protected keep(): unknown { return null; }
  protected recall(_x: unknown): void { /* Nada de más. */ }
  protected fresher(): void { /* Nada que preparar. */ }
  protected played(_side: Side, _before: P, _s: Step<P>): void { /* Nada que apuntar. */ }
  protected extra(): Pick<DueloView, 'size' | 'blow' | 'chance' | 'puff'> { return { size: 8, blow: false, chance: false, puff: null }; }
  /** Lo que solo hace un juego. */
  protected special(_side: Side, _a: Action): void { /* Nada de más. */ }
  abstract awards(): Award[];

  // ───────── Los puestos ─────────

  /** Pone al día la mesa. En la sala, quien llega ocupa el sitio libre; con la partida empezada, espera. */
  private sit(lobby = this.t.phase === 'lobby') {
    const here = new Set(this.t.players.map((p) => p.id));
    if (lobby) this.seats = [0, 1].map((i) => { const id = this.seats[i]; return id && here.has(id) && this.seats.indexOf(id) === i ? id : null; });
    this.bench = this.bench.filter((id) => here.has(id) && !this.seats.includes(id));
    for (const p of this.t.players) if (!this.seats.includes(p.id) && !this.bench.includes(p.id)) this.bench.push(p.id);
    if (lobby) for (const i of [0, 1]) if (!this.seats[i] && this.bench.length) this.seats[i] = this.bench.shift()!;
  }
  /** Cambian de sitio. */
  swirl() { this.sit(); this.seats.reverse(); }
  /** Alguien se sienta ahí; quien estaba pasa al sitio que deja libre. */
  move(id: string, at: number) {
    this.sit();
    const from = this.seats.indexOf(id);
    if ((at !== 0 && at !== 1) || from === at || (from < 0 && !this.bench.includes(id))) return;
    const other = this.seats[at];
    this.seats[at] = id;
    if (from >= 0) this.seats[from] = other;
    else this.bench = this.bench.flatMap((x) => (x === id ? other ?? [] : x));
  }
  free(at: number) { this.sit(); return (at === 0 || at === 1) && this.seats[at] === null; }
  protected sideOf(id: string): Side | null { const i = this.seats.indexOf(id); return i < 0 ? null : (i as Side); }
  private pair() { return [...this.seats].sort().join(' '); }

  // ───────── La partida ─────────

  start() {
    this.sit(true);
    // Se juega con quienes están. A quien se le fue la señal se le guarda sitio entre quienes esperan.
    const here = (id: string | null): id is string => !!this.t.get(id)?.connected, away = this.seats.filter((id): id is string => !!id && !here(id)), wait = this.bench.filter(here);
    this.bench = this.bench.filter((id) => !here(id));
    this.seats = this.seats.map((id) => (here(id) ? id : wait.shift() ?? null));
    this.bench = [...wait, ...away, ...this.bench];
    const [a, b] = this.seats as string[], old = this.before;
    this.past = [];
    this.falls = 0;
    const pos = this.fresh();
    let id = 0;
    this.m = {
      key: ++this.key, n: 0, pos, ids: [...pos.board].map((p) => (p === '.' ? -1 : id++)), seen: { [this.digest(pos)]: 1 }, clock: this.minutes, left: [this.minutes * 60000, this.minutes * 60000],
      last: null, eaten: '', moves: 0, deeds: [deeds(), deeds()], offer: null, asked: [-NAG, -NAG], plea: null, begged: [-1, -1], picker: null, hand: null, won: null, end: null, stage: 'manos',
    };
    this.fresher();
    this.score();
    this.t.deltas = [];
    // Quien ya jugó cambia de color. Entre dos que no han jugado, una persona esconde un peón en cada mano y la otra escoge.
    const known = old && [a, b].find((x) => old.includes(x));
    if (!known) return this.fists();
    const white = old.indexOf(known) === 1 ? known : known === a ? b : a;
    this.seats = [white, white === a ? b : a];
    this.colors();
  }
  private fists() {
    const m = this.m!;
    m.stage = 'manos';
    m.picker = this.seats[1];
    this.t.save();
    this.t.go('fists', T.fists, () => this.open(this.t.rnd() < 0.5 ? 0 : 1));
  }
  /** Se abre la mano: qué había no lo sabe nadie hasta ahora. */
  private open(hand: number) {
    const m = this.m!;
    m.hand = hand;
    if (this.t.rnd() < 0.5) this.seats.reverse();
    this.colors();
  }
  private colors() {
    const m = this.m!;
    m.stage = 'color';
    this.before = [...this.seats] as string[];
    this.score();
    this.t.save();
    this.t.go('colors', T.colors, () => this.think());
  }

  private digest(p: P) { return createHash('sha1').update(this.name(p)).digest('base64url').slice(0, 9); }
  private times() { return this.m!.seen[this.digest(this.m!.pos)] ?? 1; }

  /** Le toca a quien diga el tablero, si la partida no se acabó. */
  private think(back = false) {
    const m = this.m!, v = this.verdict(m.pos, this.times());
    m.stage = 'piensa';
    if (v) return this.close(v.won, v.end);
    this.t.save();
    this.t.go('think', m.clock ? Math.max(m.left[m.pos.turn], back ? T.back : 0) : T.idle, () => this.flag());
  }
  /** Se le acabó el tiempo. Si a la otra parte no le alcanzan las piezas para ganar, son tablas. */
  private flag() {
    const m = this.m!, rival: Side = m.pos.turn ? 0 : 1;
    if (m.clock) m.left[m.pos.turn] = 0;
    this.close(!m.clock || this.canWin(m.pos, rival) ? rival : null, 'tiempo');
  }
  private close(won: Side | null, end: DueloEnd) {
    const m = this.m!;
    Object.assign(m, { won, end, stage: 'acaba', offer: null, plea: null });
    if (won !== null && this.seats.every(Boolean)) { const score = (this.tally[this.pair()] ??= {}); score[this.seats[won]!] = (score[this.seats[won]!] ?? 0) + 1; }
    this.score();
    this.t.save();
    this.over();
  }
  private over() { this.t.go('over', T.over, () => this.t.toPodium()); }
  private score() { for (const p of this.t.players) { const s = this.sideOf(p.id); p.in = s !== null; p.score = s !== null && this.m?.end && this.m.won === s ? 1 : 0; } }

  // ───────── Lo que hace cada quien ─────────

  act(p: Player, a: Action) {
    const { m } = this, { phase } = this.t;
    if (!m) return;
    if (phase === 'fists') {
      if (a.type === 'hand' && p.id === m.picker && (a.value === 0 || a.value === 1)) this.open(a.value);
      return;
    }
    const side = this.sideOf(p.id);
    if (phase !== 'think' || side === null) return;
    if (a.type === 'resign') return this.close(side ? 0 : 1, 'rendido');
    if (a.type === 'draws') return this.draws(side, a.no === true);
    if (a.type === 'undo') return this.beg(side, a.no === true);
    if (side !== m.pos.turn) return;
    if (a.type !== 'piece') return this.special(side, a);
    if (a.n !== m.n || !Array.isArray(a.path) || !a.path.every(Number.isInteger)) return;
    const s = this.step(m.pos, a);
    if (s) this.advance(side, s);
  }
  private frame(): Frame<P> { const { pos, ids, seen, left, last, eaten, moves, deeds } = this.m!; return structuredClone({ pos, ids, seen, left, last, eaten, moves, deeds }); }
  private advance(side: Side, s: Step<P>) {
    const m = this.m!, was = m.pos, from = s.path[0], to = s.path[s.path.length - 1], rest = this.t.rest, mine = m.deeds[side];
    this.past = [...this.past.slice(1 - BACK), this.frame()];
    mine.spent += Math.max(0, (m.clock ? m.left[side] : T.idle) - rest);
    if (m.clock) m.left[side] = rest + CLOCKS[m.clock] * 1000;
    m.last = { path: s.path, eats: s.eats.map((at) => ({ at, p: was.board[at] })), crown: s.crown };
    m.eaten += s.eats.map((at) => was.board[at]).join('');
    const ids = [...m.ids];
    for (const at of s.eats) ids[at] = -1;
    if (from !== to) { ids[to] = m.ids[from]; ids[from] = -1; }
    this.shift(was, s, ids);
    Object.assign(m, { ids, pos: s.pos, moves: m.moves + 1, n: m.n + 1 });
    // Comer, mover un peón o coronar no tiene vuelta atrás: lo de antes ya no se puede repetir.
    if (this.fixed(s.pos)) m.seen = {};
    const k = this.digest(s.pos);
    m.seen[k] = (m.seen[k] ?? 0) + 1;
    mine.moves++; mine.eaten += s.eats.length; mine.chain = Math.max(mine.chain, s.eats.length); if (s.crown) mine.crowned++;
    // Mover es decir que no a unas tablas ofrecidas, y a devolver una jugada.
    if (m.offer !== side) m.offer = null;
    m.plea = null;
    this.played(side, was, s);
    this.think();
  }
  /** Quita una pieza que no se comió nadie. */
  protected remove(at: number, p: string, pos: P) {
    const m = this.m!;
    Object.assign(m, { pos, ids: m.ids.map((id, s) => (s === at ? -1 : id)), eaten: m.eaten + p, seen: { [this.digest(pos)]: 1 } });
  }
  /** Sigue pensando quien jugaba, con lo que le quede. */
  protected again() {
    const m = this.m!;
    if (m.clock) m.left[m.pos.turn] = this.t.rest;
    this.think();
  }
  /** Las demás piezas que se mueven con esa jugada: la torre, al enrocar. */
  protected shift(_was: P, _s: Step<P>, _ids: number[]): void { /* Ninguna. */ }
  /** ¿Ya no se puede volver a ninguna posición de antes? */
  protected abstract fixed(p: P): boolean;

  /** Ofrecer tablas, aceptarlas, no quererlas o reclamarlas. */
  private draws(side: Side, no: boolean) {
    const m = this.m!, rival: Side = side ? 0 : 1;
    if (no) { if (m.offer === rival) { m.offer = null; this.t.changed(); } return; }
    if (m.offer === rival) return this.close(null, 'acuerdo');
    if (side === m.pos.turn && this.claims(m.pos, this.times())) return this.close(null, this.times() >= 3 ? 'repetida' : 'jugadas');
    if (!this.may(side)) return;
    m.offer = side;
    m.asked[side] = m.moves;
    this.t.changed();
  }
  /** ¿Puede ofrecer tablas ahora? Antes de mover la primera vez no tiene sentido. */
  private may(side: Side) { const m = this.m!; return m.offer === null && m.moves > 1 && m.moves - m.asked[side] >= NAG; }

  /** Pedir que devuelvan la última jugada, que la otra parte diga que sí o que no. Un dedo que cae en la casilla de al lado pasa. */
  private beg(side: Side, no: boolean) {
    const m = this.m!, rival: Side = side ? 0 : 1;
    if (no) { if (m.plea === rival) { m.plea = null; this.t.changed(); } return; }
    if (m.plea === rival) return this.rewind(this.plies(rival));
    if (!this.mayUndo(side)) return;
    m.plea = side;
    m.begged[side] = m.n;
    this.t.changed();
  }
  /** Cuántas jugadas hay que deshacer para que vuelva a tocarle: la suya y, si ya le contestaron, la otra. */
  private plies(side: Side) { return this.m!.pos.turn === side ? 2 : 1; }
  private mayUndo(side: Side) { const m = this.m!; return m.plea === null && m.begged[side] !== m.n && m.moves >= this.plies(side) && this.past.length >= this.plies(side); }

  draft() { /* Aquí nadie escribe. */ }
  check() { /* Si falta alguien, la mesa se para sola. */ }
  done() { return false; }
  busy() { return false; }
  /** Dar por acabado el tiempo de quien piensa sería hacerle perder. */
  skip() { if (this.t.phase !== 'think') this.t.fire(); }

  /** Con menos de dos la mesa cierra la partida: por aquí solo pasa quien esperaba. */
  left() { this.sit(); }
  /** Se devuelve la última jugada. Quien está jugando no puede hacerlo por su cuenta: tiene que pedirlo. */
  annul(by?: Player) { if (!by || this.sideOf(by.id) === null) this.rewind(1); }
  /** Vuelve atrás, con el reloj como estaba. */
  private rewind(k: number) {
    const { m } = this;
    if (!m || m.stage !== 'piensa' || this.past.length < k) return;
    let f = this.past.pop()!;
    while (--k > 0) f = this.past.pop()!;
    // Hasta que se vuelva a mover no se pide otra vez: un «sí» repetido por mala señal contaría como otra petición.
    Object.assign(m, f, { n: m.n + 1, offer: null, plea: null, begged: [m.n + 1, m.n + 1] });
    this.fresher();
    this.think();
  }
  /** Si se corta antes de tiempo, gana quien sigue en la mesa; si siguen las dos personas, son tablas. */
  finish() {
    const { m } = this, here = ([0, 1] as Side[]).filter((s) => this.t.get(this.seats[s]));
    if (m && here.length === 1) { Object.assign(m, { won: here[0], end: 'solo', stage: 'acaba' }); this.score(); }
    else if (m && !m.end) Object.assign(m, { won: null, end: 'corte', stage: 'acaba' });
    this.t.toPodium();
  }
  /** Quien gana se queda. Quien pierde deja el sitio si alguien espera; con tablas, lo deja quien lleva más partidas seguidas. */
  reset() {
    const { m } = this, wait = this.bench.filter((id) => this.t.get(id)?.connected), many = (s: number) => this.stay[this.seats[s] ?? ''] ?? 0;
    for (const id of this.seats) if (id) this.stay[id] = (this.stay[id] ?? 0) + 1;
    if (m?.end && wait.length) {
      const out = m.won !== null ? 1 - m.won : many(1) > many(0) ? 1 : 0, id = this.seats[out], next = wait[0];
      this.seats[out] = next;
      this.bench = [...this.bench.filter((x) => x !== next), ...(id ? [id] : [])];
      if (id) delete this.stay[id];
    }
    this.m = null;
    this.past = [];
  }
  rescue() {
    const { m } = this;
    if (++this.falls > 3 || !m) return this.finish();
    this.resume();
  }

  /** Quien se va pierde, aunque ya hubiera ganado. */
  place(id: string) {
    const side = this.sideOf(id), { m } = this;
    if (side === null) return 0;
    if (!m?.end) return 1;
    return m.won === null || m.won === side || !this.t.get(this.seats[m.won]) ? 1 : 2;
  }
  /** Acabó en tablas: no ganó nadie. */
  get even() { return !!this.m?.end && this.m.won === null; }
  /** Cómo acabó, para contarlo. */
  get outcome() { const { m } = this; return m && { won: m.won, end: m.end, moves: Math.ceil(m.moves / 2), deeds: m.deeds, seats: this.seats }; }
  /** A quién le toca, y un número que cambia en cada jugada. */
  get playing(): { id: string; n: string } | null { const { m } = this, id = m && this.seats[m.pos.turn]; return m && id ? { id, n: `${m.key}-${m.n}` } : null; }

  // ───────── Copia de seguridad ─────────

  save(): Saved<P> { return structuredClone({ seats: this.seats, bench: this.bench, minutes: this.minutes, key: this.key, before: this.before, tally: this.tally, stay: this.stay, m: this.m, extra: this.keep() }); }
  mark() { return null; }
  load(x: unknown) {
    const s = x as Saved<P> | null | undefined;
    if (!s?.seats) return;
    const { extra, ...rest } = structuredClone(s);
    Object.assign(this, rest);
    this.recall(extra);
  }
  /** La partida sigue donde estaba. */
  resume() {
    const { m } = this;
    if (!m) return this.start();
    if (m.stage === 'manos') return this.fists();
    if (m.stage === 'color') return this.colors();
    if (m.stage === 'acaba') return this.over();
    this.think(true);
  }

  // ───────── Lo que ve cada quien ─────────

  view(): DueloView {
    this.sit();
    const { m } = this, { phase } = this.t, on = phase === 'lobby' ? null : m, at: number[] = [];
    on?.ids.forEach((id, s) => { if (id >= 0) at[id] = s; });
    const many = on ? [...this.fresh().board].filter((p) => p !== '.').length : 0, score = this.tally[this.pair()] ?? {};
    return {
      seats: [...this.seats], bench: [...this.bench], minutes: on?.clock ?? this.minutes, ...this.extra(), key: on?.key ?? 0, n: on?.n ?? 0,
      picker: on && (phase === 'fists' || phase === 'colors') ? on.picker : null, hand: on?.hand ?? null,
      pos: on?.pos ?? null, at: Array.from({ length: many }, (_, id) => at[id] ?? -1), last: on?.last ?? null, eaten: on?.eaten ?? '',
      turn: on && phase === 'think' ? on.pos.turn : null, left: on ? [...on.left] : [], offer: on?.offer ?? null, claim: !!on && phase === 'think' && this.claims(on.pos, this.times()),
      plea: on?.plea ?? null, may: ([0, 1] as Side[]).map((s) => ({ draw: !!on && phase === 'think' && this.may(s), undo: !!on && phase === 'think' && this.mayUndo(s) })),
      won: on?.won ?? null, end: on?.end ?? null, tally: this.seats.map((id) => score[id ?? ''] ?? 0),
    };
  }
  /** Un premio para quien más haya hecho algo, si no van igualados. */
  protected best(icon: Award['icon'], title: string, value: (d: Deeds) => number, detail: (n: number) => string): Award[] {
    const { m } = this;
    if (!m) return [];
    const [a, b] = m.deeds.map(value), side = a > b ? 0 : 1, id = this.seats[side];
    return a === b || !id || !this.t.get(id) ? [] : [{ icon, title, id, detail: detail(Math.max(a, b)) }];
  }
}
export type { Chess, ChessMove, Draughts, DraughtsMove, Side };
