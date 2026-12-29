import type { Action, Award, Delta, Phase } from '../shared/types.ts';
import type { Player } from './game.ts';

/**
 * La mesa pone la gente, el reloj, la TV, la pausa y la copia de seguridad (`game.ts`). Cada juego nuevo es una pieza
 * aparte que cumple `Engine` y solo le pide a la mesa lo que hay en `Table`.
 */
export interface Table {
  readonly code: string;
  readonly phase: Phase;
  players: Player[];
  /** Lo que acaba de ganar o perder cada quien, para enseñarlo. */
  deltas: Delta[];
  get(id: string | null | undefined): Player | undefined;
  live(): Player[];
  /** Lo que ya salió hoy en la sala y lo que su gente vio otros días: con esto nada se repite. */
  used: Set<string>;
  seen: Map<string, number>;
  rnd: () => number;
  pickOne<A>(list: A[]): A;
  shuffle<A>(list: A[]): A[];
  add(p: Player, amount: number, why: string): void;
  /** Abre una fase con su reloj. Al acabarse el tiempo, o si alguien la cierra antes con `fire`, sigue `next`. */
  go(phase: Phase, ms: number, next: () => void): void;
  fire(): void;
  /** Los milisegundos que le quedan a esta fase. */
  readonly rest: number;
  /** Algo que pasa dentro de un rato, si para entonces la fase es la misma. En pausa, espera. */
  later(ms: number, fn: () => void): void;
  /** Le cuenta a todos cómo va la partida. */
  changed(): void;
  /** Un recado corto para todos, sin volver a mandar la partida entera. */
  whisper(event: string, data: unknown): void;
  /** Guarda el punto seguro al que se vuelve si el servidor se cae. */
  save(): void;
  /** Si falta gente para seguir, espera en pausa a que vuelva y luego sigue con `next`. */
  empty(phase: Phase, next: () => void): boolean;
  toPodium(): void;
}

/** Con los mismos puntos decide, en este orden, lo que cada quien hizo durante la partida. */
export type Edge = [string, (p: Player) => number];

export interface Engine {
  /** Con qué nombre se guarda la partida en las cuentas. */
  readonly label: string;
  readonly edges: Edge[];
  /** Quien ganó la muerte súbita, si la hubo. */
  readonly champion: string | null;
  /** Quien llega con la partida empezada espera a que se reparta otra vez. Entonces el juego le pone `in`. */
  readonly queue?: boolean;
  /** Los bandos que hacen falta para seguir jugando. Sin decirlo, dos. */
  readonly least?: number;
  /** Cuántos bandos hay entre esta gente. Sin decirlo, cada quien que juega es el suyo. */
  camps?(people: Player[]): number;
  start(): void;
  /** Lo que hace cada persona. Lo de quien manda lo resuelve la mesa. */
  act(p: Player, a: Action): void;
  /** Lo que va escribiendo cada quien, que llega aparte y a menudo. */
  draft(p: Player, d: Record<string, unknown>): void;
  /** Alguien perdió la señal o volvió: por si ya no hay a quién esperar, o lo contrario. */
  check(): void;
  /** Ya hizo lo que le tocaba en esta fase. */
  done(p: Player): boolean;
  /** Todos tienen algo entre manos: el chat espera. */
  busy(): boolean;
  /** La persona ya no está en la sala, y quedan bastantes para seguir sin ella. */
  left(id: string): void;
  annul(by?: Player): void;
  /** Lo que hace «Saltar», si no basta con dar el tiempo por acabado. */
  skip?(): void;
  /** En los juegos sin límite, la que viene es la última. */
  lastCall?(): void;
  finish(): void;
  /** Se acabó y se vuelve a la sala. */
  reset(): void;
  /** Algo falló o se quedó sin reloj: sigue por donde se pueda. */
  rescue(): void;
  /** `mark`: cómo iba esa persona en el último punto seguro. */
  save(): unknown;
  mark(id: string): Partial<Player> | null;
  load(x: unknown): void;
  resume(): void;
  view(me: Player | undefined): unknown;
  awards(): Award[];
  /** En qué puesto va alguien, si no basta con mirar sus puntos: en parejas ganan dos, y quien solo mira va en el cero. */
  place?(id: string): number;
  /** Acabó en tablas: no ganó nadie. */
  readonly even?: boolean;
}
