import type { Action, Award, CuadradoEnd, CuadradoView } from '../../shared/types.ts';
import { inPairs, mate, seatsFor, SIDES, sideOf, SIGNS, square } from '../../shared/cuadrado.ts';
import type { Player } from '../game.ts';
import type { Edge, Engine, Table } from '../mesa.ts';
import { trade } from './robot.ts';

const T = { sign: 16000, again: 9000, swap: 8000, solo: 6500, show: 8000 };
/** El pulso de la mesa, para los robots y para contar el rato. */
const BEAT = 250;
/** Entre un gesto y el siguiente de la misma persona. */
const REST = 4;
/** Lo que aguanta la mano de alguien a quien se le fue la señal antes de que la cubra un robot. */
const AWAY = 24;
/** Si en tantas mesas nadie junta cuatro, la ronda se queda sin dueño. */
const LAPS = 24;
const MOST = 12;

/** Lo que sospecha un robot la primera, la segunda y las demás veces que ve el mismo gesto, si era verdad y si era teatro. */
const DOUBT = { real: [0.05, 0.11, 0.18], fake: [0, 0.008, 0.02] };

/** Lo que un robot piensa hacer, y en qué pulso. */
interface Mind { trade: number; sign: number; fake: number; shout: number; cut: number; whom: number; away: number; seen: Map<string, number> }
interface Round {
  /** Cambia con cada reparto, también si la ronda se anula. */
  key: number;
  hands: number[][]; table: number[]; deck: number[]; pile: number[];
  /** Cuántos cambios ha pedido cada puesto, saliera o no: así su móvil sabe cuáles ya están resueltos. */
  tries: number[];
  /** Cuántas mesas van y cuántos cambios. */
  lap: number; n: number;
  last: { seat: number; at: number; took: number; left: number; n: number } | null;
  end: CuadradoEnd | null;
}
interface Saved { pairs: boolean; seats: (string | null)[]; marks: number[]; signs: number[]; n: number; squares: number; bots: boolean; key: number; blank: number; open: boolean }

/**
 * El cuadrado: cuatro cartas en la mano y cuatro en la mesa, que todos cambian a la vez. Quien junta cuatro del mismo número se lo
 * dice a su pareja con una seña secreta, y es la pareja quien grita. Quien descubre la seña de los demás, la corta.
 * Entre dos o tres no hay señas: cada quien grita lo suyo. Cada punto es un lado del cuadrado; gana quien lo cierra.
 */
export class Cuadrado implements Engine {
  readonly label = 'cuadrado';
  readonly edges: Edge[] = [];
  readonly champion = null;
  private t: Table;
  pairs = true;
  /** Cuántos cuadrados hay que cerrar. */
  squares = 1;
  /** Entre dos o tres, si se prefieren robots para jugar en parejas. */
  bots = false;
  private seats: (string | null)[] = [];
  marks: number[] = [];
  /** La seña de cada lado. Solo la ve su pareja. */
  private signs: number[] = [];
  n = 0;
  private key = 0;
  private h: Round | null = null;
  private ready = new Set<string>();
  private beat = 0;
  private minds = new Map<number, Mind>();
  private quiet = new Map<number, number>();
  private falls = 0;
  /** Rondas seguidas en que nadie juntó nada: con tres, es que ya no hay nadie jugando. */
  private blank = 0;
  /** Los cortes en falso de los robots en esta partida. */
  private burnt = 0;
  /** Cambia cada vez que se abre una mesa: el pulso de la anterior se apaga solo. */
  private run = 0;
  /** Al volver de una copia: si la ronda quedó a medias o ya estaba cobrada. */
  private half = true;

  constructor(t: Table) { this.t = t; }

  get goal() { return this.squares * SIDES; }

  // ───────── Los puestos ─────────

  private get people() { return this.t.players.filter((p) => !p.bot && p.connected).length; }
  private at(seat: number): Player | undefined { return this.t.get(this.seats[seat]); }
  private seatOf(id: string) { return this.seats.indexOf(id); }
  private side(seat: number) { return sideOf(this.pairs, seat); }

  /** En la sala: quien llega ocupa el primer hueco, y los huecos que sobran se cierran sin separar a las parejas ya hechas. */
  private sit(now = this.t.phase === 'lobby') {
    if (!now) return;
    const people = this.t.players.filter((p) => !p.bot), here = new Set(people.map((p) => p.id));
    const s = this.seats.map((id) => (id && here.has(id) ? id : null));
    for (const p of people) if (!s.includes(p.id)) { const gap = s.indexOf(null); if (gap < 0) s.push(p.id); else s[gap] = p.id; }
    const need = Math.max(seatsFor(this.people, this.bots), people.length);
    while (s.length < need) s.push(null);
    while (s.length > need) { const last = s.pop()!; if (last) s[s.indexOf(null)] = last; }
    this.seats = s;
  }
  /** Otras parejas: el primer puesto se queda y los demás dan una vuelta. */
  swirl() { this.sit(); const [a, ...rest] = this.seats; rest.push(rest.shift()!); this.seats = [a, ...rest]; }
  move(id: string, at: number) {
    this.sit();
    const from = this.seats.indexOf(id);
    if (!Number.isInteger(at) || at < 0 || at >= this.seats.length || from < 0 || from === at) return;
    [this.seats[from], this.seats[at]] = [this.seats[at], this.seats[from]];
  }
  free(at: number) { this.sit(); return at >= 0 && at < this.seats.length && this.seats[at] === null; }

  private dismiss(p: Player) { this.t.players = this.t.players.filter((x) => x !== p); }
  /** Quién juega la ronda que viene: los que llegan ocupan el sitio de un robot o traen el suyo; quien se fue deja un robot. */
  private fill() {
    const wait = this.t.players.filter((p) => !p.bot && p.connected && !this.seats.includes(p.id)).map((p) => p.id);
    for (let i = 0; i < this.seats.length; i++) {
      const now = this.at(i);
      if (now && (!now.bot || !wait.length)) continue;
      this.seats[i] = wait.shift() ?? null;
      if (now) this.dismiss(now);
    }
    const open = (id: string) => { this.seats.push(id); if (this.side(this.seats.length - 1) >= this.marks.length) { this.marks.push(0); this.signs.push(this.fresh()); } };
    while (wait.length && this.seats.length < MOST) open(wait.shift()!);
    const drop = (from: number, many: number) => { for (const id of this.seats.splice(from, many)) { const p = this.t.get(id); if (p?.bot) this.dismiss(p); } this.marks.splice(from / many, 1); this.signs.splice(from / many, 1); };
    if (this.pairs) {
      if (this.seats.length % 2) open(this.t.recruit().id);
      // Dos robots juntos solo hacen falta para llegar a cuatro.
      const idle = (i: number) => [i, i + 1].every((s) => !this.at(s) || this.at(s)!.bot);
      for (let i = this.seats.length - 2; i >= 0 && this.seats.length > 4; i -= 2) if (idle(i)) drop(i, 2);
      this.seats = this.seats.map((id) => id ?? this.t.recruit().id);
    } else {
      for (let i = this.seats.length - 1; i >= 0; i--) if (!this.seats[i]) drop(i, 1);
      const bot = this.seats.findIndex((_, i) => this.at(i)?.bot);
      if (bot >= 0 && this.seats.length > 2) drop(bot, 1);
      if (this.seats.length < 2) open(this.t.recruit().id);
    }
    this.tally();
  }
  private fresh() { return Math.floor(this.t.rnd() * SIGNS.length); }
  private tally() { for (const p of this.t.players) { const s = this.seatOf(p.id); p.score = s < 0 ? 0 : this.marks[this.side(s)] ?? 0; } }

  // ───────── La ronda ─────────

  start() {
    this.sit(true);
    this.pairs = inPairs(this.people, this.bots);
    const here = this.seats.filter((id): id is string => !!this.t.get(id)?.connected);
    // En parejas se respetan las de la sala; a solas, se juega con quien esté.
    if (!this.pairs) this.seats = here;
    this.seats = this.seats.map((id) => (id && this.t.get(id) ? id : null));
    const sides = this.pairs ? Math.ceil(this.seats.length / 2) : this.seats.length;
    this.marks = Array(sides).fill(0);
    this.signs = this.marks.map(() => this.fresh());
    this.n = 0;
    this.h = null;
    this.falls = this.blank = this.burnt = 0;
    this.next();
  }

  private next(): void {
    if (this.t.empty('sign', () => this.next())) return;
    const top = Math.max(...this.marks);
    if ((top >= this.goal && this.marks.filter((x) => x === top).length === 1) || this.blank > 2) return this.t.toPodium();
    this.n++;
    this.deal();
  }

  private deal() {
    this.fill();
    // Con más de ocho hacen falta dos barajas.
    const all = Array.from({ length: this.seats.length > 8 ? 104 : 52 }, (_, i) => i);
    let deck: number[], hands: number[][];
    do {
      deck = this.t.shuffle(all);
      hands = this.seats.map(() => deck.splice(0, 4));
    } while (hands.some(square));
    this.h = { key: ++this.key, hands, table: deck.splice(0, 4), deck, pile: [], tries: hands.map(() => 0), lap: 0, n: 0, last: null, end: null };
    this.ready.clear();
    this.t.save();
    if (!this.pairs) return this.open();
    this.t.go('sign', this.n > 1 ? T.again : T.sign, () => this.open());
  }

  /** Se destapa la mesa y empieza el cambio. */
  private open() {
    this.ready.clear();
    this.beat = 0;
    this.quiet.clear();
    this.minds.clear();
    this.lap();
    this.tick(++this.run);
  }
  private tick(run: number) { this.t.later(BEAT, () => { if (run === this.run && this.t.phase === 'swap') { this.tick(run); this.pulse(); } }); }
  /** Siempre la misma función: así el pulso sigue de una mesa a la siguiente. */
  private readonly lap = () => {
    const h = this.h!;
    if (h.lap) {
      h.pile.push(...h.table);
      if (h.deck.length < 4) { h.deck = this.t.shuffle([...h.deck, ...h.pile]); h.pile = []; }
      h.table = h.deck.splice(0, 4);
    }
    if (++h.lap > LAPS) return this.close({ kind: 'nadie', by: -1, of: -1 }, []);
    h.last = null;
    this.t.go('swap', this.pairs ? T.swap : T.solo, this.lap);
  };

  private swap(seat: number, take: number, give: number) {
    const h = this.h!, at = h.table.indexOf(take), i = h.hands[seat].indexOf(give);
    // Alguien se la llevó antes, o ya tiene las cuatro y no hay nada que mejorar: su pantalla se pone al día.
    if (at < 0 || i < 0 || square(h.hands[seat])) return this.t.changed();
    h.table[at] = give;
    h.hands[seat][i] = take;
    h.last = { seat, at, took: take, left: give, n: ++h.n };
    const p = this.at(seat);
    if (p) p.stats.swaps++;
    this.t.changed();
  }

  private gesture(seat: number, sign: number) {
    if (!SIGNS[sign] || this.beat < (this.quiet.get(seat) ?? 0)) return;
    this.quiet.set(seat, this.beat + REST);
    this.t.whisper('gesto', { id: this.seats[seat], sign, key: `${this.h!.key}-${seat}-${this.beat}` });
    this.notice(seat, sign);
  }

  /** «¡Cuadrado!»: en parejas se grita por la otra persona; a solas, por uno. */
  private shout(seat: number) {
    const h = this.h!, of = this.pairs ? mate(seat) : seat, side = this.side(seat);
    // Quien lo tiene no puede gritarlo: es cosa de su pareja. No se le castiga por los nervios.
    if (this.pairs && square(h.hands[seat]) && !square(h.hands[of])) return;
    if (square(h.hands[of])) {
      const a = this.at(of), b = this.at(seat);
      if (a) a.stats.squares++;
      if (b && this.pairs) b.stats.yells++;
      return this.close({ kind: 'cuadrado', by: seat, of }, [side]);
    }
    const p = this.at(seat);
    if (p) p.stats.blunders++;
    this.close({ kind: 'falso', by: seat, of }, this.marks.map((_, i) => i).filter((i) => i !== side));
  }

  /** «¡Corto!»: hay alguien en esa pareja con las cuatro. */
  private cut(seat: number, side: number) {
    const h = this.h!, mine = this.side(seat);
    if (!this.pairs || side === mine || !Number.isInteger(side) || side < 0 || side >= this.marks.length) return;
    const of = [side * 2, side * 2 + 1].find((s) => square(h.hands[s])), p = this.at(seat);
    if (p) p.stats[of === undefined ? 'blunders' : 'cuts']++;
    if (of === undefined && this.alone(seat)) this.burnt++;
    this.close({ kind: of === undefined ? 'fallo' : 'corte', by: seat, of: of ?? side * 2 }, [of === undefined ? side : mine]);
  }

  private close(end: Pick<CuadradoEnd, 'kind' | 'by' | 'of'>, gain: number[]) {
    const marks = [...this.marks];
    for (const i of gain) this.marks[i]++;
    this.h!.end = { ...end, gain, marks, sign: end.kind === 'corte' ? this.signs[this.side(end.of)] : null };
    this.blank = end.kind === 'nadie' ? this.blank + 1 : 0;
    this.ready.clear();
    this.tally();
    this.t.save();
    this.t.go('show', T.show, () => this.next());
  }

  // ───────── Robots ─────────

  private mind(seat: number): Mind {
    const rnd = this.t.rnd;
    let m = this.minds.get(seat);
    if (!m) this.minds.set(seat, m = { trade: 5 + rnd() * 6, sign: 0, fake: 12 + rnd() * 40, shout: 0, cut: 0, whom: 0, away: 0, seen: new Map() });
    return m;
  }
  /** Quién juega solo este puesto: un robot, o la mano de alguien que lleva un rato sin señal. */
  private alone(seat: number) { const p = this.at(seat); return !p || p.bot || this.mind(seat).away > AWAY; }

  private pulse() {
    const h = this.h, rnd = this.t.rnd;
    if (!h || h.end) return;
    this.beat++;
    for (const seat of this.t.shuffle(this.seats.map((_, i) => i))) {
      // Un grito cierra la ronda: lo que pensaban los demás ya no cuenta.
      if (this.h !== h || h.end) return;
      const m = this.mind(seat), p = this.at(seat);
      m.away = p && !p.connected ? m.away + 1 : 0;
      if (!this.alone(seat) || !this.seats[seat]) continue;
      if (m.shout && this.beat >= m.shout) { m.shout = 0; this.shout(seat); continue; }
      if (m.cut && this.beat >= m.cut) { m.cut = 0; this.cut(seat, m.whom); continue; }
      if (square(h.hands[seat])) {
        if (!m.sign) m.sign = this.beat + 3 + rnd() * 5;
        else if (this.beat >= m.sign) { m.sign = this.beat + 9 + rnd() * 9; if (this.pairs) this.gesture(seat, this.signs[this.side(seat)]); else this.shout(seat); }
        continue;
      }
      m.sign = 0;
      if (this.pairs && this.beat >= m.fake) {
        m.fake = this.beat + 22 + rnd() * 46;
        this.gesture(seat, (this.signs[this.side(seat)] + 1 + Math.floor(rnd() * (SIGNS.length - 1))) % SIGNS.length);
      }
      if (this.beat < m.trade) continue;
      m.trade = this.beat + 5 + rnd() * 7;
      const x = trade(h.hands[seat], h.table, rnd);
      if (x) this.swap(seat, x.take, x.give);
    }
  }

  /** Lo que piensan los robots al ver un gesto: su pareja lo entiende y los demás, a veces, sospechan. */
  private notice(from: number, sign: number) {
    const rnd = this.t.rnd, side = this.side(from), has = square(this.h!.hands[from]);
    for (let seat = 0; seat < this.seats.length; seat++) {
      if (seat === from || !this.alone(seat)) continue;
      const m = this.mind(seat);
      if (seat === mate(from)) { if (sign === this.signs[side] && !m.shout) m.shout = this.beat + 5 + rnd() * 5; }
      else if (this.side(seat) !== side && !m.cut) {
        // Quien repite un gesto se delata. Cada corte en falso los vuelve más prudentes.
        const key = `${from}-${sign}`, times = m.seen.get(key) ?? 0;
        m.seen.set(key, times + 1);
        if (rnd() < DOUBT[has ? 'real' : 'fake'][Math.min(times, 2)] / (1 + this.burnt)) { m.cut = this.beat + 5 + rnd() * 7; m.whom = side; }
      }
    }
  }
  wake() {
    if (this.t.phase !== 'sign') return;
    // Entre robots no hay nada que acordar.
    if (!this.waiting().length) this.t.later(600, () => this.t.fire());
  }

  // ───────── Lo que hace cada persona ─────────

  /** A quién se espera en esta fase. */
  private waiting() { return this.t.players.filter((p) => !p.bot && p.connected && this.seatOf(p.id) >= 0 && !this.ready.has(p.id)); }

  act(p: Player, a: Action) {
    const seat = this.seatOf(p.id), h = this.h;
    if (seat < 0 || !h) return;
    const phase = this.t.phase;
    if (phase === 'sign') {
      if (a.type === 'sign' && SIGNS[a.value]) {
        this.signs[this.side(seat)] = a.value;
        // Si se cambia, la otra persona tiene que volver a mirarla.
        for (const s of [seat, mate(seat)]) this.ready.delete(this.seats[s] ?? '');
        return this.t.changed();
      }
      if (a.type === 'seen') { this.ready.add(p.id); this.t.changed(); this.check(); }
      return;
    }
    if (phase === 'show') { if (a.type === 'seen') { this.ready.add(p.id); this.t.changed(); this.check(); } return; }
    if (phase !== 'swap' || h.end) return;
    if (a.type === 'swap') { h.tries[seat]++; this.swap(seat, a.take, a.give); }
    else if (a.type === 'gesture' && this.pairs) this.gesture(seat, a.value);
    // `key`: un grito que llega tarde es de la ronda anterior.
    else if (a.type === 'square' && a.key === h.key) this.shout(seat);
    else if (a.type === 'cut' && a.key === h.key) this.cut(seat, a.side);
  }
  draft() { /* no se escribe nada */ }
  check() { if ((this.t.phase === 'sign' || this.t.phase === 'show') && !this.waiting().length) this.t.fire(); }
  done(p: Player) { return this.ready.has(p.id); }
  busy() { return this.t.phase === 'swap' || this.t.phase === 'sign'; }

  /** Su mano la sigue un robot, para que su pareja no se quede sola. */
  left(id: string) {
    const seat = this.seatOf(id);
    if (seat < 0) return;
    this.seats[seat] = null;
    if (this.pairs && this.h && !this.h.end) { this.minds.delete(seat); this.seats[seat] = this.t.recruit().id; }
    this.tally();
    this.check();
  }
  annul() { if (this.h && !this.h.end) this.deal(); }
  finish() { this.t.toPodium(); }
  reset() {
    this.h = null;
    this.pairs = true;
    this.marks = [];
    this.minds.clear();
    // Los robots se van de la sala; las parejas de personas se quedan como estaban.
    this.seats = this.seats.map((id) => (id && !this.t.get(id)?.bot ? id : null));
  }
  rescue() { if (++this.falls > 3) return this.finish(); if (!this.h || this.h.end) return this.next(); this.deal(); }

  place(id: string) { const s = this.seatOf(id); return s < 0 ? 0 : 1 + this.marks.filter((x) => x > this.marks[this.side(s)]).length; }

  // ───────── Copia de seguridad ─────────

  save(): Saved { return structuredClone({ pairs: this.pairs, seats: this.seats, marks: this.marks, signs: this.signs, n: this.n, squares: this.squares, bots: this.bots, key: this.key, blank: this.blank, open: !!this.h && !this.h.end }); }
  mark() { return null; }
  load(x: unknown) {
    const s = x as Saved | null | undefined;
    if (!s?.seats) return;
    const { open, ...rest } = structuredClone(s);
    Object.assign(this, rest);
    this.half = open;
  }
  /** La ronda que estaba en juego se reparte otra vez, con los mismos puntos; si ya estaba cobrada, se pasa a la siguiente. */
  resume() { if (!this.marks.length) return this.start(); if (!this.half) return this.next(); this.n = Math.max(1, this.n); this.deal(); }

  // ───────── Lo que ve cada quien ─────────

  view(me: Player | undefined): CuadradoView {
    this.sit();
    // Mientras se espera a que vuelva alguien, la ronda de antes ya no cuenta y la siguiente no se ha repartido.
    const lobby = this.t.phase === 'lobby', h = lobby || (this.t.phase === 'sign' && this.h?.end) ? null : this.h, seat = me ? this.seatOf(me.id) : -1, on = this.t.phase === 'swap' || this.t.phase === 'show';
    return {
      pairs: lobby ? inPairs(this.people, this.bots) : this.pairs, seats: [...this.seats], squares: this.squares, bots: this.bots, goal: this.goal,
      marks: [...this.marks], round: this.n, key: h?.key ?? 0, lap: h?.lap ?? 0, n: h?.n ?? 0,
      table: h && on ? [...h.table] : null, last: h?.last ?? null,
      mine: h && on && seat >= 0 ? [...h.hands[seat]] : null, tries: h && seat >= 0 ? h.tries[seat] : 0,
      // También antes de repartir: tras una caída, quien vuelve ve la suya mientras llegan los demás.
      sign: !lobby && this.pairs && seat >= 0 ? this.signs[this.side(seat)] ?? null : null,
      hands: h?.end ? h.hands.map((x) => [...x]) : null, end: h?.end ?? null,
    };
  }

  awards(): Award[] {
    const people = this.t.players.filter((p) => this.seatOf(p.id) >= 0);
    const best = (icon: Award['icon'], title: string, value: (p: Player) => number, one: string, more: string, least = 1) => {
      const top = [...people].sort((a, b) => value(b) - value(a))[0], n = top ? value(top) : 0;
      return n >= least ? [{ icon, title, id: top.id, detail: `${n} ${n === 1 ? one : more}` }] : [];
    };
    return [
      ...best('cuadro', 'Siempre las junta', (p) => p.stats.squares, 'cuadrado', 'cuadrados'),
      ...best('grito', 'Lo ve al vuelo', (p) => p.stats.yells, 'grito', 'gritos'),
      ...best('tijera', 'No se le escapa una', (p) => p.stats.cuts, 'corte', 'cortes'),
      ...best('nervios', 'Gritó de más', (p) => p.stats.blunders, 'vez', 'veces'),
      ...best('manos', 'Manos rápidas', (p) => p.stats.swaps, 'carta', 'cartas', 10),
    ].slice(0, 5);
  }
}
