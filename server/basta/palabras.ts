import { readFileSync } from 'node:fs';
import path from 'node:path';
import { ARTICLE, fold, starts } from '../../shared/palabras.ts';
import { WORD_MAX, type BastaCat } from '../../shared/types.ts';

/** Las letras del dado. Sin I, K, Ñ, Q, U, W, X, Y ni Z: con esas casi nadie llena las seis casillas. */
export const ALPHABET = [...'ABCDEFGHJLMNOPRSTV'];

/** `key` es la misma para las dos formas de una palabra: «cocinero» y «cocinera» cuentan como repetidas. `usual`: de las que conoce casi todo el mundo. */
interface Entry { key: string; text: string; usual: boolean; bits: string[] }
export interface List extends BastaCat {
  /** En los nombres no se perdona una letra: Mario no es María. */
  exact: boolean;
  /** Letras con las que casi nadie sabría una. */
  skip: string;
  /** Otra lista que también vale aquí. */
  also: string;
  /** Por letra y sin espacios: «pit bull» y «pitbull» son la misma. */
  words: Map<string, Map<string, Entry>>;
  /** Lo mismo, por cómo suena: «obeja» es una oveja. */
  heard: Map<string, Map<string, Entry>>;
}
export interface Read { key: string; text: string; known: boolean; wrong: boolean }

export const clean = (x: unknown) => (typeof x === 'string' ? x.replace(/\s+/g, ' ').trim().slice(0, WORD_MAX) : '');
const title = (s: string) => {
  const calm = s.length > 3 && s === s.toUpperCase() ? s.toLowerCase() : s;
  return calm.charAt(0).toUpperCase() + calm.slice(1);
};
const tight = (folded: string) => folded.replace(/ /g, '');
const letterOf = (k: string) => k.charAt(0).toUpperCase();

/** Cómo suena una palabra en casi toda América: sin haches, y con la be y la uve, la ce, la ese y la zeta, y la elle y la ye iguales. */
export const sound = (k: string) => k
  .replace(/ch/g, '#').replace(/h/g, '')
  .replace(/qu(?=[ei])/g, 'k').replace(/c(?=[ei])|z/g, 's').replace(/g(?=[ei])/g, 'j').replace(/gu(?=[ei])/g, 'g')
  .replace(/v/g, 'b').replace(/ll/g, 'y').replace(/[cq]/g, 'k').replace(/n(?=[bp])/g, 'm')
  .replace(/(.)\1+/g, '$1');

/** «cocinero/a», «presidente/a», «llorón/a». */
const feminine = (text: string) => {
  if (/[oe]$/.test(text)) return `${text.slice(0, -1)}a`;
  return `${text.replace(/[áéíóú](?=[ns]$)/, (v) => v.normalize('NFD')[0])}a`;
};

/** Una lista: cada línea trae primero lo más conocido y, tras «|», todo lo demás que también vale. */
function parse(block: string): List {
  const [head, ...rest] = block.split('\n');
  const [id, icon, name, ask, flags = ''] = head.split('|').map((x) => x.trim());
  const index = (): List['words'] => new Map(ALPHABET.map((l) => [l, new Map()]));
  const words = index(), heard = index();
  const both = flags.includes('ambas');
  const put = (text: string, key: string, usual: boolean) => {
    const full = fold(text), bare = full.replace(ARTICLE, '');
    if (/^ñ/i.test(text.normalize('NFC'))) return;
    for (const k of new Set(both ? [full, bare] : [bare])) {
      const at = letterOf(k), entry = { key: tight(key), text: title(text), usual, bits: k.split(' ') };
      if (!words.has(at)) continue;
      const was = words.get(at)!.get(tight(k));
      // Con la H se enseña «La Habana», aunque también esté «Habana».
      if (was && k !== full) was.text = entry.text;
      if (was) continue;
      words.get(at)!.set(tight(k), entry);
      if (!heard.get(at)!.has(sound(tight(k)))) heard.get(at)!.set(sound(tight(k)), entry);
    }
  };
  for (const line of rest) for (const [i, part] of line.split('|').entries()) for (const item of part.split(',').map((x) => x.trim()).filter(Boolean)) {
    const pair = item.endsWith('/a'), text = pair ? item.slice(0, -2) : item;
    put(text, fold(text), !i);
    if (pair) put(feminine(text), fold(text), !i);
  }
  return { id, icon: icon as BastaCat['icon'], name, ask, exact: flags.includes('exacto'), both, skip: /sin (\w+)/.exec(flags)?.[1] ?? '', also: /con (\w+)/.exec(flags)?.[1] ?? '', words, heard };
}
const file = (name: string) => readFileSync(path.join(import.meta.dirname, 'listas', name), 'utf8');
const load = (name: string) => file(name).split(/^# /m).filter((x) => x.trim()).map(parse);
const loose = (name: string) => file(name).split(/[,\n]/).map((x) => x.trim()).filter(Boolean);

/** Las cinco de siempre, y las que se turnan en la sexta casilla. */
export const FIXED: List[] = ['nombre', 'animal', 'lugar', 'comida', 'cosa'].flatMap((x) => load(`${x}.txt`));
export const SURPRISES: List[] = load('sorpresas.txt');
export const LISTS = new Map([...FIXED, ...SURPRISES].map((c) => [c.id, c]));
/** «con comida»: en la cocina también vale todo lo que se come. */
for (const c of SURPRISES) if (c.also) for (const kind of ['words', 'heard'] as const) for (const [letter, all] of LISTS.get(c.also)![kind]) for (const [k, e] of all) if (!c[kind].get(letter)!.has(k)) c[kind].get(letter)!.set(k, e);

/** Pueblos y ciudades de más de mil habitantes. Son tantos que solo valen bien escritos: perdonar una letra los confundiría. */
const TOWNS = new Map<string, string>();
for (const name of loose('pueblos.txt')) for (const k of [fold(name), fold(name).replace(ARTICLE, '')]) if (!TOWNS.has(tight(k))) TOWNS.set(tight(k), name);

/** Palabras de verdad que se parecen a una de las listas: «casona» no es una casaca mal escrita. */
const REAL = new Set(loose('otras.txt'));
for (const c of LISTS.values()) if (!c.exact) for (const all of c.words.values()) for (const e of all.values()) for (const b of e.bits) REAL.add(b);

/** Todo lo que hay en una lista, también con las letras que no salen en el dado. */
const all = (name: string) => loose(name).filter((x) => !x.startsWith('#')).flatMap((x) => x.split('|')).map((x) => x.trim()).filter(Boolean);
/** Los nombres de pila, sueltos: con dos conocidos se hace uno compuesto. */
const NAMES = new Map(all('nombre.txt').map((x) => [fold(x), x]));
const TIES = /^(?:de|del|la|las|los|y)$/;
function compound(bare: string): Entry | undefined {
  const bits = bare.split(' ');
  const own = bits.filter((x) => !TIES.test(x));
  if (own.length < 2 || own.length > 4 || TIES.test(bits.at(-1)!) || !own.every((x) => NAMES.has(x))) return undefined;
  return { key: tight(bare), text: bits.map((x) => (TIES.test(x) ? x : NAMES.get(x)!)).join(' '), usual: false, bits };
}

/** «jugo de pera», «sopa de pollo con fideos»: algo que se prepara, con cosas que se comen. */
const FOODS = new Set(all('comida.txt').map((x) => sound(tight(fold(x)))));
const DISHES = new Set(('aceite agua albondiga arepa arroz atol avena batido bebida bizcocho bocadillo bocadito bola bolita bollo brocheta budin burrito buñuelo caldo canelon caramelo carne cazuela ceviche chip chocolate choripan chupe coctel compota '
  + 'consome crema crepa croqueta dulce durofrio empanada empanadilla ensalada enchilada escabeche espagueti estofado fideo filete flan frappe fritura frijol frijoles galleta gelatina granizado guisado guiso habichuela harina helado hamburguesa huevo infusion '
  + 'jalea jarabe jugo lasaña leche licor licuado limonada macarron malteada masa mermelada merengada mojo mousse muffin natilla nectar nieve omelette paleta palito pan pancake panqueque papa pasta paste pastel pastelito pate pay picadillo pie pierogi pincho '
  + 'pizza pollo ponche postre pudin pupusa pure queque quiche ragu raspado ravioli refresco relleno risotto rollo rollito salsa salteado sandwich semilla smoothie sofrito sopa sorbete souffle tacos taco tallarin tamal tarta tartaleta te torta tortilla tostada trozo turron vino yogur zumo').split(' ').map(fold));
const JOINS = / (?:de la|de los|de|del|con|y|al|a la|en) /;
function dish(bare: string): boolean {
  const [head, ...rest] = bare.split(JOINS);
  return rest.length > 0 && [head, ...forms(head)].some((x) => DISHES.has(x)) && rest.every((x) => [tight(x), ...forms(tight(x))].some((f) => FOODS.has(sound(f))));
}

/** Uno en singular y otro en plural. */
const plural = (a: string, b: string) => `${a}s` === b || `${a}es` === b || (a.endsWith('z') && `${a.slice(0, -1)}ces` === b);
/** Las formas en singular o en plural de una palabra. */
const forms = (k: string) => [
  `${k}s`, `${k}es`, ...(k.endsWith('z') ? [`${k.slice(0, -1)}ces`] : []),
  ...(k.endsWith('s') ? [k.slice(0, -1)] : []), ...(k.endsWith('es') ? [k.slice(0, -2)] : []), ...(k.endsWith('ces') ? [`${k.slice(0, -3)}z`] : []),
];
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

/** Las palabras cortas se parecen demasiado entre sí para perdonarles una letra. */
const slack = (n: number) => (n >= 10 ? 2 : n >= 6 ? 1 : 0);
/** Lo lejos que está lo escrito de una conocida, o `Infinity`. En una frase se mira palabra por palabra: «jugo de pera» no es «jugo de mora». */
function gap(typed: string[], e: Entry): number {
  if (typed.length !== e.bits.length) {
    const a = typed.join(''), b = e.bits.join(''), n = slips(a, b, slack(a.length));
    return n > slack(a.length) ? Infinity : n;
  }
  let sum = 0;
  for (const [i, t] of typed.entries()) {
    if (t === e.bits[i]) continue;
    const n = REAL.has(t) ? Infinity : slips(t, e.bits[i], slack(t.length));
    if (n > slack(t.length)) return Infinity;
    sum += n;
  }
  return sum;
}
function find(cat: List, letter: string, typed: string): Entry | undefined {
  const list = cat.words.get(letter);
  const k = tight(typed);
  if (!list || !k) return undefined;
  const hit = list.get(k);
  if (hit || cat.exact) return hit;
  const town = cat.id === 'lugar' && TOWNS.get(k);
  if (town) return { key: tight(fold(town)), text: town, usual: false, bits: [k] };
  for (const f of forms(k)) if (list.has(f)) return list.get(f);
  const bits = typed.split(' ');
  if (bits.length === 1 && REAL.has(k)) return undefined;
  const alike = cat.heard.get(letter)!.get(sound(k));
  if (alike) return alike;
  let best: Entry | undefined;
  let least = Infinity;
  for (const e of list.values()) {
    const n = gap(bits, e);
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
  const hit = (s.bare && find(cat, letter, bare)) || (cat.both && s.full && find(cat, letter, full)) || (cat.exact && s.bare && compound(bare));
  if (hit) return { key: hit.key, text: hit.text, known: true, wrong: false };
  if (s.bare && (cat.id === 'comida' || cat.also === 'comida') && dish(bare)) return { key: tight(bare), text: title(raw), known: true, wrong: false };
  return { key: tight(bare), text: title(raw), known: false, wrong: !(s.bare || (cat.both && s.full)) };
}

/** La misma palabra escrita por dos personas: en plural, o cada una con su ortografía. */
type Said = Pick<Read, 'key' | 'known'>;
export const same = (cat: List, a: Said, b: Said) => a.key === b.key || (!cat.exact && (plural(a.key, b.key) || plural(b.key, a.key) || (!a.known && !b.known && sound(a.key) === sound(b.key))));
/** Todas las que se conocen con esa letra. */
export const known = (cat: List, letter: string) => [...new Map([...cat.words.get(letter)!.values()].map((e) => [e.key, e.text])).values()];
/** Las que conoce casi todo el mundo: las que el juego enseña y las que escriben los robots. */
export const usual = (cat: List, letter: string) => [...new Map([...cat.words.get(letter)!.values()].filter((e) => e.usual).map((e) => [e.key, e.text])).values()];
/** Valen si alguien las escribe, pero el juego no las enseña de ejemplo: se juega en familia. */
const SHY = new Set(['ano', 'condon', 'escroto', 'genitales', 'pene', 'pezon', 'preservativo', 'recto', 'testiculo', 'vagina']);
export const example = (cat: List, letter: string, turn: number) => {
  const all = usual(cat, letter).filter((w) => !SHY.has(fold(w)));
  return all[turn % all.length] ?? null;
};
