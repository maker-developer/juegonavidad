import { randomUUID } from 'node:crypto';
import {
  BOARD, POINTS, SAFE,
  type Action, type Award, type Delta, type Difficulty, type MiniKind,
  type LandIcon, type MoveView, type Pack, type Phase, type QuestionView, type RoomView,
} from '../shared/types.ts';
import { BANK, QUESTIONS, type Question } from './questions/index.ts';
import { CUBANISMS, PROBABLE } from './probable.ts';

/** Acelera el reloj en las pruebas (0.01 = cien veces más rápido). */
const SCALE = Number(process.env.TIME_SCALE ?? 1);

export const MAX_PLAYERS = 12;
const START_SCORE = 300;
const LAP = 200;
const EAT = 50;
const STEAL_FAIL = 50;
const BET_WIN = 20;
/** Extra para los tres primeros en acertar la final: premia la rapidez y evita empates. */
const FINAL_BONUS = [15, 10, 5];
const TIE_ROUNDS = 3;

const T = {
  spin: 5600, difficulty: 12000, bet: 20000, answer: 20000, steal: 8000, stealAnswer: 12000,
  reveal: 6500, roll: 10000, rolling: 1700, landed: 2800, pick: 15000,
  miniIntro: 4000, lightning: 12000, vote: 18000, miniResult: 4500, voteResult: 6500,
  finalBet: 25000, finalAsk: 25000, finalResult: 9000,
  tieIntro: 5500, tieAsk: 15000, tieResult: 5500,
};

const COLORS = [
  '#d6293e', '#2f6fde', '#e59500', '#0b8f63', '#d94f8c', '#7a57d1',
  '#e8703a', '#1390a3', '#8a6a52', '#6f9a22', '#3f4fb8', '#a83279',
];

export interface Player {
  id: string; token: string; name: string; color: string;
  photo: { type: string; data: Buffer } | null; photoV: number;
  connected: boolean; score: number; pos: number; turns: number;
  shield: boolean; double: boolean; bot: boolean;
  stats: { asked: number; right: number; steals: number; bets: number; betsWon: number; eats: number; eaten: number };
  /** Temas que ya le tocaron en esta partida. */
  themes: string[];
}

/** Lo necesario para reconstruir la sala si el servidor se reinicia. */
export interface Snapshot {
  at: number; code: string; stage: 'sala' | 'juego' | 'podio'; hostId: string; minutes: number; pack?: Pack; left: number;
  turnCount: number; lastTarget: string; used: string[]; seen: [string, number][]; usedPrompts: string[];
  champion: Champion | null;
  players: Omit<Player, 'photo' | 'photoV' | 'connected'>[];
}

interface Champion { id: string; why: string }

interface ActiveQuestion extends QuestionView { answer: number; difficulty: Difficulty }
interface Turn {
  n: number; targetId: string; wheel: string[]; pool: string[];
  difficulty: Difficulty | null; worth: number; question: ActiveQuestion | null;
  answer: number | null; thiefId: string | null; thiefAnswer: number | null;
  bets: Map<string, boolean>; right: boolean | null; undo: (() => void) | null;
}
interface Mini {
  kind: MiniKind; round: number; total: number; question: ActiveQuestion | null;
  prompt: string | null;
  votes: Map<string, { value: number | string; at: number }>; winners: string[]; startedAt: number;
}
interface Final {
  question: ActiveQuestion; bets: Map<string, number>; answers: Map<string, number>;
  bonus: Map<string, number>; undo: (() => void) | null;
}
interface Tie {
  ids: string[]; round: number; question: ActiveQuestion | null;
  answers: Map<string, number>; winner: string | null;
}

/** Con los mismos puntos decide, en este orden, lo que cada quien hizo durante la partida. */
const EDGES: [string, (p: Player) => number][] = [
  ['más respuestas acertadas', (p) => p.stats.right],
  ['más preguntas robadas', (p) => p.stats.steals],
  ['más apuestas ganadas', (p) => p.stats.betsWon],
  ['se comió a más gente', (p) => p.stats.eats],
  ['lo comieron menos veces', (p) => -p.stats.eaten],
];
const byEdges = (a: Player, b: Player) => {
  for (const [, value] of EDGES) if (value(a) !== value(b)) return value(b) - value(a);
  return 0;
};

const THEME = new Map(QUESTIONS.map((q) => [q.id, q.category]));

/** Quien puede empezar sin nadie más para ver el juego por dentro, con jugadores simulados. */
const TESTER = 'alejandro';
const BOTS = ['Lola (robot)', 'Papo (robot)', 'Yuya (robot)'];

const freshStats = () => ({ asked: 0, right: 0, steals: 0, bets: 0, betsWon: 0, eats: 0, eaten: 0 });

export class Room {
  readonly code: string;
  players: Player[] = [];
  hostId = '';
  phase: Phase = 'lobby';
  minutes = 45;
  pack: Pack = 'cuba';
  touched = Date.now();
  /** Preguntas de esta partida: no se repiten. */
  used = new Set<string>();
  /** Las que alguien de la sala ya vio otro día, y cuánta gente: salen solo si se acaban las nuevas. */
  seen = new Map<string, number>();

  private tvs = 0;
  /** Último punto seguro de la partida: el comienzo de cada turno. */
  saved: Snapshot | null = null;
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
  private lastTheme = '';
  private final: Final | null = null;
  private tie: Tie | null = null;
  private champion: Champion | null = null;
  private deltas: Delta[] = [];

  constructor(code: string, onChange: (room: Room) => void, rnd: () => number = Math.random) {
    this.code = code;
    this.onChange = onChange;
    this.rnd = rnd;
  }

  // ───────── Copia de seguridad ─────────

  private save() {
    // Si alguien entra a mitad de turno, ese turno se repetiría al recuperar.
    const open = this.turn && !this.final && ['spin', 'difficulty', 'bet', 'answer', 'steal', 'stealAnswer'].includes(this.phase);
    this.saved = {
      at: Date.now(), code: this.code, hostId: this.hostId, minutes: this.minutes, pack: this.pack,
      stage: this.phase === 'lobby' ? 'sala' : this.phase === 'podium' ? 'podio' : 'juego',
      left: this.pausedLeft !== null ? this.gameEndsAt : this.gameEndsAt - Date.now(),
      turnCount: this.turnCount, lastTarget: this.lastTarget,
      used: [...this.used], seen: [...this.seen], usedPrompts: [...this.usedPrompts], champion: this.champion,
      players: this.players.map(({ photo, photoV, connected, ...p }) => ({
        ...p, stats: { ...p.stats }, themes: [...p.themes], turns: open && p.id === this.turn!.targetId ? p.turns - 1 : p.turns,
      })),
    };
  }

  static restore(s: Snapshot, onChange: (room: Room) => void): Room {
    const room = new Room(s.code, onChange);
    Object.assign(room, {
      hostId: s.hostId, minutes: s.minutes, pack: s.pack ?? 'cuba', turnCount: s.turnCount, lastTarget: s.lastTarget,
      used: new Set(s.used), seen: new Map(s.seen ?? []), usedPrompts: new Set(s.usedPrompts), saved: s,
      champion: s.champion ?? null,
      players: s.players.map((p) => ({ ...p, themes: p.themes ?? [], photo: null, photoV: 0, connected: p.bot })),
    });
    if (s.stage === 'podio') room.phase = 'podium';
    if (s.stage === 'juego') {
      room.gameEndsAt = Date.now() + s.left;
      room.move = {
        dice: [], from: 0, to: -1, count: 0, back: false, again: false, icon: 'pasos', pick: null,
        text: 'Hubo un corte, pero la partida está a salvo. Seguimos en un momento…',
      };
      // Unos segundos para que vuelvan todos los móviles.
      room.go('landed', 9000, () => room.startTurn());
    }
    return room;
  }

  /** Red de seguridad: si una fase se quedó sin reloj, la partida sigue. */
  watchdog() {
    if (this.phase === 'lobby' || this.phase === 'podium' || this.pausedLeft !== null) return;
    if (this.timer && Date.now() - this.endsAt < 5000) return;
    console.error(`[${this.code}] atascada en ${this.phase}; se continúa`);
    if (this.final) this.toPodium();
    else this.startTurn();
  }

  // ───────── Jugadores ─────────

  join(name: string, photo: Player['photo']): Player {
    const inGame = this.phase !== 'lobby';
    const taken = new Set(this.players.map((p) => p.color));
    const p: Player = {
      id: randomUUID().slice(0, 8), token: randomUUID(), name, photo, photoV: photo ? 1 : 0,
      color: COLORS.find((c) => !taken.has(c)) ?? COLORS[0],
      connected: true, bot: false, pos: 0, shield: false, double: false, stats: freshStats(), themes: [],
      score: inGame && this.players.length ? Math.min(...this.players.map((x) => x.score)) : START_SCORE,
      turns: inGame ? this.minTurns() : 0,
    };
    this.players.push(p);
    if (!this.hostId) this.hostId = p.id;
    this.save();
    this.changed();
    return p;
  }

  setConnected(p: Player, on: boolean) {
    if (p.connected === on) return;
    if (on) p.turns = Math.max(p.turns, this.minTurns());
    p.connected = on;
    if (on && this.autoPaused) this.resume();
    if (!on && !this.humans().length && this.timer) {
      this.pause();
      this.autoPaused = true;
    }
    this.changed();
    if (!on) this.checkDone();
  }

  setTv(on: boolean) {
    this.tvs += on ? 1 : -1;
    this.changed();
  }

  /** Si el anfitrión se fue, otro toma el mando. */
  ensureHost() {
    const host = this.get(this.hostId);
    if (host?.connected) return;
    const other = this.humans()[0];
    if (other) {
      this.hostId = other.id;
      this.changed();
    }
  }

  get(id: string | null | undefined) { return this.players.find((p) => p.id === id); }
  live() { return this.players.filter((p) => p.connected); }
  private humans() { return this.live().filter((p) => !p.bot); }
  private canStart() {
    const humans = this.humans();
    return humans.length >= 2 || (humans.length === 1 && humans[0].name.toLowerCase() === TESTER);
  }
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
    this.wakeBots();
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
      if (this.final) this.toPodium();
      else this.startTurn();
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

  /** Apunta lo que alguien de la sala ya vio en otras partidas. */
  sawBefore(ids: Iterable<unknown>) {
    for (const id of new Set(ids)) {
      if (typeof id === 'string' && THEME.has(id)) this.seen.set(id, (this.seen.get(id) ?? 0) + 1);
    }
  }

  /**
   * Preguntas que pueden salir ahora. Primero las que nadie ha visto nunca; si se acaban, las de otro día
   * que menos gente vio. Una de esta misma partida no vuelve salvo que ya hayan salido todas las del paquete.
   */
  private available(): Question[] {
    const bank = BANK[this.pack];
    let left = bank.filter((q) => !this.used.has(q.id));
    if (!left.length) {
      this.used.clear();
      left = bank;
    }
    const fresh = left.filter((q) => !this.seen.has(q.id));
    if (fresh.length) return fresh;
    const least = Math.min(...left.map((q) => this.seen.get(q.id)!));
    return left.filter((q) => this.seen.get(q.id) === least);
  }
  private levels(): Difficulty[] {
    const list = this.available();
    return ([1, 2, 3] as Difficulty[]).filter((d) => list.some((q) => q.difficulty === d));
  }

  /** Saca una pregunta nueva del nivel pedido, o del más cercano, variando los temas. */
  private draw(wanted: Difficulty, target?: Player): ActiveQuestion {
    const list = this.available();
    const gap = (q: Question) => Math.abs(q.difficulty - wanted);
    const nearest = Math.min(...list.map(gap));
    let pool = list.filter((q) => gap(q) === nearest);
    if (new Set(pool.map((q) => q.difficulty)).size > 1) pool = pool.filter((q) => q.difficulty < wanted);

    // Pesa más el tema con más preguntas por salir y menos el que ya salió, sobre todo a la misma persona.
    const count = (themes: Iterable<string | undefined>, theme: string) => [...themes].filter((x) => x === theme).length;
    const played = [...this.used].map((id) => THEME.get(id));
    const themes = [...new Set(pool.map((q) => q.category))];
    const options = themes.length > 1 ? themes.filter((x) => x !== this.lastTheme) : themes;
    const weights = options.map((x) => Math.sqrt(count(pool.map((q) => q.category), x))
      / (1 + count(played, x)) / (1 + 3 * count(target?.themes ?? [], x)));
    let roll = this.rnd() * weights.reduce((a, b) => a + b, 0);
    const at = weights.findIndex((w) => (roll -= w) < 0);
    const category = options[at < 0 ? options.length - 1 : at];

    const q = this.pickOne(pool.filter((x) => x.category === category));
    this.used.add(q.id);
    this.lastTheme = category;
    target?.themes.push(category);
    // La copia de seguridad se entera enseguida: ni un corte puede repetir una pregunta.
    if (this.saved) this.saved = { ...this.saved, used: [...this.used] };
    const answers = this.shuffle(q.options);
    return {
      category, difficulty: q.difficulty, text: q.text, options: answers, correct: null, answer: answers.indexOf(q.options[0]),
    };
  }

  // ───────── Turno ─────────

  private startGame(minutes: number) {
    this.minutes = minutes;
    if (this.humans().length === 1) for (const name of BOTS) this.join(name, null).bot = true;
    this.gameEndsAt = Date.now() + minutes * 60000 * SCALE;
    this.turnCount = 0;
    this.lastTarget = '';
    this.final = null;
    this.tie = null;
    this.champion = null;
    this.miniQueue = [];
    // Las de la partida anterior pasan a ser preguntas ya vistas.
    this.sawBefore(this.used);
    this.used.clear();
    for (const p of this.players) {
      Object.assign(p, { score: START_SCORE, pos: 0, turns: 0, shield: false, double: false, stats: freshStats(), themes: [] });
    }
    this.startTurn();
  }

  private startTurn() {
    this.move = null;
    this.mini = null;
    this.deltas = [];
    const live = this.live();
    if (!this.humans().length) {
      // Nadie conectado: se espera a que alguien vuelva.
      this.go('landed', 5000, () => this.startTurn());
      this.pause();
      this.autoPaused = true;
      return;
    }
    this.turn = null;
    this.save();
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
    t.difficulty = d;
    this.openBets();
  }

  private openBets() {
    const t = this.turn!;
    const target = this.get(t.targetId)!;
    // Si a ese nivel no le quedan preguntas, sale del más cercano y vale lo que ese nivel.
    t.question = this.draw(t.difficulty!, target);
    t.difficulty = t.question.difficulty;
    t.worth = POINTS[t.difficulty] * (target.double ? 2 : 1);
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
      dice: [], from: target.pos, to: target.pos, count, back: false, again: false, text: '', icon: 'pasos', pick: null,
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
      m.icon = 'salida';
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
    let icon: LandIcon = 'pasos';
    let then = () => this.afterLanding();

    if (lap) {
      this.add(p, LAP, 'vuelta completa');
      notes.push(`¡Vuelta completa! +${LAP}`);
      icon = 'vuelta';
    }
    if (!SAFE(p.pos)) {
      for (const o of this.players) {
        if (o === p || o.pos !== p.pos) continue;
        if (o.shield) {
          o.shield = false;
          notes.push(`El escudo salvó a ${o.name}`);
          icon = 'escudo';
          continue;
        }
        o.pos = 0;
        p.stats.eats++;
        o.stats.eaten++;
        this.add(o, -EAT, 'comido');
        this.add(p, EAT, 'comer');
        notes.push(`¡${p.name} se comió a ${o.name}!`);
        icon = 'comer';
      }
    }

    const others = this.players.filter((o) => o !== p);
    switch (BOARD[p.pos]) {
      case 'regalo': {
        const amount = this.pickOne([50, 100, 150]);
        this.add(p, amount, 'regalo');
        notes.push(`Regalo sorpresa: +${amount}`);
        icon = 'regalo';
        break;
      }
      case 'carbon':
        icon = 'carbon';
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
        icon = 'escudo';
        notes.push('Gana un escudo: lo protege una vez');
        break;
      case 'doble':
        p.double = true;
        icon = 'doble';
        notes.push('Su próxima pregunta vale el doble');
        break;
      case 'robo':
      case 'cambio':
        if (others.length) {
          const kind = BOARD[p.pos] as 'robo' | 'cambio';
          icon = kind;
          notes.push(kind === 'robo' ? 'Puede robarle 50 a quien quiera' : 'Puede cambiar de puesto con alguien');
          then = () => {
            m.pick = kind;
            this.go('pick', T.pick, () => this.picked(kind === 'robo' ? this.pickOne(others).id : null));
          };
        }
        break;
      case 'fiesta':
        icon = 'fiesta';
        notes.push('¡Ahora juegan todos!');
        then = () => this.startMini();
        break;
      case 'estrella':
        if (!notes.length) icon = 'estrella';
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
        m.icon = 'escudo';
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

  private startMini() {
    if (!this.miniQueue.length) this.miniQueue = this.shuffle<MiniKind>(['relampago', 'probable']);
    let kind = this.miniQueue.shift()!;
    if (kind === 'probable' && this.live().length < 3) kind = 'relampago';
    this.deltas = [];
    this.mini = {
      kind, round: 0, total: kind === 'relampago' ? 5 : 3,
      question: null, prompt: null, votes: new Map(), winners: [], startedAt: 0,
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
    } else {
      const prompts = this.pack === 'cuba' ? PROBABLE : PROBABLE.filter((x) => !CUBANISMS.has(x));
      let pool = prompts.filter((x) => !this.usedPrompts.has(x));
      if (!pool.length) {
        this.usedPrompts.clear();
        pool = prompts;
      }
      g.prompt = this.pickOne(pool);
      this.usedPrompts.add(g.prompt);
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
    } else {
      const tally = new Map<string, number>();
      for (const v of g.votes.values()) tally.set(String(v.value), (tally.get(String(v.value)) ?? 0) + 1);
      const top = Math.max(0, ...tally.values());
      if (top > 0) g.winners = [...tally].filter(([, n]) => n === top).map(([id]) => id);
      for (const [id, v] of g.votes) {
        const p = this.get(id);
        if (p && g.winners.includes(String(v.value))) this.add(p, 30, 'mayoría');
      }
    }
    this.go('miniResult', g.kind === 'relampago' ? T.miniResult : T.voteResult, () => this.miniAsk());
  }

  // ───────── Final ─────────

  private startFinal() {
    this.turn = null;
    this.move = null;
    this.mini = null;
    this.deltas = [];
    this.final = { question: this.draw(2), bets: new Map(), answers: new Map(), bonus: new Map(), undo: null };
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
    const before = this.players.map((p) => ({ p, score: p.score }));
    f.undo = () => before.forEach(({ p, score }) => { p.score = score; });
    for (const p of this.live()) {
      const bet = f.bets.get(p.id) ?? 0;
      this.add(p, f.answers.get(p.id) === f.question.answer ? bet : -bet, 'final');
    }
    // Las respuestas están en orden de llegada.
    f.bonus = new Map();
    for (const [id, value] of f.answers) {
      const p = this.get(id);
      const extra = FINAL_BONUS[f.bonus.size];
      if (!p?.connected || value !== f.question.answer || !extra) continue;
      f.bonus.set(id, extra);
      this.add(p, extra, 'rapidez');
    }
    this.go('finalResult', T.finalResult, () => this.settle());
  }

  // ───────── Desempate ─────────

  /** Si hay empate en el primer lugar, se decide jugando. */
  private settle() {
    const top = Math.max(...this.players.map((p) => p.score));
    const tied = this.players.filter((p) => p.score === top);
    if (tied.length < 2 || !tied.some((p) => p.connected)) return this.toPodium();
    this.deltas = [];
    this.tie = { ids: tied.map((p) => p.id), round: 0, question: null, answers: new Map(), winner: null };
    this.go('tieIntro', T.tieIntro, () => this.tieAsk());
  }
  private tieAsk() {
    const d = this.tie!;
    d.round++;
    // Tras la primera, preguntas fáciles: gana quien reacciona antes.
    d.question = this.draw(d.round === 1 ? 2 : 1);
    d.answers = new Map();
    d.winner = null;
    this.go('tieAsk', T.tieAsk, () => this.tieClose());
  }
  private tieClose() {
    const d = this.tie!;
    this.go('tieResult', T.tieResult, () => (d.winner || d.round >= TIE_ROUNDS ? this.toPodium() : this.tieAsk()));
  }

  /** Quien gana siempre es una sola persona: muerte súbita, luego lo hecho en la partida y, si no, la suerte. */
  private crown() {
    if (this.tie?.winner && this.get(this.tie.winner)) {
      this.champion = { id: this.tie.winner, why: 'muerte súbita' };
      return;
    }
    const [first, ...others] = this.standings().map((x) => x.p);
    const same = others.filter((p) => p.score === first.score && byEdges(p, first) === 0);
    if (same.length) this.champion = { id: this.pickOne([first, ...same]).id, why: 'la suerte' };
  }

  /** Durante la partida, los mismos puntos comparten puesto; en el podio se aplican los desempates. */
  private standings(): { p: Player; place: number; edge: string | null }[] {
    const over = this.phase === 'podium';
    const top = (p: Player) => (over && p.id === this.champion?.id ? 1 : 0);
    const compare = (a: Player, b: Player) => b.score - a.score || (over ? top(b) - top(a) || byEdges(a, b) : 0);
    const list = [...this.players].sort(compare);
    let place = 0;
    return list.map((p, i) => {
      if (!i || compare(list[i - 1], p) !== 0) place = i + 1;
      const next = list[i + 1];
      const tied = over && next?.score === p.score;
      const edge = !tied ? null : top(p) ? this.champion!.why
        : EDGES.find(([, value]) => value(p) !== value(next))?.[0] ?? null;
      return { p, place, edge };
    });
  }

  private toPodium() {
    this.stop();
    this.next = null;
    this.phase = 'podium';
    this.champion = null;
    if (this.players.length) this.crown();
    this.deltas = [];
    this.save();
    this.changed();
  }

  private awards(): Award[] {
    const best = (icon: Award['icon'], title: string, value: (p: Player) => number, detail: (p: Player) => string) => {
      const top = [...this.players].sort((a, b) => value(b) - value(a))[0];
      return top && value(top) > 0 ? [{ icon, title, id: top.id, detail: detail(top) }] : [];
    };
    return [
      ...best('acierto', 'Cerebrito', (p) => p.stats.right, (p) => `${p.stats.right} de ${p.stats.asked} preguntas`),
      ...best('robo', 'Mano ligera', (p) => p.stats.steals, (p) => `${p.stats.steals} ${p.stats.steals === 1 ? 'robo' : 'robos'}`),
      ...best('adivino', 'Adivino', (p) => p.stats.betsWon, (p) => `${p.stats.betsWon} de ${p.stats.bets} apuestas`),
      ...best('comer', 'Tragón', (p) => p.stats.eats, (p) => `se comió a ${p.stats.eats}`),
      ...best('comido', 'El más salado', (p) => p.stats.eaten, (p) => `lo comieron ${p.stats.eaten} ${p.stats.eaten === 1 ? 'vez' : 'veces'}`),
    ];
  }

  // ───────── Jugadores simulados ─────────

  /** Cada robot hace lo suyo tras una pausa, si la fase sigue siendo la misma. */
  private wakeBots() {
    const step = this.next;
    for (const p of this.live()) {
      if (!p.bot) continue;
      setTimeout(() => {
        if (this.next !== step || !this.get(p.id)) return;
        const a = this.botMove(p);
        if (a) this.act(p, a);
      }, (1500 + this.rnd() * 4500) * SCALE).unref();
    }
  }
  private botMove(p: Player): Action | null {
    const guess = (q: ActiveQuestion) => (this.rnd() < 0.6 ? q.answer : Math.floor(this.rnd() * 4));
    const other = () => this.pickOne(this.players.filter((o) => o !== p)).id;
    switch (this.phase) {
      case 'difficulty': return { type: 'difficulty', value: this.pickOne(this.levels()) };
      case 'bet': return { type: 'bet', value: this.rnd() < 0.5 };
      case 'answer': return { type: 'answer', value: guess(this.turn!.question!) };
      case 'steal': return this.rnd() < 0.35 ? { type: 'buzz' } : null;
      case 'stealAnswer': return { type: 'answer', value: guess(this.turn!.question!) };
      case 'roll': return { type: 'roll' };
      case 'pick': return { type: 'pick', id: other() };
      case 'miniAsk': return { type: 'mini', value: this.mini!.question ? guess(this.mini!.question) : other() };
      case 'finalBet': return { type: 'finalBet', value: Math.floor(this.rnd() * 20) * 10 };
      case 'finalAsk': return { type: 'finalAnswer', value: guess(this.final!.question) };
      case 'tieAsk': return { type: 'tieAnswer', value: guess(this.tie!.question!) };
      default: return null;
    }
  }

  // ───────── Acciones ─────────

  /** Pasa de fase antes de tiempo si ya todos hicieron lo suyo. */
  private checkDone() {
    if (!this.timer) return;
    const live = this.live();
    const all = (ids: { has(id: string): boolean }, skip?: string | null) =>
      live.every((p) => p.id === skip || ids.has(p.id));
    if (this.phase === 'bet' && all(this.turn!.bets, this.turn!.targetId)) this.fire();
    else if (this.phase === 'miniAsk' && all(this.mini!.votes)) this.fire();
    else if (this.phase === 'finalBet' && all(this.final!.bets)) this.fire();
    else if (this.phase === 'finalAsk' && all(this.final!.answers)) this.fire();
    else if (this.phase === 'tieAsk' && live.every((p) => !this.tie!.ids.includes(p.id) || this.tie!.answers.has(p.id))) this.fire();
  }

  act(p: Player, a: Action) {
    if (p.id === this.hostId && this.hostAct(a)) return;
    if (this.pausedLeft !== null || !this.timer) return;

    const t = this.turn;
    const mine = t?.targetId === p.id;
    const option = (v: unknown): v is number => Number.isInteger(v) && (v as number) >= 0 && (v as number) < 4;

    switch (a.type) {
      case 'difficulty':
        if (this.phase === 'difficulty' && mine && this.levels().includes(a.value)) this.chooseDifficulty(a.value);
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
        if (this.phase !== 'miniAsk' || !g || g.votes.has(p.id)) return;
        const ok = g.kind === 'relampago' ? option(a.value) : !!this.get(String(a.value));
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
      case 'tieAnswer': {
        const d = this.tie;
        if (this.phase !== 'tieAsk' || !d || !d.ids.includes(p.id) || !option(a.value) || d.answers.has(p.id)) return;
        d.answers.set(p.id, a.value);
        // Una sola respuesta por cabeza, y la primera correcta que llega gana.
        if (a.value === d.question!.answer) {
          d.winner = p.id;
          return this.fire();
        }
        this.changed();
        this.checkDone();
        break;
      }
    }
  }

  private hostAct(a: Action): boolean {
    switch (a.type) {
      case 'start':
        if (this.phase === 'lobby' && this.canStart()) {
          // Una app sin selector no manda paquete: sigue el que tenía la sala.
          if (a.pack && Object.hasOwn(BANK, a.pack)) this.pack = a.pack;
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
        } else if (this.pausedLeft === null && ['finalAsk', 'finalResult'].includes(this.phase)) {
          // Se conservan las apuestas y se saca otra pregunta.
          const f = this.final!;
          f.undo?.();
          Object.assign(f, { question: this.draw(2), answers: new Map(), bonus: new Map(), undo: null });
          this.deltas = [];
          this.go('finalAsk', T.finalAsk, () => this.finalClose());
        } else if (this.pausedLeft === null && ['tieAsk', 'tieResult'].includes(this.phase)) {
          this.tie!.round--;
          this.tieAsk();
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
          this.tie = null;
          this.champion = null;
          this.turn = null;
          this.players = this.players.filter((x) => x.connected && !x.bot);
          this.players.forEach((x) => Object.assign(x, { score: START_SCORE, pos: 0 }));
          this.save();
          this.changed();
        }
        return true;
    }
    return false;
  }

  private kick(id: string) {
    if (id === this.hostId || !this.get(id)) return;
    const involved = !this.final && this.turn && this.phase !== 'lobby'
      && (this.turn.targetId === id || this.turn.thiefId === id);
    this.players = this.players.filter((p) => p.id !== id);
    this.turn?.bets.delete(id);
    this.mini?.votes.delete(id);
    if (this.tie) this.tie.ids = this.tie.ids.filter((x) => x !== id);
    this.save();
    if (this.tie && this.phase !== 'podium' && this.tie.ids.length < 2) return this.toPodium();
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
        : this.phase === 'tieAsk' ? !!this.tie?.answers.has(p.id)
        : false;
    const miniOver = this.phase === 'miniResult';
    const finalOver = !['finalBet', 'finalAsk'].includes(this.phase);
    const d = this.tie;
    const rank = new Map(this.standings().map((x) => [x.p.id, x]));

    return {
      code: this.code, now: Date.now(), phase: this.phase, endsAt: this.endsAt, total: this.total * SCALE,
      paused: this.pausedLeft, tv: this.tvs > 0, hostId: this.hostId, canStart: this.canStart(), me: me?.id ?? null, minutes: this.minutes, pack: this.pack,
      gameLeft: this.pausedLeft !== null ? this.gameEndsAt : this.gameEndsAt - Date.now(),
      players: this.players.map((p) => ({
        id: p.id, name: p.name, photo: p.photoV, color: p.color, score: p.score, pos: p.pos,
        connected: p.connected, shield: p.shield, double: p.double, done: done(p),
        place: rank.get(p.id)!.place, edge: rank.get(p.id)!.edge,
      })),
      deltas: this.deltas,
      turn: t && {
        n: t.n, targetId: t.targetId, wheel: t.wheel, pool: t.pool, difficulty: t.difficulty,
        category: t.question?.category ?? null, worth: t.worth, levels: this.levels(),
        question: hidden ? null : show(t.question, past),
        answer: t.answer, thiefId: t.thiefId, thiefAnswer: t.thiefAnswer,
        bets: settled ? Object.fromEntries(t.bets) : null,
        myBet: (me && t.bets.get(me.id)) ?? null, targetRight: t.right,
      },
      // En "rolling" los dados ya están decididos; la ficha se mueve en "moving".
      move: this.move,
      mini: g && {
        kind: g.kind, round: g.round, total: g.total, prompt: g.prompt,
        question: show(g.question, miniOver),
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
          right: f.answers.get(p.id) === f.question.answer, bonus: f.bonus.get(p.id) ?? 0,
        })) : null,
      },
      tie: d && {
        ids: d.ids, round: d.round, total: TIE_ROUNDS, winner: d.winner,
        question: show(d.question, this.phase !== 'tieAsk'), mine: (me && d.answers.get(me.id)) ?? null,
      },
      awards: this.phase === 'podium' ? this.awards() : null,
    };
  }
}
