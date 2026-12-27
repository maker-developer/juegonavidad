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
  /** Lo que haga un robot dentro de un rato, si para entonces la fase es la misma. */
  later(ms: number, fn: () => void): void;
  /** Le cuenta a todos cómo va la partida. */
  changed(): void;
  /** Un recado corto para todos, sin volver a mandar la partida entera. */
  whisper(event: string, data: unknown): void;
  /** Guarda el punto seguro al que se vuelve si el servidor se cae. */
  save(): void;
  /** Si no queda nadie conectado, espera en pausa y luego sigue con `next`. */
  empty(phase: Phase, next: () => void): boolean;
  toPodium(): void;
  /** Sienta a un robot en la sala. */
  recruit(): Player;
}

/** Con los mismos puntos decide, en este orden, lo que cada quien hizo durante la partida. */
export type Edge = [string, (p: Player) => number];

export interface Engine {
  /** Con qué nombre se guarda la partida en las cuentas. */
  readonly label: string;
  readonly edges: Edge[];
  /** Quien ganó la muerte súbita, si la hubo. */
  readonly champion: string | null;
  start(): void;
  /** Lo que hace cada persona. Lo de quien manda lo resuelve la mesa. */
  act(p: Player, a: Action): void;
  /** Lo que va escribiendo cada quien, que llega aparte y a menudo. */
  draft(p: Player, d: Record<string, unknown>): void;
  /** Alguien se fue: por si ya no hay a quién esperar. */
  check(): void;
  /** Ya hizo lo que le tocaba en esta fase. */
  done(p: Player): boolean;
  /** Todos tienen algo entre manos: el chat espera. */
  busy(): boolean;
  /** Empieza una fase: hora de que se muevan los robots. */
  wake(): void;
  /** La persona ya no está en la sala. */
  left(id: string): void;
  annul(): void;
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
  /** En los juegos por parejas, la que va ganando y la otra. Comparten puesto, y quien solo mira no tiene. */
  pairs?(): string[][];
  readonly level?: boolean;
}
