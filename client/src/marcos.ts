/** Un marco por insignia. La foto es el círculo de radio 50 con centro en 60,60; el adorno puede salirse. */
const INK = '#1b1540';
const at = (deg: number, r: number) => { const a = ((deg - 90) * Math.PI) / 180; return [60 + r * Math.cos(a), 60 + r * Math.sin(a)].map((n) => n.toFixed(1)); };
const ring = (r: number, w: number, color: string, more = '') => `<circle cx="60" cy="60" r="${r}" fill="none" stroke="${color}" stroke-width="${w}" ${more}/>`;
/** Reparte `n` pedazos iguales por el aro, y pinta uno de cada `every` empezando en `from`. */
const dashes = (r: number, w: number, color: string, n: number, every: number, from: number) => {
  const piece = (2 * Math.PI * r) / n;
  return ring(r, w, color, `stroke-dasharray="${piece.toFixed(2)} ${(piece * (every - 1)).toFixed(2)}" transform="rotate(${((360 / n) * from - 90).toFixed(1)} 60 60)"`);
};
const star = (deg: number, r: number, size: number, color: string, tips = 5, inner = 0.45) => {
  const [x, y] = at(deg, r).map(Number);
  const pts = Array.from({ length: tips * 2 }, (_, i) => { const a = (Math.PI * i) / tips - Math.PI / 2 + (deg * Math.PI) / 180, s = i % 2 ? size * inner : size; return `${(x + s * Math.cos(a)).toFixed(1)},${(y + s * Math.sin(a)).toFixed(1)}`; });
  return `<polygon points="${pts.join(' ')}" fill="${color}" stroke="${INK}" stroke-width="1.6" stroke-linejoin="round"/>`;
};
const leaf = (deg: number, side: 1 | -1) => {
  const [x, y] = at(deg, 54);
  return `<ellipse cx="${x}" cy="${y}" rx="4.6" ry="9.6" fill="#ffc42e" stroke="${INK}" stroke-width="1.8" transform="rotate(${deg + side * 32} ${x} ${y})"/>`;
};
const spikes = Array.from({ length: 40 }, (_, i) => at(i * 9, i % 2 ? 51 : 60).join(',')).join(' ');

export const FRAMES: Record<string, string> = {
  estreno: ring(51, 10, INK) + dashes(51, 7, '#ff6675', 24, 4, 0) + dashes(51, 7, '#ffc42e', 24, 4, 1) + dashes(51, 7, '#2cc67c', 24, 4, 2) + dashes(51, 7, '#7fb2ff', 24, 4, 3),
  corona: ring(51, 11, INK) + ring(51, 7.4, '#ffc42e') + ring(53, 1.8, '#fff0bd')
    + `<path d="M37 15 33 -9 47 2 60 -13 73 2 87 -9 83 15Q60 8 37 15Z" fill="#ffc42e" stroke="${INK}" stroke-width="2.6" stroke-linejoin="round"/><circle cx="60" cy="3" r="3.6" fill="#ff6675" stroke="${INK}" stroke-width="1.5"/><circle cx="46" cy="6.5" r="2.4" fill="#2cc67c"/><circle cx="74" cy="6.5" r="2.4" fill="#2cc67c"/>`,
  fijo: ring(51, 11, INK) + dashes(51, 7.4, '#ff9f5a', 28, 2, 0) + dashes(51, 7.4, '#f08237', 28, 2, 1)
    + `<path d="M74-7h8v15l-8-7Z" fill="#f08237" stroke="${INK}" stroke-width="2.2" stroke-linejoin="round"/><path d="M27 17 60-9 93 17 86 22Q60 5 34 22Z" fill="#d6293e" stroke="${INK}" stroke-width="2.6" stroke-linejoin="round"/>`,
  leyenda: ring(51, 11, INK) + ring(51, 7, '#7a45e0')
    + [152, 134, 116, 98, 80, 62, 44].map((d) => leaf(d, 1) + leaf(360 - d, -1)).join('') + star(0, 55, 12.5, '#ffc42e') + star(180, 55, 7, '#ff6675'),
  perfecto: ring(51, 13, INK) + ring(55, 3.4, '#ff4b5f') + ring(51, 4.4, '#fff') + ring(47, 3.4, '#ff4b5f')
    + [0, 90, 180, 270].map((d) => `<rect x="56.8" y="-3" width="6.4" height="17" rx="2.4" fill="#ff4b5f" stroke="${INK}" stroke-width="2" transform="rotate(${d} 60 60)"/>`).join(''),
  sabio: ring(51, 11, INK) + ring(51, 7.4, '#2cc67c') + ring(53, 1.8, '#b5f3d3')
    + [[-30, '#2f6bff'], [30, '#2f6bff'], [-13, '#ff6675'], [13, '#ff6675'], [0, '#ffc42e']].map(([d, c]) => `<path d="M60 14C50 4 52-12 60-18 68-12 70 4 60 14Z" fill="${c}" stroke="${INK}" stroke-width="2.4" transform="rotate(${d} 60 60)"/>`).join(''),
  mano: ring(51, 11, INK) + dashes(51, 7.4, '#ffc42e', 26, 2, 0)
    + `<path d="M31 21Q60-4 89 21 83 29 74 25 65 21 60 26 55 21 46 25 37 29 31 21Z" fill="${INK}" stroke="#fff" stroke-width="1.8" stroke-linejoin="round"/><ellipse cx="46" cy="17.5" rx="5.6" ry="3.6" fill="#fff"/><ellipse cx="74" cy="17.5" rx="5.6" ry="3.6" fill="#fff"/>`,
  adivino: ring(51, 11, INK) + ring(51, 7.4, '#8f5cf0') + dashes(51, 7.4, '#5a8dff', 6, 2, 0) + star(0, 53, 14, '#fff3c4', 4, 0.36) + star(120, 53, 9.5, '#fff3c4', 4, 0.36) + star(240, 53, 9.5, '#fff3c4', 4, 0.36) + star(60, 52, 5, '#fff', 4, 0.4) + star(300, 52, 5, '#fff', 4, 0.4) + star(180, 52, 5, '#fff', 4, 0.4),
  rayo: `<path d="M${spikes}ZM60 14a46 46 0 1 0 .01 0Z" fill="#ffd23d" fill-rule="evenodd" stroke="${INK}" stroke-width="2.4" stroke-linejoin="round"/>`
    + `<path d="M66-15 46 7H57L52 23 75 0H63L70-15Z" fill="#fff" stroke="${INK}" stroke-width="2.4" stroke-linejoin="round"/>`,
  gato: `<path d="M13 40 12-4 45 13Z" fill="${INK}"/><path d="M107 40 108-4 75 13Z" fill="${INK}"/><path d="M18 27 18 8 33 16Z" fill="#ff9db0"/><path d="M102 27 102 8 87 16Z" fill="#ff9db0"/>`
    + ring(51, 11, INK) + ring(51, 3, '#ff9db0', 'stroke-dasharray="6 7"'),
  pandilla: ring(51, 5, INK) + Array.from({ length: 14 }, (_, i) => { const [x, y] = at((i * 360) / 14, 52); return `<circle cx="${x}" cy="${y}" r="7.6" fill="${['#ff6675', '#ffc42e', '#2cc67c', '#7fb2ff', '#c9b3ff', '#ff9f5a', '#fff'][i % 7]}" stroke="${INK}" stroke-width="2.2"/>`; }).join(''),
};
export const frameSvg = (id: string) => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="-15 -25 150 160" width="900" height="960">${FRAMES[id]}</svg>`;
