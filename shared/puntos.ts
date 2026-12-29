import type { Difficulty } from './types.ts';

/** Lo que hay para responder, y cuándo ya solo queda la mitad de los puntos. */
export const ANSWER_MS = 20_000;
const HALF_AT = 15_000;

/** Tiempo de leer y pensar sin perder nada: más largo si hay más texto y si es más difícil. */
export const calm = (text: string, options: string[], level: Difficulty) =>
  Math.min(8000, 800 + text.length * 42 + options.join('').length * 22 + (level - 1) * 1000);

/** Lo que vale acertar a los `ms`: todo durante la calma, y de ahí baja parejo hasta la mitad. */
export function speedPoints(worth: number, ms: number, free: number) {
  const late = Math.min(1, Math.max(0, (ms - free) / (HALF_AT - free)));
  return Math.round((worth * (1 - late / 2)) / 10) * 10;
}
