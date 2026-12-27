import type { Action, Award, BastaView, BastaWord, Phase } from '../../shared/types.ts';
import { BASTA_CELLS } from '../../shared/types.ts';
import type { Player } from '../game.ts';
import type { Edge, Engine, Table } from '../mesa.ts';
import { ALPHABET, clean, example, FIXED, LISTS, read, same, SURPRISES, usual, type List } from './palabras.ts';
import { fits } from '../../shared/palabras.ts';

const T = { toss: 9000, letter: 4200, write: 75000, stop: 2800, round: 7000, suddenIntro: 5000, sudden: 20000, suddenEnd: 4500 };
/** Lo que tarda en llegar lo último que escribió cada quien después del grito. */
const LATE = 1200;
const POINTS = { only: 200, unique: 100, shared: 50 };
/** Gritar tiene premio si todo vale, y se paga por cada palabra que no. */
const SHOUT = 50;
const SUDDEN_ROUNDS = 3;

interface Word { text: string; key: string; known: boolean; wrong: boolean; ids: string[]; against: Set<string>; ok: boolean | null; points: number }
interface Round {
  /** Cambia con cada letra, también si se anula: así no se cuela lo escrito para otra. */
  key: number; thrower: string; letter: string; cats: List[]; thrown: boolean;
  sheets: Map<string, string[]>; filled: Map<string, number>;
  caller: string | null; stoppedAt: number;
  at: number; words: Word[][]; agreed: Set<string>;
  gains: Map<string, { words: number; shout: number }>;
}
interface Sudden { ids: string[]; round: number; letter: string; cat: List; winner: string | null; word: string | null; tries: Map<string, number> }
/** Una palabra que el grupo tumbó. Da para reírse al final. */
export interface Fallen { id: string; text: string; cat: string }
interface Saved { n: number; total: number; used: string[]; bag: string[]; deck: string[]; turns: string[]; fallen: Fallen[]; key: number }

export class Basta implements Engine {
  readonly label = 'basta';
  readonly edges: Edge[] = [
    ['más palabras únicas', (p) => p.stats.unique],
    ['más veces ¡Basta!', (p) => p.stats.calls],
    ['más palabras válidas', (p) => p.stats.valid],
  ];
  private t: Table;
  /** Cuántas letras se juegan. Lo pone la mesa al empezar. */
  total = 5;
  private n = 0;
  private key = 0;
  private used: string[] = [];
  /** Letras y sorpresas por salir: siguen de una partida a la otra, para que tarden en repetirse. */
  private bag: string[] = [];
  private deck: string[] = [];
  /** A quién le toca tirar. */
  private turns: string[] = [];
  private r: Round | null = null;
  private sudden: Sudden | null = null;
  private marks = new Map<string, Pick<Player, 'score' | 'stats'>>();
  private safe: Saved | null = null;
  fallen: Fallen[] = [];
  private pulse: ReturnType<typeof setTimeout> | null = null;
  private falls = 0;

  constructor(t: Table) { this.t = t; }

  get champion() { return this.sudden?.winner ?? null; }

  // ───────── La letra ─────────

  start() {
    this.n = 0;
    this.used = [];
    this.fallen = [];
    this.sudden = null;
    this.r = null;
    this.turns = [];
    this.next();
  }

  private next(): void {
    this.t.deltas = [];
    if (this.t.empty('toss', () => this.next())) return;
    this.keep();
    if (this.n >= this.total) return this.settle();
    if (!this.turns.some((id) => this.t.get(id)?.connected)) this.turns = this.t.shuffle(this.t.live().map((p) => p.id));
    const at = this.turns.findIndex((id) => this.t.get(id)?.connected);
    const [thrower] = this.turns.splice(at, 1);
    this.n++;
    this.deal(thrower);
  }

  /** El punto al que se vuelve si esta letra se anula o se cae el servidor. */
  private keep() {
    this.marks = new Map(this.t.players.map((p) => [p.id, { score: p.score, stats: { ...p.stats } }]));
    this.safe = {
      n: this.n, total: this.total, used: [...this.used], bag: [...this.bag], deck: [...this.deck], turns: [...this.turns], fallen: [...this.fallen], key: this.key,
    };
    this.t.save();
  }
  private undo() {
    for (const p of this.t.players) {
      const m = this.marks.get(p.id);
      if (m) Object.assign(p, { score: m.score, stats: { ...m.stats } });
    }
    this.fallen = [...(this.safe?.fallen ?? [])];
    this.t.deltas = [];
  }

  private draw(avoid = ''): string {
    const free = () => this.bag.filter((l) => l !== avoid && !this.used.includes(l));
    if (!free().length) this.bag = [...this.bag, ...this.t.shuffle(ALPHABET.filter((l) => !this.bag.includes(l)))];
    const letter = free()[0] ?? this.t.pickOne(ALPHABET);
    this.bag = this.bag.filter((l) => l !== letter);
    return letter;
  }
  /** La sorpresa se escoge sabiendo la letra: así siempre hay algo que poner. */
  private surprise(letter: string): List {
    const fits = (id: string) => !LISTS.get(id)!.skip.includes(letter);
    if (!this.deck.some(fits)) this.deck = this.t.shuffle(SURPRISES.map((c) => c.id));
    const id = this.deck.find(fits)!;
    this.deck = this.deck.filter((x) => x !== id);
    return LISTS.get(id)!;
  }

  private deal(thrower: string, avoid?: string) {
    const letter = this.draw(avoid);
    this.r = {
      key: ++this.key, thrower, letter, cats: [...FIXED, this.surprise(letter)], thrown: false, sheets: new Map(), filled: new Map(),
      caller: null, stoppedAt: 0, at: -1, words: [], agreed: new Set(), gains: new Map(),
    };
    this.t.go('toss', T.toss, () => this.toss());
  }
  private toss() {
    const r = this.r!;
    r.thrown = true;
    this.used.push(r.letter);
    this.t.go('letter', T.letter, () => this.t.go('write', T.write, () => this.stop(null)));
  }

  // ───────── A escribir ─────────

  private count(r: Round, words: string[]) {
    return r.cats.filter((c, i) => fits(r.letter, words[i] ?? '', c.both) === true).length;
  }
  private fill(r: Round, p: Player, words: unknown) {
    const list = Array.isArray(words) ? words : [];
    const sheet = r.cats.map((_, i) => clean(list[i]));
    r.sheets.set(p.id, sheet);
    const n = this.count(r, sheet);
    if (r.filled.get(p.id) === n) return n;
    r.filled.set(p.id, n);
    // Todos escriben a la vez: basta con contarlo unas pocas veces por segundo.
    this.pulse ??= setTimeout(() => {
      this.pulse = null;
      if (this.t.phase === 'write' && this.r) this.t.whisper('avance', Object.fromEntries(this.r.filled));
    }, 200);
    this.pulse.unref?.();
    return n;
  }
  draft(p: Player, d: Record<string, unknown>) {
    const r = this.r;
    if (!r || d.key !== r.key) return;
    const late = this.t.phase === 'stop' && r.caller !== p.id && Date.now() - r.stoppedAt < LATE;
    if (this.t.phase === 'write' || late) this.fill(r, p, d.words);
  }
  private stop(id: string | null) {
    const r = this.r!;
    r.caller = id;
    r.stoppedAt = Date.now();
    const caller = this.t.get(id);
    if (caller) caller.stats.calls++;
    this.t.go('stop', T.stop, () => this.judge());
  }

  // ───────── El repaso ─────────

  private judge() {
    const r = this.r!;
    r.words = r.cats.map((cat, i) => {
      const words: Word[] = [];
      for (const p of this.t.players) {
        const w = read(cat, r.letter, r.sheets.get(p.id)?.[i] ?? '');
        if (!w) continue;
        const twin = words.find((x) => x.wrong === w.wrong && same(cat, x, w));
        // Si una de las dos se conoce, ya no hay nada que votar.
        if (twin) { twin.ids.push(p.id); if (w.known) Object.assign(twin, { key: w.key, text: w.text, known: true, ok: true }); continue; }
        words.push({ ...w, ids: [p.id], against: new Set(), ok: w.wrong ? false : w.known ? true : null, points: 0 });
      }
      return words;
    });
    r.at = -1;
    this.cell();
  }
  /** Quienes pueden decir que no vale: los demás que sigan en la sala. */
  private judges(w: Word) { return this.t.live().filter((p) => !w.ids.includes(p.id)); }
  private open(r: Round) { return r.words[r.at].filter((w) => w.ok === null && this.judges(w).length > 0); }

  private cell(): void {
    const r = this.r!;
    this.t.deltas = [];
    if (++r.at >= BASTA_CELLS) return this.sum();
    r.agreed.clear();
    const open = this.open(r).length;
    if (open) this.t.go('check', Math.min(18000, 9000 + open * 900), () => this.seal());
    else this.seal();
  }
  private seal() {
    const r = this.r!;
    const words = r.words[r.at];
    for (const w of words) {
      if (w.ok !== null) continue;
      // La tumba más de la mitad de los demás. Si la pusieron varios, además hacen falta tantos votos como dueños.
      const against = [...w.against].filter((id) => this.t.get(id));
      // Cuenta también el voto de quien se quedó sin señal después de votar.
      const voters = new Set([...this.judges(w).map((p) => p.id), ...against]).size;
      w.ok = !(against.length * 2 > voters && against.length >= w.ids.length);
      if (!w.ok) for (const id of w.ids) {
        this.fallen.push({ id, text: w.text, cat: r.cats[r.at].name });
        const p = this.t.get(id);
        if (p) p.stats.fallen++;
      }
    }
    const good = words.filter((w) => w.ok);
    const people = good.reduce((n, w) => n + w.ids.length, 0);
    for (const w of good) {
      w.points = (w.ids.length > 1 ? POINTS.shared : people === 1 && this.t.players.length > 1 ? POINTS.only : POINTS.unique) * this.factor();
      for (const id of w.ids) {
        const p = this.t.get(id);
        if (!p) continue;
        this.t.add(p, w.points, r.cats[r.at].name);
        this.gain(r, id).words += w.points;
        p.stats.valid++;
        if (w.ids.length > 1) p.stats.shared++;
        else p.stats.unique++;
        if (people === 1) p.stats.alone++;
      }
    }
    this.t.go('marks', 2700 + Math.min(3400, words.length * 420), () => this.cell());
  }
  /** La última letra vale el doble: nadie está fuera hasta el final. */
  private factor() { return this.n >= this.total ? 2 : 1; }
  private gain(r: Round, id: string) {
    let g = r.gains.get(id);
    if (!g) r.gains.set(id, (g = { words: 0, shout: 0 }));
    return g;
  }

  /** Se cierra la letra: a quien gritó se le premia o se le cobra. */
  private sum() {
    const r = this.r!;
    const caller = this.t.get(r.caller);
    if (caller) {
      const good = r.words.filter((cell) => cell.some((w) => w.ok && w.ids.includes(caller.id))).length;
      const amount = (good === BASTA_CELLS ? SHOUT : (good - BASTA_CELLS) * SHOUT) * this.factor();
      this.t.add(caller, amount, 'basta');
      this.gain(r, caller.id).shout = amount;
    }
    for (const p of this.t.players) {
      const g = r.gains.get(p.id);
      const got = g ? g.words + g.shout : 0;
      if (got > p.stats.peak) Object.assign(p.stats, { peak: got, peakAt: r.letter });
    }
    this.falls = 0;
    this.t.go('round', T.round, () => this.next());
  }

  // ───────── Muerte súbita ─────────

  private settle() {
    this.r = null;
    const top = Math.max(...this.t.players.map((p) => p.score));
    const tied = this.t.players.filter((p) => p.score === top);
    // Si nadie hizo puntos, o los empatados se fueron, no hay nada que desempatar.
    if (tied.length < 2 || top <= 0 || !tied.some((p) => p.connected)) return this.t.toPodium();
    this.sudden = { ids: tied.map((p) => p.id), round: 0, letter: '', cat: FIXED[0], winner: null, word: null, tries: new Map() };
    this.t.go('suddenIntro', T.suddenIntro, () => this.ask());
  }
  private ask() {
    const s = this.sudden!;
    const letter = this.draw();
    this.used.push(letter);
    // De las cinco de siempre, una en la que con esa letra se conozcan muchas.
    const rich = FIXED.filter((c) => c.id !== s.cat.id || !s.round).filter((c) => usual(c, letter).length >= 12);
    Object.assign(s, { round: s.round + 1, letter, cat: this.t.pickOne(rich.length ? rich : FIXED), winner: null, word: null, tries: new Map() });
    this.t.go('sudden', T.sudden, () => this.t.go('suddenEnd', T.suddenEnd, () => (s.winner || s.round >= SUDDEN_ROUNDS ? this.t.toPodium() : this.ask())));
  }

  // ───────── Acciones ─────────

  act(p: Player, a: Action) {
    const { r, sudden: s } = this;
    const phase = this.t.phase;
    if (a.type === 'toss') { if (phase === 'toss' && r?.thrower === p.id) this.t.fire(); return; }
    if (a.type === 'basta') {
      // La primera que llega cierra la letra para todos. Hace falta tenerlo todo escrito.
      // El grito dice de qué letra es: uno que llegue tarde no puede pisar la hoja siguiente.
      if (phase === 'write' && r && (a.key ?? r.key) === r.key && this.fill(r, p, a.words) === BASTA_CELLS) this.stop(p.id);
      return;
    }
    if (a.type === 'object') {
      const w = phase === 'check' && r ? r.words[r.at][a.value] : undefined;
      if (!w || w.ok !== null || w.ids.includes(p.id)) return;
      if (a.on) { w.against.add(p.id); r!.agreed.delete(p.id); } else w.against.delete(p.id);
      this.t.changed();
      return this.check();
    }
    if (a.type === 'agree') {
      if (phase !== 'check' || !r || r.agreed.has(p.id)) return;
      r.agreed.add(p.id);
      this.t.changed();
      return this.check();
    }
    if (a.type === 'word') {
      if (phase !== 'sudden' || !s || s.winner || !s.ids.includes(p.id)) return;
      const w = read(s.cat, s.letter, clean(a.value));
      if (!w) return;
      if (w.known) { Object.assign(s, { winner: p.id, word: w.text }); return this.t.fire(); }
      s.tries.set(p.id, (s.tries.get(p.id) ?? 0) + 1);
      this.t.changed();
    }
  }

  /** Con todos de acuerdo no se espera al reloj. A quien solo le toca mirar no se le espera. */
  check() {
    const r = this.r;
    if (this.t.phase === 'check' && r) {
      const open = this.open(r);
      const waiting = this.t.live().some((p) => !r.agreed.has(p.id) && open.some((w) => !w.ids.includes(p.id)));
      if (!waiting) this.t.fire();
    }
    const s = this.sudden;
    if (this.t.phase === 'sudden' && s && !s.ids.some((id) => this.t.get(id)?.connected)) this.t.fire();
  }
  done(p: Player) {
    if (this.t.phase === 'write') return this.r?.filled.get(p.id) === BASTA_CELLS;
    return this.t.phase === 'check' && !!this.r?.agreed.has(p.id);
  }
  busy() { return ['write', 'stop', 'sudden'].includes(this.t.phase); }

  left(id: string) {
    const { r, sudden: s } = this;
    this.turns = this.turns.filter((x) => x !== id);
    if (r) {
      r.sheets.delete(id);
      r.filled.delete(id);
      r.agreed.delete(id);
      for (const cell of r.words) for (const w of cell) { w.ids = w.ids.filter((x) => x !== id); w.against.delete(id); }
      r.words = r.words.map((cell) => cell.filter((w) => w.ids.length));
      if (r.caller === id) r.caller = null;
      r.gains.delete(id);
      // Si le tocaba tirar, tira otra persona. Después ya da igual quién tiró.
      if (r.thrower === id) r.thrower = this.t.phase === 'toss' && this.t.live().length ? this.t.pickOne(this.t.live()).id : '';
    }
    if (s) {
      s.ids = s.ids.filter((x) => x !== id);
      if (s.ids.length < 2 && this.t.phase !== 'podium') return this.t.toPodium();
    }
  }
  annul() {
    if (this.sudden && ['sudden', 'suddenEnd'].includes(this.t.phase)) { this.sudden.round--; return this.ask(); }
    if (!this.r || this.sudden) return;
    this.undo();
    // La letra anulada vuelve a la bolsa, al final.
    const { letter, thrower } = this.r;
    this.used = this.used.filter((l) => l !== letter);
    this.bag.push(letter);
    this.deal(this.t.get(thrower)?.connected ? thrower : this.t.pickOne(this.t.live()).id, letter);
  }
  finish() {
    if (this.sudden) return;
    // La letra a medias no cuenta; la que ya se repasó, sí.
    if (this.t.phase !== 'round') this.undo();
    this.settle();
  }
  reset() { this.r = null; this.sudden = null; this.fallen = []; }
  rescue() {
    if (this.sudden || !this.safe || ++this.falls > 3) return this.t.toPodium();
    if (this.t.phase !== 'round') { this.undo(); this.n = this.safe.n; this.used = [...this.safe.used]; }
    this.next();
  }

  // ───────── Copia de seguridad ─────────

  save() { return this.t.phase === 'podium' ? { ...this.safe, fallen: this.fallen } : this.safe; }
  mark(id: string) {
    const m = this.t.phase === 'podium' ? null : this.marks.get(id);
    return m ? { score: m.score, stats: { ...m.stats } } : null;
  }
  load(x: unknown) {
    const s = x as Saved | null | undefined;
    if (!s) return;
    Object.assign(this, { n: s.n, total: s.total, used: [...s.used], bag: [...s.bag], deck: s.deck.filter((id) => LISTS.has(id)), turns: [...s.turns], fallen: [...s.fallen], key: s.key + 1000, safe: s });
  }
  /** Unos segundos para que vuelvan todos los móviles. La letra que se estaba jugando empieza otra vez. */
  resume() { this.t.go('toss', 9000, () => this.next()); }

  // ───────── Robots ─────────

  wake() {
    const { r, sudden: s } = this;
    const rnd = this.t.rnd;
    for (const p of this.t.live()) {
      if (!p.bot) continue;
      switch (this.t.phase) {
        case 'toss': if (r?.thrower === p.id) this.t.later(1400 + rnd() * 1200, () => this.act(p, { type: 'toss' })); break;
        case 'write': this.scribble(r!, p); break;
        case 'check':
          this.t.later(1500 + rnd() * 2500, () => {
            r!.words[r!.at].forEach((w, value) => { if (w.ok === null && rnd() < 0.15) this.act(p, { type: 'object', value, on: true }); });
            this.act(p, { type: 'agree' });
          });
          break;
        case 'sudden':
          if (s!.ids.includes(p.id)) this.t.later(6000 + rnd() * 9000, () => this.act(p, { type: 'word', value: this.t.pickOne(usual(s!.cat, s!.letter)) }));
      }
    }
  }
  private scribble(r: Round, p: Player) {
    const sheet = r.cats.map(() => '');
    let at = 0;
    for (const i of this.t.shuffle(r.cats.map((_, k) => k))) {
      at += 6000 + this.t.rnd() * 7000;
      this.t.later(at, () => {
        const luck = this.t.rnd();
        if (luck > 0.1) sheet[i] = luck < 0.2 ? `${r.letter}${this.t.pickOne(['atrulo', 'olifante', 'ubinado', 'elerico'])}` : this.t.pickOne(usual(r.cats[i], r.letter));
        this.fill(r, p, sheet);
      });
    }
    this.t.later(at + 2500 + this.t.rnd() * 3000, () => this.act(p, { type: 'basta', words: sheet }));
  }

  // ───────── Lo que ve cada quien ─────────

  view(me: Player | undefined): BastaView | null {
    const { r, sudden: s } = this;
    const phase: Phase = this.t.phase;
    if (phase === 'lobby') return null;
    const cats = s ? [s.cat] : r?.cats ?? FIXED;
    const cell = r && (phase === 'check' || phase === 'marks') ? r.words[r.at] : null;
    const has = new Set(cell?.flatMap((w) => w.ids));
    const words = cell?.map((w): BastaWord => ({
      text: w.text, ids: w.ids, known: w.known, wrong: w.wrong, against: [...w.against], ok: w.ok, points: w.points,
    })) ?? null;
    return {
      key: r?.key ?? 0, round: this.n, total: this.total, thrower: r?.thrower ?? '',
      letter: s ? s.letter || null : r?.thrown ? r.letter : null, used: this.used, double: this.factor() === 2,
      cats: cats.map(({ id, icon, name, ask, both }) => ({ id, icon, name, ask, both })),
      filled: r ? Object.fromEntries(r.filled) : {},
      mine: (me && ['write', 'stop'].includes(phase) && r?.sheets.get(me.id)) || null,
      caller: r?.caller ?? null, at: r?.at ?? -1, words, blank: cell ? this.t.players.filter((p) => !has.has(p.id)).map((p) => p.id) : [],
      // La misma para todos y durante toda la pantalla.
      example: words && !words.some((w) => w.ok !== false) ? example(cats[r!.at], r!.letter, r!.key) : null,
      gains: r && phase === 'round' ? Object.fromEntries(r.gains) : null,
      sudden: s && { ids: s.ids, round: s.round, total: SUDDEN_ROUNDS, winner: s.winner, word: s.word, tries: (me && s.tries.get(me.id)) ?? 0 },
    };
  }

  awards(): Award[] {
    const best = (icon: Award['icon'], title: string, value: (p: Player) => number, detail: (p: Player) => string) => {
      const top = [...this.t.players].sort((a, b) => value(b) - value(a))[0];
      return top && value(top) > 0 ? [{ icon, title, id: top.id, detail: detail(top) }] : [];
    };
    const many = (n: number, one: string, more: string) => `${n} ${n === 1 ? one : more}`;
    /** Su mejor invento, si cabe en el renglón. */
    const invented = (p: Player) => {
      const [top] = this.fallen.filter((x) => x.id === p.id && x.text.length > 3 && x.text.length <= 14).sort((a, b) => b.text.length - a.text.length);
      return top && `«${top.text}»`;
    };
    return [
      ...best('unicas', 'Diccionario', (p) => p.stats.unique, (p) => many(p.stats.unique, 'única', 'únicas')),
      ...best('dedo', 'Dedo veloz', (p) => p.stats.calls, (p) => many(p.stats.calls, 'grito', 'gritos')),
      ...best('sola', 'Nadie más la tenía', (p) => p.stats.alone, (p) => many(p.stats.alone, 'vez', 'veces')),
      ...best('letra', 'La mejor letra', (p) => p.stats.peak, (p) => `${p.stats.peak} con ${p.stats.peakAt}`),
      ...best('inventor', 'Gran inventor', (p) => p.stats.fallen, (p) => invented(p) ?? many(p.stats.fallen, 'tumbada', 'tumbadas')),
      ...best('colmena', 'Mente colmena', (p) => p.stats.shared, (p) => many(p.stats.shared, 'repetida', 'repetidas')),
    ];
  }
}
