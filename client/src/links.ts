/** Separa el enlace de la puntuación que venía detrás. Un paréntesis se queda si el propio enlace lo abrió. */
export function cutLink(x: string): [url: string, rest: string] {
  let n = x.length;
  for (; n > 0; n--) {
    const c = x[n - 1];
    if (c === ')' ? x.slice(0, n).split(')').length <= x.slice(0, n).split('(').length : !'.,;:!?¡¿»”’\'…*'.includes(c)) break;
  }
  return [x.slice(0, n), x.slice(n)];
}
