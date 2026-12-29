import type { Chess } from './ajedrez.ts';
import type { Draughts } from './damas.ts';
import type { Laid, Side } from './domino.ts';
import type { Mark, Marks } from './marcas.ts';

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
  | 'tieIntro' | 'tieAsk' | 'tieResult'
  // ¡Basta!: se tira la letra, sale, se escribe, alguien grita, se repasa cada casilla y se cuenta. Al final, si hay empate, muerte súbita.
  | 'toss' | 'letter' | 'write' | 'stop' | 'check' | 'marks' | 'round' | 'suddenIntro' | 'sudden' | 'suddenEnd'
  // El impostor: cada quien mira su palabra, se dan las pistas por turnos, se vota, se cuentan los votos, se sabe quién era, prueba suerte, el grupo dice si acertó y se cobra.
  | 'secret' | 'clue' | 'vote' | 'tally' | 'unmask' | 'guess' | 'verdict' | 'close'
  // Dominó: se reparte, alguien juega o pasa, y al acabar la mano se cuentan las fichas.
  | 'deal' | 'tile' | 'draw' | 'pass' | 'count'
  | 'podium'
  // El cuadrado: cada pareja acuerda su seña, todos cambian cartas a la vez y, cuando alguien grita, se enseñan las manos.
  | 'sign' | 'swap' | 'show'
  // Parchís: se ve quién sale, se tira, ruedan los dados, se escoge ficha y anda. A veces no hay jugada, o la tercera seguida manda una a casa.
  | 'first' | 'throw' | 'tumble' | 'move' | 'walk' | 'stuck' | 'burn' | 'crown'
  // Damas y ajedrez: se escoge mano para ver quién lleva las blancas, se enseña, juega cada quien en su turno y se ve cómo acabó.
  | 'fists' | 'colors' | 'think' | 'over';

export interface PlayerView {
  id: string; name: string; photo: number; color: string;
  score: number; pos: number; connected: boolean;
  shield: boolean; double: boolean; jail: boolean; done: boolean;
  /** Puesto en el ranking. Con los mismos puntos se comparte, salvo en el podio. */
  place: number;
  /** Su cuenta, si entró con una. */
  alias: string | null;
  /** El marco que lleva su foto. */
  frame: string | null;
  /** En el podio: por qué quedó por delante de alguien con sus mismos puntos. */
  edge: string | null;
}
/** Quien ya no está en la partida: la dejó, se quedó demasiado rato sin señal, o quien manda la sacó. */
export interface GoneView extends PlayerView { why: 'sale' | 'tiempo' | 'sacado' }
/** El puesto que se le apunta a quien abandona: detrás de cualquiera que haya terminado. */
export const LEFT = 99;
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
export interface Award {
  icon: 'dobles' | 'acierto' | 'robo' | 'adivino' | 'comer' | 'comido' | 'fiesta' | 'unicas' | 'dedo' | 'sola' | 'letra' | 'inventor' | 'colmena' | 'lince' | 'angel' | 'golpe' | 'corazonada' | 'sospecha' | 'remate' | 'muro' | 'capicua' | 'toctoc' | 'pesada' | 'cuadro' | 'grito' | 'tijera' | 'nervios' | 'manos' | 'jaque' | 'corona' | 'cadena';
  title: string; id: string; detail: string;
}

/** Lo más rápido de la noche; `n` es el turno en que se logró. */
export interface Best { id: string; ms: number; n: number }
export interface Records { answer: Best | null; reflex: Best | null }

// ───────── ¡Basta! ─────────

/** `name` cabe en la casilla; `ask` es lo que se pide, completo. `both`: el artículo es parte del nombre, y «La Paz» vale por la L y por la P. */
export interface BastaCat { id: string; icon: 'nombre' | 'animal' | 'lugar' | 'comida' | 'cosa' | 'sorpresa'; name: string; ask: string; both: boolean }
export interface BastaWord {
  text: string; ids: string[];
  /** Está en la lista del juego: vale sin discusión. */
  known: boolean;
  /** No empieza por la letra. */
  wrong: boolean;
  /** Quienes dicen que no vale. */
  against: string[];
  /** Mientras se vota no se sabe. */
  ok: boolean | null;
  points: number;
}
export interface BastaView {
  /** Cambia con cada letra: lo escrito para otra no vale. */
  key: number;
  round: number; total: number;
  /** Quien tira el dado de las letras. */
  thrower: string;
  /** No se sabe hasta que cae el dado. */
  letter: string | null; used: string[];
  /** La última letra vale el doble. */
  double: boolean;
  cats: BastaCat[];
  /** Cuántas casillas lleva cada quien. Entre un estado y otro llega por `avance`. */
  filled: Record<string, number>;
  mine: string[] | null;
  /** Quien gritó. Sin nadie, se acabó el tiempo. */
  caller: string | null;
  /** Repaso: la casilla que toca, sus palabras y quienes se quedaron en blanco. */
  at: number; words: BastaWord[] | null; blank: string[];
  /** Si nadie supo, una que valía. */
  example: string | null;
  /** Lo que ganó cada quien con esta letra, y lo que le tocó por gritar. */
  gains: Record<string, { words: number; shout: number }> | null;
  sudden: { ids: string[]; round: number; total: number; winner: string | null; word: string | null; tries: number } | null;
}
export const BASTA_CELLS = 6;
export const WORD_MAX = 30;
/** Cuántas letras se pueden jugar, y los minutos que dura más o menos. */
export const LETTERS: Record<number, number> = { 3: 8, 5: 13, 8: 20, 12: 30 };

// ───────── El impostor ─────────

export interface ImpostorView {
  /** Cambia con cada palabra. */
  key: number; round: number; total: number;
  /** La última ronda vale el doble. */
  double: boolean;
  /** La categoría la saben todos, también el impostor. */
  theme: { name: string; icon: string } | null;
  lap: number; laps: number;
  /** Quienes juegan esta ronda, en el orden en que hablan: como están sentados, empezando cada vez por una persona distinta. */
  order: string[]; speaker: string | null;
  /** Las pistas se dicen en voz alta. Sin `said`: no estaba o se le acabó el tiempo. */
  clues: { id: string; lap: number; said: boolean }[];
  /** Cuántos impostores hay. */
  count: number;
  /** Lo que solo sabe esta persona. `names`: la palabra y sus otros nombres; el impostor no la tiene. Quien solo mira, nada. */
  mine: { guilty: boolean; names: string[] | null; mates: string[] } | null;
  /** Quienes ya votaron. A quién, no se sabe hasta el recuento. */
  sealed: string[]; myVote: string[] | null; votes: Record<string, string[]> | null;
  impostors: string[] | null; caught: string[] | null;
  /** Si quien cayó dijo la palabra. */
  guesses: Record<string, boolean>;
  /** Quienes deciden si la dijo, y lo que va diciendo cada quien. */
  judges: string[]; verdict: Record<string, boolean>;
  word: string | null;
  gains: Record<string, number> | null;
}
/** Cuántas rondas se pueden jugar, y los minutos que duran más o menos. */
export const ROUNDS: Record<number, number> = { 3: 9, 5: 15, 8: 24, 12: 36 };

// ───────── Dominó ─────────

/** Lo que vale aparte: cerrar por los dos lados, que el siguiente pase en la salida o que pasen los otros tres. */
export interface DominoPrize { kind: 'capicua' | 'salida' | 'corrido'; seat: number; points: number; n: number; still: number }
export interface DominoEnd {
  kind: 'domino' | 'tranque';
  /** Quien puso la última ficha. */
  seat: number;
  /** La pareja o la persona que ganó la mano, o nadie: el tranque quedó igualado, o la cerraron las fichas de alguien que se fue. */
  team: number | null;
  /** Lo que le quedó en la mano a cada puesto, y lo que se anota la pareja. */
  count: number[]; points: number;
  /** Quien sale en la siguiente, y cómo iba el marcador antes de esta cuenta. */
  next: number; marks: number[];
}
export interface DominoView {
  /** Si se juega en parejas o cada quien por su cuenta. */
  pairs: boolean;
  /** Los puestos en el orden del turno; en parejas, 0 y 2 van juntos, y 1 y 3 también. En la sala son cuatro y puede haber huecos. Quien se va conserva el suyo hasta que se reparte otra vez. */
  seats: (string | null)[];
  /** Quienes esperan para sentarse, por orden. */
  bench: string[];
  goal: number; prizes: boolean;
  /** Los puntos de cada pareja o, si no las hay, de cada puesto. */
  marks: number[];
  /** La libreta: lo que anotó cada una en cada mano ya jugada. */
  sheet: number[][];
  /** Qué mano es, y una clave que cambia con cada reparto. */
  hand: number; key: number;
  lead: number; must: number | null;
  line: Laid[];
  /** Cuántas jugadas van. */
  n: number;
  left: number[]; turn: number | null;
  last: { seat: number; tile: number; side: Side; n: number; auto: boolean } | null;
  /** Mis fichas. Quien solo mira, nada. */
  mine: number[] | null;
  /** Cuántas quedan en el pozo, y quién roba, cuántas lleva en este turno y, si soy yo, cuál me salió. */
  pool: number; drew: { seat: number; k: number; tile: number | null } | null;
  passed: number | null; won: DominoPrize[];
  /** Las manos de todos, solo al acabar. */
  hands: number[][] | null; end: DominoEnd | null;
}
/** A cuántos puntos se puede jugar. */
export const GOALS = [100, 150, 200];
/** Lo que se tarda más o menos, en minutos. */
export const GOAL_TIME: Record<number, number> = { 100: 10, 150: 15, 200: 20 };

// ───────── El cuadrado ─────────

export interface CuadradoEnd {
  /** Lo cantó su pareja, lo cortó otra, se gritó sin que estuviera, se cortó a quien no lo tenía, o nadie las juntó. */
  kind: 'cuadrado' | 'corte' | 'falso' | 'fallo' | 'nadie';
  /** Quien gritó y de quién era la mano que se miró. En un trío, si no las tenía nadie, `of` es una cualquiera de las dos. */
  by: number; of: number;
  /** Los lados que ganan punto, y cómo iba el marcador antes. */
  gain: number[]; marks: number[];
  /** La seña de la pareja a la que cortaron. */
  sign: number | null;
}
export interface CuadradoView {
  /** Si se juega en parejas, con señas, o cada quien por su cuenta. */
  pairs: boolean;
  /** Los puestos, de dos en dos: 0 va con 1, 2 con 3… Con gente impar, los tres últimos van juntos. En la sala, a solas, hay un hueco. Quien se va conserva el suyo hasta que se reparte otra vez. */
  seats: (string | null)[];
  /** Cuántos cuadrados hay que cerrar, y los puntos que hacen falta. */
  squares: number; goal: number;
  /** Los puntos de cada pareja o de cada puesto. */
  marks: number[];
  /** Qué ronda es, una clave que cambia con cada reparto, cuántas mesas van y cuántos cambios. */
  round: number; key: number; lap: number; n: number;
  table: number[] | null;
  last: { seat: number; at: number; took: number; left: number; n: number } | null;
  /** Mis cartas y la seña de mi pareja. Nadie más las recibe. */
  mine: number[] | null; sign: number | null;
  /** Cuántos de mis cambios de esta ronda ya se resolvieron, salieran o no. */
  tries: number;
  /** Las manos de todos, solo al acabar la ronda. */
  hands: number[][] | null; end: CuadradoEnd | null;
}
/** Cuántos cuadrados se cierran, y los minutos que se tarda más o menos. */
export const SQUARES: Record<number, number> = { 1: 5, 2: 10, 3: 15 };

// ───────── Parchís ─────────

/** La última ficha que se movió: de qué color y cuál, desde y hasta qué paso, lo que contó y a quién se comió. `auto` si la movió el juego. */
export interface ParchisMove { n: number; c: number; i: number; from: number; to: number; count: number; eats: { c: number; i: number; from: number } | null; auto: boolean }
export interface ParchisView {
  /** Quién lleva cada color, en el orden del turno: amarillo, azul, rojo y verde. En la sala puede haber huecos. */
  seats: (string | null)[];
  /** Quienes esperan puesto, por orden. */
  bench: string[];
  /** Con cuántos dados y con cuántas fichas. */
  dice: 1 | 2; tokens: 2 | 4;
  /** Si se quieren parejas, y si las hay: solo de cuatro. Van juntos los colores de enfrente. */
  wish: boolean; pairs: boolean;
  /** Cambia con cada partida; `n`, con cada tirada y cada ficha que se mueve. */
  key: number; n: number;
  /** Los pasos que lleva cada ficha de cada color, y en qué jugada llegó ahí. Un color sin nadie no tiene fichas. */
  at: number[][]; since: number[][];
  /** A qué color le toca, y lo que sacó cada uno para ver quién salía. */
  turn: number | null; first: number[] | null;
  roll: number[] | null;
  /** Lo que queda por contar: los dados, y el premio de 20 o de 10, que va antes. `wall`: hay que abrir la barrera. */
  left: number[]; bonus: number | null; wall: boolean;
  /** Cuántas veces seguidas le ha tocado repetir. */
  streak: number;
  last: ParchisMove | null;
  /** El color que ganó o, en parejas, 0 para amarillo y rojo y 1 para azul y verde. */
  won: number | null;
}
// ───────── Damas y ajedrez ─────────

/** Los minutos de cada quien, y los segundos que gana con cada jugada. El cero es sin reloj. */
export const CLOCKS: Record<number, number> = { 3: 2, 5: 3, 10: 5, 0: 0 };
/**
 * Cómo acabó. Con ganador: jaque mate, sin fichas, sin jugadas, se acabó el tiempo, se rindió o se fue. Con tablas: rey ahogado, sin piezas
 * para ganar, la misma posición repetida, demasiadas jugadas sin avanzar, un final que no se gana, de acuerdo, o la partida se cortó.
 */
export type DueloEnd = 'mate' | 'vacio' | 'bloqueo' | 'tiempo' | 'rendido' | 'solo' | 'ahogado' | 'material' | 'repetida' | 'jugadas' | 'final' | 'acuerdo' | 'corte';
/** La última jugada: por dónde pasó, lo que se comió y dónde, y si con ella se coronó. */
export interface DueloLast { path: number[]; eats: { at: number; p: string }[]; crown: boolean }
export interface DueloView {
  /** Las blancas y las negras. En la sala, y mientras se escoge mano, todavía no hay colores: son los dos sitios de la mesa. */
  seats: (string | null)[];
  /** Quienes esperan puesto, por orden. */
  bench: string[];
  minutes: number;
  /** Las damas: el tablero de 8 o el de 10, y si se sopla la ficha que no come. */
  size: 8 | 10; blow: boolean;
  /** Cambia con cada partida; `n`, con cada jugada. */
  key: number; n: number;
  /** Quién escoge mano, y cuál escogió. */
  picker: string | null; hand: number | null;
  /** Cómo está el tablero, con lo que hace falta para saber las jugadas, y en qué casilla está cada pieza: -1 si se la comieron. */
  pos: (Chess & Partial<Draughts>) | (Draughts & Partial<Chess>) | null; at: number[];
  last: DueloLast | null;
  /** Lo que se han comido, en orden: las mayúsculas y las minúsculas dicen de quién era. */
  eaten: string;
  turn: 0 | 1 | null;
  /** Los milisegundos de cada quien al llegar el turno. A quien le toca se le van descontando. */
  left: number[];
  /** Quién ofreció tablas, y si a quien le toca le basta con reclamarlas. */
  offer: 0 | 1 | null; claim: boolean;
  /** Quién pide que le devuelvan su última jugada, y lo que puede pedir ahora cada quien: tablas y devolver. */
  plea: 0 | 1 | null; may: { draw: boolean; undo: boolean }[];
  /** Quien juega puede soplar todavía, y lo último que se sopló. */
  chance: boolean; puff: { n: number; at: number; p: string; ok: boolean } | null;
  won: 0 | 1 | null; end: DueloEnd | null;
  /** Las partidas que se han ganado hoy en esta sala, el uno al otro. */
  tally: number[];
}

/** Los minutos que se tarda más o menos, según las fichas, los dados y la gente. */
export const PARCHIS_TIME = (tokens: number, dice: number, people: number) => Math.max(5, Math.round(((tokens === 4 ? (dice === 2 ? 7.2 : 9.2) : dice === 2 ? 2.7 : 4) * Math.max(2, Math.min(people, 4))) / 5) * 5);

/** A qué se juega en la sala. `min`: la gente que hace falta para empezar. */
export type Game = 'preguntas' | 'basta' | 'impostor' | 'domino' | 'cuadrado' | 'parchis' | 'damas' | 'ajedrez';
export const GAMES: Record<Game, { name: string; min: number }> = { preguntas: { name: 'Preguntas', min: 2 }, basta: { name: '¡Basta!', min: 2 }, impostor: { name: 'El impostor', min: 4 }, domino: { name: 'Dominó', min: 2 }, cuadrado: { name: 'Cuadrado', min: 2 }, parchis: { name: 'Parchís', min: 2 }, damas: { name: 'Damas', min: 2 }, ajedrez: { name: 'Ajedrez', min: 2 } };

/** De qué paquete salen las preguntas; lo elige quien crea la sala. */
export type Pack = 'mundo' | 'cine' | 'series' | 'deportes' | 'musica' | 'cuba' | 'mezcla';
/** Quién puede mirar la partida sin estar en ella. Privada: nadie. */
export const DOORS = ['privada', 'amistades', 'publica'] as const;
export type Door = (typeof DOORS)[number];
/** Los juegos que todavía no están preparados para quien mira: sus partidas son siempre privadas. */
export const UNSEEN: readonly Game[] = [];
/** Una partida que se puede mirar, como sale en el inicio. `id` abre su enlace y sus fotos; el código de la sala no sale nunca. */
export interface LiveCard {
  id: string; game: Game; host: string; people: { id: string; name: string; photo: number; color: string; frame: string | null }[]; count: number;
  playing: boolean; watching: number; friend: boolean;
}
/** Quien mira y quiere jugar la siguiente. */
export interface Wisher { id: string; name: string; photo: number; frame: string | null }
/** Lo que se elige antes de empezar. */
export interface Settings { game?: Game; minutes?: number; pack?: Pack; letters?: number; rounds?: number; goal?: number; prizes?: boolean; squares?: number; dice?: number; tokens?: number; duos?: boolean; clock?: number; size?: number; blow?: boolean }
/** En el orden en que se enseñan. */
export const PACKS: Record<Pack, { name: string; about: string }> = {
  mundo: { name: 'Mundo', about: 'Lógica y cultura general para todos' },
  cine: { name: 'Cine', about: 'Clásicos, sagas, animación y estrellas' },
  series: { name: 'Series', about: 'Comedias, dramas, dibujos y anime' },
  deportes: { name: 'Deportes', about: 'Del fútbol a los Juegos Olímpicos' },
  musica: { name: 'Música', about: 'Rock, pop, latina y clásica' },
  cuba: { name: 'Cuba', about: 'Historia, música, comida y deporte' },
  mezcla: { name: 'Mezcla', about: 'Un poco de cada paquete' },
};

export interface RoomView {
  code: string; now: number; phase: Phase; endsAt: number; total: number; paused: number | null;
  /** Hay una TV mostrando la sala: los móviles enseñan solo lo suyo. */
  tv: boolean;
  /** Quién puede mirar, y el nombre de su enlace para quien está dentro. `mira`: esta persona solo está mirando; su `code` es el del enlace. */
  door: Door; air: string | null; mira?: true;
  hostId: string; canStart: boolean; me: string | null; game: Game; minutes: number; pack: Pack; letters: number; rounds: number; gameLeft: number;
  /** Lo que se pierde en el tablero; se lo lleva quien complete la vuelta. */
  pot: number;
  players: PlayerView[]; deltas: Delta[]; best: Records;
  /** Quienes se fueron de esta partida, o a quienes sacaron. */
  gone: GoneView[];
  /** Falta gente para seguir: la partida espera a estas personas hasta esa hora del servidor. Si no vuelven, la pierden. */
  wait: { ids: string[]; until: number } | null;
  /** Si me voy ahora, pierdo. */
  stake: boolean;
  /** Se acabó porque los rivales se fueron. */
  forfeit: boolean;
  turn: TurnView | null; move: MoveView | null; mini: MiniView | null; final: FinalView | null; tie: TieView | null;
  basta: BastaView | null; impostor: ImpostorView | null; domino: DominoView | null; cuadrado: CuadradoView | null; parchis: ParchisView | null; duelo: DueloView | null;
  awards: Award[] | null;
}

export const REACTIONS = ['😂', '👏', '🔥', '😱', '🤡', '❤️'];

export type Action =
  | ({ type: 'start' } & Settings) | ({ type: 'setup' } & Settings)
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
  // ¡Basta!: tirar la letra, gritar con todo escrito, decir que una palabra no vale, dar el resto por bueno y probar suerte en el desempate.
  | { type: 'toss' } | { type: 'basta'; words: string[]; key?: number } | { type: 'object'; value: number; on: boolean } | { type: 'agree' } | { type: 'word'; value: string }
  // El impostor, que se juega hablando: ya vi mi palabra, ya dije mi pista, a quién señalo, ya dije la palabra que creo que es, y si quien cayó la dijo.
  | { type: 'seen' } | { type: 'clue' } | { type: 'accuse'; ids: string[] } | { type: 'guess' } | { type: 'judge'; value: boolean }
  // El cuadrado: qué carta cojo y cuál dejo, un gesto, cantar lo de mi pareja y cortar a otra. `key` es la ronda, para que un grito tarde no cuente en la siguiente.
  | { type: 'sign'; value: number } | { type: 'swap'; take: number; give: number } | { type: 'gesture'; value: number } | { type: 'square'; key: number } | { type: 'cut'; side: number; key: number }
  // Dominó: qué ficha pongo y por qué lado, con la mesa en la jugada `n`; y en la sala, quién se sienta en qué puesto.
  | { type: 'tile'; tile: number; side: Side; n: number } | { type: 'seat'; id: string; at: number } | { type: 'pairs' }
  // Parchís: qué ficha muevo y cuánto cuento, con el tablero en la jugada `n`; con `both`, sigue con el otro dado. Se tira con `roll`.
  | { type: 'hop'; i: number; count: number; n: number; both?: boolean }
  // Damas y ajedrez: qué mano escojo; qué pieza muevo y por dónde, con el tablero en la jugada `n`, y en qué se convierte el peón; soplar una ficha; ofrecer tablas, aceptarlas o reclamarlas, y no quererlas; rendirse.
  | { type: 'hand'; value: number } | { type: 'piece'; path: number[]; promo?: string; n: number } | { type: 'blow'; at: number; n: number } | { type: 'draws'; no?: boolean } | { type: 'undo'; no?: boolean } | { type: 'resign' }
  | { type: 'pause' } | { type: 'skip' } | { type: 'annul' } | { type: 'finish' }
  | { type: 'kick'; id: string } | { type: 'again' } | { type: 'door'; door: Door };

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

export interface Account {
  id: string; alias: string; name: string; photo: number; email: string | null; findable: boolean; fresh: boolean;
  /** Insignia que bordea su foto. `autoFrame`: siempre la mejor que tenga. */
  frame: string | null; autoFrame: boolean;
}
export type Relation = 'amigo' | 'enviada' | 'recibida' | null;
/** Lo que cualquiera puede ver de otra persona. */
export interface Card {
  id: string; alias: string; name: string; photo: number; rel: Relation; frame: string | null;
  status?: 'libre' | 'jugando' | 'fuera';
  /** Partidas en las que quedaste por delante y por detrás. */
  duel?: [number, number];
  /** Amistades en común y partidas juntos: ayudan a saber si es esa persona. */
  mutual?: number;
  games?: number;
}
/** De la insignia que más cuesta a la que menos: así se escoge el marco automático. */
export const FRAME_RANK = ['leyenda', 'sabio', 'adivino', 'mate', 'capicua', 'diccionario', 'angel', 'cuarteto', 'diente', 'gato', 'rayo', 'perfecto', 'cadena', 'mano', 'fijo', 'pandilla', 'corona', 'estreno'];
/** `count`: cuánto lleva y cuánto hace falta, cuando se puede contar. */
export interface Trophy { id: string; name: string; how: string; won: boolean; count?: [number, number] }
/** Cómo le va a alguien en un juego. `letter`: con cuál hizo su mejor letra de ¡Basta!; `pair`: con quién ha ganado más jugando en el mismo lado. */
export interface GameStats { game: Game; games: number; wins: number; marks: Marks; letter?: string; pair?: { name: string; times: number } }
export interface Stats {
  games: number; wins: number; podiums: number; asked: number; right: number; steals: number; betsWon: number;
  /** Las más que ha ganado seguidas, y cada juego por separado, del que más juega al que menos. */
  streak: number; by: GameStats[];
  fast: number | null; reflex: number | null;
  topic: { name: string; right: number; asked: number } | null;
  victim: { name: string; times: number } | null;
  trophies: Trophy[];
}
export interface Session {
  on: boolean; google: boolean; mail: boolean; me: Account | null; pending: number; unread: number; vapid: string | null;
  /** La base de datos no contestó: no se sabe si tiene cuenta. Hay que volver a preguntar. */
  wait?: boolean;
}
export type Notice = { kind: 'invitacion'; from: Card; code: string } | { kind: 'solicitud' | 'aceptada'; from: Card };

// ───────── Mensajes ─────────

export const GROUP_MAX = 30;
/** Cuánto tiempo se puede corregir un mensaje, y cuántos chats se pueden fijar. */
export const EDIT_MS = 3_600_000;
export const PIN_MAX = 5;
export const CHAT_REACTIONS = ['❤️', '😂', '👏', '🔥', '😱', '😢'];
/** La cotorra en tres poses, cada una con su frase. */
export const STICKERS = {
  bola: { pose: 'normal', text: '¿Qué tal?', color: '#2cc67c' },
  gane: { pose: 'feliz', text: '¡Te gané!', color: '#ffc42e' },
  juega: { pose: 'feliz', text: '¡Vamos, juega!', color: '#ff6675' },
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

export interface Member { id: string; alias: string; name: string; photo: number; frame: string | null; status: 'libre' | 'jugando' | 'fuera'; read: number; rel?: Relation; blocked?: boolean }
export interface ChatMessage {
  id: number; chat: string; from: string; name: string;
  /** `nota`: lo que pasa en el grupo. `invitacion`: el cuerpo es el código de la sala. `cronica`: la escribe la cotorra, sin remitente. `charla`: alguien se puso a hablar. */
  kind: 'texto' | 'foto' | 'sticker' | 'invitacion' | 'nota' | 'voz' | 'encuesta' | 'cronica' | 'charla';
  body: string; at: number; deleted: boolean; w?: number; h?: number;
  /** La sala de la invitación sigue abierta. */
  open?: boolean;
  /** Nota de voz: lo que dura y su dibujo, de 0 a 31. */
  voice?: Voice;
  /** Encuesta: la pregunta va en el cuerpo; `votes` dice quién escogió cada opción. */
  poll?: { options: string[]; votes: string[][] };
  story?: Story;
  /** Charla: cuánto hablaron, quiénes pasaron por ella y si sigue. */
  call?: { ms: number; who: string[]; live: boolean };
  reactions: { emoji: string; by: string[] }[];
  reply: { id: number; from: string; name: string; kind: ChatMessage['kind']; body: string; deleted: boolean } | null;
  key?: string;
  /** Lo corrigió después de mandarlo. */
  edited?: boolean;
  /** A quiénes nombra con @. */
  to?: string[];
}
export interface Voice { ms: number; wave: number[] }
/** Hasta cuántas personas hablan a la vez en una charla: la voz va de cada teléfono a todos los demás. */
export const CALL_MAX = 12;
/** La charla de un chat ahora mismo. */
export interface Live {
  /** Lo que lleva el contador al mandar esto, y si corre: solo mientras hay dos o más. */
  ms: number; runs: boolean;
  /** Quiénes están, por orden de llegada. En `away`, quienes perdieron la señal hace un momento: su sitio espera. */
  people: string[]; away: string[];
}
/** `live` vacío: terminó. `why`: nadie más entró o se fueron todos, nadie decía nada, se cortó o alguien colgó. */
export interface CallEvent { chat: string; live: Live | null; ms: number; why?: 'solo' | 'silencio' | 'corte' | 'fin' }
export const VOICE_MAX = 60_000;
export const POLL_MAX = 8;
export interface StoryLine { icon: 'corona' | 'robo' | 'ridiculo' | 'rayo'; text: string }
/** La crónica de una partida. */
export interface Story {
  title: string; top: { id: string | null; name: string; place: number; score: number; /** Lo que lleva escrito su escalón. */ n?: string; /** El número de su lado, si jugó en pareja o en trío. */ side?: number }[]; people: number; lines: StoryLine[];
  /** Ganó porque los demás se fueron. */
  forfeit?: boolean;
  game?: Game;
}

export interface TableRow {
  id: string; games: number; wins: number; podiums: number; asked: number; right: number; steals: number; bets: number;
  /** Mejor puntuación, y partidas ganadas seguidas hasta hoy. */
  best: number; streak: number;
  victim: { name: string; times: number } | null;
  by: GameStats[];
}
/** Todas las noches de un grupo. En `duels`, `a` es quien va ganando. */
export interface GroupTable {
  games: number; rows: TableRow[];
  duels: { a: string; b: string; won: number; lost: number }[];
  /** Lo mejor de cada juego en una sola partida, y de quién es. */
  records: { game: Game; kind: Mark; id: string; value: number; letter?: string }[];
  /** `with`: quienes ganaron con esa persona. `count`: con cuánto quedó, donde se lleva la cuenta. `end`: cómo acabó un tablero. */
  last: { at: number; id: string; place: number; score: number; people: number; game: Game; with: string[]; count: number | null; end: DueloEnd | null; even: boolean }[];
}

export interface ChatRow {
  id: string; kind: 'dm' | 'grupo'; name: string; owner: string | null; members: Member[]; last: ChatMessage | null;
  unread: number; muted: boolean; can: boolean; pinned: boolean;
  /** Entre lo que falta por leer, alguien le nombró. */
  mention: boolean;
  /** Están hablando. */
  live?: Live | null;
}
/** Lo que han jugado juntas dos amistades. En `streak`, positivo si las últimas seguidas son de quien pregunta. */
export interface Rivalry {
  games: number; streak: number;
  /** `together`: iban en el mismo lado. `count` y `theirCount`: con cuánto quedó cada quien, donde se lleva la cuenta. `end`: cómo acabó un tablero. */
  last: { at: number; place: number; score: number; theirPlace: number; theirScore: number; players: number; game: Game; together: boolean; count: number | null; theirCount: number | null; end: DueloEnd | null }[];
}
export type ChatEvent =
  | { kind: 'mensaje' | 'cambio'; message: ChatMessage }
  | { kind: 'leido'; chat: string; user: string; id: number }
  | { kind: 'escribe'; chat: string; user: string }
  | { kind: 'lista' };
/** Chat de la sala: vive mientras dura la sala y no se guarda. */
export interface RoomMessage { id: number; from: string; name: string; kind: 'texto' | 'sticker'; body: string; at: number }
