import type { Action, Award, DominoEnd, DominoPrize, DominoView } from '../../shared/types.ts';
import { ends, halves, HAND, isDouble, lay, pips, SET, sides, sum, team, type Laid, type Side } from '../../shared/domino.ts';
import type { Player } from '../game.ts';
import type { Edge, Engine, Table } from '../mesa.ts';
import { doubles, think } from './robot.ts';

const T = { deal: 4600, tile: 25000, away: 7000, pass: 1500, count: 12000, back: 33000 };
export const DOMINO_PRIZE = 25;
/** Con tantos dobles en una mano se vuelve a repartir. */
const HEAVY = 5;
/** Tras tantos turnos seguidos sin jugar, a esa persona se le espera menos. */
const ASLEEP = 2;

interface Play { seat: number; tile: number; side: Side; n: number; auto: boolean }
interface Hand {
  /** Cambia con cada reparto, también si la mano se anula. */
  key: number; lead: number;
  /** En la primera mano se abre con el doble seis. */
  must: number | null;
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
interface Saved { seats: (string | null)[]; bench: string[]; marks: [number, number]; base: [number, number]; n: number; goal: number; prizes: boolean; sheet: Marks[]; h: Hand | null }
type Marks = [number, number];

/**
 * Dominó por parejas con el doble seis: cuatro puestos, siete fichas cada uno y ninguna en el pozo. El turno va a la derecha
 * y quien está enfrente es la pareja. Gana la mano quien suelta su última ficha o, si nadie puede jugar, la pareja con menos puntos.
 */
export class Domino implements Engine {
  readonly label = 'domino';
  readonly edges: Edge[] = [];
  readonly champion = null;
  private t: Table;
  goal = 100;
  /** Capicúa, pase de salida y paso corrido, que no en todas partes se pagan. */
  prizes = false;
  private seats: (string | null)[] = [null, null, null, null];
  /** Quienes esperan su turno para sentarse, por orden. */
  private bench: string[] = [];
  marks: Marks = [0, 0];
  /** Cómo iba el marcador al empezar la mano, por si se anula. */
  private base: Marks = [0, 0];
  private n = 0;
  sheet: Marks[] = [];
  private h: Hand | null = null;
  private seen = new Set<string>();
  private naps = new Map<string, number>();
  private hurried = false;
  private slow = 0;
  private falls = 0;

  constructor(t: Table) { this.t = t; }

  // ───────── Los puestos ─────────

  /** Pone al día los puestos con la gente que hay: quien llega ocupa el primero libre y, si no hay, espera. */
  private sit() {
    const here = new Set(this.t.players.map((p) => p.id));
    this.seats = this.seats.map((id) => (id && here.has(id) ? id : null));
    this.bench = this.bench.filter((id) => here.has(id) && !this.seats.includes(id));
    for (const p of this.t.players) if (!p.bot && !this.seats.includes(p.id) && !this.bench.includes(p.id)) this.bench.push(p.id);
    if (this.t.phase !== 'lobby') return;
    for (let i = this.seats.indexOf(null); i >= 0 && this.bench.length; i = this.seats.indexOf(null)) this.seats[i] = this.bench.shift()!;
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
  /** Los robots cubren lo que falte; si hay gente esperando, se sienta en el puesto de un robot. */
  private fill() {
    this.sit();
    for (let i = 0; i < 4; i++) {
      const now = this.at(i);
      if (now && !now.bot) continue;
      const next = this.bench.find((id) => this.t.get(id)?.connected);
      if (next) {
        this.bench = this.bench.filter((id) => id !== next);
        this.seats[i] = next;
        if (now) this.t.players = this.t.players.filter((p) => p !== now);
      } else if (!now) this.seats[i] = this.t.recruit().id;
    }
    this.tally();
  }
  /** Los puntos son de la pareja; quien mira no tiene. */
  private tally() {
    for (const p of this.t.players) { const s = this.seatOf(p.id); p.score = s < 0 ? 0 : this.marks[team(s)]; }
  }

  // ───────── La mano ─────────

  start() {
    this.marks = [0, 0];
    this.n = 0;
    this.sheet = [];
    this.h = null;
    this.naps.clear();
    this.falls = 0;
    this.next();
  }

  private next(): void {
    if (this.t.empty('deal', () => this.next())) return;
    const [a, b] = this.marks;
    if (Math.max(a, b) >= this.goal && a !== b) return this.t.toPodium();
    const end = this.h?.end;
    this.n++;
    this.deal(end ? end.next : null);
  }

  /** `lead`: quien sale, o nadie si lo decide el doble seis. */
  private deal(lead: number | null) {
    this.fill();
    this.t.deltas = [];
    this.base = [...this.marks];
    let hands: number[][];
    do {
      const deck = this.t.shuffle(SET);
      hands = [0, 1, 2, 3].map((i) => deck.slice(i * HAND, (i + 1) * HAND));
    } while (hands.some((h) => doubles(h) >= HEAVY));
    const first = lead ?? hands.findIndex((h) => h.includes(66));
    this.h = { key: (this.h?.key ?? 0) + 1, lead: first, must: lead === null ? 66 : null, hands, line: [], turn: first, plays: 0, still: 0, voids: [[], [], [], []], passing: false, last: null, prizes: [], end: null };
    this.seen.clear();
    this.t.save();
    this.t.go('deal', T.deal, () => this.turn(first));
  }

  private can(seat: number, h: Hand) { return h.hands[seat].some((t) => (h.must === null || t === h.must) && sides(t, h.line).length > 0); }

  /** Le toca a un puesto. Si no lleva, pasa solo: todos lo ven y sigue el de su derecha. */
  private turn(seat: number) {
    const h = this.h!;
    h.turn = seat;
    h.passing = !this.can(seat, h);
    this.t.deltas = [];
    if (!h.passing) return this.ask(false);
    const p = this.at(seat);
    h.still++;
    h.voids[seat] = [...new Set([...h.voids[seat], ...ends(h.line)!])];
    if (p) p.stats.knocks++;
    if (h.still === 1 && h.last) { const q = this.at(h.last.seat); if (q) q.stats.forced++; }
    if (this.prizes) {
      if (h.plays === 1 && h.still === 1) this.prize('salida', h.lead);
      if (h.still === 3) this.prize('corrido', h.last!.seat);
    }
    this.t.go('pass', h.prizes.some((x) => x.n === h.plays && x.still === h.still) ? T.pass + 1100 : T.pass, () => this.turn((seat + 1) % 4));
  }
  private ask(back: boolean) {
    const h = this.h!, p = this.at(h.turn);
    this.hurried = !p?.connected || (this.naps.get(p.id) ?? 0) >= ASLEEP;
    this.t.go('tile', back ? T.back : this.hurried ? T.away : T.tile, () => {
      if (p && !p.bot) this.naps.set(p.id, (this.naps.get(p.id) ?? 0) + 1);
      this.auto();
    });
  }
  /** Nadie se queda esperando: si se acaba el tiempo, el juego pone una ficha buena por esa persona. */
  private auto() {
    const h = this.h!;
    const move = h.must !== null ? { tile: h.must, side: 1 as Side } : think({ seat: h.turn, hand: h.hands[h.turn], line: h.line, left: h.hands.map((x) => x.length), voids: h.voids }, this.t.rnd);
    this.put(h.turn, move.tile, move.side, !this.at(h.turn)?.bot);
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
    // Nadie lleva: la mesa está trancada y no hace falta que pasen los cuatro.
    if (![0, 1, 2, 3].some((s) => this.can(s, h))) return this.close('tranque', seat);
    h.turn = (seat + 1) % 4;
    this.t.save();
    this.turn(h.turn);
  }
  private prize(kind: DominoPrize['kind'], seat: number) {
    const h = this.h!;
    h.prizes.push({ kind, seat, points: DOMINO_PRIZE, n: h.plays, still: h.still });
    this.gain(team(seat), DOMINO_PRIZE);
  }
  private gain(side: 0 | 1, points: number) {
    this.marks[side] += points;
    this.tally();
  }

  private close(kind: 'domino' | 'tranque', seat: number) {
    const h = this.h!, count = h.hands.map(sum), all = count.reduce((n, x) => n + x, 0);
    const [us, them] = [count[0] + count[2], count[1] + count[3]];
    // En el tranque manda la pareja con menos puntos. Si empatan, nadie anota y sale el siguiente.
    const winner = kind === 'domino' ? team(seat) : us === them ? null : us < them ? 0 : 1;
    const next = kind === 'domino' ? seat : winner === null ? (h.lead + 1) % 4 : count[winner] <= count[winner + 2] ? winner : winner + 2;
    h.end = { kind, seat, team: winner, count, points: winner === null ? 0 : all, next, marks: [...this.marks] };
    if (winner !== null) this.gain(winner, all);
    this.sheet = [...this.sheet, [this.marks[0] - this.base[0], this.marks[1] - this.base[1]]];
    const p = this.at(seat);
    if (p && kind === 'domino') { p.stats.outs++; if (h.prizes.some((x) => x.kind === 'capicua')) p.stats.caps++; }
    for (const [i, n] of count.entries()) { const q = this.at(i); if (q && winner !== null && team(i) !== winner) q.stats.stuck += n; }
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
    const people = this.t.live().filter((p) => !p.bot && this.seatOf(p.id) >= 0);
    if (!people.length || !people.every((p) => this.seen.has(p.id))) return false;
    this.t.fire();
    return true;
  }
  draft() { /* Aquí nadie escribe. */ }
  check() {
    if (this.t.phase === 'count') return void this.ready();
    if (this.t.phase !== 'tile' || this.hurried || this.at(this.h!.turn)?.connected) return;
    // Se le fue la señal a quien le toca: se le espera un poco y sigue la partida.
    this.ask(false);
  }
  done(p: Player) { return this.t.phase === 'count' && this.seen.has(p.id); }
  busy() { return false; }

  left(id: string) {
    const seat = this.seatOf(id), h = this.h;
    this.sit();
    if (seat < 0 || !h) return;
    // Un robot sigue con sus fichas; en el próximo reparto puede sentarse quien esté esperando.
    this.seats[seat] = this.t.recruit().id;
    this.tally();
    if (this.t.phase === 'tile' && h.turn === seat) this.ask(false);
  }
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
    const waiting = this.bench.filter((id) => this.t.get(id)?.connected), lost = this.marks[0] < this.marks[1] ? 0 : 1;
    if (this.marks[0] !== this.marks[1]) for (const i of [lost, lost + 2]) {
      const next = waiting.shift();
      if (!next) break;
      const out = this.at(i);
      this.seats[i] = next;
      this.bench = [...this.bench.filter((id) => id !== next), ...(out && !out.bot ? [out.id] : [])];
    }
    this.h = null;
    this.marks = [0, 0];
    this.base = [0, 0];
  }
  rescue() {
    if (++this.falls > 3) return this.finish();
    if (!this.h || this.h.end) return this.next();
    this.undo();
    this.deal(this.h.lead);
  }

  /** La pareja que va ganando, primero. Quien mira no tiene puesto. */
  pairs(): string[][] {
    const pair = (i: number) => [this.seats[i], this.seats[i + 2]].filter((id): id is string => !!id);
    return this.marks[1] > this.marks[0] ? [pair(1), pair(0)] : [pair(0), pair(1)];
  }
  /** A quién le toca poner, y un número que cambia en cada jugada. */
  get playing(): { id: string; n: string } | null { const h = this.h, id = h && this.seats[h.turn]; return h && id ? { id, n: `${h.key}-${h.plays}` } : null; }
  get level() { return this.marks[0] === this.marks[1]; }

  // ───────── Copia de seguridad ─────────

  save(): Saved { return structuredClone({ seats: this.seats, bench: this.bench, marks: this.marks, base: this.base, n: this.n, goal: this.goal, prizes: this.prizes, sheet: this.sheet, h: this.h }); }
  mark() { return null; }
  load(x: unknown) {
    const s = x as Saved | null | undefined;
    if (!s?.seats) return;
    Object.assign(this, structuredClone(s));
  }
  /** La mano sigue donde estaba, con unos segundos de más para que vuelvan todos. */
  resume() {
    this.slow = 6000;
    if (!this.h) return this.next();
    if (this.h.end) return this.t.go('count', T.count, () => this.next());
    if (this.h.passing) return this.turn((this.h.turn + 1) % 4);
    if (this.can(this.h.turn, this.h)) return this.ask(true);
    this.turn(this.h.turn);
  }

  // ───────── Robots ─────────

  wake() {
    const h = this.h, wait = this.slow;
    this.slow = 0;
    if (this.t.phase !== 'tile' || !h || !this.at(h.turn)?.bot) return;
    this.t.later(wait + 1100 + this.t.rnd() * 1500 + (h.plays ? 0 : 500), () => this.auto());
  }

  // ───────── Lo que ve cada quien ─────────

  view(me: Player | undefined): DominoView {
    this.sit();
    const h = this.t.phase === 'lobby' ? null : this.h, seat = me ? this.seatOf(me.id) : -1;
    const over = !!h?.end;
    return {
      seats: [...this.seats], bench: [...this.bench], goal: this.goal, prizes: this.prizes, marks: [...this.marks], sheet: this.sheet, hand: this.n,
      key: h?.key ?? 0, lead: h?.lead ?? 0, must: h?.must ?? null, line: h?.line ?? [], n: h?.plays ?? 0,
      left: h ? h.hands.map((x) => x.length) : [0, 0, 0, 0], turn: h && !over ? h.turn : null, last: h?.last ?? null,
      mine: h && seat >= 0 ? [...h.hands[seat]] : null,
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
