/** Lo que el servidor y los móviles miran igual en El impostor: cuándo una pista vale y cuándo se acertó la palabra. */
import { ARTICLE, fold } from './palabras.ts';

export const CLUE_MAX = 18;
export const GUESS_MAX = 30;

/** «Gatos», «gata» y «gato» son la misma palabra a estos efectos. */
const root = (w: string) => w.replace(/e?s$/, '').replace(/[aeo]$/, '') || w;
const roots = (s: string) => fold(s).split(' ').filter((w) => w.length > 1).map(root);

/** ¿Es la misma palabra, o sale de ella? Una raíz corta solo cuenta entera o en diminutivo: «sol» no estorba a «soldado». */
const near = (r: string, w: string) => r === w || (r.length > 3 ? w.startsWith(r) : r.length === 3 && w.startsWith(r) && /^(c?it|ot|on|az|ill)$/.test(w.slice(3))) || (w.length > 3 && r.startsWith(w));

export type ClueFault = 'vacia' | 'varias' | 'palabra' | 'repetida';
/** `names`: la palabra secreta y sus otros nombres; `null` si quien escribe no la sabe. `said`: las pistas que ya se dieron. */
export function clueFault(raw: string, names: string[] | null, said: string[]): ClueFault | null {
  const text = fold(raw);
  if (!text) return 'vacia';
  if (/\s/.test(raw.trim()) || text.includes(' ')) return 'varias';
  const mine = root(text);
  if (names?.some((n) => roots(n).some((r) => near(r, mine)))) return 'palabra';
  return said.some((x) => root(fold(x)) === mine) ? 'repetida' : null;
}

/** Cuántas letras hay que cambiar para ir de una a otra. */
function apart(a: string, b: string): number {
  let row = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    const next = [i];
    for (let j = 1; j <= b.length; j++) next[j] = Math.min(row[j] + 1, next[j - 1] + 1, row[j - 1] + Number(a[i - 1] !== b[j - 1]));
    row = next;
  }
  return row[b.length];
}
const plain = (s: string) => fold(s).replace(ARTICLE, '').split(' ').map(root).join(' ');
/** ¿Es esa? Se perdona una falta en las palabras largas, si con ella no sale otra palabra de la misma categoría (`others`). */
export function sameSecret(raw: string, names: string[], others: string[] = []): boolean {
  const g = plain(raw);
  if (!g) return false;
  const list = names.map(plain);
  if (list.includes(g)) return true;
  if (others.some((o) => plain(o) === g)) return false;
  return list.some((n) => n.length >= 5 && apart(g, n) <= (n.length >= 9 ? 2 : 1));
}

/** Las categorías, en el orden del marco de la TV: cada una con su dibujo. */
export const THEME_ICONS = ['huella', 'pizza', 'manzana', 'lugar', 'mundo', 'taxi', 'deportes', 'musica', 'cine', 'cerebro', 'casa', 'birrete', 'movil', 'pez', 'cumple', 'corona', 'luna', 'paraguas'];
