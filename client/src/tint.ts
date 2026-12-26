/** Color de cada persona sin foto: el fondo, la letra encima y el tono para su nombre sobre blanco. */
const INK = '#1b1540';
const TINTS: [fondo: string, letra: string, nombre: string][] = [
  ['#ffc42e', INK, '#8a5f00'], ['#2f6fde', '#fff', '#2458b8'], ['#ff6675', INK, '#c2182f'], ['#0b7a4a', '#fff', '#0b7a4a'], ['#c9b3ff', INK, '#6a35d9'],
  ['#b3470a', '#fff', '#a63f06'], ['#8fe3e0', INK, '#0b6f6d'], ['#c22f74', '#fff', '#b02a6c'], ['#c6e04a', INK, '#586b00'], ['#2b2a8c', '#fff', '#2b2a8c'],
  ['#ff9f5a', INK, '#a84a00'], ['#0f7a8c', '#fff', '#0f7080'], ['#ffa8d0', INK, '#a82c68'], ['#7a4fd1', '#fff', '#6f45c4'], ['#2cc67c', INK, '#0b7a4a'],
  ['#c41f38', '#fff', '#b81a32'], ['#7fb2ff', INK, '#2458b8'], ['#5d6b00', '#fff', '#566300'], ['#e8cfa0', INK, '#7a5a1c'], ['#7a3b2e', '#fff', '#7a3b2e'],
];
/** Siempre el mismo para la misma persona, en cualquier aparato. Mezcla bien los id parecidos, para que se repitan lo menos posible. */
export function tint(id: string) {
  let h = 2166136261;
  for (let i = 0; i < id.length; i++) h = Math.imul(h ^ id.charCodeAt(i), 16777619);
  h ^= h >>> 15; h = Math.imul(h, 2246822507); h ^= h >>> 13;
  return TINTS[(h >>> 0) % TINTS.length];
}
export const TINT_COUNT = TINTS.length;
