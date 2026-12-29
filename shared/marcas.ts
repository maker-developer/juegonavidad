import { GAMES, type Game } from './types.ts';

/** De muchas partidas se queda la suma, la mayor o la menor. */
export type How = 'suma' | 'mayor' | 'menor';
/**
 * Lo que se cuenta de cada juego en el perfil, en la ficha de una amistad y en la tabla de un grupo.
 * Un juego nuevo dice aquí cuáles son sus marcas, en `server/marcas.ts` de dónde salen y en `client/src/Palmares.tsx` cómo se ven.
 */
export const MARKS = {
  preguntas: { aciertos: 'mayor', puntos: 'mayor', rapida: 'menor', reflejos: 'menor', robos: 'suma', apuestas: 'suma' },
  basta: { puntos: 'mayor', letra: 'mayor', unicas: 'suma', gritos: 'suma' },
  impostor: { puntos: 'mayor', descubiertos: 'suma', libre: 'suma', adivinadas: 'suma' },
  domino: { manos: 'suma', capicuas: 'suma', pasar: 'suma' },
  cuadrado: { cuadrados: 'suma', gritos: 'suma', cortes: 'suma' },
  parchis: { comidas: 'suma', perdidas: 'suma', barreras: 'suma', dobles: 'suma' },
  damas: { comidas: 'suma', cadena: 'mayor', coronadas: 'suma', corta: 'menor', tablas: 'suma' },
  ajedrez: { mates: 'suma', jaques: 'suma', comidas: 'suma', corta: 'menor', tablas: 'suma' },
} as const satisfies Record<Game, Record<string, How>>;
export type Mark = { [G in Game]: keyof (typeof MARKS)[G] }[Game];
export type Marks = Partial<Record<Mark, number>>;
/** Las marcas de un juego y cómo se junta cada una. */
export const marksOf = (game: Game) => Object.entries(MARKS[game]) as [Mark, How][];

/** De qué juego fue una partida guardada: las de preguntas se apuntan con el nombre de su paquete. */
export const gameOf = (pack: string): Game => (pack in GAMES ? (pack as Game) : 'preguntas');
/** Los que se juegan de a dos en un tablero: no llevan puntos, y pueden acabar en tablas. */
export const isBoard = (game: Game) => game === 'damas' || game === 'ajedrez';

/** Suma a `all` lo de una partida más. */
export function gather(game: Game, all: Marks, one: Marks) {
  for (const [k, how] of marksOf(game)) {
    const n = one[k], was = all[k];
    if (typeof n === 'number') all[k] = was === undefined ? n : how === 'suma' ? was + n : how === 'mayor' ? Math.max(was, n) : Math.min(was, n);
  }
  return all;
}
/** Con cuánto quedó alguien en una partida: sus puntos y, en el parchís, las fichas que llevó a la meta. En las damas y el ajedrez no hay número: hay un final. */
export const countOf = (game: Game, score: number, home?: number | null): number | null => (isBoard(game) ? null : game === 'parchis' ? home ?? null : score);
