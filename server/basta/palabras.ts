import { readFileSync } from 'node:fs';
import path from 'node:path';
import { ARTICLE, fold, starts } from '../../shared/palabras.ts';
import { WORD_MAX, type BastaCat } from '../../shared/types.ts';

/** Las letras del dado. Sin I, K, Ñ, Q, U, W, X, Y ni Z: con esas casi nadie llena las seis casillas. */
export const ALPHABET = [...'ABCDEFGHJLMNOPRSTV'];

/** `key` es la misma para las dos formas de una palabra: «cocinero» y «cocinera» cuentan como repetidas. */
interface Entry { key: string; text: string }
export interface List extends BastaCat {
  /** En los nombres no se perdona una letra: Mario no es María. */
  exact: boolean;
  /** Letras con las que casi nadie sabría una. */
  skip: string;
  /** Otra lista que también vale aquí. */
  also: string;
  words: Map<string, Map<string, Entry>>;
}
export interface Read { key: string; text: string; known: boolean; wrong: boolean }

export const clean = (x: unknown) => (typeof x === 'string' ? x.replace(/\s+/g, ' ').trim().slice(0, WORD_MAX) : '');
const title = (s: string) => {
  const calm = s.length > 3 && s === s.toUpperCase() ? s.toLowerCase() : s;
  return calm.charAt(0).toUpperCase() + calm.slice(1);
};

function parse(block: string): List {
  const [head, ...rest] = block.split('\n');
  const [id, icon, name, ask, flags = ''] = head.split('|').map((x) => x.trim());
  const words: List['words'] = new Map(ALPHABET.map((l) => [l, new Map()]));
  const put = (text: string, key: string) => {
    const full = fold(text);
    for (const k of new Set([full, full.replace(ARTICLE, '')])) words.get(k[0]?.toUpperCase())?.set(k, { key, text: title(text) });
  };
  for (const item of rest.join('\n').split(/[,;\n]/).map((x) => x.trim()).filter(Boolean)) {
    const [text, other] = item.split('/a');
    const pair = other === '';
    put(pair ? text : item, fold(pair ? text : item));
    if (pair) put(text.endsWith('o') ? `${text.slice(0, -1)}a` : `${text}a`, fold(text));
  }
  return { id, icon: icon as BastaCat['icon'], name, ask, exact: flags.includes('exacto'), both: flags.includes('ambas'), skip: /sin (\w+)/.exec(flags)?.[1] ?? '', also: /con (\w+)/.exec(flags)?.[1] ?? '', words };
}
const load = (file: string) => readFileSync(path.join(import.meta.dirname, 'listas', file), 'utf8').split(/^# /m).filter((x) => x.trim()).map(parse);

/** Las cinco de siempre, y las que se turnan en la sexta casilla. */
export const FIXED: List[] = ['nombre', 'animal', 'lugar', 'comida', 'cosa'].flatMap((x) => load(`${x}.txt`));
export const SURPRISES: List[] = load('sorpresas.txt');
export const LISTS = new Map([...FIXED, ...SURPRISES].map((c) => [c.id, c]));
/** «con comida»: en la cocina también vale todo lo que se come. */
for (const c of SURPRISES) if (c.also) for (const [letter, words] of LISTS.get(c.also)!.words) for (const [k, e] of words) if (!c.words.get(letter)!.has(k)) c.words.get(letter)!.set(k, e);

/** Uno en singular y otro en plural. */
const plural = (a: string, b: string) => `${a}s` === b || `${a}es` === b || (a.endsWith('z') && `${a.slice(0, -1)}ces` === b);
/** Cuántas teclas hay de una palabra a otra. Cambiar dos letras de sitio cuenta como una. */
export function slips(a: string, b: string, max: number): number {
  if (Math.abs(a.length - b.length) > max) return max + 1;
  let before: number[] = [];
  let last = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    const row = [i];
    for (let j = 1; j <= b.length; j++) {
      const same = a[i - 1] === b[j - 1] ? 0 : 1;
      row[j] = Math.min(last[j] + 1, row[j - 1] + 1, last[j - 1] + same);
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) row[j] = Math.min(row[j], before[j - 2] + 1);
    }
    [before, last] = [last, row];
  }
  return last[b.length];
}

/** `size`: lo que mide sin el artículo. Las palabras cortas se parecen demasiado entre sí para perdonarles una letra. */
function find(cat: List, letter: string, k: string, size: number): Entry | undefined {
  const list = cat.words.get(letter);
  if (!list || !k) return undefined;
  const hit = list.get(k);
  if (hit || cat.exact) return hit;
  for (const [key, e] of list) if (plural(key, k) || plural(k, key)) return e;
  const max = size >= 10 ? 2 : size >= 6 ? 1 : 0;
  if (!max) return undefined;
  let best: Entry | undefined;
  let least = max + 1;
  for (const [key, e] of list) {
    const n = slips(k, key, max);
    if (n < least) [best, least] = [e, n];
  }
  return best;
}

/** Lo que alguien escribió en una casilla. `null` si no puso nada. */
export function read(cat: List, letter: string, raw: string): Read | null {
  const s = starts(letter, raw);
  if (!s) return null;
  const full = fold(raw);
  const bare = full.replace(ARTICLE, '');
  const hit = (s.bare && find(cat, letter, bare, bare.length)) || (cat.both && s.full && find(cat, letter, full, bare.length));
  if (hit) return { key: hit.key, text: hit.text, known: true, wrong: false };
  return { key: bare, text: title(raw), known: false, wrong: !(s.bare || (cat.both && s.full)) };
}

/** La misma palabra escrita por dos personas, aunque una la pusiera en plural. */
export const same = (cat: List, a: string, b: string) => a === b || (!cat.exact && (plural(a, b) || plural(b, a)));
/** Todas las que se conocen con esa letra, tal como se enseñan. */
export const known = (cat: List, letter: string) => [...new Map([...cat.words.get(letter)!.values()].map((e) => [e.key, e.text])).values()];
/** Valen si alguien las escribe, pero el juego no las enseña de ejemplo: se juega en familia. */
const SHY = new Set(['ano', 'condon', 'escroto', 'genitales', 'pene', 'pezon', 'preservativo', 'recto', 'testiculo', 'vagina']);
export const example = (cat: List, letter: string, turn: number) => {
  const all = known(cat, letter).filter((w) => !SHY.has(fold(w)));
  return all[turn % all.length] ?? null;
};
