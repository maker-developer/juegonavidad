import type { Action, Award, DominoEnd, DominoPrize, DominoView } from '../../shared/types.ts';
import { ends, halves, HAND, inPairs, isDouble, lay, pips, SET, sideOf, sides, sum, type Laid, type Side } from '../../shared/domino.ts';
import type { Player } from '../game.ts';
import type { Edge, Engine, Table } from '../mesa.ts';
import { doubles, think } from './jugada.ts';

/** `away`: lo que se espera la jugada de quien está sin señal. `gone`: la de quien se fue, que la hace el juego enseguida. */
const T = { deal: 4600, tile: 25000, away: 7000, gone: 1500, draw: 1000, again: 640, pass: 1500, count: 12000, back: 33000 };
export const DOMINO_PRIZE = 25;
/** Con tantos dobles en una mano se vuelve a repartir. */
const HEAVY = 5;
/** Tras tantos turnos seguidos sin jugar, a esa persona se le espera menos. */
const ASLEEP = 2;
/** En la sala, el segundo en llegar se sienta enfrente. */
const CHAIRS = [0, 2, 1, 3];
/** Con qué se abre la primera mano: el doble más alto que haya salido o, sin dobles, la ficha más alta. De cuatro siempre es el doble seis. */
const opener = (all: number[]) => [...all].sort((a, b) => Number(isDouble(b)) - Number(isDouble(a)) || pips(b) - pips(a) || b - a)[0];

interface Play { seat: number; tile: number; side: Side; n: number; auto: boolean }
interface Hand {
  /** Cambia con cada reparto, también si la mano se anula. */
  key: number; lead: number;
  /** La ficha con la que se abre la primera mano. */
  must: number | null;
  /** Lo que no se repartió, y quién robó la última vez, en qué jugada y cuántas lleva. */
  pool: number[]; drew: { seat: number; n: number; k: number } | null;
  hands: number[][]; line: Laid[]; turn: number; plays: number;
  /** Cuántos llevan pasando seguidos, y a qué números ha pasado cada puesto. */
  still: number; voids: number[][];
  /** Quien tiene el turno ya pasó: si el servidor se cae justo ahí, no pasa dos veces. */
  passing: boolean;
  last: Play | null;
  /** Lo que valió aparte en esta mano. */
  prizes: DominoPrize[];
  end: DominoEnd | null;
}
interface Saved { pairs?: boolean; seats: (string | null)[]; bench: string[]; marks: number[]; base: number[]; n: number; goal: number; prizes: boolean; sheet: number[][]; h: Hand | null }

/**
 * Dominó con el doble seis y siete fichas por persona. De cuatro se juega en parejas, con quien está enfrente. Entre dos o tres, cada
 * quien por su cuenta: lo que no se reparte queda en el pozo y quien no lleva roba hasta que le sirva. El turno va a la derecha.
 * Gana la mano quien suelta su última ficha o, si nadie puede jugar, quien tenga menos puntos.
 * Si alguien se va, sus fichas se siguen jugando solas hasta que acaba la mano; en el siguiente reparto se rehace la mesa.
 */
export class Domino implements Engine {
  readonly label = 'domino';
  readonly edges: Edge[] = [];
  readonly champion = null;
  readonly queue = true;
  private t: Table;
  pairs = true;
  goal = 100;
  /** Capicúa, pase de salida y paso corrido, que no en todas partes se pagan. */
  prizes = false;
  private seats: (string | null)[] = [null, null, null, null];
  /** Quienes esperan su turno para sentarse, por orden. */
  private bench: string[] = [];
  marks: number[] = [0, 0];
  /** Cómo iba el marcador al empezar la mano, por si se anula. */
  private base: number[] = [0, 0];
  private n = 0;
  sheet: number[][] = [];
  private h: Hand | null = null;
  private seen = new Set<string>();
  private naps = new Map<string, number>();
  /** A quien le toca se le espera menos: está sin señal, o lleva varios turnos sin jugar. */
  private hurried = false;
  private falls = 0;

  constructor(t: Table) { this.t = t; }

  // ───────── Los puestos ─────────

  /** Pone al día los puestos con la gente que hay: en la sala, quien llega ocupa el primero libre; con la partida empezada, espera. */
  private sit(lobby = this.t.phase === 'lobby') {
    const here = new Set(this.t.players.map((p) => p.id));
    // A media partida, el puesto de quien se fue sigue siendo suyo hasta que se reparte otra vez.
    if (lobby) this.seats = this.seats.map((id) => (id && here.has(id) ? id : null));
    this.bench = this.bench.filter((id) => here.has(id) && !this.seats.includes(id));
    for (const p of this.t.players) if (!this.seats.includes(p.id) && !this.bench.includes(p.id)) this.bench.push(p.id);
    if (lobby) for (const i of CHAIRS) if (!this.seats[i] && this.bench.length) this.seats[i] = this.bench.shift()!;
  }
  /** Otras parejas: el primer puesto se queda y los otros tres dan una vuelta. En tres toques salen las tres que hay. */
  swirl() {
    this.sit();
    const [a, b, c, d] = this.seats;
    this.seats = [a, c, d, b];
  }
  /** Sienta a alguien en un puesto; quien lo tenía pasa al suyo. */
  move(id: string, at: number) {
    this.sit();
    const from = this.seats.indexOf(id);
    if (!Number.isInteger(at) || at < 0 || at > 3 || from === at || (from < 0 && !this.bench.includes(id))) return;
    const other = this.seats[at];
    this.seats[at] = id;
    if (from >= 0) this.seats[from] = other;
    else this.bench = this.bench.flatMap((x) => (x === id ? other ?? [] : x));
  }
  free(at: number) { this.sit(); return at >= 0 && at < 4 && this.seats[at] === null; }

  private at(seat: number): Player | undefined { return this.t.get(this.seats[seat]); }
  private seatOf(id: string) { return this.seats.indexOf(id); }
  private side(seat: number) { return sideOf(this.pairs, seat); }
  /** ¿Queda alguien en ese lado? Los puntos de quien se fue ya no compiten. */
  private alive(side: number) { return this.seats.some((_, i) => this.side(i) === side && this.at(i)); }
  /** Entre cuántos lados se juega con esta gente. */
  camps(people: Player[]) { return new Set(people.flatMap((p) => { const s = this.seatOf(p.id); return s < 0 ? [] : this.side(s); })).size; }
  /** La primera persona que espera, si está. */
  private call(): string | undefined {
    const id = this.bench.find((x) => this.t.get(x)?.connected);
    if (id) this.bench = this.bench.filter((x) => x !== id);
    return id;
  }
  /** Quién juega la mano que viene: en el sitio de quien se fue se sienta quien estaba esperando. */
  private fill() {
    this.sit();
    if (this.pairs) {
      for (let i = 0; i < 4; i++) if (!this.at(i)) this.seats[i] = this.call() ?? null;
      // Falta alguien y nadie espera puesto: se acaban las parejas y cada quien sigue por su cuenta, con los puntos de la suya.
      if (this.seats.includes(null)) {
        const carry = (row: number[]) => this.seats.map((_, i) => row[this.side(i)] ?? 0), [marks, sheet] = [carry(this.marks), this.sheet.map(carry)];
        Object.assign(this, { marks, sheet, pairs: false });
      }
    }
    if (!this.pairs) this.gather();
    this.tally();
  }
  /** Por su cuenta juega quien esté, hasta cuatro; quien llega entra a cero. */
  private gather() {
    const stay = this.seats.map((_, i) => i).filter((i) => this.at(i)), fresh: string[] = [];
    while (stay.length + fresh.length < 4) { const id = this.call(); if (!id) break; fresh.push(id); }
    // Cada puesto se lleva sus puntos y su columna de la libreta.
    const keep = (row: number[]) => [...stay.map((i) => row[i] ?? 0), ...fresh.map(() => 0)];
    this.marks = keep(this.marks);
    this.sheet = this.sheet.map(keep);
    this.seats = [...stay.map((i) => this.seats[i]), ...fresh];
  }
  /** Los puntos son de la pareja, si la hay; quien mira no tiene, y si se va no pierde nada. */
  private tally() {
    for (const p of this.t.players) { const s = this.seatOf(p.id); p.in = s >= 0; p.score = s < 0 ? 0 : this.marks[this.side(s)]; }
  }

  // ───────── La mano ─────────

  start() {
    this.seats = [0, 1, 2, 3].map((i) => this.seats[i] ?? null);
    this.sit(true);
    // Se juega con quienes están. A quien se le fue la señal se le guarda sitio entre quienes esperan.
    const here = (id: string | null): id is string => !!this.t.get(id)?.connected, all = [...this.seats, ...this.bench];
    this.pairs = inPairs(all.filter(here).length);
    if (this.pairs) {
      const wait = this.bench.filter(here);
      this.seats = this.seats.map((id) => (here(id) ? id : wait.shift()!));
    } else this.seats = all.filter(here);
    this.bench = all.filter((id): id is string => !!id && !this.seats.includes(id));
    this.marks = this.pairs ? [0, 0] : this.seats.map(() => 0);
    this.n = 0;
    this.sheet = [];
    this.h = null;
    this.naps.clear();
    this.falls = 0;
    this.tally();
    this.next();
  }

  private next(): void {
    if (this.t.empty('deal', () => this.next())) return;
    const marks = this.marks.filter((_, side) => this.alive(side)), top = Math.max(...marks);
    if (top >= this.goal && marks.filter((x) => x === top).length === 1) return this.t.toPodium();
    const end = this.h?.end;
    this.n++;
    this.deal(end ? end.next : null);
  }

  /** `lead`: quien sale, o nadie si lo decide el doble más alto. */
  private deal(lead: number | null) {
    const who = lead === null ? null : this.seats[lead];
    this.fill();
    // Al irse alguien se corren los puestos: sale la misma persona o, si es la que se fue, quien quedó en su lugar.
    if (lead !== null && !this.pairs) { const at = this.seats.indexOf(who); lead = at < 0 ? lead % this.seats.length : at; }
    this.t.deltas = [];
    this.base = [...this.marks];
    let hands: number[][], pool: number[];
    do {
      const deck = this.t.shuffle(SET);
      hands = this.seats.map((_, i) => deck.slice(i * HAND, (i + 1) * HAND));
      pool = deck.slice(hands.length * HAND);
    } while (hands.some((h) => doubles(h) >= HEAVY));
    const must = lead === null ? opener(hands.flat()) : null, first = lead ?? hands.findIndex((h) => h.includes(must!));
    this.h = { key: (this.h?.key ?? 0) + 1, lead: first, must, pool, drew: null, hands, line: [], turn: first, plays: 0, still: 0, voids: hands.map(() => []), passing: false, last: null, prizes: [], end: null };
    this.seen.clear();
    this.t.save();
    this.t.go('deal', T.deal, () => this.turn(first));
  }

  private can(seat: number, h: Hand) { return h.hands[seat].some((t) => (h.must === null || t === h.must) && sides(t, h.line).length > 0); }

  /** Le toca a un puesto. Si no lleva, roba o, sin pozo, pasa. Lo hace el juego: todos lo ven y sigue el de su derecha. */
  private turn(seat: number) {
    const h = this.h!;
    h.turn = seat;
    h.passing = false;
    this.t.deltas = [];
    if (this.can(seat, h)) return this.ask(false);
    if (h.pool.length) return this.draw(seat);
    h.passing = true;
    const p = this.at(seat);
    h.still++;
    h.voids[seat] = [...new Set([...h.voids[seat], ...ends(h.line)!])];
    if (p) p.stats.knocks++;
    if (h.still === 1 && h.last) { const q = this.at(h.last.seat); if (q) q.stats.forced++; }
    if (this.prizes && this.pairs) {
      if (h.plays === 1 && h.still === 1) this.prize('salida', h.lead);
      if (h.still === 3) this.prize('corrido', h.last!.seat);
    }
    this.t.go('pass', h.prizes.some((x) => x.n === h.plays && x.still === h.still) ? T.pass + 1100 : T.pass, () => this.turn(this.after(seat)));
  }
  private after(seat: number) { return (seat + 1) % this.seats.length; }
  /** Roba una a la vista de todos, y otra, hasta que alguna le sirva. */
  private draw(seat: number) {
    const h = this.h!, more = h.drew?.seat === seat && h.drew.n === h.plays;
    h.hands[seat].push(h.pool.pop()!);
    h.drew = { seat, n: h.plays, k: more ? h.drew!.k + 1 : 1 };
    this.t.save();
    this.t.go('draw', more ? T.again : T.draw, () => this.turn(seat));
  }
  private ask(back: boolean) {
    const h = this.h!, p = this.at(h.turn);
    this.hurried = !p?.connected || (this.naps.get(p.id) ?? 0) >= ASLEEP;
    this.t.go('tile', !p ? T.gone : back ? T.back : this.hurried ? T.away : T.tile, () => {
      if (p) this.naps.set(p.id, (this.naps.get(p.id) ?? 0) + 1);
      this.auto();
    });
  }
  /** Nadie se queda esperando: si se acaba el tiempo, el juego pone una ficha buena por esa persona. */
  private auto() {
    const h = this.h!;
    const move = h.must !== null ? { tile: h.must, side: 1 as Side } : think({ seat: h.turn, hand: h.hands[h.turn], line: h.line, left: h.hands.map((x) => x.length), voids: h.voids, pairs: this.pairs }, this.t.rnd);
    this.put(h.turn, move.tile, move.side, true);
  }

  private put(seat: number, tile: number, side: Side, auto: boolean) {
    const h = this.h!, open = ends(h.line);
    const laid = lay(tile, side, h.line, seat, h.plays);
    h.line = side ? [...h.line, laid] : [laid, ...h.line];
    h.hands[seat] = h.hands[seat].filter((t) => t !== tile);
    h.last = { seat, tile, side, n: h.plays++, auto };
    h.still = 0;
    h.must = null;
    if (!h.hands[seat].length) {
      const [a, b] = halves(tile);
      if (this.prizes && open && !isDouble(tile) && open.includes(a) && open.includes(b)) this.prize('capicua', seat);
      return this.close('domino', seat);
    }
    // No queda ficha que case, ni en las manos ni en el pozo: la mesa está trancada y no hace falta que pasen todos.
    if (![...h.hands, h.pool].some((x) => x.some((t) => sides(t, h.line).length))) return this.close('tranque', seat);
    h.turn = this.after(seat);
    this.t.save();
    this.turn(h.turn);
  }
  private prize(kind: DominoPrize['kind'], seat: number) {
    const h = this.h!;
    h.prizes.push({ kind, seat, points: DOMINO_PRIZE, n: h.plays, still: h.still });
    this.gain(this.side(seat), DOMINO_PRIZE);
  }
  private gain(side: number, points: number) {
    this.marks[side] += points;
    this.tally();
  }

  private close(kind: 'domino' | 'tranque', seat: number) {
    const h = this.h!, count = h.hands.map(sum), all = count.reduce((n, x) => n + x, 0);
    // Los puntos de quien se fue y no dejó pareja cuentan para quien gane, pero ya no puede ganar.
    const totals = this.marks.map((_, side) => (this.alive(side) ? count.reduce((n, x, i) => (this.side(i) === side ? n + x : n), 0) : Infinity)), least = Math.min(...totals);
    // En el tranque gana quien tenga menos puntos. Si empatan, nadie anota y sale el siguiente.
    const winner = kind === 'domino' ? (this.alive(this.side(seat)) ? this.side(seat) : null) : totals.filter((x) => x === least).length > 1 ? null : totals.indexOf(least);
    const next = kind === 'domino' ? seat : winner === null ? this.after(h.lead) : count.map((_, i) => i).filter((i) => this.side(i) === winner).reduce((a, b) => (count[b] < count[a] ? b : a));
    h.end = { kind, seat, team: winner, count, points: winner === null ? 0 : all, next, marks: [...this.marks] };
    if (winner !== null) this.gain(winner, all);
    this.sheet = [...this.sheet, this.marks.map((x, i) => x - this.base[i])];
    const p = this.at(seat);
    if (p && kind === 'domino') { p.stats.outs++; if (h.prizes.some((x) => x.kind === 'capicua')) p.stats.caps++; }
    for (const [i, n] of count.entries()) { const q = this.at(i); if (q && winner !== null && this.side(i) !== winner) q.stats.stuck += n; }
    this.t.save();
    this.t.go('count', T.count, () => this.next());
  }
  /** La mano a medias no cuenta, tampoco lo que ya había valido aparte. */
  private undo() {
    this.marks = [...this.base];
    this.tally();
    this.t.deltas = [];
  }

  // ───────── Lo que hace cada quien ─────────

  act(p: Player, a: Action) {
    const h = this.h, seat = this.seatOf(p.id);
    if (!h) return;
    if (a.type === 'tile') {
      // `n` dice con qué mesa se eligió: un toque que llega tarde no pone una ficha pensada para otra jugada.
      if (this.t.phase !== 'tile' || seat !== h.turn || a.n !== h.plays || !h.hands[seat].includes(a.tile) || (h.must !== null && a.tile !== h.must)) return;
      const may = sides(a.tile, h.line);
      if (!may.length) return;
      this.naps.delete(p.id);
      this.put(seat, a.tile, may.includes(a.side) ? a.side : may[0], false);
    } else if (a.type === 'seen' && this.t.phase === 'count') {
      this.seen.add(p.id);
      if (!this.ready()) this.t.changed();
    }
  }
  /** Cuando ya vieron la cuenta quienes juegan, se reparte. */
  private ready() {
    const people = this.t.live().filter((p) => this.seatOf(p.id) >= 0);
    if (!people.length || !people.every((p) => this.seen.has(p.id))) return false;
    this.t.fire();
    return true;
  }
  draft() { /* Aquí nadie escribe. */ }
  check() {
    if (this.t.phase === 'count') return void this.ready();
    if (this.t.phase !== 'tile') return;
    // A quien le toca se le fue la señal: se le espera un poco y sigue la partida. Si vuelve a tiempo, tiene su turno entero.
    const p = this.at(this.h!.turn), awake = !!p?.connected && (this.naps.get(p.id) ?? 0) < ASLEEP;
    if (this.hurried === awake) this.ask(false);
  }
  done(p: Player) { return this.t.phase === 'count' && this.seen.has(p.id); }
  busy() { return false; }

  /** Su puesto se queda en la mesa hasta que se reparta otra vez, y sus fichas las juega el juego: de eso se da cuenta `check`. */
  left() { this.sit(); }
  annul() {
    if (!this.h || this.h.end) return;
    this.undo();
    this.deal(this.h.lead);
  }
  finish() {
    if (this.h && !this.h.end) this.undo();
    this.t.toPodium();
  }
  /** Quien pierde se levanta si hay gente esperando. */
  reset() {
    if (this.pairs && this.marks[0] !== this.marks[1]) {
      const lost = this.marks[0] < this.marks[1] ? 0 : 1;
      for (const i of [lost, lost + 2]) {
        const next = this.call();
        if (!next) break;
        const out = this.at(i);
        this.seats[i] = next;
        if (out) this.bench.push(out.id);
      }
    }
    // De vuelta a la sala, cada quien en el mismo lado de la mesa en que estaba.
    if (!this.pairs) { const [a, b, c = null, d = null] = this.seats; this.seats = this.seats.length > 2 ? [a, b, c, d] : [a, null, b, null]; }
    this.h = null;
    this.pairs = true;
    this.marks = [0, 0];
    this.base = [0, 0];
    this.sheet = [];
  }
  rescue() {
    if (++this.falls > 3) return this.finish();
    if (!this.h || this.h.end) return this.next();
    this.undo();
    this.deal(this.h.lead);
  }

  /** Cada pareja comparte puesto, y quien solo mira no tiene. */
  place(id: string) { const s = this.seatOf(id); return s < 0 ? 0 : 1 + this.marks.filter((x, side) => x > this.marks[this.side(s)] && this.alive(side)).length; }
  /** A quién le toca poner, y un número que cambia en cada jugada. */
  get playing(): { id: string; n: string } | null { const h = this.h, id = h && this.seats[h.turn]; return h && id ? { id, n: `${h.key}-${h.plays}` } : null; }

  // ───────── Copia de seguridad ─────────

  save(): Saved { return structuredClone({ pairs: this.pairs, seats: this.seats, bench: this.bench, marks: this.marks, base: this.base, n: this.n, goal: this.goal, prizes: this.prizes, sheet: this.sheet, h: this.h }); }
  mark() { return null; }
  load(x: unknown) {
    const s = x as Saved | null | undefined;
    if (!s?.seats) return;
    Object.assign(this, structuredClone(s));
    // Una copia de antes de que hubiera pozo.
    if (this.h) { this.h.pool ??= []; this.h.drew ??= null; }
  }
  /** La mano sigue donde estaba, con unos segundos de más para que vuelvan todos. */
  resume() {
    if (!this.h) return this.next();
    if (this.h.end) return this.t.go('count', T.count, () => this.next());
    if (this.h.passing) return this.turn(this.after(this.h.turn));
    if (this.can(this.h.turn, this.h)) return this.ask(true);
    this.turn(this.h.turn);
  }

  // ───────── Lo que ve cada quien ─────────

  view(me: Player | undefined): DominoView {
    this.sit();
    const h = this.t.phase === 'lobby' ? null : this.h, seat = me ? this.seatOf(me.id) : -1;
    const over = !!h?.end, drew = h && this.t.phase === 'draw' ? h.drew : null;
    return {
      pairs: this.t.phase === 'lobby' ? inPairs(this.t.live().length) : this.pairs, seats: [...this.seats], bench: [...this.bench], goal: this.goal, prizes: this.prizes, marks: [...this.marks], sheet: this.sheet, hand: this.n,
      key: h?.key ?? 0, lead: h?.lead ?? 0, must: h?.must ?? null, line: h?.line ?? [], n: h?.plays ?? 0,
      left: h ? h.hands.map((x) => x.length) : this.seats.map(() => 0), turn: h && !over ? h.turn : null, last: h?.last ?? null,
      mine: h && seat >= 0 ? [...h.hands[seat]] : null,
      pool: h?.pool.length ?? 0, drew: drew && { seat: drew.seat, k: drew.k, tile: drew.seat === seat ? h!.hands[seat][h!.hands[seat].length - 1] : null },
      passed: h && this.t.phase === 'pass' ? h.turn : null, won: h?.prizes ?? [],
      hands: over ? h!.hands.map((x) => [...x].sort((a, b) => pips(b) - pips(a))) : null, end: h?.end ?? null,
    };
  }

  awards(): Award[] {
    const people = this.t.players.filter((p) => this.seatOf(p.id) >= 0);
    const best = (icon: Award['icon'], title: string, value: (p: Player) => number, detail: (n: number) => string) => {
      const top = [...people].sort((a, b) => value(b) - value(a))[0];
      return top && value(top) > 0 ? [{ icon, title, id: top.id, detail: detail(value(top)) }] : [];
    };
    const many = (one: string, more: string) => (n: number) => `${n} ${n === 1 ? one : more}`;
    return [
      ...best('remate', 'Siempre remata', (p) => p.stats.outs, many('mano', 'manos')),
      ...best('muro', 'Hizo pasar', (p) => p.stats.forced, many('vez', 'veces')),
      ...best('capicua', 'Capicúa', (p) => p.stats.caps, many('vez', 'veces')),
      ...best('toctoc', 'Toc, toc', (p) => p.stats.knocks, many('pase', 'pases')),
      ...best('pesada', 'Mano pesada', (p) => p.stats.stuck, many('punto', 'puntos')),
    ];
  }
}
