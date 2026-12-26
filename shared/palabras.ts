/** Lo que el servidor y los móviles miran igual en ¡Basta!: cómo se compara una palabra y por qué letra empieza. */

/** Sin tildes, mayúsculas ni signos: «Panamá», «panama» y «PANAMÁ» son la misma. */
export const fold = (s: string) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
export const ARTICLE = /^(?:el|la|los|las|lo|un|una|unos|unas) (?=.)/;
/** La Ñ no es una N, aunque sin tilde lo parezca. */
const begins = (letter: string, k: string, typed: string) => k[0] === letter.toLowerCase() && typed[0] !== 'ñ';

/** `full` y `bare`: si vale con el artículo por delante y sin él. `null`: no hay nada escrito. */
export function starts(letter: string, raw: string): { full: boolean; bare: boolean } | null {
  const full = fold(raw);
  const bare = full.replace(ARTICLE, '');
  if (bare.length < 2 || /^(.)\1+$/.test(bare)) return null;
  const typed = raw.normalize('NFC').trim().toLowerCase();
  return { full: begins(letter, full, typed), bare: begins(letter, bare, typed.replace(ARTICLE, '')) };
}
/** ¿Sirve para esa letra? `both`: el artículo es parte del nombre, como en «La Paz». */
export function fits(letter: string, raw: string, both: boolean): boolean | null {
  const s = starts(letter, raw);
  return s && (s.bare || (both && s.full));
}
