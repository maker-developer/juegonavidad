/** Las pistas de El impostor. La gente las dice en voz alta y se vigila sola; con esto, un robot no mete la pata. */
import { fold } from './palabras.ts';

/** «Gatos», «gata» y «gato» son la misma palabra a estos efectos. */
const root = (w: string) => w.replace(/e?s$/, '').replace(/[aeo]$/, '') || w;
const roots = (s: string) => fold(s).split(' ').filter((w) => w.length > 1).map(root);

/** ¿Es la misma palabra, o sale de ella? Una raíz corta solo cuenta entera o en diminutivo: «sol» no estorba a «soldado». */
const near = (r: string, w: string) => r === w || (r.length > 3 ? w.startsWith(r) : r.length === 3 && w.startsWith(r) && /^(c?it|ot|on|az|ill)$/.test(w.slice(3))) || (w.length > 3 && r.startsWith(w));

export type ClueFault = 'vacia' | 'varias' | 'palabra' | 'repetida';
/** `names`: la palabra secreta y sus otros nombres; `null` si quien la dice no la sabe. `said`: las pistas que ya se dieron. */
export function clueFault(raw: string, names: string[] | null, said: string[]): ClueFault | null {
  const text = fold(raw);
  if (!text) return 'vacia';
  if (/\s/.test(raw.trim()) || text.includes(' ')) return 'varias';
  const mine = root(text);
  if (names?.some((n) => roots(n).some((r) => near(r, mine)))) return 'palabra';
  return said.some((x) => root(fold(x)) === mine) ? 'repetida' : null;
}

/** Las categorías, en el orden del marco de la TV: cada una con su dibujo. */
export const THEME_ICONS = ['huella', 'pizza', 'manzana', 'lugar', 'mundo', 'taxi', 'deportes', 'musica', 'cine', 'cerebro', 'casa', 'birrete', 'movil', 'pez', 'cumple', 'corona', 'luna', 'paraguas'];
