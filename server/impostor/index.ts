import type { Action, Award, ImpostorView, Phase } from '../../shared/types.ts';
import { clueFault } from '../../shared/pistas.ts';
import type { Player } from '../game.ts';
import type { Edge, Engine, Table } from '../mesa.ts';
import { THEMES, type Secret, type Theme } from './palabras.ts';

const T = { secret: 16000, clue: 25000, clueMany: 19000, tally: 5200, unmask: 4600, guess: 25000, verdict: 15000, close: 9500 };
/** Se discute de viva voz, y con más gente hace falta más rato. Si todos votan antes, no se espera. */
const DEBATE = (n: number) => 55000 + n * 4000;
export const IMPOSTOR_POINTS = { vote: 100, hidden: 300, stolen: 200 };
const LAPS = 2;
/** A quien se le va la señal cuando le toca se le espera un poco, por si vuelve. */
const AWAY = 6000;
/** Con menos gente no hay a quién acusar. */
export const IMPOSTOR_MIN = 4;
const PAIR_FROM = 8;

interface Clue { id: string; lap: number; text: string | null }
interface Guess { text: string; ok: boolean }
interface Round {
  /** Cambia con cada palabra, también si se anula. */
  key: number; theme: Theme; secret: Secret;
  /** Quienes juegan esta ronda, en el orden en que hablan. Quien llegue tarde espera a la siguiente. */
  order: string[]; impostors: string[];
  seen: Set<string>; turn: number; clues: Clue[];
  votes: Map<string, string[]>; sealed: Set<string>; votedAt: number;
  caught: string[]; guesses: Map<string, Guess>; verdict: Map<string, boolean>; gains: Map<string, number>;
}
interface Saved { n: number; total: number; key: number; deck: string[]; times: Record<string, number>; best: Heist | null }
/** El mejor golpe: quien, sin saber la palabra, la adivinó. */
export interface Heist { id: string; word: string }

export class Impostor implements Engine {
  readonly label = 'impostor';
  /** Nadie gana por sorteo si puede evitarse: con los mismos puntos decide lo hecho y, al final, quién votó bien más deprisa. */
  readonly edges: Edge[] = [
    ['más impostores descubiertos', (p) => p.stats.found],
    ['más veces sin que lo descubrieran', (p) => p.stats.hidden],
    ['menos votos en contra', (p) => -p.stats.accused],
    ['mejor ojo y más rápido', (p) => (p.stats.found ? -p.stats.voteMs / p.stats.found : -Infinity)],
  ];
  readonly champion = null;
  private t: Table;
  total = 5;
  private n = 0;
  private key = 0;
  /** Categorías por salir: hasta que no salen todas no se repite ninguna. */
  private deck: string[] = [];
  /** Cuántas veces ha sido impostor cada quien. */
  private times: Record<string, number> = {};
  private r: Round | null = null;
  private marks = new Map<string, Pick<Player, 'score' | 'stats'>>();
  private safe: Saved | null = null;
  private falls = 0;
  best: Heist | null = null;

  constructor(t: Table) { this.t = t; }

  // ───────── La palabra ─────────

  start() {
    this.n = 0;
    this.times = {};
    this.best = null;
    this.r = null;
    this.next();
  }

  private next(): void {
    this.t.deltas = [];
    if (this.t.empty('secret', () => this.next())) return;
    if (this.n >= this.total || this.t.live().length < 3) return this.t.toPodium();
    this.marks = new Map(this.t.players.map((p) => [p.id, { score: p.score, stats: { ...p.stats } }]));
    this.safe = { n: this.n, total: this.total, key: this.key, deck: [...this.deck], times: { ...this.times }, best: this.best };
    this.n++;
    this.deal();
  }
  private undo() {
    for (const p of this.t.players) {
      const m = this.marks.get(p.id);
      if (m) Object.assign(p, { score: m.score, stats: { ...m.stats } });
    }
    this.times = { ...this.safe?.times };
    this.best = this.safe?.best ?? null;
    this.t.deltas = [];
  }

  /** Una palabra que no haya salido hoy y que, si puede ser, nadie de la sala haya visto otro día. */
  private draw(): [Theme, Secret] {
    if (!this.deck.length) this.deck = this.t.shuffle(THEMES.map((x) => x.name));
    const name = this.deck.pop();
    const theme = THEMES.find((x) => x.name === name) ?? this.t.pickOne(THEMES);
    const { used, seen } = this.t;
    const left = theme.words.filter((w) => !used.has(w.id));
    const pool = left.length ? left : theme.words;
    const least = Math.min(...pool.map((w) => seen.get(w.id) ?? 0));
    const secret = this.t.pickOne(pool.filter((w) => (seen.get(w.id) ?? 0) === least));
    used.add(secret.id);
    return [theme, secret];
  }
  /**
   * Quien menos veces lo ha sido tiene más papeletas, pero todos tienen alguna:
   * si no, al final se sabría quién falta.
   */
  private choose(ids: string[], n: number): string[] {
    const list = [...ids], out: string[] = [];
    while (out.length < n && list.length > 1) {
      const least = Math.min(...list.map((id) => this.times[id] ?? 0));
      const weigh = (id: string) => 4 ** (least - (this.times[id] ?? 0));
      let at = this.t.rnd() * list.reduce((sum, id) => sum + weigh(id), 0);
      const i = Math.max(0, list.findIndex((id) => (at -= weigh(id)) < 0));
      out.push(...list.splice(i, 1));
    }
    return out;
  }

  private deal() {
    const [theme, secret] = this.draw();
    const ids = this.t.live().map((p) => p.id);
    const impostors = this.choose(ids, ids.length >= PAIR_FROM ? 2 : 1);
    for (const id of impostors) this.times[id] = (this.times[id] ?? 0) + 1;
    // Nadie cambia de sitio en toda la partida: cada ronda abre una persona distinta y el turno corre hacia su izquierda.
    // Abrir sin haber oído nada es lo peor que le puede pasar al impostor: le toca menos veces, sin que eso delate a nadie.
    const any = () => Math.floor(this.t.rnd() * ids.length);
    let first = any();
    if (impostors.includes(ids[first]) && this.t.rnd() < 0.6) first = any();
    const order = [...ids.slice(first), ...ids.slice(0, first)];
    this.r = {
      key: ++this.key, theme, secret, order, impostors, seen: new Set(), turn: 0, clues: [],
      votes: new Map(), sealed: new Set(), votedAt: 0, caught: [], guesses: new Map(), verdict: new Map(), gains: new Map(),
    };
    // La palabra ya queda apuntada: ni un corte puede repetirla.
    this.t.save();
    this.t.go('secret', T.secret, () => this.speak());
  }

  // ───────── Las pistas ─────────

  private get speaker() { const r = this.r; return r && this.t.phase === 'clue' ? r.order[r.turn % r.order.length] : null; }
  private lap(r: Round) { return Math.min(LAPS, Math.floor(r.turn / r.order.length) + 1); }
  private speak(): void {
    const r = this.r!;
    // A quien no está no se le espera.
    while (r.turn < r.order.length * LAPS && !this.t.get(r.order[r.turn % r.order.length])?.connected) this.say(r, null);
    if (r.turn >= r.order.length * LAPS) return this.ballot();
    this.t.go('clue', r.order.length > 8 ? T.clueMany : T.clue, () => { this.say(r, null); this.speak(); });
  }
  private say(r: Round, text: string | null) {
    r.clues.push({ id: r.order[r.turn % r.order.length], lap: this.lap(r), text });
    r.turn++;
  }

  // ───────── La votación ─────────

  private ballot() {
    const r = this.r!;
    r.votedAt = Date.now();
    this.t.go('vote', DEBATE(r.order.length), () => this.count());
  }
  private count() {
    const r = this.r!;
    const got = (id: string) => [...r.votes.values()].filter((v) => v.includes(id)).length;
    // Cae quien está entre los más votados sin empate: la duda favorece a quien se esconde.
    r.caught = r.impostors.filter((id) => got(id) > 0 && r.order.filter((x) => got(x) >= got(id)).length <= r.impostors.length);
    for (const id of r.order) if (!r.impostors.includes(id)) { const p = this.t.get(id); if (p) p.stats.accused += got(id); }
    this.t.go('tally', T.tally, () => this.t.go('unmask', T.unmask, () => this.last()));
  }
  /** Quienes están, sin contar a los robots. */
  private folk(ids: string[]) { return ids.filter((id) => { const p = this.t.get(id); return p?.connected && !p.bot; }); }
  /** La última oportunidad de quien cayó: dice la palabra en voz alta. Si cayeron dos, se ponen de acuerdo. */
  private last() {
    const r = this.r!;
    if (!r.caught.some((id) => this.t.get(id)?.connected)) return this.sum();
    // Aunque se le acabe el tiempo se pregunta al grupo: pudo decirla y olvidarse de tocar el botón.
    this.t.go('guess', T.guess, () => (this.folk(r.caught).length ? this.ask() : this.sum()));
  }
  /** Deciden quienes sabían la palabra. Jugando contra robots, la propia persona. */
  private judges(r: Round) {
    const crew = this.folk(r.order.filter((id) => !r.impostors.includes(id)));
    return crew.length ? crew : this.folk(r.caught);
  }
  /** La palabra queda a la vista de todos, y el grupo dice si era esa la que se oyó. */
  private ask() {
    const r = this.r!;
    if (!this.judges(r).length) return this.sum();
    this.t.go('verdict', T.verdict, () => {
      const said = [...r.verdict.values()], yes = said.filter(Boolean).length;
      // En la duda, a favor de quien adivinaba.
      const ok = yes > 0 && yes * 2 >= said.length;
      for (const id of r.caught) r.guesses.set(id, { text: '', ok });
      this.sum();
    });
  }

  private factor() { return this.n >= this.total && this.total > 1 ? 2 : 1; }
  private sum() {
    const r = this.r!;
    const k = this.factor();
    const gain = (id: string, n: number, why: string) => {
      const p = this.t.get(id);
      if (!p) return;
      this.t.add(p, n * k, why);
      r.gains.set(id, (r.gains.get(id) ?? 0) + n * k);
    };
    const stolen = (id: string) => !!r.guesses.get(id)?.ok;
    for (const id of r.impostors) {
      const p = this.t.get(id);
      if (!r.caught.includes(id)) { gain(id, IMPOSTOR_POINTS.hidden, 'no lo descubrieron'); if (p) p.stats.hidden++; }
      else if (stolen(id)) { gain(id, IMPOSTOR_POINTS.stolen, 'adivinó la palabra'); if (p) p.stats.stolen++; this.best = { id, word: r.secret.names[0] }; }
    }
    for (const [id, v] of r.votes) {
      if (r.impostors.includes(id)) continue;
      const hits = v.filter((x) => r.impostors.includes(x));
      const p = this.t.get(id);
      if (p) p.stats.found += hits.length;
      // Si adivina la palabra, se lleva la ronda: nadie cobra por haberle descubierto.
      const paid = hits.filter((x) => !stolen(x)).length;
      if (paid) gain(id, paid * IMPOSTOR_POINTS.vote, 'buen ojo');
    }
    this.falls = 0;
    this.t.go('close', T.close, () => this.next());
  }

  // ───────── Acciones ─────────

  act(p: Player, a: Action) {
    const r = this.r;
    const phase = this.t.phase;
    if (!r || !r.order.includes(p.id)) return;
    if (a.type === 'seen') {
      if (phase !== 'secret' || r.seen.has(p.id)) return;
      r.seen.add(p.id);
      this.t.changed();
      return this.check();
    }
    if (a.type === 'clue') {
      if (this.speaker !== p.id) return;
      // Ya la dijo de viva voz. Solo la de un robot va escrita.
      this.say(r, p.bot && a.value ? a.value : '');
      return this.speak();
    }
    if (a.type === 'accuse') {
      if (phase !== 'vote' || r.sealed.has(p.id) || !Array.isArray(a.ids)) return;
      const ids = [...new Set(a.ids)].filter((id) => id !== p.id && r.order.includes(id));
      if (ids.length !== Math.min(r.impostors.length, r.order.length - 1)) return;
      r.votes.set(p.id, ids);
      r.sealed.add(p.id);
      if (!r.impostors.includes(p.id) && ids.some((id) => r.impostors.includes(id))) p.stats.voteMs += Date.now() - r.votedAt;
      this.t.changed();
      return this.check();
    }
    if (a.type === 'guess') {
      if (phase !== 'guess' || !r.caught.includes(p.id)) return;
      // Lo de un robot va escrito y se sabe si acertó; lo de una persona lo oyó el grupo.
      if (p.bot && a.value) r.guesses.set(p.id, { text: a.value, ok: a.value === r.secret.names[0] });
      return this.t.fire();
    }
    if (a.type === 'judge') {
      if (phase !== 'verdict' || typeof a.value !== 'boolean' || !this.judges(r).includes(p.id)) return;
      r.verdict.set(p.id, a.value);
      this.t.changed();
      return this.check();
    }
  }
  draft() { /* Aquí nadie escribe. */ }

  /** Les toca hablar y no están: unos segundos y se sigue. */
  private hold(ids: string[]) {
    const out = () => !ids.some((id) => this.t.get(id)?.connected);
    if (out()) this.t.later(AWAY, () => { if (out()) this.t.fire(); });
  }
  /** Cuando nadie falta por hacer lo suyo, no se espera al reloj. */
  check() {
    const r = this.r;
    if (!r) return;
    const all = (ids: string[], did: { has(id: string): boolean }) => ids.every((id) => did.has(id) || !this.t.get(id)?.connected);
    if (this.t.phase === 'secret' && all(r.order, r.seen)) this.t.fire();
    else if (this.t.phase === 'vote' && all(r.order, r.sealed)) this.t.fire();
    else if (this.t.phase === 'clue') this.hold([this.speaker!]);
    else if (this.t.phase === 'guess') this.hold(r.caught);
    else if (this.t.phase === 'verdict') {
      const n = this.judges(r).length, yes = [...r.verdict.values()].filter(Boolean).length;
      if (r.verdict.size >= n || Math.max(yes, r.verdict.size - yes) * 2 > n) this.t.fire();
    }
  }
  done(p: Player) {
    const r = this.r;
    if (!r) return false;
    switch (this.t.phase) {
      case 'secret': return r.seen.has(p.id);
      case 'clue': return r.clues.some((c) => c.id === p.id && c.lap === this.lap(r));
      case 'vote': return r.sealed.has(p.id);
      case 'verdict': return r.verdict.has(p.id);
      default: return false;
    }
  }
  /** Mientras alguien intenta adivinar la palabra, el chat escrito espera. La voz sigue abierta: el juego es hablar. */
  busy() { return this.t.phase === 'guess'; }

  left(id: string) {
    const r = this.r;
    if (!r) return;
    const mine = r.order.indexOf(id);
    if (mine < 0) return;
    const phase = this.t.phase;
    const [lap, at, speaking] = [Math.floor(r.turn / r.order.length), r.turn % r.order.length, this.speaker === id];
    r.order.splice(mine, 1);
    r.clues = r.clues.filter((c) => c.id !== id);
    r.votes.delete(id);
    r.verdict.delete(id);
    for (const [who, v] of r.votes) if (v.includes(id)) { r.votes.delete(who); r.sealed.delete(who); }
    r.gains.delete(id);
    if (phase === 'close') return;
    // Sin impostor, o con muy poca gente, la ronda no tiene sentido: se reparte otra.
    if (r.impostors.includes(id) || r.order.length < 3) {
      this.undo();
      this.n--;
      return this.next();
    }
    if (phase !== 'clue') return;
    r.turn = lap * r.order.length + at - Number(mine < at);
    if (speaking) this.speak();
  }
  annul() {
    if (!this.r || this.t.phase === 'close') return;
    this.undo();
    this.deal();
  }
  finish() {
    // La ronda a medias no cuenta; la que ya se cobró, sí.
    if (this.t.phase !== 'close') this.undo();
    this.t.toPodium();
  }
  reset() { this.r = null; this.best = null; }
  rescue() {
    if (!this.safe || ++this.falls > 3) return this.t.toPodium();
    if (this.t.phase !== 'close') { this.undo(); this.n = this.safe.n; }
    this.next();
  }

  // ───────── Copia de seguridad ─────────

  save() { return this.t.phase === 'podium' ? { ...this.safe, best: this.best } : this.safe; }
  mark(id: string) {
    const m = this.t.phase === 'podium' ? null : this.marks.get(id);
    return m ? { score: m.score, stats: { ...m.stats } } : null;
  }
  load(x: unknown) {
    const s = x as Saved | null | undefined;
    if (!s) return;
    Object.assign(this, { n: s.n, total: s.total, key: s.key + 1000, deck: [...s.deck], times: { ...s.times }, best: s.best, safe: s });
  }
  /** Unos segundos para que vuelvan todos. La ronda que se jugaba empieza otra vez, con otra palabra. */
  resume() { this.t.go('secret', 9000, () => this.next()); }

  // ───────── Robots ─────────

  wake() {
    const r = this.r;
    if (!r) return;
    const rnd = this.t.rnd;
    for (const p of this.t.live()) {
      if (!p.bot || !r.order.includes(p.id)) continue;
      const guilty = r.impostors.includes(p.id);
      switch (this.t.phase) {
        case 'secret': this.t.later(1500 + rnd() * 2500, () => this.act(p, { type: 'seen' })); break;
        case 'clue':
          if (this.speaker === p.id) this.t.later(2600 + rnd() * 3000, () => {
            const said = r.clues.flatMap((c) => c.text ?? []);
            const free = r.theme.hints.filter((h) => !clueFault(h, guilty ? null : r.secret.names, said));
            if (free.length) this.act(p, { type: 'clue', value: this.t.pickOne(free) });
          });
          break;
        case 'vote':
          this.t.later(4000 + rnd() * 9000, () => {
            const others = this.t.shuffle(r.order.filter((id) => id !== p.id));
            const known = !guilty && rnd() < 0.45 ? r.impostors : [];
            this.act(p, { type: 'accuse', ids: [...new Set([...known, ...others])].slice(0, r.impostors.length) });
          });
          break;
        case 'guess':
          if (r.caught.includes(p.id) && !this.folk(r.caught).length) this.t.later(3500 + rnd() * 4000, () => this.act(p, { type: 'guess', value: (rnd() < 0.4 ? r.secret : this.t.pickOne(r.theme.words)).names[0] }));
      }
    }
  }

  // ───────── Lo que ve cada quien ─────────

  view(me: Player | undefined): ImpostorView | null {
    const phase: Phase = this.t.phase;
    if (phase === 'lobby') return null;
    const r = this.r;
    const base = { round: this.n, total: this.total, laps: LAPS, double: this.factor() === 2 };
    // Al volver de una caída todavía no hay palabra: se espera a que lleguen todos.
    if (!r) return { ...base, key: 0, theme: null, lap: 1, order: [], speaker: null, clues: [], count: 1, mine: null, sealed: [], myVote: null, votes: null, impostors: null, caught: null, guesses: {}, judges: [], verdict: {}, word: null, gains: null };
    const over = phase === 'close' || phase === 'podium';
    const known = over || phase === 'unmask' || phase === 'guess' || phase === 'verdict';
    const guilty = !!me && r.impostors.includes(me.id);
    return {
      ...base, key: r.key, theme: { name: r.theme.name, icon: r.theme.icon }, lap: this.lap(r), order: r.order, speaker: this.speaker, clues: r.clues, count: r.impostors.length,
      mine: me && r.order.includes(me.id) ? { guilty, names: guilty ? null : r.secret.names, mates: guilty ? r.impostors.filter((id) => id !== me.id) : [] } : null,
      sealed: [...r.sealed], myVote: (me && r.votes.get(me.id)) ?? null,
      votes: known || phase === 'tally' ? Object.fromEntries(r.votes) : null,
      impostors: known ? r.impostors : null, caught: known ? r.caught : null,
      guesses: over ? Object.fromEntries(r.guesses) : {},
      judges: phase === 'verdict' ? this.judges(r) : [], verdict: phase === 'verdict' ? Object.fromEntries(r.verdict) : {},
      word: over || phase === 'verdict' ? r.secret.names[0] : null,
      gains: phase === 'close' ? Object.fromEntries(r.gains) : null,
    };
  }

  awards(): Award[] {
    const best = (icon: Award['icon'], title: string, value: (p: Player) => number, detail: (p: Player) => string) => {
      const top = [...this.t.players].sort((a, b) => value(b) - value(a))[0];
      return top && value(top) > 0 ? [{ icon, title, id: top.id, detail: detail(top) }] : [];
    };
    const many = (n: number, one: string, more: string) => `${n} ${n === 1 ? one : more}`;
    const quick = (p: Player) => p.stats.voteMs / p.stats.found / 1000;
    return [
      ...best('lince', 'Ojo de lince', (p) => p.stats.found, (p) => many(p.stats.found, 'descubierto', 'descubiertos')),
      ...best('angel', 'Cara de ángel', (p) => p.stats.hidden, (p) => many(p.stats.hidden, 'vez sin caer', 'veces sin caer')),
      ...best('golpe', 'El gran golpe', (p) => p.stats.stolen, (p) => (this.best?.id === p.id ? `«${this.best.word}»` : many(p.stats.stolen, 'palabra', 'palabras'))),
      ...best('corazonada', 'La corazonada', (p) => (p.stats.found ? 1 / (quick(p) + 0.01) : 0), (p) => `en ${quick(p).toFixed(1).replace('.', ',')} s`),
      ...best('sospecha', 'Cara de culpable', (p) => p.stats.accused, (p) => many(p.stats.accused, 'voto injusto', 'votos injustos')),
    ];
  }
}
