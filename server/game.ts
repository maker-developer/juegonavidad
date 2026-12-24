import { randomUUID } from 'node:crypto';
import {
  BOARD, POINTS, SAFE,
  type Action, type Award, type Delta, type Difficulty, type Fact, type MiniKind,
  type MoveView, type Phase, type QuestionView, type RoomView,
} from '../shared/types.ts';
import { QUESTIONS, type Question } from './questions/index.ts';
import { PROBABLE } from './probable.ts';

/** Acelera el reloj en las pruebas (0.01 = cien veces más rápido). */
const SCALE = Number(process.env.TIME_SCALE ?? 1);

export const MAX_PLAYERS = 12;
const START_SCORE = 300;
const LAP = 200;
const EAT = 50;
const STEAL_FAIL = 50;
const BET_WIN = 20;

const T = {
  spin: 5600, difficulty: 12000, bet: 20000, answer: 20000, steal: 8000, stealAnswer: 12000,
  reveal: 6500, roll: 10000, rolling: 1700, landed: 2800, pick: 15000,
  miniIntro: 4000, lightning: 12000, vote: 18000, miniResult: 4500, voteResult: 6500,
  finalBet: 25000, finalAsk: 25000, finalResult: 9000,
};

const COLORS = [
  '#e5383b', '#2878c8', '#ffb703', '#2a9d5c', '#e85d9e', '#8a4fd3',
  '#f3722c', '#12a5b5', '#9c6644', '#7cb518', '#5465ff', '#b5179e',
];

export interface Player {
  id: string; token: string; name: string; color: string;
  photo: { type: string; data: Buffer } | null; photoV: number;
  connected: boolean; score: number; pos: number; turns: number;
  shield: boolean; double: boolean; facts: Fact[];
  stats: { asked: number; right: number; steals: number; bets: number; betsWon: number; eats: number; eaten: number };
}

interface ActiveQuestion extends QuestionView { answer: number }
interface Turn {
  n: number; targetId: string; wheel: string[]; pool: string[];
  difficulty: Difficulty | null; worth: number; question: ActiveQuestion | null;
  answer: number | null; thiefId: string | null; thiefAnswer: number | null;
  bets: Map<string, boolean>; right: boolean | null; undo: (() => void) | null;
}
interface Mini {
  kind: MiniKind; round: number; total: number; question: ActiveQuestion | null;
  prompt: string | null; authorId: string | null; truth: boolean | null;
  votes: Map<string, { value: number | string; at: number }>; winners: string[]; startedAt: number;
}
interface Final {
  question: ActiveQuestion; bets: Map<string, number>; answers: Map<string, number>;
}

const freshStats = () => ({ asked: 0, right: 0, steals: 0, bets: 0, betsWon: 0, eats: 0, eaten: 0 });

export class Room {
  readonly code: string;
  players: Player[] = [];
  hostId = '';
  phase: Phase = 'lobby';
  minutes = 45;
  touched = Date.now();
  used = new Set<string>();

  private onChange: (room: Room) => void;
  private rnd: () => number;
  private timer: ReturnType<typeof setTimeout> | null = null;
  private next: (() => void) | null = null;
  private endsAt = 0;
  private total = 0;
  private pausedLeft: number | null = null;
  private autoPaused = false;
  private gameEndsAt = 0;

  private turn: Turn | null = null;
  private turnCount = 0;
  private lastTarget = '';
  private move: MoveView | null = null;
  private mini: Mini | null = null;
  private miniQueue: MiniKind[] = [];
  private usedPrompts = new Set<string>();
  private usedFacts = new Set<Fact>();
  private final: Final | null = null;
  private deltas: Delta[] = [];

  constructor(code: string, onChange: (room: Room) => void, rnd: () => number = Math.random) {
    this.code = code;
    this.onChange = onChange;
    this.rnd = rnd;
  }

  // ───────── Jugadores ─────────

  join(name: string, photo: Player['photo']): Player {
    const inGame = this.phase !== 'lobby';
    const taken = new Set(this.players.map((p) => p.color));
    const p: Player = {
      id: randomUUID().slice(0, 8), token: randomUUID(), name, photo, photoV: photo ? 1 : 0,
      color: COLORS.find((c) => !taken.has(c)) ?? COLORS[0],
      connected: true, pos: 0, shield: false, double: false, facts: [], stats: freshStats(),
      score: inGame && this.players.length ? Math.min(...this.players.map((x) => x.score)) : START_SCORE,
      turns: inGame ? this.minTurns() : 0,
    };
    this.players.push(p);
    if (!this.hostId) this.hostId = p.id;
    this.changed();
    return p;
  }

  setConnected(p: Player, on: boolean) {
    if (p.connected === on) return;
    if (on) p.turns = Math.max(p.turns, this.minTurns());
    p.connected = on;
    if (on && this.autoPaused) this.resume();
    if (!on && this.live().length === 0 && this.timer) {
      this.pause();
      this.autoPaused = true;
    }
    this.changed();
    if (!on) this.checkDone();
  }

  /** Si el anfitrión se fue, otro toma el mando. */
  ensureHost() {
    const host = this.get(this.hostId);
    if (host?.connected) return;
    const other = this.live()[0];
    if (other) {
      this.hostId = other.id;
      this.changed();
    }
  }

  get(id: string | null | undefined) { return this.players.find((p) => p.id === id); }
  live() { return this.players.filter((p) => p.connected); }
  private minTurns() {
    const live = this.live();
    return live.length ? Math.min(...live.map((p) => p.turns)) : 0;
  }

  // ───────── Reloj ─────────

  private changed() {
    this.touched = Date.now();
    this.onChange(this);
  }

  private go(phase: Phase, ms: number, next: () => void) {
    this.stop();
    this.phase = phase;
    this.next = next;
    this.total = ms;
    this.pausedLeft = null;
    this.arm(ms * SCALE);
    this.changed();
  }
  private arm(ms: number) {
    this.endsAt = Date.now() + ms;
    this.timer = setTimeout(() => this.fire(), ms);
  }
  private stop() {
    if (this.timer) clearTimeout(this.timer);
    this.timer = null;
  }
  private fire() {
    this.stop();
    const fn = this.next;
    this.next = null;
    try {
      fn?.();
    } catch (err) {
      console.error(`[${this.code}] error en ${this.phase}`, err);
      this.startTurn();
    }
  }
  private pause() {
    if (!this.timer) return;
    this.stop();
    this.pausedLeft = Math.max(0, this.endsAt - Date.now());
    this.gameEndsAt -= Date.now();
  }
  private resume() {
    this.autoPaused = false;
    if (this.pausedLeft === null) return;
    this.gameEndsAt += Date.now();
    const left = this.pausedLeft;
    this.pausedLeft = null;
    this.arm(left);
  }
  destroy() { this.stop(); }

  // ───────── Utilidades ─────────

  private pickOne<A>(list: A[]): A { return list[Math.floor(this.rnd() * list.length)]; }
  private shuffle<A>(list: A[]): A[] {
    const a = [...list];
    for (let i = a.length - 1; i > 0; i--) {
      const j = Math.floor(this.rnd() * (i + 1));
      [a[i], a[j]] = [a[j], a[i]];
    }
    return a;
  }
  private add(p: Player, amount: number, why: string) {
    p.score += amount;
    this.deltas.push({ id: p.id, amount, why });
  }

  private draw(difficulty: Difficulty): ActiveQuestion {
    const level = QUESTIONS.filter((q) => q.difficulty === difficulty);
    let pool = level.filter((q) => !this.used.has(q.id));
    if (!pool.length) {
      level.forEach((q) => this.used.delete(q.id));
      pool = level;
    }
    // Primero la categoría y luego la pregunta: así salen temas variados.
    const category = this.pickOne([...new Set(pool.map((q) => q.category))]);
    const q: Question = this.pickOne(pool.filter((x) => x.category === category));
    this.used.add(q.id);
    const options = this.shuffle(q.options);
    return { category, text: q.text, options, correct: null, answer: options.indexOf(q.options[0]) };
  }

  // ───────── Turno ─────────

  private startGame(minutes: number) {
    this.minutes = minutes;
    this.gameEndsAt = Date.now() + minutes * 60000 * SCALE;
    this.turnCount = 0;
    this.lastTarget = '';
    this.final = null;
    this.miniQueue = [];
    this.usedFacts.clear();
    for (const p of this.players) {
      Object.assign(p, { score: START_SCORE, pos: 0, turns: 0, shield: false, double: false, stats: freshStats() });
    }
    this.startTurn();
  }

  private startTurn() {
    this.move = null;
    this.mini = null;
    this.deltas = [];
    const live = this.live();
    if (!live.length) {
      // Nadie conectado: se espera a que alguien vuelva.
      this.go('landed', 5000, () => this.startTurn());
      this.pause();
      this.autoPaused = true;
      return;
    }
    const min = this.minTurns();
    const even = live.every((p) => p.turns === min);
    if (even && this.turnCount > 0 && Date.now() >= this.gameEndsAt) return this.startFinal();

    const pool = live.filter((p) => p.turns === min);
    const fresh = pool.filter((p) => p.id !== this.lastTarget);
    const target = this.pickOne(fresh.length ? fresh : pool);
    target.turns++;
    this.lastTarget = target.id;
    this.turn = {
      n: ++this.turnCount, targetId: target.id, wheel: live.map((p) => p.id), pool: pool.map((p) => p.id),
      difficulty: null, worth: 0, question: null, answer: null, thiefId: null, thiefAnswer: null,
      bets: new Map(), right: null, undo: null,
    };
    this.go('spin', T.spin, () => this.go('difficulty', T.difficulty, () => this.chooseDifficulty(2)));
  }

  private chooseDifficulty(d: Difficulty) {
    const t = this.turn!;
    const target = this.get(t.targetId)!;
    t.difficulty = d;
    t.worth = POINTS[d] * (target.double ? 2 : 1);
    this.openBets();
  }

  private openBets() {
    const t = this.turn!;
    t.question = this.draw(t.difficulty!);
    t.bets = new Map();
    t.answer = t.thiefAnswer = t.thiefId = t.right = null;
    this.deltas = [];
    // Para poder anular la pregunta y dejarlo todo como estaba.
    const before = this.players.map((p) => ({ p, score: p.score, double: p.double, stats: { ...p.stats } }));
    t.undo = () => before.forEach(({ p, ...s }) => Object.assign(p, s));
    this.go('bet', T.bet, () => this.openAnswer());
    this.checkDone();
  }

  private openAnswer() {
    this.go('answer', T.answer, () => this.targetAnswered(null));
  }

  private targetAnswered(value: number | null) {
    const t = this.turn!;
    const target = this.get(t.targetId)!;
    t.answer = value;
    t.right = value === t.question!.answer;
    target.stats.asked++;
    target.double = false;
    for (const [id, bet] of t.bets) {
      const p = this.get(id);
      if (!p) continue;
      p.stats.bets++;
      if (bet === t.right) {
        p.stats.betsWon++;
        this.add(p, BET_WIN, 'apuesta');
      }
    }
    if (t.right) {
      target.stats.right++;
      this.add(target, t.worth, 'respuesta');
      return this.reveal();
    }
    if (this.live().some((p) => p.id !== t.targetId)) this.go('steal', T.steal, () => this.reveal());
    else this.reveal();
  }

  private thiefAnswered(value: number | null) {
    const t = this.turn!;
    const thief = this.get(t.thiefId);
    t.thiefAnswer = value;
    if (thief) {
      if (value === t.question!.answer) {
        thief.stats.steals++;
        this.add(thief, POINTS[t.difficulty!] / 2, 'robo');
      } else this.add(thief, -STEAL_FAIL, 'robo fallido');
    }
    this.reveal();
  }

  private reveal() {
    this.go('reveal', T.reveal, () => this.openRoll(0));
  }

  // ───────── Dados y tablero ─────────

  private openRoll(count: number) {
    this.deltas = [];
    const target = this.get(this.turn!.targetId);
    if (!target) return this.startTurn();
    this.move = {
      dice: [], from: target.pos, to: target.pos, count, back: false, again: false, text: '', icon: '', pick: null,
    };
    this.go('roll', T.roll, () => this.roll());
  }

  private roll() {
    const m = this.move!;
    const die = () => 1 + Math.floor(this.rnd() * 6);
    m.dice = this.turn!.right ? [die(), die()] : [die()];
    const doubles = m.dice.length === 2 && m.dice[0] === m.dice[1];
    m.count++;
    m.back = doubles && m.count >= 3;
    m.again = doubles && !m.back;
    this.go('rolling', T.rolling, () => this.advance());
  }

  private advance() {
    const m = this.move!;
    const p = this.get(this.turn!.targetId);
    if (!p) return this.startTurn();
    if (m.back) {
      p.pos = m.to = 0;
      m.icon = '🏠';
      m.text = `¡Tres dobles seguidos! ${p.name} vuelve a la salida`;
      return this.go('landed', T.landed, () => this.afterLanding());
    }
    const steps = m.dice.reduce((a, b) => a + b, 0);
    const lap = p.pos + steps >= BOARD.length;
    p.pos = m.to = (p.pos + steps) % BOARD.length;
    this.go('moving', steps * 230 + 500, () => this.land(p, lap));
  }

  private land(p: Player, lap: boolean) {
    const m = this.move!;
    const notes: string[] = [];
    let icon = '👣';
    let then = () => this.afterLanding();

    if (lap) {
      this.add(p, LAP, 'vuelta completa');
      notes.push(`¡Vuelta completa! +${LAP}`);
      icon = '🏁';
    }
    if (!SAFE(p.pos)) {
      for (const o of this.players) {
        if (o === p || o.pos !== p.pos) continue;
        if (o.shield) {
          o.shield = false;
          notes.push(`El escudo salvó a ${o.name}`);
          icon = '🛡️';
          continue;
        }
        o.pos = 0;
        p.stats.eats++;
        o.stats.eaten++;
        this.add(o, -EAT, 'comido');
        this.add(p, EAT, 'comer');
        notes.push(`¡${p.name} se comió a ${o.name}!`);
        icon = '😋';
      }
    }

    const others = this.players.filter((o) => o !== p);
    switch (BOARD[p.pos]) {
      case 'regalo': {
        const amount = this.pickOne([50, 100, 150]);
        this.add(p, amount, 'regalo');
        notes.push(`Regalo sorpresa: +${amount}`);
        icon = '🎁';
        break;
      }
      case 'carbon':
        icon = '🪨';
        if (p.shield) {
          p.shield = false;
          notes.push('Carbón… pero el escudo lo paró');
        } else {
          this.add(p, -50, 'carbón');
          notes.push('Le trajeron carbón: −50');
        }
        break;
      case 'escudo':
        p.shield = true;
        icon = '🛡️';
        notes.push('Gana un escudo: lo protege una vez');
        break;
      case 'doble':
        p.double = true;
        icon = '✖️';
        notes.push('Su próxima pregunta vale el doble');
        break;
      case 'robo':
      case 'cambio':
        if (others.length) {
          const kind = BOARD[p.pos] as 'robo' | 'cambio';
          icon = kind === 'robo' ? '😈' : '🔄';
          notes.push(kind === 'robo' ? 'Puede robarle 50 a quien quiera' : 'Puede cambiar de puesto con alguien');
          then = () => {
            m.pick = kind;
            this.go('pick', T.pick, () => this.picked(kind === 'robo' ? this.pickOne(others).id : null));
          };
        }
        break;
      case 'fiesta':
        icon = '🎉';
        notes.push('¡Ahora juegan todos!');
        then = () => this.startMini();
        break;
      case 'estrella':
        if (!notes.length) icon = '⭐';
        notes.push('Casilla segura: aquí nadie lo come');
        break;
      case 'salida':
        notes.push('Está en la salida');
        break;
      default:
        if (!notes.length) notes.push('Casilla tranquila');
    }
    m.icon = icon;
    m.text = notes.join(' · ');
    this.go('landed', T.landed + (notes.length - 1) * 900, then);
  }

  private picked(id: string | null) {
    const m = this.move!;
    const p = this.get(this.turn!.targetId);
    if (!p) return this.startTurn();
    const o = this.get(id);
    this.deltas = [];
    const kind = m.pick;
    m.pick = null;
    if (!o) {
      m.text = `${p.name} se quedó donde estaba`;
    } else if (kind === 'robo') {
      if (o.shield) {
        o.shield = false;
        m.icon = '🛡️';
        m.text = `¡El escudo de ${o.name} paró el robo!`;
      } else {
        this.add(o, -50, 'le robaron');
        this.add(p, 50, 'robo');
        m.text = `${p.name} le robó 50 a ${o.name}`;
      }
    } else {
      [p.pos, o.pos] = [o.pos, p.pos];
      m.from = m.to = p.pos;
      m.text = `${p.name} cambió de puesto con ${o.name}`;
    }
    this.go('landed', T.landed, () => this.afterLanding());
  }

  private afterLanding() {
    this.mini = null;
    if (this.move?.again) this.openRoll(this.move.count);
    else this.startTurn();
  }

  // ───────── Minijuegos ─────────

  private freshFacts() {
    return this.live().flatMap((p) => p.facts.filter((f) => !this.usedFacts.has(f)).map((fact) => ({ p, fact })));
  }

  private startMini() {
    if (!this.miniQueue.length) this.miniQueue = this.shuffle<MiniKind>(['relampago', 'probable', 'verdad']);
    let kind = this.miniQueue.shift()!;
    const facts = this.freshFacts().length;
    if (kind === 'verdad' && !facts) kind = this.miniQueue.shift() ?? 'relampago';
    if (kind === 'probable' && this.live().length < 3) kind = 'relampago';
    this.deltas = [];
    this.mini = {
      kind, round: 0, total: kind === 'relampago' ? 5 : kind === 'probable' ? 3 : Math.min(3, facts),
      question: null, prompt: null, authorId: null, truth: null, votes: new Map(), winners: [], startedAt: 0,
    };
    this.go('miniIntro', T.miniIntro, () => this.miniAsk());
  }

  private miniAsk(): void {
    const g = this.mini!;
    this.deltas = [];
    if (g.round >= g.total) return this.afterLanding();
    g.round++;
    g.votes = new Map();
    g.winners = [];
    g.startedAt = Date.now();
    if (g.kind === 'relampago') {
      g.question = this.draw(g.round <= 3 ? 1 : 2);
    } else if (g.kind === 'probable') {
      let pool = PROBABLE.filter((x) => !this.usedPrompts.has(x));
      if (!pool.length) {
        this.usedPrompts.clear();
        pool = PROBABLE;
      }
      g.prompt = this.pickOne(pool);
      this.usedPrompts.add(g.prompt);
    } else {
      const facts = this.freshFacts();
      if (!facts.length) return this.afterLanding();
      const pick = this.pickOne(facts);
      this.usedFacts.add(pick.fact);
      g.prompt = pick.fact.text;
      g.truth = pick.fact.truth;
      g.authorId = pick.p.id;
    }
    this.go('miniAsk', g.kind === 'relampago' ? T.lightning : T.vote, () => this.miniClose());
  }

  private miniClose() {
    const g = this.mini!;
    if (g.kind === 'relampago') {
      for (const [id, v] of g.votes) {
        const p = this.get(id);
        if (!p || v.value !== g.question!.answer) continue;
        const speed = Math.max(0, 1 - (v.at - g.startedAt) / (T.lightning * SCALE));
        g.winners.push(id);
        this.add(p, 20 + Math.round((speed * 30) / 5) * 5, 'relámpago');
      }
    } else if (g.kind === 'probable') {
      const tally = new Map<string, number>();
      for (const v of g.votes.values()) tally.set(String(v.value), (tally.get(String(v.value)) ?? 0) + 1);
      const top = Math.max(0, ...tally.values());
      if (top > 0) g.winners = [...tally].filter(([, n]) => n === top).map(([id]) => id);
      for (const [id, v] of g.votes) {
        const p = this.get(id);
        if (p && g.winners.includes(String(v.value))) this.add(p, 30, 'mayoría');
      }
    } else {
      const author = this.get(g.authorId);
      let fooled = 0;
      for (const [id, v] of g.votes) {
        const p = this.get(id);
        if (!p) continue;
        if ((v.value === 1) === g.truth) {
          g.winners.push(id);
          this.add(p, 30, 'adivinó');
        } else fooled++;
      }
      if (author && fooled) this.add(author, fooled * 20, 'engañó');
    }
    this.go('miniResult', g.kind === 'relampago' ? T.miniResult : T.voteResult, () => this.miniAsk());
  }

  // ───────── Final ─────────

  private startFinal() {
    this.turn = null;
    this.move = null;
    this.mini = null;
    this.deltas = [];
    this.final = { question: this.draw(2), bets: new Map(), answers: new Map() };
    this.go('finalBet', T.finalBet, () => this.finalAsk());
  }
  private maxBet(p: Player) { return Math.max(200, Math.floor(p.score / 20) * 10); }
  private finalAsk() {
    // Quien no apostó entra con 50.
    for (const p of this.players) if (!this.final!.bets.has(p.id)) this.final!.bets.set(p.id, 50);
    this.go('finalAsk', T.finalAsk, () => this.finalClose());
  }
  private finalClose() {
    const f = this.final!;
    for (const p of this.live()) {
      const bet = f.bets.get(p.id) ?? 0;
      this.add(p, f.answers.get(p.id) === f.question.answer ? bet : -bet, 'final');
    }
    this.go('finalResult', T.finalResult, () => {
      this.stop();
      this.next = null;
      this.phase = 'podium';
      this.deltas = [];
      this.changed();
    });
  }

  private awards(): Award[] {
    const best = (icon: string, title: string, value: (p: Player) => number, detail: (p: Player) => string) => {
      const top = [...this.players].sort((a, b) => value(b) - value(a))[0];
      return top && value(top) > 0 ? [{ icon, title, id: top.id, detail: detail(top) }] : [];
    };
    return [
      ...best('🧠', 'Cerebrito', (p) => p.stats.right, (p) => `${p.stats.right} de ${p.stats.asked} preguntas`),
      ...best('🦝', 'Mano ligera', (p) => p.stats.steals, (p) => `${p.stats.steals} ${p.stats.steals === 1 ? 'robo' : 'robos'}`),
      ...best('🔮', 'Adivino', (p) => p.stats.betsWon, (p) => `${p.stats.betsWon} de ${p.stats.bets} apuestas`),
      ...best('😋', 'Tragón', (p) => p.stats.eats, (p) => `se comió a ${p.stats.eats}`),
      ...best('🤕', 'El más salado', (p) => p.stats.eaten, (p) => `lo comieron ${p.stats.eaten} ${p.stats.eaten === 1 ? 'vez' : 'veces'}`),
    ];
  }

  // ───────── Acciones ─────────

  /** Pasa de fase antes de tiempo si ya todos hicieron lo suyo. */
  private checkDone() {
    if (!this.timer) return;
    const live = this.live();
    const all = (ids: { has(id: string): boolean }, skip?: string | null) =>
      live.every((p) => p.id === skip || ids.has(p.id));
    if (this.phase === 'bet' && all(this.turn!.bets, this.turn!.targetId)) this.fire();
    else if (this.phase === 'miniAsk' && all(this.mini!.votes, this.mini!.authorId)) this.fire();
    else if (this.phase === 'finalBet' && all(this.final!.bets)) this.fire();
    else if (this.phase === 'finalAsk' && all(this.final!.answers)) this.fire();
  }

  act(p: Player, a: Action) {
    if (p.id === this.hostId && this.hostAct(a)) return;
    if (a.type === 'facts') {
      if (!Array.isArray(a.facts)) return;
      p.facts = a.facts
        .filter((f) => f && typeof f.text === 'string' && f.text.trim())
        .slice(0, 2)
        .map((f) => ({ text: f.text.trim().slice(0, 140), truth: !!f.truth }));
      return this.changed();
    }
    if (this.pausedLeft !== null || !this.timer) return;

    const t = this.turn;
    const mine = t?.targetId === p.id;
    const option = (v: unknown): v is number => Number.isInteger(v) && (v as number) >= 0 && (v as number) < 4;

    switch (a.type) {
      case 'difficulty':
        if (this.phase === 'difficulty' && mine && [1, 2, 3].includes(a.value)) this.chooseDifficulty(a.value);
        break;
      case 'bet':
        if (this.phase !== 'bet' || mine || typeof a.value !== 'boolean') return;
        t!.bets.set(p.id, a.value);
        this.changed();
        this.checkDone();
        break;
      case 'answer':
        if (!option(a.value)) return;
        if (this.phase === 'answer' && mine) this.targetAnswered(a.value);
        else if (this.phase === 'stealAnswer' && t!.thiefId === p.id && a.value !== t!.answer) this.thiefAnswered(a.value);
        break;
      case 'buzz':
        if (this.phase !== 'steal' || mine) return;
        t!.thiefId = p.id;
        this.go('stealAnswer', T.stealAnswer, () => this.thiefAnswered(null));
        break;
      case 'roll':
        if (this.phase === 'roll' && mine) this.roll();
        break;
      case 'pick':
        if (this.phase === 'pick' && mine && a.id !== p.id && this.get(a.id)) this.picked(a.id);
        break;
      case 'mini': {
        const g = this.mini;
        if (this.phase !== 'miniAsk' || !g || g.votes.has(p.id) || g.authorId === p.id) return;
        const ok = g.kind === 'relampago' ? option(a.value)
          : g.kind === 'probable' ? !!this.get(String(a.value))
          : a.value === 0 || a.value === 1;
        if (!ok) return;
        g.votes.set(p.id, { value: a.value, at: Date.now() });
        this.changed();
        this.checkDone();
        break;
      }
      case 'finalBet':
        if (this.phase !== 'finalBet' || !Number.isFinite(a.value)) return;
        this.final!.bets.set(p.id, Math.round(Math.min(this.maxBet(p), Math.max(0, a.value))));
        this.changed();
        this.checkDone();
        break;
      case 'finalAnswer':
        if (this.phase !== 'finalAsk' || !option(a.value) || this.final!.answers.has(p.id)) return;
        this.final!.answers.set(p.id, a.value);
        this.changed();
        this.checkDone();
        break;
    }
  }

  private hostAct(a: Action): boolean {
    switch (a.type) {
      case 'start':
        if (this.phase === 'lobby' && this.live().length >= 2) {
          this.startGame([15, 30, 45, 60].includes(a.minutes) ? a.minutes : 45);
        }
        return true;
      case 'pause':
        if (this.pausedLeft !== null) this.resume();
        else this.pause();
        this.changed();
        return true;
      case 'skip':
        if (this.timer) this.fire();
        return true;
      case 'annul':
        if (this.pausedLeft === null && ['bet', 'answer', 'steal', 'stealAnswer', 'reveal'].includes(this.phase)) {
          this.turn!.undo!();
          this.openBets();
        }
        return true;
      case 'finish':
        if (this.phase !== 'lobby' && this.phase !== 'podium' && !this.final) {
          if (this.pausedLeft !== null) this.resume();
          this.startFinal();
        }
        return true;
      case 'kick':
        this.kick(a.id);
        return true;
      case 'again':
        if (this.phase === 'podium') {
          this.phase = 'lobby';
          this.final = null;
          this.turn = null;
          this.players = this.players.filter((x) => x.connected);
          this.players.forEach((x) => Object.assign(x, { score: START_SCORE, pos: 0, facts: [] }));
          this.changed();
        }
        return true;
    }
    return false;
  }

  private kick(id: string) {
    if (id === this.hostId || !this.get(id)) return;
    const involved = !this.final && this.turn && this.phase !== 'lobby'
      && (this.turn.targetId === id || this.turn.thiefId === id || this.mini?.authorId === id);
    this.players = this.players.filter((p) => p.id !== id);
    this.turn?.bets.delete(id);
    this.mini?.votes.delete(id);
    if (involved) {
      if (this.pausedLeft !== null) this.resume();
      this.startTurn();
    } else {
      this.changed();
      this.checkDone();
    }
  }

  // ───────── Lo que ve cada uno ─────────

  view(meId: string | null): RoomView {
    const me = this.get(meId);
    const t = this.turn;
    const g = this.mini;
    const f = this.final;
    const show = (q: ActiveQuestion | null, solved: boolean): QuestionView | null =>
      q && { category: q.category, text: q.text, options: q.options, correct: solved ? q.answer : null };

    const past = !['spin', 'difficulty', 'bet', 'answer', 'steal', 'stealAnswer'].includes(this.phase);
    const settled = past || this.phase === 'steal' || this.phase === 'stealAnswer';
    // Mientras apuestan, ni la TV ni quien va a responder reciben la pregunta.
    const hidden = this.phase === 'bet' && (!me || me.id === t?.targetId);
    const done = (p: Player) =>
      this.phase === 'bet' ? !!t?.bets.has(p.id)
        : this.phase === 'miniAsk' ? !!g?.votes.has(p.id)
        : this.phase === 'finalBet' ? !!f?.bets.has(p.id)
        : this.phase === 'finalAsk' ? !!f?.answers.has(p.id)
        : false;
    const miniOver = this.phase === 'miniResult';
    const finalOver = this.phase === 'finalResult' || this.phase === 'podium';

    return {
      code: this.code, now: Date.now(), phase: this.phase, endsAt: this.endsAt, total: this.total * SCALE,
      paused: this.pausedLeft, hostId: this.hostId, me: me?.id ?? null, minutes: this.minutes,
      gameLeft: this.pausedLeft !== null ? this.gameEndsAt : this.gameEndsAt - Date.now(),
      players: this.players.map((p) => ({
        id: p.id, name: p.name, photo: p.photoV, color: p.color, score: p.score, pos: p.pos,
        connected: p.connected, shield: p.shield, double: p.double, done: done(p),
      })),
      deltas: this.deltas,
      turn: t && {
        n: t.n, targetId: t.targetId, wheel: t.wheel, pool: t.pool, difficulty: t.difficulty,
        category: t.question?.category ?? null, worth: t.worth,
        question: hidden ? null : show(t.question, past),
        answer: t.answer, thiefId: t.thiefId, thiefAnswer: t.thiefAnswer,
        bets: settled ? Object.fromEntries(t.bets) : null,
        myBet: (me && t.bets.get(me.id)) ?? null, targetRight: t.right,
      },
      // En "rolling" los dados ya están decididos; la ficha se mueve en "moving".
      move: this.move,
      mini: g && {
        kind: g.kind, round: g.round, total: g.total, prompt: g.prompt, authorId: g.authorId,
        question: show(g.question, miniOver), truth: miniOver ? g.truth : null,
        mine: (me && g.votes.get(me.id)?.value) ?? null,
        votes: miniOver ? Object.fromEntries([...g.votes].map(([id, v]) => [id, v.value])) : null,
        winners: g.winners,
      },
      final: f && {
        category: f.question.category,
        question: this.phase === 'finalBet' ? null : show(f.question, finalOver),
        maxBet: me ? this.maxBet(me) : 0, myBet: (me && f.bets.get(me.id)) ?? null,
        mine: (me && f.answers.get(me.id)) ?? null,
        results: finalOver ? this.players.map((p) => ({
          id: p.id, bet: f.bets.get(p.id) ?? 0, answer: f.answers.get(p.id) ?? null,
          right: f.answers.get(p.id) === f.question.answer,
        })) : null,
      },
      awards: this.phase === 'podium' ? this.awards() : null,
      facts: me?.facts ?? [],
      factCount: this.players.reduce((n, p) => n + p.facts.length, 0),
    };
  }
}
