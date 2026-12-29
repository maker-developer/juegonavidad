import { ANSWER_MS, calm, speedPoints } from '../shared/puntos.ts';
import { randomInt, randomUUID } from 'node:crypto';
import { CLOCKS,
  BOARD, BOOST, DOORS, GAMES, GOALS, LETTERS, POINTS, ROUNDS, SAFE, SQUARES, UNSEEN,
  type Action, type Award, type CardView, type Delta, type Difficulty, type Door, type Game, type MiniKind,
  type LandIcon, type GoneView, type MoveView, type Pack, type Phase, type PlayerView, type QuestionView, type Records, type RoomView, type Settings,
} from '../shared/types.ts';
import { BANK, QUESTIONS, type Question } from './questions/index.ts';
import { Basta } from './basta/index.ts';
import { Cuadrado } from './cuadrado/index.ts';
import { Domino } from './domino/index.ts';
import { Parchis } from './parchis/index.ts';
import { Ajedrez } from './duelo/ajedrez.ts';
import { Damas } from './duelo/damas.ts';
import { Impostor } from './impostor/index.ts';
import { isSecret } from './impostor/palabras.ts';
import type { Edge, Engine, Table } from './mesa.ts';
import { CARDS, dilemmas, guesses, own, prompts, SYMBOLS, type Guess } from './party.ts';

/** Acelera el reloj en las pruebas (0.01 = cien veces más rápido). */
export const SCALE = Number(process.env.TIME_SCALE ?? 1);

export const MAX_PLAYERS = 12;
/** Con qué nombre se mira una sala. Ocho signos al azar: el enlace no se adivina. */
const airId = () => Array.from({ length: 8 }, () => 'abcdefghijkmnpqrstuvwxyz23456789'[randomInt(32)]).join('');
const START_SCORE = 300;
const LAP = 200;
const EAT = 50;
const STEAL_FAIL = 50;
const BET_WIN = 20;
/** Extra para los tres primeros en acertar la final: premia la rapidez y evita empates. */
const FINAL_BONUS = [15, 10, 5];
const TIE_ROUNDS = 3;

/** Lo que se le guarda el sitio a quien se queda sin señal mientras los demás siguen jugando. Después, ha abandonado. */
const AWAY = 180_000;
/** Si sin esa persona no se puede seguir, la partida se para y se le espera menos. Si se fueron todos a la vez, como en un apagón, lo de arriba. */
const HOLD = 60_000;
/** Lo que tarda el mando en pasar a otra persona cuando quien lo tiene se queda sin señal. */
const COMMAND = 25_000;
/** Al volver de una espera, lo mínimo que queda en el reloj para situarse. */
const BREATH = 4000;
/** A quien le toca y se queda sin señal: lo que se espera antes de seguir. */
const SLOW = 6000;

const T = {
  spin: 5600, difficulty: 12000, bet: 20000, answer: ANSWER_MS, suspense: 900, steal: 5000, stealAnswer: 5000,
  reveal: 6500, roll: 10000, rolling: 1700, landed: 2800, pick: 15000,
  card: 5200, miniIntro: 4800, miniResult: 4500, voteResult: 6500, look: 5500, back: 10000,
  finalBet: 25000, finalAsk: 25000, finalResult: 9000,
  tieIntro: 5500, tieAsk: 15000, tieResult: 5500,
};

/** Segundos para contestar en cada minijuego. La bomba tiene su propia mecha. */
const MINI_TIME: Record<Exclude<MiniKind, 'bomba'>, number> = {
  relampago: 12000, probable: 18000, reflejos: 3500, ojimetro: 20000, memoria: 10000, minoria: 12000, duelo: 15000,
};
const MINI_ROUNDS: Record<MiniKind, number> = {
  relampago: 5, probable: 3, reflejos: 3, ojimetro: 2, bomba: 1, memoria: 2, minoria: 3, duelo: 3,
};
const DUEL = 100;
const BOMB = 80;

const COLORS = [
  '#d6293e', '#2f6fde', '#e59500', '#0b8f63', '#d94f8c', '#7a57d1',
  '#e8703a', '#1390a3', '#8a6a52', '#6f9a22', '#3f4fb8', '#a83279',
];

export interface Player {
  id: string; token: string; name: string; color: string;
  photo: { type: string; data: Buffer } | null; photoV: number;
  connected: boolean;
  /** Desde cuándo está sin señal. Con la partida parada no corre. */
  awayAt: number;
  /** Juega esta partida: si la deja, la pierde. No la juega quien espera puesto ni quien no ha aparecido desde que empezó. */
  in: boolean;
  /** Se fue con el podio puesto. Su sitio se queda hasta la siguiente, para que a nadie se le mueva el resultado. */
  out: boolean;
  score: number; pos: number; turns: number;
  shield: boolean; double: boolean;
  /** Cayó en la cárcel: si falla su próxima pregunta, no tira. */
  jail: boolean;
  stats: Stats;
  /** Temas que ya le tocaron en esta partida. */
  themes: string[];
  /** Su cuenta, si entró con una. */
  user: { id: string; alias: string; frame?: string | null } | null;
  log: Log;
}
/** De `unique` en adelante, lo de ¡Basta!: `alone` si nadie más tenía una, `calls` los gritos, `fallen` las tumbadas y `peak` su mejor letra. */
export interface Stats {
  asked: number; right: number; steals: number; bets: number; betsWon: number; eats: number; eaten: number; party: number;
  unique: number; shared: number; alone: number; valid: number; calls: number; fallen: number; peak: number; peakAt: string;
  /** El impostor: a cuántos descubrió, cuántas veces se le escapó al grupo, cuántas palabras adivinó, los votos que le cayeron sin serlo y lo que tardó en señalar bien. */
  found: number; hidden: number; stolen: number; accused: number; voteMs: number;
  /** Dominó: las manos que cerró, las veces que hizo pasar, las que pasó, sus capicúas y los puntos que se le quedaron en la mano. */
  outs: number; forced: number; knocks: number; caps: number; stuck: number;
  /** El cuadrado: las cartas que cambió, las veces que juntó cuatro, las que cantó por su pareja, los cortes y los gritos en falso. */
  swaps: number; squares: number; yells: number; cuts: number; blunders: number;
  /** Parchís: las fichas que comió y las que le comieron, los turnos que acabó con una barrera puesta y las tiradas que repitió. */
  bites: number; bitten: number; walls: number; doubles: number;
}
/** Detalle de la partida para las estadísticas de su cuenta. */
export interface Log { topics: Record<string, [number, number]>; victims: Record<string, number>; fast: number | null; reflex: number | null }
const freshLog = (): Log => ({ topics: {}, victims: {}, fast: null, reflex: null });

/** Alguien que dejó la partida, o a quien sacaron. */
export interface Gone { p: Player; why: GoneView['why'] }
/** La misma persona, aunque haya vuelto a entrar. */
const same = (a: Player, b: Player) => (a.user && b.user ? a.user.id === b.user.id : a.name === b.name);

type Kept = Omit<Player, 'photo' | 'photoV' | 'connected' | 'awayAt'>;
/** Lo necesario para reconstruir la sala si el servidor se reinicia. */
export interface Snapshot {
  at: number; code: string; stage: 'sala' | 'juego' | 'podio'; hostId: string; minutes: number; pack?: Pack; left: number;
  turnCount: number; lastTarget: string; used: string[]; seen: [string, number][]; usedPrompts: string[]; pot?: number; best?: Records; gameId?: string;
  champion: Champion | null;
  game?: Game; letters?: number; rounds?: number; engine?: unknown;
  players: Kept[]; gone?: { p: Kept; why: Gone['why'] }[]; forfeit?: boolean; door?: Door; air?: string;
}

interface Champion { id: string; why: string }

interface ActiveQuestion extends QuestionView { answer: number; difficulty: Difficulty }
interface Turn {
  n: number; targetId: string; wheel: string[]; pool: string[];
  difficulty: Difficulty | null; worth: number; question: ActiveQuestion | null;
  answer: number | null; thiefId: string | null; thiefAnswer: number | null;
  bets: Map<string, boolean>; right: boolean | null; ms: number | null; undo: (() => void) | null;
}
interface Mini {
  kind: MiniKind; round: number; total: number; question: ActiveQuestion | null;
  prompt: string | null; sudden: boolean; step: number;
  votes: Map<string, { value: number | string; at: number }>; winners: string[]; startedAt: number;
  grid: string[] | null; guess: Guess | null; holder: string | null;
  duel: string[] | null; backs: Map<string, string>;
}
interface Final {
  question: ActiveQuestion; bets: Map<string, number>; answers: Map<string, number>;
  bonus: Map<string, number>; undo: (() => void) | null;
}
interface Tie {
  ids: string[]; round: number; question: ActiveQuestion | null;
  answers: Map<string, number>; winner: string | null;
}

/** La razón de un desempate sale bajo los puntos, en el escalón del podio: en un teléfono pequeño caben dos renglones de once letras. */
const EDGES: Edge[] = [
  ['más aciertos', (p) => p.stats.right],
  ['más robos', (p) => p.stats.steals],
  ['mejores apuestas', (p) => p.stats.betsWon],
  ['comió más fichas', (p) => p.stats.eats],
  ['le comieron menos', (p) => -p.stats.eaten],
];
const byEdges = (a: Player, b: Player, edges: Edge[]) => {
  for (const [, value] of edges) if (value(a) !== value(b)) return value(b) - value(a);
  return 0;
};

const THEME = new Map(QUESTIONS.map((q) => [q.id, q.category]));
const HOME = new Map(QUESTIONS.map((q) => [q.category, q.pack]));

const freshStats = (): Stats => ({
  asked: 0, right: 0, steals: 0, bets: 0, betsWon: 0, eats: 0, eaten: 0, party: 0,
  unique: 0, shared: 0, alone: 0, valid: 0, calls: 0, fallen: 0, peak: 0, peakAt: '',
  found: 0, hidden: 0, stolen: 0, accused: 0, voteMs: 0,
  outs: 0, forced: 0, knocks: 0, caps: 0, stuck: 0,
  swaps: 0, squares: 0, yells: 0, cuts: 0, blunders: 0,
  bites: 0, bitten: 0, walls: 0, doubles: 0,
});

export class Room implements Table {
  readonly code: string;
  players: Player[] = [];
  hostId = '';
  phase: Phase = 'lobby';
  minutes = 45;
  pack: Pack = 'mundo';
  /** A qué se juega. Las preguntas viven aquí; los demás juegos, en su propia pieza. */
  game: Game = 'preguntas';
  /** Cuántas letras y cuántas rondas. El cero es sin límite. */
  letters = 0;
  rounds = 0;
  /** Quién puede mirar sin jugar (server/vivo.ts), y con qué nombre: el código de la sala sirve para entrar y ese no se enseña. */
  door: Door = 'privada';
  air = airId();
  private bastaGame: Basta | null = null;
  private impostorGame: Impostor | null = null;
  private dominoGame: Domino | null = null;
  private cuadradoGame: Cuadrado | null = null;
  private parchisGame: Parchis | null = null;
  private damasGame: Damas | null = null;
  private ajedrezGame: Ajedrez | null = null;
  touched = Date.now();
  /** Preguntas de esta partida: no se repiten. */
  used = new Set<string>();
  /** Las que alguien de la sala ya vio otro día, y cuánta gente: salen solo si se acaban las nuevas. */
  seen = new Map<string, number>();

  private tvs = 0;
  /** Último punto seguro de la partida: el comienzo de cada turno. */
  saved: Snapshot | null = null;
  private onChange: (room: Room) => void;
  private onWhisper: (room: Room, event: string, data: unknown) => void;
  rnd: () => number;
  private timer: ReturnType<typeof setTimeout> | null = null;
  private next: (() => void) | null = null;
  private endsAt = 0;
  private total = 0;
  /** El tiempo que se le quitó a quien le toca porque se le fue la señal: si vuelve antes, lo recupera. */
  private cut = 0;
  private pausedLeft: number | null = null;
  /** Por qué está parada: la paró quien manda, no hay nadie, o falta gente para seguir. */
  private halt: 'mano' | 'nadie' | 'falta' | null = null;
  /** Desde cuándo se espera a la gente que falta, y cuánto. */
  private since = 0;
  private patience = HOLD;
  /** La próxima vez que toca pasar lista. */
  private watch: ReturnType<typeof setTimeout> | null = null;
  private gameEndsAt = 0;

  turn: Turn | null = null;
  private turnCount = 0;
  private lastTarget = '';
  /** Cambia en cada partida: la revancha es otra. */
  gameId = '';
  private move: MoveView | null = null;
  private mini: Mini | null = null;
  private miniQueue: MiniKind[] = [];
  private deck: CardView[] = [];
  private pot = 0;
  /** Sigue de una partida a otra mientras dure la sala. */
  best: Records = { answer: null, reflex: null };
  /** Turnos seguidos sin minijuego: mientras más pasan, más fácil es que salte uno solo. */
  private calm = 0;
  private usedPrompts = new Set<string>();
  private lastTheme = '';
  private final: Final | null = null;
  private tie: Tie | null = null;
  private champion: Champion | null = null;
  deltas: Delta[] = [];
  /** Quienes ya no están en esta partida. */
  gone: Gone[] = [];
  /** Se acabó porque los rivales se fueron. */
  forfeit = false;

  constructor(code: string, onChange: (room: Room) => void, rnd: () => number = Math.random, onWhisper: Room['onWhisper'] = () => {}) {
    this.code = code;
    this.onChange = onChange;
    this.rnd = rnd;
    this.onWhisper = onWhisper;
  }

  /** El juego que lleva la partida. Sin él, son las preguntas. */
  get basta(): Basta | null { return this.game === 'basta' ? (this.bastaGame ??= new Basta(this)) : null; }
  get impostor(): Impostor | null { return this.game === 'impostor' ? (this.impostorGame ??= new Impostor(this)) : null; }
  get domino(): Domino | null { return this.game === 'domino' ? (this.dominoGame ??= new Domino(this)) : null; }
  get cuadrado(): Cuadrado | null { return this.game === 'cuadrado' ? (this.cuadradoGame ??= new Cuadrado(this)) : null; }
  get parchis(): Parchis | null { return this.game === 'parchis' ? (this.parchisGame ??= new Parchis(this)) : null; }
  get damas(): Damas | null { return this.game === 'damas' ? (this.damasGame ??= new Damas(this)) : null; }
  get ajedrez(): Ajedrez | null { return this.game === 'ajedrez' ? (this.ajedrezGame ??= new Ajedrez(this)) : null; }
  /** Los de dos, con un tablero en medio. */
  get duelo(): Damas | Ajedrez | null { return this.damas ?? this.ajedrez; }
  get engine(): Engine | null { return this.basta ?? this.impostor ?? this.domino ?? this.cuadrado ?? this.parchis ?? this.duelo; }
  /** Los juegos en que importa dónde se sienta cada quien. */
  private get seating() { return this.domino ?? this.cuadrado ?? this.parchis ?? this.duelo; }
  /** De qué largo se escogió la partida, en la medida de cada juego. */
  get length(): number { return this.game === 'basta' ? this.letters : this.game === 'impostor' ? this.rounds : this.domino?.goal ?? this.cuadrado?.goal ?? this.parchis?.tokens ?? this.duelo?.minutes ?? this.minutes; }
  /** Con qué nombre se apunta la partida en las cuentas. */
  get label(): string { return this.engine?.label ?? this.pack; }

  // ───────── Copia de seguridad ─────────

  save() {
    // Si alguien entra a mitad de turno, ese turno se repetiría al recuperar.
    const open = this.turn && !this.final && ['spin', 'difficulty', 'bet', 'answer', 'steal', 'stealAnswer'].includes(this.phase);
    this.saved = {
      at: Date.now(), code: this.code, hostId: this.hostId, minutes: this.minutes, pack: this.pack, pot: this.pot, best: this.best, gameId: this.gameId,
      stage: this.phase === 'lobby' ? 'sala' : this.phase === 'podium' ? 'podio' : 'juego',
      left: this.timeLeft, forfeit: this.forfeit, door: this.door, air: this.air,
      turnCount: this.turnCount, lastTarget: this.lastTarget,
      used: [...this.used], seen: [...this.seen], usedPrompts: [...this.usedPrompts], champion: this.champion,
      game: this.game, letters: this.letters, rounds: this.rounds, engine: this.engine?.save(),
      players: this.players.map((p) => ({ ...Room.keep(p), ...this.engine?.mark(p.id), turns: open && p.id === this.turn!.targetId ? p.turns - 1 : p.turns })),
      gone: this.gone.map(({ p, why }) => ({ p: Room.keep(p), why })),
    };
  }
  private static keep({ photo, photoV, connected, awayAt, ...p }: Player): Kept { return { ...p, stats: { ...p.stats }, log: structuredClone(p.log), themes: [...p.themes] }; }

  static restore(s: Snapshot, onChange: (room: Room) => void, onWhisper?: Room['onWhisper']): Room {
    const room = new Room(s.code, onChange, undefined, onWhisper);
    const back = (p: Kept): Player => ({
      ...p, stats: { ...freshStats(), ...p.stats }, jail: !!p.jail, themes: p.themes ?? [], user: p.user ?? null, log: p.log ?? freshLog(), in: p.in ?? s.stage !== 'sala', out: !!p.out,
      photo: null, photoV: 0, connected: false, awayAt: Date.now(),
    });
    Object.assign(room, {
      hostId: s.hostId, minutes: s.minutes, pack: s.pack ?? 'cuba', game: s.game ?? 'preguntas', letters: s.letters ?? 5, rounds: s.rounds ?? 5, turnCount: s.turnCount, lastTarget: s.lastTarget,
      pot: s.pot ?? 0, used: new Set(s.used), seen: new Map(s.seen ?? []), usedPrompts: new Set(s.usedPrompts), saved: s,
      champion: s.champion ?? null, best: s.best ?? { answer: null, reflex: null }, gameId: s.gameId ?? randomUUID(),
      players: s.players.map(back), gone: (s.gone ?? []).map(({ p, why }) => ({ p: back(p), why })), forfeit: !!s.forfeit,
      door: s.door ?? 'privada', air: s.air ?? room.air,
    });
    room.engine?.load(s.engine);
    // Una partida de cuando se podía jugar con robots no se puede seguir sin ellos: se vuelve a la sala.
    const robots = s.players.filter((p) => (p as { bot?: boolean }).bot).map((p) => p.id);
    if (robots.length) {
      room.players = room.players.filter((p) => !robots.includes(p.id));
      room.regroup();
      return room;
    }
    if (s.stage === 'podio') room.phase = 'podium';
    if (s.stage === 'juego' && room.engine) room.engine.resume();
    else if (s.stage === 'juego') {
      room.gameEndsAt = Date.now() + s.left;
      room.move = Room.still('Hubo un corte, pero la partida está a salvo. Seguimos en un momento…');
      // Unos segundos para que vuelvan todos los móviles, que no empiezan a contar hasta que haya con quién jugar.
      room.go('landed', 9000, () => room.startTurn());
    }
    room.muster();
    return room;
  }

  /** Un letrero en el tablero, sin turno ni dados. */
  private static still = (text: string): MoveView => ({ dice: [], from: 0, to: -1, count: 0, steps: 0, back: false, again: false, icon: 'pasos', pick: null, card: null, text });

  /** Red de seguridad: si una fase se quedó sin reloj, la partida sigue. */
  watchdog() {
    this.muster();
    if (!this.playing || this.pausedLeft !== null) return;
    if (this.timer && Date.now() - this.endsAt < 5000) return;
    console.error(`[${this.code}] atascada en ${this.phase}; se continúa`);
    this.rescue();
  }
  private rescue() {
    if (!this.engine) return this.final ? this.toPodium() : this.startTurn();
    try { this.engine.rescue(); } catch (err) { console.error(`[${this.code}] sin arreglo`, err); this.toPodium(); }
  }

  // ───────── Jugadores ─────────

  join(name: string, photo: Player['photo']): Player {
    const { playing } = this;
    const taken = new Set(this.players.map((p) => p.color));
    // Con la partida empezada se entra con los puntos de quien menos tiene o tenía: irse y volver no da ventaja. Quien solo espera la siguiente no tiene.
    const floor = playing && !this.engine?.queue ? [...this.players, ...this.gone.map((x) => x.p)].map((p) => p.score) : [];
    const p: Player = {
      id: randomUUID().slice(0, 8), token: randomUUID(), name, photo, photoV: photo ? 1 : 0,
      color: COLORS.find((c) => !taken.has(c)) ?? COLORS[0],
      connected: true, awayAt: 0, in: playing && !this.engine?.queue, out: false,
      pos: 0, shield: false, double: false, jail: false, stats: freshStats(), themes: [], user: null, log: freshLog(),
      score: floor.length ? Math.min(...floor) : this.engine ? 0 : START_SCORE,
      turns: playing ? this.minTurns() : 0,
    };
    this.quietly(() => {
      this.players.push(p);
      if (!this.get(this.hostId)) this.hostId = p.id;
      this.save();
      this.muster();
    });
    return p;
  }

  /** Le toca responder y los demás ya ven su pregunta. */
  onTheSpot(id: string) { return this.engine ? this.engine.busy() : (this.phase === 'bet' || this.phase === 'answer') && this.turn?.targetId === id; }

  /** Une el puesto a una cuenta. Una cuenta ocupa un solo puesto. */
  link(p: Player, user: { id: string; alias: string; frame?: string | null }) {
    if (p.user?.id === user.id && p.user.alias === user.alias) return;
    if ((p.user && p.user.id !== user.id) || this.players.some((x) => x !== p && x.user?.id === user.id)) return;
    p.user = { id: user.id, alias: user.alias, frame: user.frame ?? null };
    if (this.saved) {
      // La copia guardada es la del último turno completo: solo se le añade la cuenta.
      this.saved = { ...this.saved, players: this.saved.players.map((x) => (x.id === p.id ? { ...x, user: p.user } : x)) };
    }
    this.changed();
  }
  unlink(userId: string) {
    for (const p of [...this.players, ...this.gone.map((x) => x.p)]) if (p.user?.id === userId) p.user = null;
    if (this.saved) this.saved = { ...this.saved, players: this.saved.players.map((x) => (x.user?.id === userId ? { ...x, user: null } : x)) };
    this.changed();
  }

  /** Cambió el marco de su foto. */
  reframe(userId: string, frame: string | null) {
    const p = this.players.find((x) => x.user?.id === userId);
    if (!p || (p.user!.frame ?? null) === frame) return;
    p.user = { ...p.user!, frame };
    this.changed();
  }

  setConnected(p: Player, on: boolean) {
    if (p.connected === on) return;
    this.quietly(() => {
      if (on) {
        p.turns = Math.max(p.turns, this.minTurns());
        p.out = false;
        // Faltaba al empezar y acaba de aparecer.
        if (this.playing && !this.engine?.queue) p.in = true;
      } else p.awayAt = Date.now();
      p.connected = on;
      this.muster();
    });
    this.checkDone();
  }

  setTv(on: boolean) {
    this.tvs += on ? 1 : -1;
    this.changed();
  }

  get(id: string | null | undefined) { return this.players.find((p) => p.id === id); }
  /** También quien ya se fue: su cara sigue saliendo donde jugó. */
  face(id: string) { return this.get(id) ?? this.gone.find((x) => x.p.id === id)?.p; }
  live() { return this.players.filter((p) => p.connected); }
  get playing() { return this.phase !== 'lobby' && this.phase !== 'podium'; }
  private canStart() { return this.live().length >= GAMES[this.game].min; }
  private minTurns() {
    const live = this.live();
    return live.length ? Math.min(...live.map((p) => p.turns)) : 0;
  }

  // ───────── Reloj ─────────

  changed() {
    this.touched = Date.now();
    if (!this.hush) this.onChange(this);
  }
  private hush = 0;
  /** Varias cosas seguidas y un solo aviso: con la mesa a medias, ninguna pantalla sabría qué pintar. */
  private quietly(fn: () => void) {
    this.hush++;
    try { fn(); } finally { this.hush--; }
    this.changed();
  }

  whisper(event: string, data: unknown) { this.onWhisper(this, event, data); }

  go(phase: Phase, ms: number, next: () => void) {
    this.stop();
    this.phase = phase;
    this.next = next;
    this.total = ms;
    // Con la partida parada, lo que venga espera también.
    if (this.pausedLeft !== null) this.pausedLeft = ms * SCALE;
    else this.arm(ms * SCALE);
    this.cut = 0;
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
  fire() {
    this.stop();
    const fn = this.next;
    this.next = null;
    try {
      fn?.();
    } catch (err) {
      console.error(`[${this.code}] error en ${this.phase}`, err);
      this.rescue();
    }
  }
  /** Algo que pasa dentro de un rato, si para entonces la fase es la misma. */
  later(ms: number, fn: () => void) {
    const step = this.next;
    const run = () => {
      if (this.next !== step) return;
      if (this.pausedLeft !== null) return void setTimeout(run, 1000 * SCALE).unref();
      try { fn(); } catch (err) { console.error(`[${this.code}] algo aplazado en ${this.phase}`, err); }
    };
    setTimeout(run, ms * SCALE).unref();
  }
  /** Los milisegundos que le quedan a esta fase. */
  get rest() { return Math.max(0, this.pausedLeft ?? this.endsAt - Date.now()) / SCALE; }
  /** Lo que queda de partida. */
  private get timeLeft() { return this.pausedLeft !== null ? this.gameEndsAt : this.gameEndsAt - Date.now(); }
  private pause(why: 'mano' | 'nadie' | 'falta') {
    if (this.pausedLeft === null) {
      if (!this.timer) return;
      this.stop();
      this.pausedLeft = Math.max(0, this.endsAt - Date.now());
      this.gameEndsAt -= Date.now();
    }
    this.halt = why;
    this.since = Date.now();
  }
  private resume() {
    const { pausedLeft: left, halt } = this, now = Date.now();
    this.halt = null;
    if (left === null) return;
    this.gameEndsAt += now;
    this.pausedLeft = null;
    // Con la partida parada nadie se perdía nada: quien falte vuelve a tener todo su tiempo.
    for (const p of this.players) if (!p.connected) p.awayAt = now;
    this.arm(halt === 'mano' ? left : Math.max(left, Math.min(BREATH, this.total) * SCALE));
  }
  private unpause() { this.halt = null; this.pausedLeft = null; }
  /** Esta sala ya no es la buena, o se borró: que nada de lo que quedaba en marcha hable por ella. */
  destroy() {
    this.stop();
    if (this.watch) clearTimeout(this.watch);
    this.next = null;
    this.onChange = () => {};
    this.dead = true;
  }
  private dead = false;

  // ───────── Quién está ─────────

  /** Entre cuántos bandos se juega con esta gente. */
  private camps(people: Player[]) { return this.engine?.camps?.(people) ?? people.filter((p) => p.in).length; }
  private enough(people: Player[]) { return this.camps(people) >= (this.engine?.least ?? 2); }
  /** A quiénes se espera cuando falta gente: los que, si vuelven, cuentan para seguir. */
  private get missing() { return this.players.filter((p) => !p.connected && this.camps([p])); }
  private deadline(p: Player) { return Math.max(p.awayAt, this.since) + this.patience * SCALE; }
  /** A quién espera la partida, parada, y hasta qué hora. */
  get wait(): RoomView['wait'] {
    if (this.halt !== 'falta') return null;
    const list = this.missing;
    return { ids: list.map((p) => p.id), until: Math.min(...list.map((p) => this.deadline(p))) };
  }
  /** Quienes jugaron esta partida, también si la dejaron. A quien sacaron no se le cuenta. */
  get cast() { return [...this.players.filter((p) => p.in), ...this.gone.filter((x) => x.why !== 'sacado').map((x) => x.p)]; }
  private alarm(ms: number) { this.watch = setTimeout(() => this.muster(), ms); this.watch.unref?.(); }

  /**
   * Pasa lista. Se hace cada vez que alguien llega, se va o pierde la señal, y cuando a alguien se le acaba el tiempo para volver.
   * Aquí se decide todo: quién manda, si la partida se para a esperar, si sigue por donde iba y a quién ya no se le espera más.
   */
  private muster() {
    if (this.watch) clearTimeout(this.watch);
    this.watch = null;
    if (this.dead) return;
    const now = Date.now(), here = this.live(), host = this.get(this.hostId);
    let soon = Infinity, news = false;
    const due = (at: number) => { if (at > now) soon = Math.min(soon, at); return at <= now; };

    const boss = !host ? here[0] ?? this.players[0] : here.length && !host.connected && (host.out || due(host.awayAt + COMMAND * SCALE)) ? here[0] : null;
    if (boss) { this.hostId = boss.id; news = true; }
    if (this.playing && this.halt !== 'mano' && (this.timer || this.pausedLeft !== null)) {
      // Ni volviendo todos se podría seguir.
      if (!this.enough(this.players)) return this.part([], 'tiempo');
      if (!here.length) {
        // Nadie delante: se para sin cuenta atrás.
        if (this.halt !== 'nadie') { this.pause('nadie'); news = true; }
      } else if (this.enough(here)) {
        if (this.halt) { this.resume(); news = true; }
        const late = this.players.filter((p) => !p.connected && due(p.awayAt + AWAY * SCALE));
        if (late.length) return this.part(late, 'tiempo');
      } else {
        if (this.halt !== 'falta') { this.patience = this.halt === 'nadie' ? AWAY : HOLD; this.pause('falta'); news = true; }
        const late = this.missing.filter((p) => due(this.deadline(p)));
        if (late.length) return this.part(late, 'tiempo');
      }
    }
    if (soon < Infinity) this.alarm(soon - now + 1);
    if (!news) return;
    this.changed();
    this.checkDone();
  }

  /** Dejan la partida. Quien la abandona la pierde; a quien sacan no se le cuenta. */
  private part(list: Player[], why: Gone['why']) {
    const { playing } = this;
    this.quietly(() => {
      this.players = this.players.filter((p) => !list.includes(p));
      if (playing) {
        const left = list.filter((p) => p.in);
        this.gone = [...this.gone.filter((x) => !left.some((p) => same(p, x.p))), ...left.map((p) => ({ p, why }))];
        if (!this.enough(this.players)) this.end(why);
        else for (const { id } of list) if (this.playing) if (this.engine) this.engine.left(id); else this.without(id);
      } else this.trim();
      this.save();
      this.muster();
    });
    this.checkDone();
  }
  /** Ya no hay con quién jugar: gana quien sigue aquí. Si la mesa la vació quien manda, sacando gente, la partida no cuenta. */
  private end(why: Gone['why']) {
    const rest = this.players.filter((p) => p.in);
    if (why === 'sacado' || !rest.length) return this.regroup();
    this.forfeit = this.camps(rest) < 2;
    this.engine?.finish();
    if (this.phase !== 'podium') this.toPodium();
    // Se cortó porque se fue gente, sin que nadie pudiera desempatar: con lo mismo hecho empatan, y no se sortea.
    if (this.champion?.why === 'la suerte') this.champion = null;
  }
  /** En las preguntas, si le tocaba a quien se fue, le toca a otra persona. */
  private without(id: string) {
    const { turn: t, mini: g } = this;
    t?.bets.delete(id);
    g?.votes.delete(id);
    g?.backs.delete(id);
    if (this.tie) {
      this.tie.ids = this.tie.ids.filter((x) => x !== id);
      if (this.tie.ids.length < 2) this.toPodium();
      return;
    }
    if (this.final || !t) return;
    if (g) { if (g.duel?.includes(id) && this.phase !== 'miniResult') this.startTurn(); return; }
    if (t.thiefId === id && this.phase === 'stealAnswer') return this.reveal();
    // La respuesta y el robo se terminan de ver; después, sin nadie a quien le toque tirar, viene otro turno.
    if (t.targetId === id && !['steal', 'stealAnswer', 'reveal'].includes(this.phase)) this.startTurn();
  }
  /** De vuelta a la sala con quienes siguen. A quien perdió la señal hace un momento se le guarda el sitio. */
  private regroup() {
    const now = Date.now();
    this.stop();
    this.unpause();
    this.next = null;
    this.phase = 'lobby';
    this.engine?.reset();
    this.turn = this.move = this.mini = this.final = this.tie = this.champion = null;
    this.forfeit = false;
    this.deltas = [];
    this.players = this.players.filter((p) => !p.out && (p.connected || now - p.awayAt < AWAY * SCALE));
    for (const p of this.players) Object.assign(p, { score: START_SCORE, pos: 0, in: false });
    if (!this.get(this.hostId)) this.hostId = (this.live()[0] ?? this.players[0])?.id ?? '';
    this.trim();
    this.save();
  }
  /** Los récords de la sala son de quien sigue en ella. */
  private trim() {
    const { answer, reflex } = this.best;
    this.best = { answer: this.get(answer?.id) ? answer : null, reflex: this.get(reflex?.id) ? reflex : null };
  }
  /** Se va por su propio pie. */
  quit(id: string) { this.dismiss(id, 'sale'); }
  private dismiss(id: string, why: Gone['why']) {
    const p = this.get(id);
    if (!p) return;
    if (this.phase !== 'podium') return this.part([p], why);
    this.quietly(() => {
      Object.assign(p, { out: true, connected: false, awayAt: Date.now() });
      if (this.players.every((x) => x.out)) this.regroup();
      this.save();
      this.muster();
    });
  }

  /** Al cambiar una copia vieja por otra más nueva: quien ya había vuelto sigue dentro. */
  adopt(old: Room) {
    this.tvs = old.tvs;
    for (const q of old.players) {
      const p = this.get(q.id);
      if (!p) continue;
      Object.assign(p, { connected: q.connected, awayAt: q.awayAt });
      if (q.photo) Object.assign(p, { photo: q.photo, photoV: Math.max(p.photoV, q.photoV) });
    }
    this.muster();
  }

  // ───────── Utilidades ─────────

  pickOne<A>(list: A[]): A { return list[Math.floor(this.rnd() * list.length)]; }
  shuffle<A>(list: A[]): A[] {
    const a = [...list];
    for (let i = a.length - 1; i > 0; i--) {
      const j = Math.floor(this.rnd() * (i + 1));
      [a[i], a[j]] = [a[j], a[i]];
    }
    return a;
  }
  add(p: Player, amount: number, why: string) {
    p.score += amount;
    this.deltas.push({ id: p.id, amount, why });
  }

  /** Apunta lo que alguien de la sala ya vio en otras partidas. */
  sawBefore(ids: Iterable<unknown>) {
    for (const id of new Set(ids)) {
      if (typeof id === 'string' && (THEME.has(id) || isSecret(id))) this.seen.set(id, (this.seen.get(id) ?? 0) + 1);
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
    // En Mezcla todos los paquetes pesan igual, tengan los temas que tengan.
    const mates = (x: string) => options.filter((y) => HOME.get(y) === HOME.get(x)).length;
    const weights = options.map((x) => Math.sqrt(count(pool.map((q) => q.category), x)) / mates(x)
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

  private startGame(minutes: number) { this.quietly(() => { this.mount(minutes); this.muster(); }); }
  private mount(minutes: number) {
    const now = Date.now();
    this.unpause();
    this.minutes = minutes;
    this.gone = [];
    this.forfeit = false;
    this.gameEndsAt = now + minutes * 60000 * SCALE;
    this.turnCount = 0;
    this.lastTarget = '';
    this.final = null;
    this.tie = null;
    this.champion = null;
    this.miniQueue = [];
    this.deck = [];
    this.pot = 0;
    this.calm = 0;
    // Las de la partida anterior pasan a ser preguntas ya vistas.
    this.sawBefore(this.used);
    this.used.clear();
    this.gameId = randomUUID();
    for (const p of this.players) {
      if (!p.connected) p.awayAt = now;
      Object.assign(p, { in: p.connected, score: this.engine ? 0 : START_SCORE, pos: 0, turns: 0, shield: false, double: false, jail: false, stats: freshStats(), themes: [], log: freshLog() });
    }
    this.turn = null;
    this.move = null;
    this.mini = null;
    // La copia del primer turno ya es de una partida empezada, no de la sala.
    this.phase = this.engine ? 'toss' : 'spin';
    if (this.basta) this.basta.total = this.letters;
    if (this.impostor) this.impostor.total = this.rounds;
    if (this.engine) this.engine.start();
    else this.startTurn();
  }

  /** Falta gente para seguir: se queda aquí, en pausa, hasta que vuelva. */
  empty(phase: Phase, next: () => void): boolean {
    if (this.enough(this.live())) return false;
    this.go(phase, 5000, next);
    this.muster();
    return true;
  }

  private startTurn() {
    const live = this.live();
    this.turn = null;
    this.mini = null;
    this.deltas = [];
    this.move = this.enough(live) ? null : Room.still('Seguimos en un momento…');
    if (this.empty('landed', () => this.startTurn())) return;
    this.save();
    const min = this.minTurns();
    const even = live.every((p) => p.turns === min);
    if (even && this.turnCount > 0 && this.timeLeft <= 0) return this.startFinal();

    const pool = live.filter((p) => p.turns === min);
    const fresh = pool.filter((p) => p.id !== this.lastTarget);
    const target = this.pickOne(fresh.length ? fresh : pool);
    target.turns++;
    this.lastTarget = target.id;
    this.turn = {
      n: ++this.turnCount, targetId: target.id, wheel: live.map((p) => p.id), pool: pool.map((p) => p.id),
      difficulty: null, worth: 0, question: null, answer: null, thiefId: null, thiefAnswer: null,
      bets: new Map(), right: null, ms: null, undo: null,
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
    const target = this.get(t.targetId);
    // Se anuló la pregunta de alguien que ya se fue.
    if (!target) return this.startTurn();
    // Si a ese nivel no le quedan preguntas, sale del más cercano y vale lo que ese nivel.
    t.question = this.draw(t.difficulty!, target);
    t.difficulty = t.question.difficulty;
    t.worth = POINTS[t.difficulty] * (target.double ? 2 : 1);
    t.bets = new Map();
    t.answer = t.thiefAnswer = t.thiefId = t.right = t.ms = null;
    this.deltas = [];
    // Para poder anular la pregunta y dejarlo todo como estaba.
    const before = this.players.map((p) => ({ p, score: p.score, double: p.double, stats: { ...p.stats }, log: structuredClone(p.log) }));
    const best = this.best;
    t.undo = () => { before.forEach(({ p, ...s }) => Object.assign(p, s)); this.best = best; };
    this.go('bet', T.bet, () => this.openAnswer());
    this.checkDone();
  }

  private openAnswer() {
    this.go('answer', T.answer, () => this.targetAnswered(null));
  }

  /** Ya respondió: un instante de suspenso, igual para todas las pantallas, antes de decir si acertó. */
  private suspense(next: () => void) {
    this.turn!.ms = Math.max(0, Math.round(this.total * SCALE - (this.endsAt - Date.now())));
    this.go(this.phase, T.suspense, next);
  }
  private beat(kind: keyof Records, p: Player | undefined, ms: number | null, n: number) {
    const own = kind === 'answer' ? 'fast' : 'reflex';
    if (p && ms !== null) p.log[own] = Math.min(p.log[own] ?? Infinity, ms);
    const old = this.best[kind];
    if (p && ms !== null && (!old || ms < old.ms)) this.best = { ...this.best, [kind]: { id: p.id, ms, n } };
  }

  private targetAnswered(value: number | null) {
    const t = this.turn!;
    const target = this.get(t.targetId)!;
    t.answer = value;
    t.right = value === t.question!.answer;
    target.stats.asked++;
    const topic = (target.log.topics[t.question!.category] ??= [0, 0]);
    topic[1]++;
    if (t.right) topic[0]++;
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
      const q = t.question!;
      t.worth = speedPoints(t.worth, (t.ms ?? 0) / SCALE, calm(q.text, q.options, t.difficulty!));
      this.add(target, t.worth, 'respuesta');
      this.beat('answer', target, t.ms, t.n);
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
        const victim = this.get(t.targetId)?.name;
        if (victim) thief.log.victims[victim] = (thief.log.victims[victim] ?? 0) + 1;
        this.add(thief, POINTS[t.difficulty!] / 2, 'robo');
        this.beat('answer', thief, t.ms, t.n);
      } else {
        this.add(thief, -STEAL_FAIL, 'robo fallido');
        this.pot += STEAL_FAIL;
      }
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
      dice: [], from: target.pos, to: target.pos, count, steps: 0, back: false, again: false, text: '', icon: 'pasos', pick: null, card: null,
    };
    if (target.jail) {
      target.jail = false;
      if (!this.turn!.right) {
        this.move.icon = 'carcel';
        this.move.text = `${target.name} falló: se queda en la cárcel y no tira`;
        return this.go('landed', T.landed, () => this.afterLanding());
      }
    }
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
    this.walk(p, m.dice.reduce((a, b) => a + b, 0));
  }
  private walk(p: Player, steps: number) {
    const m = this.move!;
    const lap = p.pos + steps >= BOARD.length;
    m.steps = steps;
    m.from = p.pos;
    p.pos = m.to = (p.pos + steps) % BOARD.length;
    this.go('moving', steps * 230 + 500, () => this.land(p, lap));
  }
  /** Completar la vuelta da puntos y se lleva el bote. */
  private lapPrize(p: Player): string {
    const pot = this.pot;
    this.pot = 0;
    this.add(p, LAP, 'vuelta completa');
    if (pot) this.add(p, pot, 'bote');
    return pot ? `¡Vuelta completa! +${LAP} y el bote: +${pot}` : `¡Vuelta completa! +${LAP}`;
  }

  private land(p: Player, lap: boolean) {
    const m = this.move!;
    const notes: string[] = [];
    let icon: LandIcon = 'pasos';
    let then = () => this.afterLanding();
    this.deltas = [];

    if (lap) {
      notes.push(this.lapPrize(p));
      icon = 'vuelta';
    }
    if (!SAFE(p.pos)) {
      const eaten: string[] = [];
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
        eaten.push(o.name);
        icon = 'comer';
      }
      if (eaten.length) notes.push(`¡${p.name} se comió a ${eaten.join(', ').replace(/, ([^,]*)$/, ' y $1')}!`);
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
          this.pot += 50;
          notes.push('Le trajeron carbón: −50 al bote');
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
      case 'duelo': {
        const kind = BOARD[p.pos] as 'robo' | 'cambio' | 'duelo';
        // A un duelo solo se reta a quien está conectado.
        const rivals = kind === 'duelo' ? others.filter((o) => o.connected) : others;
        icon = kind;
        if (!rivals.length) break;
        notes.push({
          robo: 'Puede robarle 50 a quien quiera', cambio: 'Puede cambiar de puesto con alguien', duelo: `¡Duelo! Reta a alguien por ${DUEL} puntos`,
        }[kind]);
        then = () => {
          m.pick = kind;
          this.go('pick', T.pick, () => this.picked(kind === 'cambio' ? null : this.pickOne(rivals).id));
        };
        break;
      }
      case 'sorpresa':
        icon = 'sorpresa';
        notes.push('Carta sorpresa… ¿qué será?');
        then = () => this.openCard(p);
        break;
      case 'cohete':
        icon = 'cohete';
        notes.push(`¡Cohete! Avanza ${BOOST} más`);
        then = () => this.walk(p, BOOST);
        break;
      case 'carcel':
        icon = 'carcel';
        if (p.shield) {
          p.shield = false;
          notes.push('Iba a la cárcel… pero el escudo lo salvó');
        } else {
          p.jail = true;
          notes.push('¡A la cárcel! Si falla su próxima pregunta, no tira');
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
    } else if (kind === 'duelo') {
      return this.startDuel(p, o);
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

  /** Carta de la casilla sorpresa: se voltea y hace efecto. */
  private openCard(p: Player) {
    const m = this.move!;
    if (!this.deck.length) this.deck = this.shuffle(CARDS);
    // Sin nada acumulado, la del bote espera a otra ocasión.
    const at = this.deck.findIndex((c) => c.id !== 'bote' || this.pot > 0);
    const card = at < 0 ? CARDS[0] : this.deck.splice(at, 1)[0];
    this.deltas = [];
    let then = () => this.afterLanding();
    const others = this.players.filter((o) => o !== p);
    const give = (from: Player, to: Player, n: number) => {
      this.add(from, -n, 'carta');
      this.add(to, n, 'carta');
    };
    let text = card.text;
    switch (card.id) {
      case 'lluvia': for (const o of this.players) this.add(o, 50, 'carta'); break;
      case 'robin': {
        const list = [...this.players].sort((a, b) => b.score - a.score);
        const last = list[list.length - 1];
        if (list[0].score > last.score) {
          give(list[0], last, 100);
          text = `${list[0].name} le da 100 a ${last.name}`;
        } else text = 'Hay empate en todo: nadie da nada';
        break;
      }
      case 'terremoto': {
        const spots = this.shuffle(this.players.map((o) => o.pos));
        this.players.forEach((o, i) => { o.pos = spots[i]; });
        break;
      }
      case 'marea': for (const o of others) o.pos = Math.max(0, o.pos - 3); break;
      case 'taxi': {
        let steps = 1;
        while (!SAFE((p.pos + steps) % BOARD.length)) steps++;
        then = () => this.walk(p, steps);
        break;
      }
      case 'escudos': for (const o of this.players) o.shield = true; break;
      case 'cumple': for (const o of others) give(o, p, 20); break;
      case 'invita': for (const o of others) give(p, o, 20); break;
      case 'bote':
        text = `${p.name} se lleva ${this.pot} puntos`;
        this.add(p, this.pot, 'bote');
        this.pot = 0;
        break;
      case 'fiesta': then = () => this.startMini(); break;
    }
    m.icon = 'sorpresa';
    m.text = text;
    m.card = { ...card, text };
    this.go('card', T.card, then);
  }

  private afterLanding() {
    this.mini = null;
    if (this.move?.again) return this.openRoll(this.move.count);
    // De repente: si hace rato que no juegan todos, puede saltar un minijuego solo.
    this.calm++;
    const chance = [0, 0, 0, 0.3, 0.55][this.calm] ?? 1;
    if (chance && this.rnd() < chance && this.timeLeft > 0) return this.startMini(true);
    this.startTurn();
  }

  // ───────── Minijuegos ─────────

  private newMini(kind: MiniKind, sudden = false): Mini {
    this.deltas = [];
    this.calm = 0;
    return {
      kind, round: 0, total: MINI_ROUNDS[kind], sudden, step: 0, question: null, prompt: null, votes: new Map(), winners: [],
      startedAt: 0, grid: null, guess: null, holder: null, duel: null, backs: new Map(),
    };
  }

  private startMini(sudden = false) {
    // Salen todos antes de repetir. Votar entre dos personas no tiene gracia.
    const fits = (k: MiniKind) => this.live().length >= 3 || !['probable', 'minoria', 'bomba'].includes(k);
    if (!this.miniQueue.some(fits)) {
      this.miniQueue = this.shuffle<MiniKind>(['relampago', 'probable', 'reflejos', 'ojimetro', 'bomba', 'memoria', 'minoria']);
    }
    const kind = this.miniQueue.splice(this.miniQueue.findIndex(fits), 1)[0];
    this.mini = this.newMini(kind, sudden);
    if (sudden) this.move = null;
    this.go('miniIntro', T.miniIntro, () => this.miniNext());
  }

  private startDuel(a: Player, b: Player) {
    this.mini = this.newMini('duelo');
    this.mini.duel = [a.id, b.id];
    this.go('miniIntro', T.miniIntro, () => {
      // Los demás apoyan a alguien antes de que salga la pregunta.
      this.go('miniShow', T.back, () => this.miniNext());
      this.checkDone();
    });
  }

  /** Una que no haya salido en esta partida. La primera ronda, y luego una sí y otra no, del tema de la partida. */
  private unused<A>(list: A[], key: (a: A) => string, own: A[] = []): A {
    const left = (from: A[]) => from.filter((x) => !this.usedPrompts.has(key(x)));
    let pool = this.pack !== 'mezcla' && this.mini!.round % 2 ? left(own) : [];
    if (!pool.length) pool = left(list);
    if (!pool.length) {
      for (const x of list) this.usedPrompts.delete(key(x));
      pool = list;
    }
    const x = this.pickOne(pool);
    this.usedPrompts.add(key(x));
    return x;
  }
  private plain(text: string, options: string[], answer: number): ActiveQuestion {
    return { category: '', text, options, correct: null, answer, difficulty: 1 };
  }

  private miniNext(): void {
    const g = this.mini!;
    this.deltas = [];
    if (g.round >= g.total || (g.kind === 'duelo' && g.winners.length)) return this.afterLanding();
    g.round++;
    g.step++;
    g.votes = new Map();
    g.winners = [];
    switch (g.kind) {
      case 'relampago': g.question = this.draw(g.round <= 3 ? 1 : 2); break;
      case 'duelo': g.question = this.draw(g.round === 1 ? 2 : 1); break;
      case 'probable': g.prompt = this.unused(prompts(this.pack), (x) => x, own('prompts', this.pack)); break;
      case 'minoria': g.question = this.plain('¿Qué prefieres?', this.unused(dilemmas(this.pack), (x) => x.join(), own('dilemmas', this.pack)), -1); break;
      case 'ojimetro':
        g.guess = this.unused(guesses(this.pack), (x) => x[0], own('guesses', this.pack));
        g.prompt = g.guess[0];
        break;
      case 'memoria':
        this.memory(g);
        return this.go('miniShow', T.look, () => this.miniOpen());
      case 'reflejos': return this.go('miniShow', 2200 + this.rnd() * 4500, () => this.miniOpen());
      case 'bomba': return this.passBomb(this.pickOne(this.live()).id, 22000 + this.rnd() * 18000);
    }
    this.miniOpen();
  }
  private miniOpen() {
    const g = this.mini!;
    g.startedAt = Date.now();
    this.go('miniAsk', MINI_TIME[g.kind as keyof typeof MINI_TIME], () => this.miniClose());
    this.checkDone();
  }

  /** Ojo vivo: la primera vez se cuenta y la segunda se busca el que falta. */
  private memory(g: Mini) {
    const kinds = this.shuffle(SYMBOLS);
    if (g.round === 1) {
      const n = 2 + Math.floor(this.rnd() * 4);
      const rest = kinds.slice(1, 5);
      g.grid = this.shuffle([...Array<string>(n).fill(kinds[0]), ...Array.from({ length: 12 - n }, () => this.pickOne(rest))]);
      const low = Math.max(1, n - Math.floor(this.rnd() * 4));
      g.question = this.plain(`¿Cuántas veces salió ${kinds[0]}?`, [0, 1, 2, 3].map((i) => String(low + i)), n - low);
    } else {
      const shown = kinds.slice(0, 6);
      g.grid = this.shuffle([...shown, ...Array.from({ length: 6 }, () => this.pickOne(shown))]);
      const options = this.shuffle([kinds[6], ...shown.slice(0, 3)]);
      g.question = this.plain('¿Cuál de estos no salió?', options, options.indexOf(kinds[6]));
    }
  }

  /** La bomba pasa de manos al resolver la cuenta. La mecha sigue y nadie sabe cuánto le queda. */
  private passBomb(to: string, fuse: number) {
    const g = this.mini!;
    g.holder = to;
    g.step++;
    const roll = (a: number, b: number) => a + Math.floor(this.rnd() * (b - a + 1));
    const kind = roll(0, 2);
    let [a, b] = kind === 2 ? [roll(3, 9), roll(3, 9)] : [roll(12, 49), roll(6, 29)];
    if (kind === 1 && b > a) [a, b] = [b, a];
    const right = kind === 0 ? a + b : kind === 1 ? a - b : a * b;
    const near = this.shuffle([-10, -2, -1, 1, 2, 10].filter((d) => right + d > 0)).slice(0, 3).map((d) => right + d);
    const options = this.shuffle([right, ...near]);
    g.question = this.plain(`${a} ${['+', '−', '×'][kind]} ${b}`, options.map(String), options.indexOf(right));
    this.go('miniAsk', fuse, () => this.miniClose());
  }
  private bombAnswer(p: Player, value: number) {
    const g = this.mini!;
    const next = this.live().filter((o) => o !== p);
    // Si falla, le toca otra cuenta con la bomba todavía en la mano.
    const to = value === g.question!.answer && next.length ? this.pickOne(next).id : p.id;
    this.passBomb(to, this.rest);
  }

  private miniClose() {
    const g = this.mini!;
    const prize = (id: string, amount: number, why: string) => {
      const p = this.get(id);
      if (!p) return;
      this.add(p, amount, why);
      p.stats.party += Math.max(0, amount);
    };
    let ms = T.miniResult;
    switch (g.kind) {
      case 'relampago':
      case 'memoria':
        for (const [id, v] of g.votes) {
          if (v.value !== g.question!.answer) continue;
          const speed = Math.max(0, 1 - (v.at - g.startedAt) / (MINI_TIME[g.kind] * SCALE));
          g.winners.push(id);
          prize(id, 20 + Math.round((speed * 30) / 5) * 5, 'minijuego');
        }
        break;
      case 'probable': {
        const tally = new Map<string, number>();
        for (const v of g.votes.values()) tally.set(String(v.value), (tally.get(String(v.value)) ?? 0) + 1);
        const top = Math.max(0, ...tally.values());
        if (top > 0) g.winners = [...tally].filter(([, n]) => n === top).map(([id]) => id);
        for (const [id, v] of g.votes) if (g.winners.includes(String(v.value))) prize(id, 30, 'mayoría');
        ms = T.voteResult;
        break;
      }
      case 'minoria': {
        const side = (k: number) => [...g.votes].filter(([, v]) => v.value === k).map(([id]) => id);
        const [a, b] = [side(0), side(1)];
        // Con empate o unanimidad no hay minoría.
        if (a.length !== b.length && a.length && b.length) g.winners = a.length < b.length ? a : b;
        for (const id of g.winners) prize(id, 40, 'minoría');
        ms = T.voteResult;
        break;
      }
      case 'reflejos': {
        const fast = [...g.votes].filter(([, v]) => Number(v.value) >= 0).sort((x, y) => Number(x[1].value) - Number(y[1].value));
        g.winners = fast.slice(0, 3).map(([id]) => id);
        g.winners.forEach((id, i) => prize(id, [50, 30, 15][i], 'reflejos'));
        for (const [id, v] of fast) this.beat('reflex', this.get(id), Number(v.value), this.turnCount);
        for (const [id, v] of g.votes) if (Number(v.value) < 0) prize(id, -20, 'se adelantó');
        break;
      }
      case 'ojimetro': {
        const [, answer, , , step] = g.guess!;
        const off = (id: string) => Math.abs(Number(g.votes.get(id)!.value) - answer);
        const near = [...new Set([...g.votes.keys()].map(off))].sort((a, b) => a - b);
        for (const id of g.votes.keys()) {
          const at = near.indexOf(off(id));
          if (at === 0) g.winners.push(id);
          if (at < 3) prize(id, [60, 30, 15][at] + (off(id) < step ? 40 : 0), 'a ojo');
        }
        ms = T.voteResult;
        break;
      }
      case 'bomba':
        for (const p of this.live()) if (p.id !== g.holder) prize(p.id, 20, 'se salvó');
        prize(g.holder!, -BOMB, '¡bum!');
        this.pot += BOMB;
        ms = T.voteResult;
        break;
      case 'duelo': {
        const winner = g.duel!.find((id) => g.votes.get(id)?.value === g.question!.answer);
        if (!winner) break;
        g.winners = [winner];
        prize(winner, DUEL, 'duelo');
        prize(g.duel!.find((id) => id !== winner)!, -DUEL, 'duelo perdido');
        for (const [id, to] of g.backs) if (to === winner) prize(id, BET_WIN, 'apoyo');
        ms = T.voteResult;
        break;
      }
    }
    this.go('miniResult', ms, () => this.miniNext());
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
    const won = this.engine ? this.engine.champion : this.tie?.winner;
    if (won && this.get(won)) {
      this.champion = { id: won, why: 'muerte súbita' };
      return;
    }
    // El juego ya dice quién ganó, y pueden ser dos: no hay nada que sortear.
    if (this.engine?.place) return;
    const [first, ...others] = this.standings().map((x) => x.p);
    const same = others.filter((p) => p.in && p.score === first.score && byEdges(p, first, this.edges) === 0);
    if (same.length) this.champion = { id: this.pickOne([first, ...same]).id, why: 'la suerte' };
  }

  private get edges() { return this.engine?.edges ?? EDGES; }

  /** Durante la partida, los mismos puntos comparten puesto; en el podio se aplican los desempates, y quien no jugó va en el cero. */
  standings(): { p: Player; place: number; edge: string | null }[] {
    const { engine } = this;
    if (engine?.place) return this.players.map((p) => ({ p, place: engine.place!(p.id), edge: null })).sort((a, b) => (a.place || 99) - (b.place || 99));
    const over = this.phase === 'podium', out = over ? this.players.filter((p) => !p.in) : [];
    const top = (p: Player) => (over && p.id === this.champion?.id ? 1 : 0);
    const compare = (a: Player, b: Player) => b.score - a.score || (over ? top(b) - top(a) || byEdges(a, b, this.edges) : 0);
    const list = this.players.filter((p) => !out.includes(p)).sort(compare);
    let place = 0;
    return [...list.map((p, i) => {
      if (!i || compare(list[i - 1], p) !== 0) place = i + 1;
      const next = list[i + 1];
      const tied = over && next?.score === p.score;
      const edge = !tied ? null : top(p) ? this.champion!.why
        : this.edges.find(([, value]) => value(p) !== value(next))?.[0] ?? null;
      return { p, place, edge };
    }), ...out.map((p) => ({ p, place: 0, edge: null }))];
  }

  toPodium() {
    this.stop();
    this.unpause();
    this.next = null;
    this.phase = 'podium';
    this.champion = null;
    if (this.players.length) this.crown();
    this.deltas = [];
    // Quien se fue y volvió a entrar sale una sola vez.
    this.gone = this.gone.filter((x) => !this.players.some((p) => p.in && same(p, x.p)));
    this.save();
    this.changed();
  }

  private awards(): Award[] {
    if (this.engine) return this.engine.awards();
    const best = (icon: Award['icon'], title: string, value: (p: Player) => number, detail: (p: Player) => string) => {
      const top = [...this.players].sort((a, b) => value(b) - value(a))[0];
      return top && value(top) > 0 ? [{ icon, title, id: top.id, detail: detail(top) }] : [];
    };
    return [
      ...best('acierto', 'Cerebrito', (p) => p.stats.right, (p) => `${p.stats.right} ${p.stats.right === 1 ? 'acierto' : 'aciertos'}`),
      ...best('robo', 'Mano ligera', (p) => p.stats.steals, (p) => `${p.stats.steals} ${p.stats.steals === 1 ? 'robo' : 'robos'}`),
      ...best('adivino', 'Bola de cristal', (p) => p.stats.betsWon, (p) => `${p.stats.betsWon} ${p.stats.betsWon === 1 ? 'apuesta' : 'apuestas'}`),
      ...best('comer', 'Gran apetito', (p) => p.stats.eats, (p) => `${p.stats.eats} ${p.stats.eats === 1 ? 'bocado' : 'bocados'}`),
      ...best('fiesta', 'Alma de la fiesta', (p) => p.stats.party, (p) => `${p.stats.party} puntos`),
      ...best('comido', 'Mala suerte', (p) => p.stats.eaten, (p) => `${p.stats.eaten} ${p.stats.eaten === 1 ? 'mordida' : 'mordidas'}`),
    ];
  }

  // ───────── Acciones ─────────

  /** A quien le toca se le fue la señal: unos segundos y se sigue. Si vuelve antes, recupera el tiempo que tenía. */
  private hurry(id: string | null) {
    const here = !!this.get(id)?.connected, slow = SLOW * SCALE, left = this.endsAt - Date.now();
    if (here ? !this.cut : this.cut || left <= slow) return;
    this.stop();
    this.arm(here ? left + this.cut : slow);
    this.cut = here ? 0 : left - slow;
    this.changed();
  }
  /** Pasa de fase antes de tiempo si ya todos hicieron lo suyo. */
  private checkDone() {
    if (!this.timer) return;
    if (this.engine) return this.engine.check();
    if (['difficulty', 'answer', 'roll', 'pick'].includes(this.phase)) return this.hurry(this.turn!.targetId);
    if (this.phase === 'stealAnswer') return this.hurry(this.turn!.thiefId);
    const live = this.live();
    const all = (ids: { has(id: string): boolean }, skip?: string | null) =>
      live.every((p) => p.id === skip || ids.has(p.id));
    if (this.phase === 'bet' && all(this.turn!.bets, this.turn!.targetId)) this.fire();
    else if (this.phase === 'miniShow') {
      const g = this.mini!;
      if (g.duel ? live.every((p) => g.duel!.includes(p.id) || g.backs.has(p.id)) : g.kind === 'reflejos' && all(g.votes)) this.fire();
    } else if (this.phase === 'miniAsk') {
      const g = this.mini!;
      if (g.kind === 'bomba') {
        // Si se va quien tiene la bomba, le cae a otra persona.
        if (live.length && !live.some((p) => p.id === g.holder)) this.passBomb(this.pickOne(live).id, this.rest);
      } else if (g.duel) {
        const waiting = g.duel.some((id) => this.get(id)?.connected && !g.votes.has(id));
        if (!waiting || [...g.votes.values()].some((v) => v.value === g.question!.answer)) this.fire();
      } else if (all(g.votes)) this.fire();
    }
    else if (this.phase === 'finalBet' && all(this.final!.bets)) this.fire();
    else if (this.phase === 'finalAsk' && all(this.final!.answers)) this.fire();
    else if (this.phase === 'tieAsk' && live.every((p) => !this.tie!.ids.includes(p.id) || this.tie!.answers.has(p.id))) this.fire();
  }

  act(p: Player, a: Action) {
    if (p.id === this.hostId && this.hostAct(p, a)) return;
    // En la sala, quien manda sienta a cualquiera; los demás, solo a sí mismos y donde no haya nadie.
    if (a.type === 'seat') {
      if (this.phase !== 'lobby' || !this.seating || typeof a.id !== 'string') return;
      if (p.id !== this.hostId && (a.id !== p.id || !this.seating.free(a.at))) return;
      this.seating.move(a.id, a.at);
      return this.changed();
    }
    if (a.type === 'pairs') {
      if (this.phase !== 'lobby' || !this.seating || p.id !== this.hostId) return;
      this.seating.swirl();
      return this.changed();
    }
    if (this.pausedLeft !== null || !this.timer) return;
    if (this.engine) return this.engine.act(p, a);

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
        if (this.phase === 'answer' && mine && t!.answer === null) {
          t!.answer = a.value;
          this.suspense(() => this.targetAnswered(a.value));
        } else if (this.phase === 'stealAnswer' && t!.thiefId === p.id && a.value !== t!.answer && t!.thiefAnswer === null) {
          t!.thiefAnswer = a.value;
          this.suspense(() => this.thiefAnswered(a.value));
        }
        break;
      case 'buzz':
        if (this.phase !== 'steal' || mine) return;
        t!.thiefId = p.id;
        t!.ms = null;
        this.go('stealAnswer', T.stealAnswer, () => this.thiefAnswered(null));
        break;
      case 'roll':
        if (this.phase === 'roll' && mine) this.roll();
        break;
      case 'pick':
        if (this.phase === 'pick' && mine && a.id !== p.id && this.get(a.id)) this.picked(a.id);
        break;
      case 'mini': return this.miniAct(p, a.value);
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

  private miniAct(p: Player, value: unknown) {
    const g = this.mini;
    if (!g) return;
    const vote = (v: number | string) => {
      g.votes.set(p.id, { value: v, at: Date.now() });
      this.changed();
      this.checkDone();
    };
    if (this.phase === 'miniShow') {
      if (g.kind === 'reflejos' && !g.votes.has(p.id)) return vote(-1); // Se adelantó.
      if (g.duel && !g.duel.includes(p.id) && g.duel.includes(String(value))) {
        g.backs.set(p.id, String(value));
        this.changed();
        this.checkDone();
      }
      return;
    }
    if (this.phase !== 'miniAsk' || g.votes.has(p.id)) return;
    const n = typeof value === 'number' && Number.isFinite(value) ? value : null;
    const option = n !== null && Number.isInteger(n) && n >= 0 && n < (g.question?.options.length ?? 0);
    switch (g.kind) {
      case 'probable': return this.get(String(value)) ? vote(String(value)) : undefined;
      // Cada móvil mide lo suyo desde que se pone verde; nunca puede ser más de lo que lleva abierto.
      // Un −1 que llega tarde es de quien tocó con la pantalla todavía en rojo.
      case 'reflejos': return n === null ? undefined : vote(n < 0 ? -1 : Math.round(Math.max(60, Math.min(n, Date.now() - g.startedAt))));
      case 'ojimetro': return n !== null && n >= g.guess![2] && n <= g.guess![3] ? vote(n) : undefined;
      case 'bomba': return option && g.holder === p.id ? this.bombAnswer(p, n!) : undefined;
      case 'duelo': return option && g.duel!.includes(p.id) ? vote(n!) : undefined;
      default: return option ? vote(n!) : undefined;
    }
  }

  /** Lo que va escribiendo cada quien. Llega aparte, porque son muchos recados y pequeños. */
  draft(p: Player, d: Record<string, unknown>) { if (this.timer || this.pausedLeft !== null) this.engine?.draft(p, d); }

  /** Lo que escogió quien creó la sala. Lo que no valga se queda como estaba. */
  setup({ game, minutes, pack, letters, rounds, goal, prizes, squares, dice, tokens, duos, clock, size, blow }: { [K in keyof Settings]?: unknown }) {
    if (typeof game === 'string' && Object.hasOwn(GAMES, game)) this.game = game as Game;
    if (UNSEEN.includes(this.game)) this.door = 'privada';
    if (LETTERS.includes(letters as number)) this.letters = letters as number;
    if (ROUNDS.includes(rounds as number)) this.rounds = rounds as number;
    if (this.domino && GOALS.includes(goal as number)) this.domino.goal = goal as number;
    if (this.domino && typeof prizes === 'boolean') this.domino.prizes = prizes;
    if (this.cuadrado && SQUARES.includes(squares as number)) this.cuadrado.squares = squares as number;
    if (this.parchis) {
      if (dice === 1 || dice === 2) this.parchis.dice = dice;
      if (tokens === 2 || tokens === 4) this.parchis.tokens = tokens;
      if (typeof duos === 'boolean') this.parchis.wish = duos;
    }
    if (this.duelo && typeof clock === 'number' && Object.hasOwn(CLOCKS, clock)) this.duelo.minutes = clock;
    if (this.damas) {
      if (size === 8 || size === 10) this.damas.size = size;
      if (typeof blow === 'boolean') this.damas.blow = blow;
    }
    if ([15, 30, 45, 60].includes(minutes as number)) this.minutes = minutes as number;
    // Una app sin selector no manda paquete: sigue el que tenía la sala.
    if (typeof pack === 'string' && Object.hasOwn(BANK, pack)) this.pack = pack as Pack;
  }

  private hostAct(p: Player, a: Action): boolean {
    switch (a.type) {
      case 'start':
        if (this.phase === 'lobby') {
          // Cada juego pide su gente: primero se sabe a cuál se juega.
          this.setup(a);
          if (this.canStart()) this.startGame(this.minutes);
          else this.changed();
        }
        return true;
      case 'setup':
        if (this.phase === 'lobby') { this.setup(a); this.changed(); }
        return true;
      case 'pause':
        // Mientras se espera a alguien, pausar quita la cuenta atrás; al seguir, vuelve a contar si aún falta.
        if (this.playing) this.quietly(() => { if (this.halt === 'mano') this.resume(); else this.pause('mano'); this.muster(); });
        this.checkDone();
        return true;
      case 'skip':
        if (this.timer) { if (this.engine?.skip) this.engine.skip(); else this.fire(); }
        return true;
      case 'annul':
        if (this.engine) {
          if (this.pausedLeft === null && this.timer) this.engine.annul(p);
        } else if (this.pausedLeft === null && ['bet', 'answer', 'steal', 'stealAnswer', 'reveal'].includes(this.phase)) {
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
      case 'last':
        if (this.playing) this.engine?.lastCall?.();
        return true;
      case 'finish':
        if (this.playing && !this.final) this.quietly(() => {
          this.resume();
          if (this.engine) this.engine.finish();
          else this.startFinal();
          this.muster();
        });
        return true;
      case 'kick':
        if (a.id !== p.id) this.dismiss(a.id, 'sacado');
        return true;
      case 'door':
        // Abrirla, solo en la sala: a media partida nadie se podría ir sin perder. Cerrarla, siempre.
        if (!DOORS.includes(a.door) || a.door === this.door || UNSEEN.includes(this.game) || (this.playing && DOORS.indexOf(a.door) > DOORS.indexOf(this.door))) return true;
        this.door = a.door;
        if (this.saved) this.saved = { ...this.saved, door: this.door };
        this.changed();
        return true;
      case 'again':
        if (this.phase === 'podium') this.quietly(() => { this.regroup(); this.muster(); });
        return true;
    }
    return false;
  }

  // ───────── Lo que ve cada uno ─────────

  view(meId: string | null): RoomView {
    const me = this.get(meId);
    const t = this.turn;
    const g = this.mini;
    const f = this.final;
    const show = (q: ActiveQuestion | null, solved: boolean): QuestionView | null =>
      q && { category: q.category, text: q.text, options: q.options, correct: solved && q.answer >= 0 ? q.answer : null };

    const past = !['spin', 'difficulty', 'bet', 'answer', 'steal', 'stealAnswer'].includes(this.phase);
    const settled = past || this.phase === 'steal' || this.phase === 'stealAnswer';
    // Quien apuesta lee la pregunta, pero sin las opciones. Ni la TV ni quien va a responder la reciben hasta que se abre para todos.
    const betting = this.phase === 'bet';
    const teaser = betting && me && me.id !== t?.targetId && t?.question ? { category: t.question.category, text: t.question.text, options: [], correct: null } : null;
    const done = (p: Player) =>
      this.engine ? this.engine.done(p) : this.phase === 'bet' ? !!t?.bets.has(p.id)
        : this.phase === 'miniAsk' ? !!g?.votes.has(p.id)
        : this.phase === 'miniShow' ? !!g?.backs.has(p.id)
        : this.phase === 'finalBet' ? !!f?.bets.has(p.id)
        : this.phase === 'finalAsk' ? !!f?.answers.has(p.id)
        : this.phase === 'tieAsk' ? !!this.tie?.answers.has(p.id)
        : false;
    const miniOver = this.phase === 'miniResult';
    const finalOver = !['finalBet', 'finalAsk'].includes(this.phase);
    const d = this.tie;
    // Ni la mecha de la bomba ni el «¡ya!» se pueden ver venir.
    const secret = (this.phase === 'miniAsk' && g?.kind === 'bomba') || (this.phase === 'miniShow' && g?.kind === 'reflejos');
    const rank = new Map(this.standings().map((x) => [x.p.id, x]));
    const face = (p: Player): PlayerView => ({
      id: p.id, name: p.name, alias: p.user?.alias ?? null, frame: p.user?.frame ?? null, photo: p.photoV, color: p.color, score: p.score, pos: p.pos,
      connected: p.connected, shield: p.shield, double: p.double, jail: p.jail, done: done(p),
      place: rank.get(p.id)?.place ?? 0, edge: rank.get(p.id)?.edge ?? null,
    });

    return {
      code: this.code, now: Date.now(), phase: this.phase, endsAt: secret ? 0 : this.endsAt, total: secret ? 0 : this.total * SCALE,
      paused: this.pausedLeft, tv: this.tvs > 0, door: this.door, air: me && this.door !== 'privada' ? this.air : null, hostId: this.hostId, canStart: this.canStart(), me: me?.id ?? null, game: this.game, minutes: this.minutes, pack: this.pack, letters: this.letters, rounds: this.rounds,
      pot: this.pot, best: this.best, gameLeft: this.timeLeft,
      players: this.players.map(face), gone: this.phase === 'lobby' ? [] : this.gone.map(({ p, why }) => ({ ...face(p), connected: false, done: false, why })),
      wait: this.wait, stake: this.playing && !!me?.in, forfeit: this.forfeit,
      deltas: this.deltas,
      turn: t && {
        n: t.n, targetId: t.targetId, wheel: t.wheel, pool: t.pool, difficulty: t.difficulty,
        category: t.question?.category ?? null, worth: t.worth, levels: this.levels(),
        question: betting ? teaser : show(t.question, past),
        answer: t.answer, thiefId: t.thiefId, thiefAnswer: t.thiefAnswer,
        bets: settled ? Object.fromEntries(t.bets) : null,
        myBet: (me && t.bets.get(me.id)) ?? null, targetRight: t.right, ms: t.ms,
      },
      // En "rolling" los dados ya están decididos; la ficha se mueve en "moving".
      move: this.move,
      mini: g && {
        kind: g.kind, round: g.round, total: g.total, prompt: g.prompt, sudden: g.sudden, step: g.step,
        question: this.phase === 'miniShow' ? null : show(g.question, miniOver),
        grid: this.phase === 'miniShow' ? g.grid : null,
        range: g.guess && { min: g.guess[2], max: g.guess[3], step: g.guess[4], unit: g.guess[5], answer: miniOver ? g.guess[1] : null },
        holder: g.holder, duel: g.duel, backs: g.duel && this.phase !== 'miniShow' ? Object.fromEntries(g.backs) : null,
        mine: (me && (g.duel && !g.duel.includes(me.id) ? g.backs.get(me.id) : g.votes.get(me.id)?.value)) ?? null,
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
      basta: this.basta?.view(me) ?? null,
      impostor: this.impostor?.view(me) ?? null, domino: this.domino?.view(me) ?? null, cuadrado: this.cuadrado?.view(me) ?? null, parchis: this.parchis?.view() ?? null, duelo: this.duelo?.view() ?? null,
      // Si solo queda una persona, los premios serían todos suyos.
      awards: this.phase !== 'podium' ? null : this.players.filter((p) => p.in).length > 1 ? this.awards() : [],
    };
  }
}
