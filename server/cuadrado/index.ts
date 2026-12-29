import type { Action, Award, CuadradoEnd, CuadradoView } from '../../shared/types.ts';
import { crew, inPairs, mates, SIDES, sideOf, SIGNS, square } from '../../shared/cuadrado.ts';
import type { Player } from '../game.ts';
import type { Edge, Engine, Table } from '../mesa.ts';
import { trade } from './cambio.ts';

const T = { sign: 16000, again: 9000, swap: 8000, solo: 6500, show: 8000 };
/** El pulso de la mesa, para contar el rato y para mover la mano de quien no está. */
const BEAT = 250;
/** Entre un gesto y el siguiente de la misma persona. */
const REST = 4;
/** Lo que aguanta la mano de alguien a quien se le fue la señal antes de jugarse sola. */
const AWAY = 24;
/** Si en tantas mesas nadie junta cuatro, la ronda se queda sin dueño. */
const LAPS = 24;

/** Lo que hará, y en qué pulso, la mano de quien no está. */
interface Mind { trade: number; sign: number; shout: number; away: number }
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
/** Quienes juegan juntos, con sus puntos y su seña. */
interface Team { ids: string[]; marks: number; sign: number }
interface Saved { pairs: boolean; seats: (string | null)[]; marks: number[]; signs: number[]; n: number; squares: number; key: number; blank: number; open: boolean }

/**
 * El cuadrado: cuatro cartas en la mano y cuatro en la mesa, que todos cambian a la vez. Quien junta cuatro del mismo número se lo
 * dice a su pareja con una seña secreta, y es la pareja quien grita. Quien descubre la seña de los demás, la corta.
 * Con gente impar, una de las parejas es un trío: grita cualquiera de las otras dos personas.
 * Entre dos o tres no hay señas: cada quien grita lo suyo. Cada punto es un lado del cuadrado; gana quien lo cierra.
 */
export class Cuadrado implements Engine {
  readonly label = 'cuadrado';
  readonly edges: Edge[] = [];
  readonly champion = null;
  readonly queue = true;
  private t: Table;
  pairs = true;
  /** Cuántos cuadrados hay que cerrar. */
  squares = 1;
  /** Los puestos, de dos en dos; el trío, si lo hay, al final. */
  private seats: (string | null)[] = [];
  marks: number[] = [];
  /** La seña de cada lado. Solo la ven quienes van juntos. */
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
  /** Cambia cada vez que se abre una mesa: el pulso de la anterior se apaga solo. */
  private run = 0;
  /** Al volver de una copia: si la ronda quedó a medias o ya estaba cobrada. */
  private half = true;

  constructor(t: Table) { this.t = t; }

  get goal() { return this.squares * SIDES; }

  // ───────── Los puestos ─────────

  private at(seat: number): Player | undefined { return this.t.get(this.seats[seat]); }
  private seatOf(id: string) { return this.seats.indexOf(id); }
  private side(seat: number) { return sideOf(this.pairs, seat, this.seats.length); }
  private crew(side: number) { return crew(this.pairs, side, this.seats.length); }
  /** ¿Queda alguien en ese lado? Los puntos de quien se fue ya no compiten. */
  private alive(side: number) { return this.crew(side).some((s) => this.at(s)); }
  /** Entre cuántos lados se juega con esta gente. */
  camps(people: Player[]) { return new Set(people.flatMap((p) => { const s = this.seatOf(p.id); return s < 0 ? [] : this.side(s); })).size; }
  private fresh() { return Math.floor(this.t.rnd() * SIGNS.length); }

  /** Los equipos que hay ahora, solo con quien siga aquí. */
  private teams(pairs: boolean, here: (id: string) => boolean): Team[] {
    const n = this.seats.length, many = pairs ? Math.max(1, n >> 1) : n;
    return Array.from({ length: many }, (_, side) => ({
      ids: crew(pairs, side, n).flatMap((s) => { const id = this.seats[s]; return id && here(id) ? [id] : []; }),
      marks: this.marks[side] ?? 0, sign: this.signs[side] ?? this.fresh(),
    })).filter((x) => x.ids.length);
  }
  /**
   * Junta a quien llega y a quien se quedó sin pareja sin separar a las que ya están: de dos en dos y, si sobra alguien, un trío.
   * Quien entra de cero se empareja con quien entra de cero; quien ya tenía puntos los conserva.
   */
  private match(teams: Team[], wait: string[]): Team[] {
    const news = [...wait], alone = () => teams.filter((x) => x.ids.length === 1), trio = () => teams.find((x) => x.ids.length > 2);
    for (const x of alone()) if (news.length) x.ids.push(news.shift()!);
    for (let two = alone(); two.length > 1; two = alone()) {
      const [a, b] = two;
      teams = teams.filter((x) => x !== b);
      Object.assign(a, { ids: [...a.ids, ...b.ids], marks: Math.max(a.marks, b.marks) });
    }
    while (news.length > 1) teams.push({ ids: news.splice(0, 2), marks: 0, sign: this.fresh() });
    const [one] = alone(), three = trio();
    if (one && three) one.ids.push(three.ids.pop()!);
    else if (one && teams.length > 1) {
      // Con quienes lleven los puntos más parecidos; si da igual, con los últimos.
      const to = teams.filter((x) => x !== one).reduce((a, b) => (Math.abs(b.marks - one.marks) <= Math.abs(a.marks - one.marks) ? b : a));
      teams = teams.filter((x) => x !== one);
      to.ids.push(...one.ids);
    } else if (news.length && three) teams.push({ ids: [three.ids.pop()!, news[0]], marks: three.marks, sign: this.fresh() });
    else if (news.length && teams.length) teams.reduce((a, b) => (b.marks <= a.marks ? b : a)).ids.push(news[0]);
    else if (news.length) teams.push({ ids: news, marks: 0, sign: this.fresh() });
    return teams;
  }
  /** Los sienta, con el trío al final. */
  private settle(teams: Team[]) {
    const list = [...teams].sort((a, b) => +(a.ids.length > 2) - +(b.ids.length > 2));
    this.seats = list.flatMap((x) => x.ids);
    this.marks = list.map((x) => x.marks);
    this.signs = list.map((x) => x.sign);
  }

  /** En la sala: quien llega se sienta con quien esté sin pareja. A solas queda un hueco delante. */
  private sit() {
    if (this.t.phase !== 'lobby') return;
    const here = (id: string) => !!this.t.get(id);
    this.marks = [];
    this.settle(this.match(this.teams(true, here), this.t.players.filter((p) => !this.seats.includes(p.id)).map((p) => p.id)));
    while (this.seats.length < 2) this.seats.push(null);
  }
  /** Otras parejas: el primer puesto se queda y los demás dan una vuelta. Con gente impar la dan todos, y así el trío va cambiando. */
  swirl() {
    this.sit();
    const [a, ...rest] = this.seats;
    this.seats = this.seats.length % 2 ? [...rest, a] : [a, ...rest.slice(1), rest[0]];
  }
  move(id: string, at: number) {
    this.sit();
    const from = this.seats.indexOf(id);
    if (!Number.isInteger(at) || at < 0 || at >= this.seats.length || from < 0 || from === at) return;
    [this.seats[from], this.seats[at]] = [this.seats[at], this.seats[from]];
  }
  free(at: number) { this.sit(); return at >= 0 && at < this.seats.length && this.seats[at] === null; }

  /** Quién juega la ronda que viene: entran quienes esperaban y se rehacen las parejas que se quedaron cojas. */
  private fill() {
    const wait = this.t.live().filter((p) => !this.seats.includes(p.id)).map((p) => p.id);
    const teams = this.teams(this.pairs, (id) => !!this.t.get(id)), many = teams.reduce((n, x) => n + x.ids.length, wait.length);
    if (this.pairs && inPairs(many)) this.settle(this.match(teams, wait));
    else {
      // Ya no salen dos parejas: cada quien sigue por su cuenta, con los puntos de la suya.
      this.settle([...teams.flatMap((x) => x.ids.map((id) => ({ ...x, ids: [id] }))), ...wait.map((id) => ({ ids: [id], marks: 0, sign: this.fresh() }))]);
      this.pairs = false;
    }
    this.tally();
  }
  /** Los puntos son de todo el lado; quien mira no tiene, y si se va no pierde nada. */
  private tally() { for (const p of this.t.players) { const s = this.seatOf(p.id); p.in = s >= 0; p.score = s < 0 ? 0 : this.marks[this.side(s)] ?? 0; } }

  // ───────── La ronda ─────────

  start() {
    // Se respetan las parejas de la sala, con quien esté.
    const here = (id: string) => !!this.t.get(id)?.connected, wait = this.t.live().filter((p) => !this.seats.includes(p.id)).map((p) => p.id);
    this.marks = [];
    this.signs = [];
    this.pairs = inPairs(this.t.live().length);
    this.settle(this.pairs ? this.match(this.teams(true, here), wait) : [...this.teams(false, here), ...wait.map((id) => ({ ids: [id], marks: 0, sign: 0 }))]);
    this.n = 0;
    this.h = null;
    this.falls = this.blank = 0;
    this.tally();
    this.next();
  }

  private next(): void {
    if (this.t.empty('sign', () => this.next())) return;
    const marks = this.marks.filter((_, side) => this.alive(side)), top = Math.max(...marks);
    if ((top >= this.goal && marks.filter((x) => x === top).length === 1) || this.blank > 2) return this.t.toPodium();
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
    // La mano de quien no está también entiende la seña de su pareja, y grita por ella.
    if (sign !== this.signs[this.side(seat)] || !this.at(seat)?.connected) return;
    for (const s of mates(true, seat, this.seats.length)) if (this.auto(s)) this.mind(s).shout ||= this.beat + 5 + this.t.rnd() * 5;
  }

  /** «¡Cuadrado!»: en parejas se grita por alguien de los suyos; a solas, por uno. */
  private shout(seat: number) {
    const h = this.h!, side = this.side(seat), ours = this.pairs ? mates(true, seat, this.seats.length) : [seat], of = ours.find((s) => square(h.hands[s]));
    if (of === undefined) {
      // Quien lo tiene no puede gritarlo: es cosa de su pareja. No se le castiga por los nervios.
      if (square(h.hands[seat])) return;
      const p = this.at(seat);
      if (p) p.stats.blunders++;
      return this.close({ kind: 'falso', by: seat, of: ours[0] }, this.marks.map((_, i) => i).filter((i) => i !== side));
    }
    const a = this.at(of), b = this.at(seat);
    if (a) a.stats.squares++;
    if (b && this.pairs) b.stats.yells++;
    this.close({ kind: 'cuadrado', by: seat, of }, [side]);
  }

  /** «¡Corto!»: hay alguien en esa pareja con las cuatro. */
  private cut(seat: number, side: number) {
    const h = this.h!, mine = this.side(seat);
    if (!this.pairs || side === mine || !Number.isInteger(side) || side < 0 || side >= this.marks.length) return;
    const theirs = this.crew(side), of = theirs.find((s) => square(h.hands[s])), p = this.at(seat);
    if (p) p.stats[of === undefined ? 'blunders' : 'cuts']++;
    this.close({ kind: of === undefined ? 'fallo' : 'corte', by: seat, of: of ?? theirs[0] }, [of === undefined ? side : mine]);
  }

  private close(end: Pick<CuadradoEnd, 'kind' | 'by' | 'of'>, points: number[]) {
    const marks = [...this.marks], gain = points.filter((i) => this.alive(i));
    for (const i of gain) this.marks[i]++;
    this.h!.end = { ...end, gain, marks, sign: end.kind === 'corte' ? this.signs[this.side(end.of)] : null };
    this.blank = end.kind === 'nadie' ? this.blank + 1 : 0;
    this.ready.clear();
    this.tally();
    this.t.save();
    this.t.go('show', T.show, () => this.next());
  }

  // ───────── La mano de quien no está ─────────

  private mind(seat: number): Mind {
    let m = this.minds.get(seat);
    if (!m) this.minds.set(seat, m = { trade: this.beat + 5 + this.t.rnd() * 6, sign: 0, shout: 0, away: 0 });
    return m;
  }
  /**
   * Se fue, o lleva un rato sin señal, y alguien de los suyos sigue aquí: para no dejarlo sin partida, su mano cambia cartas, hace la
   * seña cuando las junta y grita por quien se la haga. No hace teatro ni corta a nadie. Por su cuenta, la mano se queda quieta.
   */
  private auto(seat: number) {
    const p = this.at(seat);
    if (!this.pairs || (p && (p.connected || this.mind(seat).away <= AWAY))) return false;
    return mates(true, seat, this.seats.length).some((s) => this.at(s)?.connected);
  }
  private pulse() {
    const h = this.h, { rnd } = this.t;
    if (!h || h.end) return;
    this.beat++;
    for (const seat of this.t.shuffle(this.seats.map((_, i) => i))) {
      // Un grito cierra la ronda: lo que venía después ya no cuenta.
      if (this.h !== h || h.end) return;
      const m = this.mind(seat);
      m.away = this.at(seat)?.connected ? 0 : m.away + 1;
      if (!this.auto(seat)) { m.shout = 0; continue; }
      if (m.shout && this.beat >= m.shout) { m.shout = 0; this.shout(seat); continue; }
      if (square(h.hands[seat])) {
        if (!m.sign) m.sign = this.beat + 3 + rnd() * 5;
        else if (this.beat >= m.sign) { m.sign = this.beat + 9 + rnd() * 9; this.gesture(seat, this.signs[this.side(seat)]); }
        continue;
      }
      m.sign = 0;
      if (this.beat < m.trade) continue;
      m.trade = this.beat + 5 + rnd() * 7;
      const x = trade(h.hands[seat], h.table, rnd);
      if (x) this.swap(seat, x.take, x.give);
    }
  }

  // ───────── Lo que hace cada persona ─────────

  /** A quién se espera en esta fase. */
  private waiting() { return this.t.live().filter((p) => this.seatOf(p.id) >= 0 && !this.ready.has(p.id)); }

  act(p: Player, a: Action) {
    const seat = this.seatOf(p.id), h = this.h;
    if (seat < 0 || !h) return;
    const phase = this.t.phase;
    if (phase === 'sign') {
      if (a.type === 'sign' && SIGNS[a.value]) {
        this.signs[this.side(seat)] = a.value;
        // Si se cambia, quienes van juntos tienen que volver a mirarla.
        for (const s of this.crew(this.side(seat))) this.ready.delete(this.seats[s] ?? '');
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

  /** Su puesto se queda en la mesa hasta que se reparta otra vez. */
  left() { /* Lo demás lo hace el pulso: ve que ya no está. */ }
  annul() { if (this.h && !this.h.end) this.deal(); }
  finish() { this.t.toPodium(); }
  /** Las parejas se quedan como estaban. */
  reset() {
    this.h = null;
    this.pairs = true;
    this.marks = [];
    this.minds.clear();
  }
  rescue() { if (++this.falls > 3) return this.finish(); if (!this.h || this.h.end) return this.next(); this.deal(); }

  place(id: string) { const s = this.seatOf(id); return s < 0 ? 0 : 1 + this.marks.filter((x, side) => x > this.marks[this.side(s)] && this.alive(side)).length; }

  // ───────── Copia de seguridad ─────────

  save(): Saved { return structuredClone({ pairs: this.pairs, seats: this.seats, marks: this.marks, signs: this.signs, n: this.n, squares: this.squares, key: this.key, blank: this.blank, open: !!this.h && !this.h.end }); }
  mark() { return null; }
  load(x: unknown) {
    const s = x as Saved | null | undefined;
    if (!s?.seats) return;
    const { pairs, seats, marks, signs, n, squares, key, blank } = structuredClone(s);
    Object.assign(this, { pairs, seats, marks, signs, n, squares, key, blank, half: s.open });
  }
  /** La ronda que estaba en juego se reparte otra vez, con los mismos puntos; si ya estaba cobrada, se pasa a la siguiente. */
  resume() { if (!this.marks.length) return this.start(); if (!this.half) return this.next(); this.n = Math.max(1, this.n); this.deal(); }

  // ───────── Lo que ve cada quien ─────────

  view(me: Player | undefined): CuadradoView {
    this.sit();
    // Mientras se espera a que vuelva alguien, la ronda de antes ya no cuenta y la siguiente no se ha repartido.
    const lobby = this.t.phase === 'lobby', h = lobby || (this.t.phase === 'sign' && this.h?.end) ? null : this.h, seat = me ? this.seatOf(me.id) : -1, on = this.t.phase === 'swap' || this.t.phase === 'show';
    return {
      pairs: lobby ? inPairs(this.t.live().length) : this.pairs, seats: [...this.seats], squares: this.squares, goal: this.goal,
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
