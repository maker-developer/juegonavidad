/** Busca como busca la gente: sin acentos, por cualquier palabra y perdonando una letra mal puesta. */
export const fold = (s: string) => s.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/^@/, '').replace(/\s+/g, ' ').trim();

/** Letras que hay que cambiar para ir de una palabra a otra. Dos letras cruzadas cuentan como un solo cambio. */
export function distance(a: string, b: string): number {
  const d = Array.from({ length: a.length + 1 }, (_, i) => [i, ...Array<number>(b.length).fill(0)]);
  for (let j = 1; j <= b.length; j++) d[0][j] = j;
  for (let i = 1; i <= a.length; i++) {
    for (let j = 1; j <= b.length; j++) {
      const same = a[i - 1] === b[j - 1] ? 0 : 1;
      d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + same);
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) d[i][j] = Math.min(d[i][j], d[i - 2][j - 2] + 1);
    }
  }
  return d[a.length][b.length];
}

/** Qué tan bien encaja: 0 es exacto y −1 es que no encaja. */
export function match(query: string, who: { name: string; alias: string }): number {
  const q = fold(query);
  if (!q) return -1;
  const name = fold(who.name);
  const alias = fold(who.alias);
  if (alias === q || name === q) return 0;
  if (alias.startsWith(q)) return 1;
  if (name.startsWith(q)) return 2;
  const words = name.split(' ');
  // «lola mama» encuentra a «Mamá Lola».
  if (q.split(' ').every((part) => words.some((w) => w.startsWith(part)))) return 3;
  if (q.length >= 3 && (name.includes(q) || alias.includes(q))) return 4;
  if (q.length >= 4) {
    const slack = q.length >= 7 ? 2 : 1;
    // Se compara con el comienzo, para que sirva a medio escribir.
    const near = (w: string) => [w.length, q.length - 1, q.length, q.length + 1].some((n) => n > 2 && n <= w.length && distance(q, w.slice(0, n)) <= slack);
    if ([name, alias, ...words].some(near)) return 5;
  }
  return -1;
}
