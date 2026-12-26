export type Difficulty = 1 | 2 | 3;
export const POINTS: Record<Difficulty, number> = { 1: 100, 2: 200, 3: 300 };
export const DIFF_NAME: Record<Difficulty, string> = { 1: 'Fácil', 2: 'Media', 3: 'Difícil' };

export type Square =
  | 'salida' | 'normal' | 'estrella' | 'regalo' | 'carbon' | 'escudo' | 'robo' | 'doble' | 'cambio' | 'fiesta'
  | 'sorpresa' | 'cohete' | 'duelo' | 'carcel';

/** 32 casillas: el borde de una cuadrícula de 9x9 en el móvil y de 11x7 en la TV. */
export const BOARD: Square[] = [
  'salida', 'regalo', 'normal', 'carbon', 'sorpresa', 'robo', 'normal', 'cohete',
  'estrella', 'duelo', 'regalo', 'doble', 'fiesta', 'carbon', 'normal', 'escudo',
  'estrella', 'sorpresa', 'cambio', 'regalo', 'fiesta', 'carcel', 'robo', 'normal',
  'estrella', 'carbon', 'duelo', 'regalo', 'fiesta', 'cohete', 'sorpresa', 'doble',
];
/** Casillas que adelanta el cohete. */
export const BOOST = 4;
export const SAFE = (pos: number) => BOARD[pos] === 'estrella' || BOARD[pos] === 'salida';

export type Phase =
  | 'lobby' | 'spin' | 'difficulty' | 'bet' | 'answer' | 'steal' | 'stealAnswer' | 'reveal'
  | 'roll' | 'rolling' | 'moving' | 'landed' | 'pick' | 'card'
  | 'miniIntro' | 'miniShow' | 'miniAsk' | 'miniResult'
  | 'finalBet' | 'finalAsk' | 'finalResult'
  | 'tieIntro' | 'tieAsk' | 'tieResult' | 'podium';

export interface PlayerView {
  id: string; name: string; photo: number; color: string;
  score: number; pos: number; connected: boolean;
  shield: boolean; double: boolean; jail: boolean; done: boolean;
  /** Puesto en el ranking. Con los mismos puntos se comparte, salvo en el podio. */
  place: number;
  /** Su cuenta, si entró con una. */
  alias: string | null;
  /** En el podio: por qué quedó por delante de alguien con sus mismos puntos. */
  edge: string | null;
}
export interface Delta { id: string; amount: number; why: string }
export interface QuestionView {
  category: string; text: string; options: string[]; correct: number | null;
}
export interface TurnView {
  n: number; targetId: string; wheel: string[]; pool: string[];
  difficulty: Difficulty | null; category: string | null; worth: number;
  /** Niveles a los que aún les quedan preguntas sin salir. */
  levels: Difficulty[];
  question: QuestionView | null;
  answer: number | null; thiefId: string | null; thiefAnswer: number | null;
  bets: Record<string, boolean> | null; myBet: boolean | null; targetRight: boolean | null;
  /** Lo que tardó en responder quien contestó por última vez, en milisegundos. */
  ms: number | null;
}
/** Lo que pasó al caer; el navegador lo dibuja como icono. */
export type LandIcon = Square | 'pasos' | 'vuelta' | 'comer';
export interface MoveView {
  dice: number[]; from: number; to: number; count: number;
  /** Cuántas casillas avanza: los dados o el cohete. */
  steps: number;
  back: boolean; again: boolean; text: string; icon: LandIcon; pick: 'robo' | 'cambio' | 'duelo' | null;
  card: CardView | null;
}
export type CardId = 'lluvia' | 'robin' | 'terremoto' | 'marea' | 'taxi' | 'escudos' | 'cumple' | 'invita' | 'bote' | 'fiesta';
export interface CardView { id: CardId; title: string; text: string }

export type MiniKind = 'relampago' | 'probable' | 'reflejos' | 'ojimetro' | 'bomba' | 'memoria' | 'minoria' | 'duelo';
export interface MiniView {
  kind: MiniKind; round: number; total: number;
  /** Saltó sola, sin que nadie cayera en la casilla. */
  sudden: boolean;
  /** Ojo vivo: lo que hay que recordar. */
  grid: string[] | null;
  /** A ojo: entre qué números se contesta y, al cerrar, la respuesta. */
  range: { min: number; max: number; step: number; unit: string; answer: number | null } | null;
  /** Bomba: quien la tiene. `step` cambia cada vez que pasa de manos o cambia la cuenta. */
  holder: string | null; step: number;
  /** Duelo: quienes se enfrentan y a quién apoya cada persona. */
  duel: string[] | null; backs: Record<string, string> | null;
  question: QuestionView | null; prompt: string | null; mine: number | string | null;
  votes: Record<string, number | string> | null; winners: string[];
}
export interface FinalView {
  category: string; question: QuestionView | null; maxBet: number; myBet: number | null;
  mine: number | null; results: { id: string; bet: number; answer: number | null; right: boolean; bonus: number }[] | null;
}
/** Muerte súbita entre quienes empatan en el primer lugar. */
export interface TieView {
  ids: string[]; round: number; total: number; question: QuestionView | null;
  mine: number | null; winner: string | null;
}
export interface Award { icon: 'acierto' | 'robo' | 'adivino' | 'comer' | 'comido' | 'fiesta'; title: string; id: string; detail: string }

/** Lo más rápido de la noche; `n` es el turno en que se logró. */
export interface Best { id: string; ms: number; n: number }
export interface Records { answer: Best | null; reflex: Best | null }

/** De qué paquete salen las preguntas; lo elige quien crea la sala. */
export type Pack = 'cuba' | 'mundo' | 'mezcla';
export const PACKS: Record<Pack, { name: string; about: string }> = {
  cuba: { name: 'Cuba', about: 'Cubanía, historia, música y pelota' },
  mundo: { name: 'Mundo', about: 'Lógica y cultura general para todos' },
  mezcla: { name: 'Mezcla', about: 'Un poco de cada paquete' },
};

export interface RoomView {
  code: string; now: number; phase: Phase; endsAt: number; total: number; paused: number | null;
  /** Hay una TV mostrando la sala: los móviles enseñan solo lo suyo. */
  tv: boolean;
  hostId: string; canStart: boolean; me: string | null; minutes: number; pack: Pack; gameLeft: number;
  /** Lo que se pierde en el tablero; se lo lleva quien complete la vuelta. */
  pot: number;
  players: PlayerView[]; deltas: Delta[]; best: Records;
  /** Partida de prueba: no cuenta para las cuentas. */
  robots: boolean;
  turn: TurnView | null; move: MoveView | null; mini: MiniView | null; final: FinalView | null; tie: TieView | null;
  awards: Award[] | null;
}

export const REACTIONS = ['😂', '👏', '🔥', '😱', '🤡', '❤️'];

export type Action =
  | { type: 'start'; minutes: number; pack?: Pack }
  | { type: 'difficulty'; value: Difficulty }
  | { type: 'bet'; value: boolean }
  | { type: 'answer'; value: number }
  | { type: 'buzz' }
  | { type: 'roll' }
  | { type: 'pick'; id: string }
  | { type: 'mini'; value: number | string }
  | { type: 'finalBet'; value: number }
  | { type: 'finalAnswer'; value: number }
  | { type: 'tieAnswer'; value: number }
  | { type: 'pause' } | { type: 'skip' } | { type: 'annul' } | { type: 'finish' }
  | { type: 'kick'; id: string } | { type: 'again' };

/** El árbol de los regalos: `people` va en el orden del ranking y `key` decide al azar dónde cuelga cada bola. */
export interface TreePerson { id: string; name: string; v: number; key: number }
export interface TreeView {
  code: string; title: string; message: string; people: TreePerson[]; lit: string[]; now: string | null;
  /** `run` cambia cada vez que se pide la presentación, para poder repetirla. */
  scene: TreeScene; run: number;
}
export type TreeScene = 'portada' | 'presenta' | 'arbol';
export const TREE_MAX = 14;
export const TREE_FX = ['confeti', 'fuegos', 'corazones', 'estrellas', 'lluvia'] as const;
export type TreeFx = (typeof TREE_FX)[number];

// ───────── Cuentas y amigos ─────────

export interface Account { id: string; alias: string; name: string; photo: number; email: string | null; findable: boolean; fresh: boolean }
export type Relation = 'amigo' | 'enviada' | 'recibida' | null;
/** Lo que cualquiera puede ver de otra persona. */
export interface Card {
  id: string; alias: string; name: string; photo: number; rel: Relation;
  status?: 'libre' | 'jugando' | 'fuera';
  /** Partidas en las que quedaste por delante y por detrás. */
  duel?: [number, number];
  /** Amistades en común y partidas juntos: ayudan a saber si es esa persona. */
  mutual?: number;
  games?: number;
}
export interface Trophy { id: string; name: string; how: string; won: boolean }
export interface Stats {
  games: number; wins: number; podiums: number; asked: number; right: number; steals: number; betsWon: number;
  fast: number | null; reflex: number | null;
  topic: { name: string; right: number; asked: number } | null;
  victim: { name: string; times: number } | null;
  trophies: Trophy[];
}
export interface Session { on: boolean; google: boolean; mail: boolean; me: Account | null; pending: number; unread: number; vapid: string | null }
export type Notice = { kind: 'invitacion'; from: Card; code: string } | { kind: 'solicitud' | 'aceptada'; from: Card };

// ───────── Mensajes ─────────

export const GROUP_MAX = 30;
export const CHAT_REACTIONS = ['❤️', '😂', '👏', '🔥', '😱', '😢'];
/** La cotorra en tres poses, cada una con su frase. */
export const STICKERS = {
  bola: { pose: 'normal', text: '¿Qué bolá?', color: '#2cc67c' },
  gane: { pose: 'feliz', text: '¡Te gané!', color: '#ffc42e' },
  juega: { pose: 'feliz', text: '¡Dale, juega!', color: '#ff6675' },
  voy: { pose: 'normal', text: 'Voy a ti', color: '#7fb2ff' },
  robo: { pose: 'mal', text: '¡Me robaste!', color: '#c9b3ff' },
  madre: { pose: 'mal', text: '¡Ay, mi madre!', color: '#ffc42e' },
  apurate: { pose: 'mal', text: '¡Apúrate!', color: '#ff9f5a' },
  sabia: { pose: 'normal', text: 'Yo me la sabía', color: '#ffc42e' },
  suerte: { pose: 'feliz', text: '¡Qué suerte!', color: '#7fb2ff' },
  felicidades: { pose: 'feliz', text: '¡Felicidades!', color: '#c9b3ff' },
  llego: { pose: 'normal', text: 'Ya voy llegando', color: '#ff9f5a' },
  revancha: { pose: 'mal', text: '¡Quiero revancha!', color: '#ff6675' },
} as const;
export type StickerId = keyof typeof STICKERS;

export interface Member { id: string; alias: string; name: string; photo: number; status: 'libre' | 'jugando' | 'fuera'; read: number; rel?: Relation; blocked?: boolean }
export interface ChatMessage {
  id: number; chat: string; from: string; name: string;
  /** `nota`: lo que pasa en el grupo. `invitacion`: el cuerpo es el código de la sala. */
  kind: 'texto' | 'foto' | 'sticker' | 'invitacion' | 'nota';
  body: string; at: number; deleted: boolean; w?: number; h?: number;
  /** La sala de la invitación sigue abierta. */
  open?: boolean;
  reactions: { emoji: string; by: string[] }[];
  reply: { id: number; from: string; name: string; kind: ChatMessage['kind']; body: string; deleted: boolean } | null;
  key?: string;
}
export interface ChatRow {
  id: string; kind: 'dm' | 'grupo'; name: string; owner: string | null; members: Member[]; last: ChatMessage | null;
  unread: number; muted: boolean; can: boolean;
}
export type ChatEvent =
  | { kind: 'mensaje' | 'cambio'; message: ChatMessage }
  | { kind: 'leido'; chat: string; user: string; id: number }
  | { kind: 'escribe'; chat: string; user: string }
  | { kind: 'lista' };
/** Chat de la sala: vive mientras dura la sala y no se guarda. */
export interface RoomMessage { id: number; from: string; name: string; kind: 'texto' | 'sticker'; body: string; at: number }
