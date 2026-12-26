export type Difficulty = 1 | 2 | 3;
export const POINTS: Record<Difficulty, number> = { 1: 100, 2: 200, 3: 300 };
export const DIFF_NAME: Record<Difficulty, string> = { 1: 'Fácil', 2: 'Media', 3: 'Difícil' };

export type Square =
  | 'salida' | 'normal' | 'estrella' | 'regalo' | 'carbon'
  | 'escudo' | 'robo' | 'doble' | 'cambio' | 'fiesta';

/** 28 casillas: el borde de una cuadrícula de 8x8. Las esquinas son seguras. */
export const BOARD: Square[] = [
  'salida', 'regalo', 'normal', 'carbon', 'normal', 'robo', 'normal',
  'estrella', 'normal', 'doble', 'regalo', 'fiesta', 'carbon', 'normal',
  'estrella', 'escudo', 'normal', 'cambio', 'regalo', 'fiesta', 'robo',
  'estrella', 'carbon', 'normal', 'regalo', 'fiesta', 'doble', 'cambio',
];
export const SAFE = (pos: number) => BOARD[pos] === 'estrella' || BOARD[pos] === 'salida';

export type Phase =
  | 'lobby' | 'spin' | 'difficulty' | 'bet' | 'answer' | 'steal' | 'stealAnswer' | 'reveal'
  | 'roll' | 'rolling' | 'moving' | 'landed' | 'pick'
  | 'miniIntro' | 'miniAsk' | 'miniResult'
  | 'finalBet' | 'finalAsk' | 'finalResult'
  | 'tieIntro' | 'tieAsk' | 'tieResult' | 'podium';

export interface PlayerView {
  id: string; name: string; photo: number; color: string;
  score: number; pos: number; connected: boolean;
  shield: boolean; double: boolean; done: boolean;
  /** Puesto en el ranking. Con los mismos puntos se comparte, salvo en el podio. */
  place: number;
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
}
/** Lo que pasó al caer; el navegador lo dibuja como icono. */
export type LandIcon = Square | 'pasos' | 'vuelta' | 'comer';
export interface MoveView {
  dice: number[]; from: number; to: number; count: number;
  back: boolean; again: boolean; text: string; icon: LandIcon; pick: 'robo' | 'cambio' | null;
}
export type MiniKind = 'relampago' | 'probable';
export interface MiniView {
  kind: MiniKind; round: number; total: number;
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
export interface Award { icon: 'acierto' | 'robo' | 'adivino' | 'comer' | 'comido'; title: string; id: string; detail: string }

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
  players: PlayerView[]; deltas: Delta[];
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
