/** Un marco por insignia, con acabado de joya. La foto es el círculo de radio 50 con centro en 60,60; el adorno puede salirse.
 *  La luz viene de arriba a la izquierda y no se pinta a ojo: cada aro son varios círculos finos, cada uno mira a un lado
 *  distinto, y su degradado es lo que ese lado refleja de un estudio de fotos. */
type P = readonly [number, number];
const DEEP = '#0e0a26';
const clamp = (n: number) => Math.min(1, Math.max(0, n));
const smooth = (a: number, b: number, n: number) => { const t = clamp((n - a) / (b - a)); return t * t * (3 - 2 * t); };
const f = (n: number) => +n.toFixed(2);
const polar = (deg: number, r: number, x = 60, y = 60): P => { const a = ((deg - 90) * Math.PI) / 180; return [x + r * Math.cos(a), y + r * Math.sin(a)]; };

/** Cada metal, de su sombra a su brillo. */
const METAL = {
  oro: ['#6a3200', '#b56507', '#ee9d18', '#ffcf52', '#fff0b4', '#ffffff'],
  acero: ['#36355c', '#706f9b', '#b0b1d3', '#dfe1f5', '#ffffff', '#ffffff'],
  cobre: ['#4e1c08', '#9c4418', '#dc7636', '#ffab70', '#ffe3ca', '#ffffff'],
  noche: ['#06040f', '#140e2b', '#271f4d', '#453a80', '#8f84d2', '#e6e1ff'],
} as const;
type Metal = keyof typeof METAL;
const tone = (m: Metal, k: number) => {
  const x = clamp(k) * 5, i = Math.min(4, Math.floor(x)), c = (j: number) => [1, 3, 5].map((n) => parseInt(METAL[m][j].slice(n, n + 2), 16));
  const [a, b] = [c(i), c(i + 1)];
  return `#${a.map((v, n) => Math.round(v + (b[n] - v) * (x - i)).toString(16).padStart(2, '0')).join('')}`;
};
/** El estudio, según a dónde mira el reflejo: `a` hacia la luz, `z` hacia quien mira. */
const studio = (a: number, z: number) => clamp((0.45 + 0.27 * a) * (1 - 0.6 * smooth(0.42, 0, Math.abs(z - 0.05))) + 0.78 * smooth(0.66, 0.93, a * 0.72 + z * 0.69) + 0.3 * smooth(0.74, 0.97, z * 0.5 - a * 0.86));

const RINGS = 5, STOPS = 9;
const AXIS = 'gradientUnits="userSpaceOnUse" x1="33" y1="13" x2="87" y2="107"';
/** Lo que se ve al recorrer un círculo del aro, de cara a la luz (1) a espaldas (−1). `side`: 1 el canto de fuera, −1 el de dentro. */
const sweep = (id: string, side: number, paint: (s: number, up: number) => string) => `<linearGradient id="${id}" ${AXIS}>${Array.from({ length: STOPS }, (_, i) => { const s = 1 - (2 * i) / (STOPS - 1); return `<stop offset="${f(i / (STOPS - 1))}" ${paint(side * s, Math.sqrt(1 - side * side))}/>`; }).join('')}</linearGradient>`;
const bands = (n: number, one: (side: number, i: number) => string) => Array.from({ length: n }, (_, i) => one(1 - (2 * i + 1) / n, i)).join('');
const ball = (id: string, light: string, body: string, dark: string) => `<radialGradient id="${id}" cx=".5" cy=".5" r=".52" fx=".34" fy=".27"><stop offset="0" stop-color="#fff"/><stop offset=".16" stop-color="${light}"/><stop offset=".55" stop-color="${body}"/><stop offset=".9" stop-color="${dark}"/><stop offset="1" stop-color="${body}"/></radialGradient>`;
/** La piedra se oscurece donde entra la luz y brilla donde sale. */
const stone = (id: string, dark: string, body: string, glow: string) => `<radialGradient id="${id}" cx=".62" cy=".7" r=".72"><stop offset="0" stop-color="${glow}"/><stop offset=".45" stop-color="${body}"/><stop offset="1" stop-color="${dark}"/></radialGradient>`;
const fall = (id: string, ...stops: [number, string][]) => `<linearGradient id="${id}" x1="0" y1="0" x2="0" y2="1">${stops.map(([o, c]) => `<stop offset="${o}" stop-color="${c}"/>`).join('')}</linearGradient>`;
const across = (id: string, ...stops: [number, string][]) => fall(id, ...stops).replace('x2="0" y2="1"', 'x2="1" y2="0"');

const BEADS: [string, string, string, string][] = [['m-coral', '#ffc2c8', '#ff5f70', '#a3172c'], ['m-mango', '#fff0b0', '#ffc02b', '#a85e02'], ['m-verde', '#b9f7d6', '#2cc67c', '#0b6b40'], ['m-cielo', '#d3e5ff', '#5b97ff', '#1b3fa6'], ['m-lila', '#ece2ff', '#a583ff', '#5426b8'], ['m-naranja', '#ffdcbd', '#ff8d3f', '#a3410a'], ['m-perla', '#ffffff', '#efeaff', '#9d93cf']];
/** Los degradados de todos los marcos. Van una sola vez en la página, y dentro del dibujo cuando sale solo. */
export const TINTS = (Object.keys(METAL) as Metal[]).map((m) => bands(RINGS, (side, i) => sweep(`m-${m}${i}`, side, (s, up) => `stop-color="${tone(m, studio(2 * up * s, 2 * up * up - 1))}"`))).join('')
  // El cristal sobre el color: una capa que lo hunde y otra que lo abrillanta.
  + bands(3, (side, i) => sweep(`m-hunde${i}`, side, (s, up) => `stop-color="${DEEP}" stop-opacity="${f(0.6 * clamp(0.42 - 0.62 * s - 0.36 * up))}"`))
  + [1, -1].map((way) => sweep(`m-vidrio${way}`, way, (s) => `stop-color="#fff" stop-opacity="${f(0.92 * smooth(0.42, 0.92, s) + 0.26 * smooth(0.3, 1, -s))}"`)).join('')
  + `<radialGradient id="m-hondo" gradientUnits="userSpaceOnUse" cx="60" cy="63" r="49.5"><stop offset=".84" stop-color="${DEEP}" stop-opacity="0"/><stop offset=".94" stop-color="${DEEP}" stop-opacity=".3"/><stop offset="1" stop-color="${DEEP}" stop-opacity=".62"/></radialGradient>`
  + `<linearGradient id="m-astral" ${AXIS}><stop offset="0" stop-color="#b48bff"/><stop offset=".3" stop-color="#6d3fe0"/><stop offset=".62" stop-color="#2f5bf0"/><stop offset="1" stop-color="#7ab6ff"/></linearGradient>`
  + BEADS.map((b) => ball(...b)).join('') + ball('m-bola', '#fff0b4', '#f2a41f', '#8a4703')
  + stone('m-rubi', '#7d0a22', '#e6284a', '#ffa3ae') + stone('m-esmeralda', '#04502f', '#17a868', '#a6ffd6') + stone('m-zafiro', '#122a80', '#2f62f0', '#b3d2ff')
  + fall('m-lamina', [0, '#fff3bf'], [0.3, '#ffd257'], [0.68, '#f0a01c'], [1, '#b86808']) + across('m-banda', [0, '#a85a05'], [0.2, '#ffd75f'], [0.36, '#fff6cf'], [0.55, '#f5ab25'], [0.84, '#c0700a'], [1, '#8a4703'])
  + across('m-tubo', [0, '#8786b3'], [0.28, '#ffffff'], [0.5, '#c9cbe6'], [1, '#54537f']) + fall('m-tumbado', [0, '#a9a9cf'], [0.28, '#ffffff'], [0.5, '#c9cbe6'], [1, '#54537f'])
  + fall('m-tejaluz', [0, '#ff8791'], [1, '#d32c44']) + fall('m-tejasombra', [0, '#d93549'], [1, '#8f1329']) + across('m-ladrillo', [0, '#ffb27c'], [0.5, '#e87b35'], [1, '#9c4212'])
  + fall('m-seda', [0, '#6a5cc4'], [0.42, '#30266a'], [1, '#0f0a25']) + fall('m-oreja', [0, '#5b4fa0'], [0.4, '#2a2154'], [1, '#0f0a22']) + fall('m-rosa', [0, '#ffd9e1'], [0.45, '#ff97ae'], [1, '#c2456a'])
  + fall('m-hielo', [0, '#ffffff'], [0.55, '#e4f4ff'], [1, '#8ec8ff']) + fall('m-marfil', [0, '#ffffff'], [0.5, '#fff3d8'], [1, '#d3b27a']) + fall('m-pluma-blanca', [0, '#ffffff'], [0.55, '#eceaff'], [1, '#9c97d8'])
  + across('m-hoja', [0, '#e9d9b4'], [0.16, '#fffaf0'], [0.8, '#fff6e2'], [1, '#c9ad78']) + ball('m-ojo', '#ffffff', '#f1efff', '#a7a2d6') + ball('m-roja', '#ff9aa6', '#ee3f57', '#8a1026') + ball('m-clara', '#ffffff', '#fff0cd', '#c49a5a')
  + ([['azul', '#7fb0ff', '#2f6bff', '#173a9e'], ['roja', '#ff98a2', '#f5415a', '#96142c'], ['dorada', '#fff0ac', '#ffc22c', '#bf6d05']] as const).map(([n, a, b, c]) => fall(`m-pluma-${n}`, [0, a], [0.42, b], [1, c])).join('');

const ring = (r: number, w: number, color: string, more = '') => `<circle cx="60" cy="60" r="${f(r)}" fill="none" stroke="${color}" stroke-width="${f(w)}"${more}/>`;
const path = (d: string, fill: string, more = '') => `<path d="${d}" fill="${fill}"${more}/>`;
const poly = (ps: readonly P[]) => `M${ps.map(([x, y]) => `${f(x)} ${f(y)}`).join('L')}Z`;
/** Un aro torneado de metal, con su canto. */
const band = (m: Metal, r: number, w: number) => ring(r, w + 1.3, METAL[m][0]) + bands(RINGS, (side, i) => ring(r + (side * w) / 2, w / RINGS + 0.35, `url(#m-${m}${i})`));
/** Lo que el marco oscurece de la foto: así queda metida dentro, y no debajo. */
const sunk = `<circle cx="60" cy="60" r="49" fill="url(#m-hondo)"/>`;
/** Cristal pulido encima de un color. */
const glass = (r: number, w: number) => bands(3, (side, i) => ring(r + (side * w) / 2, w / 3 + 0.25, `url(#m-hunde${i})`)) + [1, -1].map((way) => ring(r + way * w * 0.2, w * 0.14, `url(#m-vidrio${way})`)).join('');
/** Esmalte entre dos filos de metal. */
const enamel = (color: string, m: Metal = 'oro') => sunk + color + glass(51.2, 7.2) + band(m, 55.6, 2.5) + band(m, 46.8, 2.3);
const slices = (r: number, w: number, color: string, n: number, every: number, from: number) => { const one = (2 * Math.PI * r) / n; return ring(r, w, color, ` stroke-dasharray="${f(one)} ${f(one * (every - 1))}" transform="rotate(${f((360 / n) * from - 90)} 60 60)"`); };
const wires = (r: number, w: number, color: string, n: number, thick: number) => ring(r, w, color, ` stroke-dasharray="${thick} ${f((2 * Math.PI * r) / n - thick)}" transform="rotate(${f(-90 - (thick / r) * 28.65)} 60 60)"`);

/** Caras planas, cada una con la luz que le toca. Las del mismo tono van juntas en un trazo. */
class Cut {
  private by = new Map<string, string>();
  constructor(private m: Metal, private lift = 0.2, private gain = 0.86) {}
  /** `a` y `b` en el borde; `top`, la cima, a la altura `h`. `shape`: lo que se pinta, si no es ese triángulo. */
  face(a: P, b: P, top: P, h: number, shape: readonly P[] = [a, b, top]) {
    const [ux, uy] = [b[0] - a[0], b[1] - a[1]], [vx, vy] = [top[0] - a[0], top[1] - a[1]];
    let [x, y, z] = [uy * h, -ux * h, ux * vy - uy * vx];
    if (z < 0) [x, y, z] = [-x, -y, -z];
    const lit = (x * -0.43 + y * -0.7 + z * 0.57) / Math.hypot(x, y, z);
    const c = tone(this.m, Math.round((this.lift + this.gain * Math.max(0, lit)) * 14) / 14);
    this.by.set(c, (this.by.get(c) ?? '') + poly(shape));
    return this;
  }
  get art() { return [...this.by].map(([c, d]) => path(d, c, ` stroke="${c}" stroke-width=".25"`)).join(''); }
}
/** Una estrella tallada. */
const star = (deg: number, dist: number, size: number, tips = 5, inner = 0.44, m: Metal = 'oro') => {
  const at = polar(deg, dist), cut = new Cut(m), edge = Array.from({ length: tips * 2 }, (_, i) => polar(deg + (180 / tips) * i, i % 2 ? size * inner : size, ...at));
  edge.forEach((p, i) => cut.face(p, edge[(i + 1) % edge.length], at, size * 0.42));
  const [d, dark] = [poly(edge), METAL[m][0]];
  return path(d, DEEP, ` opacity=".4" transform="translate(0 1.5)"`) + path(d, dark, ` stroke="${dark}" stroke-width="1.7" stroke-linejoin="round"`) + cut.art;
};
/** Una piedra en su engaste. */
const gem = (x: number, y: number, r: number, id: string) => `<circle cx="${x}" cy="${f(y + 0.8)}" r="${f(r * 1.36)}" fill="${DEEP}" opacity=".4"/><circle cx="${x}" cy="${y}" r="${f(r * 1.34)}" fill="url(#m-bola)" stroke="#6a3200" stroke-width=".7"/><circle cx="${x}" cy="${y}" r="${f(r)}" fill="url(#m-${id})" stroke="#0e0a2699" stroke-width=".6"/>`
  + path(poly(Array.from({ length: 8 }, (_, i) => polar(22.5 + i * 45, r * 0.56, x, y))), '#fff', ' opacity=".26"') + path(poly([polar(-68, r * 0.92, x, y), polar(-22, r * 0.92, x, y), polar(-22, r * 0.56, x, y), polar(-68, r * 0.56, x, y)]), '#fff', ' opacity=".8"');
const flip = ' transform="matrix(-1 0 0 1 120 0)"';

/** Dos ramas de laurel: cada hoja, doblada por su nervio. */
const laurel = () => {
  const cut = new Cut('oro', 0.24, 0.86);
  let all = '';
  for (const way of [1, -1]) for (let i = 0; i < 7; i++) for (const [turn, dist, long] of [[30, 54.4, 13.4], [-26, 50.6, 10.6]]) {
    const deg = way * (150 - i * 17.2), root = polar(deg, dist), k = long * (1 - i * 0.035), dir = deg - way * (90 - turn);
    const tip = polar(dir, k, ...root), belly = (s: number, at: number, wide: number) => polar(dir + s * 90, k * wide, ...polar(dir, k * at, ...root));
    const edge = (s: number) => [[0.14, 0.12], [0.3, 0.2], [0.48, 0.22], [0.68, 0.17], [0.86, 0.085]].map(([at, wide]) => belly(s, at, wide));
    for (const s of [1, -1]) { const e = edge(s); cut.face(e[1], e[3], polar(dir, k * 0.5, ...root), k * 0.15, [root, ...e, tip]); }
    all += poly([root, ...edge(1), tip, ...edge(-1).reverse()]);
  }
  return path(all, DEEP, ' opacity=".42" transform="translate(0 1.5)"') + path(all, '#6a3200', ' stroke="#6a3200" stroke-width="1.5" stroke-linejoin="round"') + cut.art;
};
/** Un sol de puntas talladas. */
const sun = () => {
  const cut = new Cut('oro', 0.2, 0.9), n = 20, edge = Array.from({ length: n * 2 }, (_, i) => polar(i * (180 / n), i % 2 ? 51.5 : 61.5));
  edge.forEach((p, i) => { const tip = i % 2 ? edge[(i + 1) % edge.length] : p, foot = i % 2 ? p : edge[i + 1], deg = Math.floor((i + 1) / 2) * (360 / n); cut.face(tip, foot, polar(deg, 45), 5.5); });
  const d = `${poly(edge)}M60 13.5a46.5 46.5 0 1 0 .01 0Z`;
  return path(d, DEEP, ' fill-rule="evenodd" opacity=".4" transform="translate(0 1.6)"') + path(d, '#c87a0c', ' fill-rule="evenodd" stroke="#6a3200" stroke-width="1.8" stroke-linejoin="round"') + cut.art;
};
const feather = (deg: number, kind: string) => `<g transform="rotate(${deg} 60 62)">${path('M60 16C50.6 6 51.4-11 60-19 68.6-11 69.4 6 60 16Z', `url(#m-pluma-${kind})`, ` stroke="${DEEP}" stroke-opacity=".55" stroke-width="1.1"`)}${path('M60 16C69.4 6 68.6-11 60-19Z', DEEP, ' opacity=".17"')}${path('M60 7 53.7 1.4M60 1 53.5-5M60-5 54.4-10.4M60 7 66.3 1.4M60 1 66.5-5M60-5 65.6-10.4', 'none', ` stroke="${DEEP}" stroke-opacity=".22" stroke-width=".9" stroke-linecap="round"`)}${path('M59.2 15 60-16 60.8 15Z', '#fff', ' opacity=".8"')}</g>`;

/** Los palos de la baraja, centrados en el cero y de unos 11 de alto. */
const SUITS: [string, string][] = [['M0 5.6C-4.6 2.2-6 .2-6-2.2A3.1 3.1 0 0 1 0-3.6 3.1 3.1 0 0 1 6-2.2C6 .2 4.6 2.2 0 5.6Z', '#e6284a'], ['M0-5.8C2.2-2.4 5.8-.8 5.8 1.8A2.8 2.8 0 0 1 1.2 3.6L2.3 5.8H-2.3L-1.2 3.6A2.8 2.8 0 0 1-5.8 1.8C-5.8-.8-2.2-2.4 0-5.8Z', '#241a4a'], ['M0-6.2 4.7 0 0 6.2-4.7 0Z', '#e6284a'], ['M0-5.8A2.8 2.8 0 0 1 2.3-1.4 2.8 2.8 0 1 1 1.2 3.2L2.3 5.8H-2.3L-1.2 3.2A2.8 2.8 0 1 1-2.3-1.4 2.8 2.8 0 0 1 0-5.8Z', '#241a4a']];
/** Los puntos de media ficha de dominó, en una rejilla de tres por tres. */
const PIPS = [[], [4], [0, 8], [0, 4, 8], [0, 2, 6, 8], [0, 2, 4, 6, 8], [0, 1, 2, 6, 7, 8]];
/** Una ficha de dominó acostada sobre el aro, con lo que lleva en cada mitad. */
const domino = (deg: number, a: number, b: number, k: number, fill: string, edge: string, pip: string) => {
  const [w, h] = [25.4 * k, 11.8 * k], y = 60 - 51.4 - h / 2;
  const dots = [[a, -1], [b, 1]].map(([n, side]) => PIPS[n].map((i) => { const [x, z] = [60 + side * w * 0.25 + ((i / 3 | 0) - 1) * 3.5 * k, 60 - 51.4 + (i % 3 - 1) * 3.2 * k], r = 1.3 * k; return `M${f(x - r)} ${f(z)}a${f(r)} ${f(r)} 0 1 0 ${f(2 * r)} 0a${f(r)} ${f(r)} 0 1 0 ${f(-2 * r)} 0Z`; }).join('')).join('');
  return `<g transform="rotate(${f(deg)} 60 60)"><rect x="${f(60 - w / 2)}" y="${f(y)}" width="${f(w)}" height="${f(h)}" rx="${f(2.6 * k)}" fill="url(#${fill})" stroke="${edge}" stroke-width="1.1"/>${path(`M${f(60 - w / 2 + 2.6)} ${f(y + 1.4)}H${f(60 + w / 2 - 2.6)}`, 'none', ' stroke="#fff" stroke-opacity=".9" stroke-width="1" stroke-linecap="round"')}${path(`M60 ${f(y + 1.6)}V${f(y + h - 1.6)}`, 'none', ` stroke="${edge}" stroke-opacity=".5" stroke-width="1"`)}${path(dots, pip)}</g>`;
};
/** Una pluma del ala: sale de su sitio en el aro, hacia donde apunta. */
const quill = (at: P, deg: number, long: number, wide: number) => `<g transform="translate(${f(at[0])} ${f(at[1])}) rotate(${f(deg)})">${path(`M0 2C${-wide} -1 ${f(-wide * 1.15)} ${f(-long * 0.72)} ${f(-wide * 0.1)} ${-long}C${f(wide * 0.9)} ${f(-long * 0.78)} ${wide} -2 0 2Z`, 'url(#m-pluma-blanca)', ' stroke="#5d57a8" stroke-width="1"')}${path(`M0 0Q${f(-wide * 0.25)} ${f(-long * 0.5)} ${f(-wide * 0.1)} ${f(-long * 0.86)}`, 'none', ' stroke="#7f79c4" stroke-opacity=".55" stroke-width=".9" stroke-linecap="round"')}</g>`;
/** Una ficha de las damas vista de frente. */
const checker = (x: number, y: number, r: number, id: string, edge: string) => `<ellipse cx="${f(x)}" cy="${f(y + r * 0.34)}" rx="${f(r * 1.05)}" ry="${f(r * 1.02)}" fill="${DEEP}" opacity=".42"/><circle cx="${f(x)}" cy="${f(y + r * 0.2)}" r="${r}" fill="${edge}"/><circle cx="${f(x)}" cy="${f(y)}" r="${r}" fill="url(#${id})" stroke="${edge}" stroke-width=".9"/><circle cx="${f(x)}" cy="${f(y)}" r="${f(r * 0.7)}" fill="none" stroke="${edge}" stroke-opacity=".62" stroke-width="${f(r * 0.1)}"/><circle cx="${f(x)}" cy="${f(y + r * 0.07)}" r="${f(r * 0.7)}" fill="none" stroke="#fff" stroke-opacity=".5" stroke-width="${f(r * 0.06)}"/>`;
/** Una cadena de oro: un eslabón de frente y otro de canto. Se dibuja sin girarla, para que la luz le dé como a los aros. */
const chain = (n: number, r: number) => {
  const step = 360 / n, at = (deg: number, d: number) => polar(deg, d).map(f).join(' ');
  const link = (i: number) => { const a = i * step - step * 0.62, b = i * step + step * 0.62, [o, u] = [r + 4, r - 4]; return `M${at(a + 2.6, o)}A${o} ${o} 0 0 1 ${at(b - 2.6, o)}Q${at(b + 1, o)} ${at(b + 1, r)}Q${at(b + 1, u)} ${at(b - 2.6, u)}A${u} ${u} 0 0 0 ${at(a + 2.6, u)}Q${at(a - 1, u)} ${at(a - 1, r)}Q${at(a - 1, o)} ${at(a + 2.6, o)}Z`; };
  const bar = (i: number) => `M${at((i - 0.62) * step, r)}A${r} ${r} 0 0 1 ${at((i + 0.62) * step, r)}`;
  const even = Array.from({ length: n / 2 }, (_, i) => link(i * 2)).join(''), odd = Array.from({ length: n / 2 }, (_, i) => bar(i * 2 + 1)).join('');
  const line = (d: string, color: string, w: number, more = '') => path(d, 'none', ` stroke="${color}" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round"${more}`);
  return line(even + odd, DEEP, 4.6, ' opacity=".36" transform="translate(0 1.6)"') + line(even, '#6a3200', 4.6) + line(even, 'url(#m-oro2)', 3) + line(even, 'url(#m-oro1)', 1.1) + line(odd, '#6a3200', 6) + line(odd, 'url(#m-oro3)', 4.4) + line(odd, 'url(#m-oro1)', 1.6);
};

export const FRAMES: Record<string, string> = {
  estreno: enamel(['#ff5f70', '#ffc02b', '#2cc67c', '#5b97ff'].map((c, i) => slices(51.2, 7.4, c, 24, 4, i)).join('') + wires(51.2, 7.4, '#ffe08a', 24, 0.9)),
  corona: sunk + band('oro', 51.2, 10.4)
    + path('M39 9 47-7.5 54 3H66L73-7.5 81 9Z', '#99520a', ' stroke="#6a3200" stroke-width="1"')
    + path('M35.4 15.5 31.4-8.6C36-3.6 41 .4 46.4 1.6 51.4-1.8 56.4-7.6 60-14.4 63.6-7.6 68.6-1.8 73.6 1.6 79 .4 84-3.6 88.6-8.6L84.6 15.5Q60 7.6 35.4 15.5Z', 'url(#m-lamina)', ' stroke="#6a3200" stroke-width="1.2" stroke-linejoin="round"')
    + path('M31.4-8.6C36-3.6 41 .4 46.4 1.6L43.6 12 37 13.4ZM60-14.4C63.6-7.6 68.6-1.8 73.6 1.6L70 10.6 60 10ZM88.6-8.6 84.6 14.6 77 12.6Z', '#a85a05', ' opacity=".34"')
    + path('M34.9 13Q60 4.8 85.1 13L84.4 19Q60 11 35.6 19Z', 'url(#m-banda)', ' stroke="#6a3200" stroke-width="1" stroke-linejoin="round"')
    + gem(45.6, 13, 2, 'esmeralda') + gem(74.4, 13, 2, 'esmeralda') + gem(60, 11.4, 3, 'rubi')
    + [[31.4, -9.6, 2.9], [60, -15.6, 3.4], [88.6, -9.6, 2.9]].map(([x, y, r]) => `<circle cx="${x}" cy="${y}" r="${r}" fill="url(#m-bola)" stroke="#6a3200" stroke-width=".8"/>`).join(''),
  fijo: sunk + slices(51.2, 7.4, '#f08a45', 26, 2, 0) + slices(51.2, 7.4, '#c95a22', 26, 2, 1) + wires(51.2, 7.4, '#ffe3c4', 26, 0.9) + glass(51.2, 7.2) + band('cobre', 55.6, 2.5) + band('cobre', 46.8, 2.3)
    + path('M74.5-8.5H83V9L74.5 2Z', 'url(#m-ladrillo)', ' stroke="#5e1f08" stroke-width="1"') + path('M73.2-10.8H84.3V-7H73.2Z', 'url(#m-ladrillo)', ' stroke="#5e1f08" stroke-width="1" stroke-linejoin="round"') + path('M75-3.4H82.6M75 .6H82.6M78.8-7V-3.4M80.6-3.4V.6', 'none', ' stroke="#5e1f08" stroke-opacity=".5" stroke-width=".7"')
    + path('M25.4 18 60-10.6 94.6 18 87 24Q60 6 33 24Z', DEEP, ' opacity=".4" transform="translate(0 1.6)"')
    + path('M60-10.6 25.4 18 33 24Q46 15.6 60 14.7Z', 'url(#m-tejaluz)') + path('M60-10.6 94.6 18 87 24Q74 15.6 60 14.7Z', 'url(#m-tejasombra)')
    + path([0, 1, 2, 3].flatMap((i) => [1, -1].map((w) => { const x = 60 + w * (8 + i * 7.4), y = -10.6 + (8 + i * 7.4) * 0.826; return `M${f(x)} ${f(y)}q${f(w * 1.2)} ${f(7 - i * 0.7)} ${f(-w * 2.6)} ${f(11.4 - i * 1.3)}`; })).join(''), 'none', ' stroke="#6d0b1d" stroke-opacity=".55" stroke-width="1.1" stroke-linecap="round"')
    + path('M25.4 18 60-10.6 94.6 18', 'none', ' stroke="#6d0b1d" stroke-width="4.6" stroke-linejoin="round" stroke-linecap="round"') + path('M25.4 18 60-10.6', 'none', ' stroke="#ffb3b9" stroke-width="2.5" stroke-linecap="round"') + path('M60-10.6 94.6 18', 'none', ' stroke="#ee5266" stroke-width="2.5" stroke-linecap="round"')
    + `<circle cx="60" cy="5.6" r="4.5" fill="#6d0b1d"/><circle cx="60" cy="5.6" r="3.5" fill="url(#m-mango)"/>` + path('M60 2.1V9.1M56.5 5.6H63.5', 'none', ' stroke="#6d0b1d" stroke-width=".9"'),
  leyenda: enamel(ring(51.2, 7.4, '#7a45e0')) + laurel() + star(0, 55, 13.4) + gem(60, 112.6, 4.4, 'rubi'),
  perfecto: enamel(ring(51.2, 7.4, '#f5253f') + ring(51.2, 1.9, '#fff'), 'acero')
    + [0, 90, 180, 270].map((d) => { const [x, y] = polar(d, 54.4), up = d % 180 === 0, [w, h] = up ? [6.6, 18] : [18, 6.6], [tx, ty] = polar(d, 61.4);
      return `<rect x="${f(x - w / 2)}" y="${f(y - h / 2 + 1.5)}" width="${w}" height="${h}" rx="3" fill="${DEEP}" opacity=".4"/><rect x="${f(x - w / 2)}" y="${f(y - h / 2)}" width="${w}" height="${h}" rx="3" fill="url(#m-${up ? 'tubo' : 'tumbado'})" stroke="#36355c" stroke-width="1"/><circle cx="${f(tx)}" cy="${f(ty)}" r="3.9" fill="url(#m-coral)" stroke="#7d0a22" stroke-width=".8"/>`; }).join(''),
  sabio: enamel(ring(51.2, 7.4, '#1fbf74')) + [[-36, 'azul'], [36, 'azul'], [-18, 'roja'], [18, 'roja'], [0, 'dorada']].map(([d, k]) => feather(d as number, k as string)).join('') + gem(60, 13.6, 4, 'esmeralda'),
  mano: sunk + band('oro', 51.2, 10.4) + slices(51.2, 7.6, '#1a1338', 24, 2, 0.5) + glass(51.2, 7.6)
    + path('M30 21Q60-6 90 21C89 28 84 32.4 77 31.2 70 30 66 24 60 24 54 24 50 30 43 31.2 36 32.4 31 28 30 21Z', DEEP, ' opacity=".45" transform="translate(0 1.8)"')
    + path('M30 21Q60-6 90 21C89 28 84 32.4 77 31.2 70 30 66 24 60 24 54 24 50 30 43 31.2 36 32.4 31 28 30 21Z', 'url(#m-seda)', ' stroke="#6a3200" stroke-width="3.2" stroke-linejoin="round"') + path('M30 21Q60-6 90 21C89 28 84 32.4 77 31.2 70 30 66 24 60 24 54 24 50 30 43 31.2 36 32.4 31 28 30 21Z', 'none', ' stroke="url(#m-banda)" stroke-width="1.8" stroke-linejoin="round"')
    + path('M35.5 18.6Q46 9.4 60 8.8', 'none', ' stroke="#fff" stroke-opacity=".5" stroke-width="1.7" stroke-linecap="round"')
    + ['', flip].map((t) => path('M38.6 20.6C41 15.6 49.6 15.4 53.4 21.4 49.4 25.6 42 25.4 38.6 20.6Z', '#fffdf2', `${t} stroke="${DEEP}" stroke-width="1.3" stroke-linejoin="round"`)).join('')
    + gem(60, 14.4, 2.5, 'rubi'),
  adivino: enamel(ring(51.2, 7.4, 'url(#m-astral)') + path([20, 41, 79, 100, 142, 163, 197, 218, 260, 281, 319, 340].map((d, i) => { const [x, y] = polar(d, 49.6 + (i * 7) % 4), r = 0.55 + (i % 3) * 0.25; return `M${f(x - r)} ${f(y)}a${r} ${r} 0 1 0 ${r * 2} 0a${r} ${r} 0 1 0 ${-r * 2} 0Z`; }).join(''), '#fff', ' opacity=".9"'))
    + [60, 180, 300].map((d) => star(d, 51.6, 6.4, 4, 0.34)).join('') + [120, 240].map((d) => star(d, 52.4, 10.6, 4, 0.32)).join('') + star(0, 53, 15.6, 4, 0.32),
  rayo: sunk + sun() + band('oro', 47, 3.4)
    + path('M67.4-16.5 45.6 7.4H56.6L51.4 24.6 76.4-1.6H64.2L71.6-16.5Z', DEEP, ' opacity=".45" transform="translate(1 2.2)"') + path('M67.4-16.5 45.6 7.4H56.6L51.4 24.6 76.4-1.6H64.2L71.6-16.5Z', 'url(#m-hielo)', ' stroke="#173a9e" stroke-width="3.6" stroke-linejoin="round"') + path('M67.4-16.5 45.6 7.4H56.6L51.4 24.6 76.4-1.6H64.2L71.6-16.5Z', 'url(#m-hielo)', ' stroke="#fff" stroke-width=".9" stroke-linejoin="round"')
    + path('M71.6-16.5 64.2-1.6H76.4L51.4 24.6 58 5.2H50.6Z', '#5fa8ff', ' opacity=".36"'),
  gato: sunk + ['', flip].map((t) => `<g${t}>${path('M12.6 44C7.4 28 7.6 8 11.8-5.4 26-1 39.4 6 47.6 15 33 20 20.8 30.4 12.6 44Z', 'url(#m-oreja)', ' stroke="#06040f" stroke-width="1.4" stroke-linejoin="round"')}${path('M13.4-3.2C9.6 9 9.4 25 12.6 38', 'none', ' stroke="#a99eea" stroke-opacity=".6" stroke-width="1.3" stroke-linecap="round"')}${path('M18.4 29C15.6 19.4 15.6 10.6 17.4 3.4 25 6.4 32 10.4 36.6 15.4 29.6 18.6 23.4 23 18.4 29Z', 'url(#m-rosa)')}${path('M20 24.6C22.4 18.6 26 14 30.6 11.2M18.6 18C20 13.6 22 10.4 24.6 8', 'none', ' stroke="#fff" stroke-opacity=".55" stroke-width="1" stroke-linecap="round"')}</g>`).join('')
    + band('noche', 51.2, 10.4) + ring(51.2, 2.7, '#8d2748', ' stroke-dasharray="6.4 7" transform="translate(0 .7)"') + ring(51.2, 2.4, '#ff9db4', ' stroke-dasharray="6.4 7"')
    + `<circle cx="60" cy="113.4" r="7.6" fill="${DEEP}" opacity=".45"/>` + path('M56 105.4a4 4 0 0 1 8 0', 'none', ' stroke="url(#m-banda)" stroke-width="2.2"') + `<circle cx="60" cy="111.6" r="7.4" fill="url(#m-bola)" stroke="#6a3200" stroke-width="1"/>` + path('M52.8 111.4Q60 114.6 67.2 111.4', 'none', ' stroke="#6a3200" stroke-width="1.5"') + path('M60 114.4V117.6', 'none', ' stroke="#6a3200" stroke-width="1.7" stroke-linecap="round"') + `<circle cx="60" cy="114.6" r="1.6" fill="#6a3200"/>`,
  pandilla: sunk + band('oro', 51.6, 2.8)
    + path(Array.from({ length: 14 }, (_, i) => { const [x, y] = polar((i * 360) / 14, 51.8); return `M${f(x - 8)} ${f(y + 1.7)}a8 8 0 1 0 16 0a8 8 0 1 0-16 0Z`; }).join(''), DEEP, ' opacity=".34"')
    + Array.from({ length: 14 }, (_, i) => { const [x, y] = polar((i * 360) / 14, 51.8), [a, b] = polar(((i + 0.5) * 360) / 14, 51.8); return `<circle cx="${f(a)}" cy="${f(b)}" r="3" fill="url(#m-bola)" stroke="#6a3200" stroke-width=".6"/><circle cx="${f(x)}" cy="${f(y)}" r="8" fill="url(#${BEADS[i % 7][0]})" stroke="${BEADS[i % 7][3]}" stroke-width=".7"/>`; }).join(''),
  // Uno por cada juego que no es de preguntas.
  diccionario: enamel(ring(51.2, 7.4, '#2b66f2') + wires(51.2, 7.4, '#9cc4ff', 26, 1.1))
    + path('M60 13.5C51 6.5 37 5.5 22.5 9.5V-13.5C37-17.5 51-16.5 60-9.5 69-16.5 83-17.5 97.5-13.5V9.5C83 5.5 69 6.5 60 13.5Z', DEEP, ' opacity=".42" transform="translate(0 2.2)"')
    + path('M60 15C51 8.5 37 7.5 22 11.5V-11C37-15 51-14 60-7.5 69-14 83-15 98-11V11.5C83 7.5 69 8.5 60 15Z', 'url(#m-tejaluz)', ' stroke="#6d0b1d" stroke-width="1.6" stroke-linejoin="round"')
    + ['', flip].map((t) => `<g${t}>${path('M60 11.5C52 5 39 3.5 25.5 7V-14.5C39-18 52-16.5 60-10Z', '#d8c08e', ' stroke="#6d4a16" stroke-width=".8"')}${path('M60 9.5C52 3 39 1.5 26.5 4.8V-15.5C39-18.8 52-17.3 60-10.8Z', 'url(#m-hoja)', ' stroke="#8a6a30" stroke-width=".7"')}${path('M47-9.5Q51.5-8.4 55-6M47-5Q51.5-3.9 55-1.5M31.5-2.2Q44-4.2 55 3', 'none', ' stroke="#8c7bb8" stroke-width="1.5" stroke-linecap="round"')}</g>`).join('')
    + path('M31.3-5.2 36.2-14.6 41.2-6.2M33.2-8.2 39.5-8.7', 'none', ' stroke="#e6284a" stroke-width="2.3" stroke-linecap="round" stroke-linejoin="round"') + path('M79-14.7 87.2-14.3 79.8-6 88.2-5.3', 'none', ' stroke="#2b66f2" stroke-width="2.3" stroke-linecap="round" stroke-linejoin="round"')
    + path('M57-9.5V24.5L60 21.5 63 24.5V-9.5L60-11.5Z', 'url(#m-lamina)', ' stroke="#6a3200" stroke-width="1" stroke-linejoin="round"'),
  angel: ['', flip].map((t) => `<g${t}>${[[248, 13, 250, 4.6], [257, 17, 266, 5], [266, 21, 281, 5.4], [275, 24, 296, 5.8], [284, 31, 311, 6], [293, 40, 326, 6.2], [302, 43, 339, 6.2]].map(([on, long, to, wide]) => quill(polar(on, 52), to, long, wide)).join('')}${[[254, 10, 264, 4.6], [262, 12, 280, 4.8], [270, 14, 296, 5], [278, 17, 311, 5.2], [287, 21, 325, 5.4], [297, 24, 338, 5.4]].map(([on, long, to, wide]) => quill(polar(on, 52), to, long, wide)).join('')}</g>`).join('')
    + enamel(ring(51.2, 7.4, '#f4f1ff') + wires(51.2, 7.4, '#c9c2f0', 30, 0.9))
    + ['<ellipse cx="60" cy="-9.6" rx="22" ry="5.6" fill="none" stroke="#0e0a26" stroke-opacity=".34" stroke-width="5"/>', '<ellipse cx="60" cy="-11.4" rx="22" ry="5.6" fill="none" stroke="#8a4703" stroke-width="5"/>', '<ellipse cx="60" cy="-11.4" rx="22" ry="5.6" fill="none" stroke="url(#m-banda)" stroke-width="3.5"/>'].join('') + path('M41.5-13.4Q48.5-17 60-17', 'none', ' stroke="#fff" stroke-opacity=".9" stroke-width="1.2" stroke-linecap="round"')
    + gem(60, 8.8, 3.4, 'zafiro'),
  // Una rueda de fichas distintas que casan de una en una; la de oro es la que la cierra por los dos lados.
  capicua: sunk + ring(51.4, 13.2, '#3a1c05') + band('oro', 58, 2) + band('oro', 44.9, 2)
    + [3, 5, 2, 6, 1, 4, 0, 6, 4, 2, 1, 0].map((v, i, all) => (i ? domino(i * 30, v, all[(i + 1) % 12], 1, 'm-marfil', '#6d4a16', '#241a4a') : '')).join('')
    + `<rect x="43" y="1.8" width="34" height="16" rx="3.4" fill="${DEEP}" opacity=".5"/>` + domino(0, 3, 5, 1.34, 'm-lamina', '#6a3200', '#8f1329'),
  cuarteto: enamel(ring(51.2, 7.4, '#6a35dd') + path(Array.from({ length: 24 }, (_, i) => poly([polar(i * 15, 53.6), polar(i * 15 + 3.4, 51.2), polar(i * 15, 48.8), polar(i * 15 - 3.4, 51.2)])).join(''), '#ffd257', ' opacity=".92"'))
    + SUITS.map(([d, color], i) => { const deg = (i - 1.5) * 19; return `<g transform="rotate(${f(deg)} 60 60)"><rect x="51" y="-9.2" width="19" height="26.5" rx="3.4" fill="${DEEP}" opacity=".4"/><rect x="50.5" y="-11.5" width="19" height="26.5" rx="3.4" fill="url(#m-marfil)" stroke="#6a3200" stroke-width="1.2"/><rect x="52.3" y="-9.7" width="15.4" height="22.9" rx="2.2" fill="none" stroke="#d9a441" stroke-width=".8"/>${path(d, color, ' transform="translate(60 1.7) scale(1.08)"')}</g>`; }).join(''),
  // Un tragón: los ojos arriba y dos filas de dientes que muerden la foto.
  diente: [-1, 1].map((w) => `<circle cx="${60 + w * 17}" cy="6" r="13" fill="${DEEP}" opacity=".4"/><circle cx="${60 + w * 17}" cy="3.5" r="13" fill="#7d0a22"/><circle cx="${60 + w * 17}" cy="3.5" r="12" fill="url(#m-roja)"/>`).join('')
    + enamel(ring(51.2, 7.4, '#f0384f') + path([24, 47, 66, 88, 113, 137, 161, 196, 221, 244, 268, 291, 312, 336].map((d, i) => { const [x, y] = polar(d, 50.4 + (i * 5) % 3), r = 1.1 + (i % 3) * 0.5; return `M${f(x - r)} ${f(y)}a${r} ${r} 0 1 0 ${f(r * 2)} 0a${r} ${r} 0 1 0 ${f(-r * 2)} 0Z`; }).join(''), '#a3172c', ' opacity=".75"'))
    + [...[-48, -36, -24, -12, 0, 12, 24, 36, 48].map((d) => [d, Math.abs(d) === 36 ? 15 : 10.5] as const), ...[144, 156, 168, 180, 192, 204, 216].map((d) => [d, Math.abs(d - 180) === 24 ? 13.5 : 9] as const)].map(([d, long]) => `<g transform="rotate(${d} 60 60)">${path(`M55 12.2C55 ${f(12.2 + long * 0.6)} 57.6 ${f(12.2 + long)} 60 ${f(12.2 + long)} 62.4 ${f(12.2 + long)} 65 ${f(12.2 + long * 0.6)} 65 12.2Q60 10.8 55 12.2Z`, 'url(#m-marfil)', ' stroke="#6d2a1a" stroke-width="1" stroke-linejoin="round"')}</g>`).join('')
    + [-1, 1].map((w) => `<circle cx="${60 + w * 17}" cy="2.6" r="8.8" fill="url(#m-ojo)" stroke="#5e0a1c" stroke-width="1.1"/><circle cx="${60 + w * 15}" cy="4.6" r="4.7" fill="#140c33"/><circle cx="${60 + w * 15 - 1.5}" cy="2.9" r="1.6" fill="#fff"/>`).join(''),
  cadena: sunk + chain(24, 51.2) + checker(38.5, 9.5, 10.5, 'm-clara', '#8a5a22') + checker(81.5, 9.5, 10.5, 'm-clara', '#8a5a22') + checker(60, 3.5, 14, 'm-roja', '#6d0b1d')
    + path('M53 9.2 51.6-.6 56.4 3 60-3.2 63.6 3 68.4-.6 67 9.2Z', 'url(#m-lamina)', ' stroke="#6d0b1d" stroke-width="1.1" stroke-linejoin="round"'),
  mate: enamel(ring(51.2, 7.6, '#f6e8cd') + slices(53.1, 3.9, '#6b1537', 28, 2, 0.5) + slices(49.3, 3.9, '#6b1537', 28, 2, 1.5))
    + path('M46.5 17C43.5 9 40 4 41-.8 42-5.8 48-7 53.6-4.6 56-3.6 58-2 60-2 62-2 64-3.6 66.4-4.6 72-7 78-5.8 79-.8 80 4 76.5 9 73.5 17Z', DEEP, ' opacity=".42" transform="translate(0 2)"')
    + path('M57.5-22.5H62.5V-18H67V-13H62.5V-5H57.5V-13H53V-18H57.5Z', 'url(#m-marfil)', ' stroke="#4f1230" stroke-width="1.4" stroke-linejoin="round"')
    + path('M46.5 15C43.5 7 40 2 41-2.8 42-7.8 48-9 53.6-6.6 56-5.6 58-4 60-4 62-4 64-5.6 66.4-6.6 72-9 78-7.8 79-2.8 80 2 76.5 7 73.5 15Z', 'url(#m-marfil)', ' stroke="#4f1230" stroke-width="1.5" stroke-linejoin="round"')
    + path('M60-7.4C55.4-3.6 55.4 3.4 60 9 64.6 3.4 64.6-3.6 60-7.4Z', 'url(#m-rubi)', ' stroke="#4f1230" stroke-width="1.1"') + path('M44.8-1.5C45.5-4.4 48.5-5 51.7-3.8', 'none', ' stroke="#fff" stroke-width="1.6" stroke-linecap="round"') + path('M75.2-1C74.7-4 71.5-5 68.3-3.8', 'none', ' stroke="#b98d4c" stroke-opacity=".6" stroke-width="1.3" stroke-linecap="round"')
    + path('M45 12.5Q60 6.8 75 12.5L74.2 19Q60 13.6 45.8 19Z', 'url(#m-banda)', ' stroke="#6a3200" stroke-width="1" stroke-linejoin="round"') + gem(50.5, 14.1, 1.7, 'zafiro') + gem(60, 12.9, 1.9, 'rubi') + gem(69.5, 14.1, 1.7, 'zafiro'),
};
export const frameSvg = (id: string) => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="-15 -25 150 160" width="900" height="960"><defs>${TINTS}</defs>${FRAMES[id]}</svg>`;
