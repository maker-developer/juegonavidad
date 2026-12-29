/* Lo que escribe la gente, antes de guardarlo o de enseñárselo a los demás. */

const letters = new Intl.Segmenter('es', { granularity: 'grapheme' });

/** Sin lo que la base de datos rechaza: el carácter nulo y los emojis a medias. */
export const whole = (s: string) => s.replace(/[\0\p{Cs}]/gu, '');

/** Hasta `max`, sin partir por la mitad un emoji ni una bandera. */
export function cut(s: string, max: number): string {
  if (s.length <= max) return s;
  let n = 0;
  for (const { segment } of letters.segment(s.slice(0, max + 40))) { if (n + segment.length > max) break; n += segment.length; }
  return s.slice(0, n);
}

/** Una sola línea, limpia y sin pasar de `max`. */
export const line = (v: unknown, max: number) => (typeof v === 'string' ? cut(whole(v).replace(/\s+/g, ' ').trim(), max).trim() : '');
