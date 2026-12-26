/**
 * La mesa del inicio: losas en relieve, un aro de laca con su hueco y la cotorra dentro. Todo en em, con el centro de la mesa en el origen:
 * x a la derecha, y hacia arriba, z hacia quien mira. Las medidas de la cotorra salen de su dibujo (ave.svg): 21.2 unidades por em.
 */
import {
  CAMERA, Clay, EYE, LIGHT, PARTS, aim, bezier, breath, compiled, draw, egg, lathe, loft, once, program, rgb, torus, type Camera, type Program, type Shape, type V3,
} from './estudio.ts';
import { FOOT, footprint, setFeet, warmDice, type Die } from './dado3d.ts';

export const SLICES = 16, REST = 17.4, RISE = 0.576, COIN = 5.3;
type V2 = [number, number];
const TAU = Math.PI * 2, SLICE = TAU / SLICES;
const INK = rgb('#1b1540'), GREEN = rgb('#1db36b'), LEAF = rgb('#0e7e49'), BLUE = rgb('#2f6bff'), GOLD = rgb('#ffb92e'), CORAL = rgb('#fb4b61'), WHITE = rgb('#fbf9ff');
const mix = (a: V3, b: V3, t: number) => a.map((x, i) => x + (b[i] - x) * Math.min(1, Math.max(0, t))) as V3;
const step = (a: number, b: number, x: number) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

/** El color de cada losa, igual que en casillas.css. */
const TONES: Record<string, string> = { normal: '#4a47c0', salida: '#1b1540', estrella: '#ffb822', regalo: '#139257', carbon: '#b9b4e4', escudo: '#2f6bff', robo: '#7a4df0', doble: '#e8710f', fiesta: '#e2324c', sorpresa: '#d0328a', cohete: '#1f86e0', duelo: '#8d2456' };

/* ── La lámina: los dibujos de las losas y lo que lleva pintado la cotorra ── */
const SIDE = 1024, CELL = 256;
const PATHS = {
  body: 'M46 400 C46 326 84 292 92 236 C74 128 128 56 204 56 C284 56 334 128 316 236 C324 292 362 326 362 400 Z',
  belly: 'M120 236 C122 214 150 206 204 206 C258 206 286 214 288 236 C292 334 254 394 204 394 C154 394 116 334 120 236Z',
  marks: 'M158 318 q12 12 24 0M226 318 q12 12 24 0M192 344 q12 12 24 0M150 352 q10 10 20 0M238 352 q10 10 20 0',
  face: 'M112 128 C124 72 284 72 296 128 C304 190 262 214 204 206 C146 214 104 190 112 128Z',
  beak: 'M204 186 C238 186 254 208 250 236 C246 262 222 272 204 296 C186 272 162 262 158 236 C154 208 170 186 204 186Z',
};
/** Del dibujo a la lámina, y del punto de la figura a la lámina. */
const DRAW = 512 / 360, onSheet = (x: number, y: number): [number, number] => [((x * 21.2 + 204 - 28) * DRAW) / SIDE, 1 - ((326 - y * 21.2 - 40) * DRAW) / SIDE];
export const CELLS = ['salida', 'estrella', 'robo', 'cohete', 'sorpresa', 'regalo', 'carbon', 'fiesta', 'doble', 'duelo', 'escudo'];
/** Las cuatro primeras van a la derecha de la cotorra; el resto, debajo. */
const cell = (i: number): [number, number] => (i < 4 ? [512 + (i % 2) * CELL, Math.floor(i / 2) * CELL] : [((i - 4) % 4) * CELL, 512 + Math.floor((i - 4) / 4) * CELL]);

export async function paintSheet(icons: Record<string, SVGSVGElement>): Promise<HTMLCanvasElement> {
  const c = document.createElement('canvas');
  c.width = c.height = SIDE;
  const x = c.getContext('2d')!;
  x.save(); x.beginPath(); x.rect(0, 0, 512, 512); x.clip(); x.scale(DRAW, DRAW); x.translate(-28, -40);
  x.fillStyle = '#1db36b'; x.fillRect(0, 0, 400, 420);
  const P = (d: string) => new Path2D(d);
  // El pecho, más oscuro debajo del pico.
  const chest = x.createLinearGradient(0, 206, 0, 392); chest.addColorStop(0, '#d92f4a'); chest.addColorStop(0.34, '#fb4b61'); chest.addColorStop(1, '#ff6675');
  x.lineJoin = 'round'; x.strokeStyle = '#0f8f52'; x.lineWidth = 7; x.stroke(P(PATHS.belly)); x.fillStyle = chest; x.fill(P(PATHS.belly));
  x.lineCap = 'round'; x.lineWidth = 7.5; x.strokeStyle = '#cf2c47'; x.stroke(P(PATHS.marks));
  x.strokeStyle = '#139a59'; x.lineWidth = 6; x.stroke(P(PATHS.face)); x.fillStyle = '#fff'; x.fill(P(PATHS.face));
  for (const e of [150, 256]) { x.beginPath(); x.arc(e, 166, 47, 0, TAU); x.fill(); }
  // La sombra que dejan las gafas y el pico en la cara.
  x.save(); x.clip(P(PATHS.face)); x.shadowColor = '#4a3b9c'; x.shadowBlur = 16; x.shadowOffsetX = 5; x.shadowOffsetY = 9; x.strokeStyle = '#8d80cf'; x.lineWidth = 11;
  for (const e of [150, 256]) { x.beginPath(); x.arc(e, 166, 46, 0, TAU); x.stroke(); }
  x.fillStyle = '#8d80cf'; x.fill(P(PATHS.beak)); x.restore();
  x.restore();
  await document.fonts?.load('700 40px "Fredoka Variable"').catch(() => {});
  await Promise.all(CELLS.map(async (k, i) => {
    const svg = icons[k].cloneNode(true) as SVGSVGElement, words = [...svg.querySelectorAll('text')];
    // Dentro de una imagen no hay tipografías: las letras se escriben aparte.
    words.forEach((w) => w.remove());
    svg.setAttribute('width', `${CELL}`); svg.setAttribute('height', `${CELL}`);
    const img = new Image();
    img.src = `data:image/svg+xml,${encodeURIComponent(new XMLSerializer().serializeToString(svg))}`;
    await img.decode();
    const [cx, cy] = cell(i), m = 38, z = CELL - m * 2;
    x.save(); x.beginPath(); x.rect(cx, cy, CELL, CELL); x.clip(); x.translate(cx + m, cy + m); x.drawImage(img, 0, 0, z, z); x.scale(z / 48, z / 48);
    for (const w of words) {
      const a = (n: string) => w.getAttribute(n) ?? '', [r, rx, ry] = (a('transform').match(/-?[\d.]+/g) ?? [0, 0, 0]).map(Number);
      x.save(); x.translate(rx, ry); x.rotate((r * Math.PI) / 180); x.translate(-rx, -ry);
      x.font = `700 ${a('font-size')}px "Fredoka Variable", system-ui, sans-serif`; x.textAlign = 'center'; x.fillStyle = a('fill'); x.fillText(w.textContent ?? '', Number(a('x')), Number(a('y'))); x.restore();
    }
    x.restore();
  }));
  return c;
}

/* ── Las piezas ── */
/** Una losa en forma de gajo, con el canto redondo, que sigue la curva del aro. Lo último dice qué parte de su dibujo toca a cada punto. */
function tile(slice = SLICE): [(u: number, v: number) => V3, (p: V3) => V3, (p: V3) => V2] {
  const wide = (r: number) => (2 * r * Math.tan(slice / 2) - 0.72) / 2, L = 3.42, H = 0.62, BEVEL = 0.3, W = slice === SLICE ? 3.02 : wide(REST);
  // Las anchas llevan puntos también en los lados rectos, para que sigan la curva.
  const arc = slice === SLICE ? 1 : 0.5;
  const outline = (u: number, inset: number): [number, number] => {
    const c = Math.max(0.02, 1.15 - inset), a = W - inset - c, b = L - inset - c, k = (1 - u) * 4, q = (Math.floor(k) + 4) % 4, f = k - Math.floor(k), t = (Math.min(1, f / arc) * Math.PI) / 2, go = Math.max(0, (f - arc) / (1 - arc || 1));
    const [sx, sy] = [[1, 1], [-1, 1], [-1, -1], [1, -1]][q], [ax, ay] = [[Math.cos(t), Math.sin(t)], [-Math.sin(t), Math.cos(t)], [-Math.cos(t), -Math.sin(t)], [Math.sin(t), -Math.cos(t)]][q], [nx, ny] = [[-1, 1], [-1, -1], [1, -1], [1, 1]][q];
    return [(sx + (nx - sx) * go) * a + ax * c, (sy + (ny - sy) * go) * b + ay * c];
  };
  // De abajo a arriba: la pared, el canto y la cara.
  const flat = (u: number, v: number): V3 => {
    if (v < 0.2) { const [x, z] = outline(u, 0); return [x, -0.05 + (H - BEVEL + 0.05) * (v / 0.2), z]; }
    if (v < 0.7) { const a = ((v - 0.2) / 0.5) * (Math.PI / 2), [x, z] = outline(u, BEVEL * (1 - Math.cos(a))); return [x, H - BEVEL + BEVEL * Math.sin(a), z]; }
    const k = 1 - (v - 0.7) / 0.3, [x, z] = outline(u, BEVEL); return [x * k, H, z * k];
  };
  const bend = ([x, y, z]: V3): V3 => { const r = REST + z, w = (x * wide(r)) / W, a = w / r; return [Math.sin(a) * r, y, Math.cos(a) * r]; };
  const uv = ([x, , z]: V3): V2 => { const s = 3.5, w = (x * wide(REST + z)) / W; return [(w / s) * 0.5 + 0.5, ((z - 0.05) / s) * 0.5 + 0.5]; };
  return [flat, bend, uv];
}

/** El perfil de la ficha, de arriba abajo. */
const PAWN = (v: number): V2 => { const p = bezier<V2>([0.9, 3.4], [0.75, 1.9], [0.9, 1.5], [1.55, 1.05]), q = bezier<V2>([1.55, 1.05], [2.25, 0.85], [2.35, 0.1], [2.1, 0]); return v < 0.5 ? p(v * 2) : q(v * 2 - 1); };

/** El contorno de la cotorra: medio ancho y altura, de la coronilla al fondo. */
const SHAPE = Array.from({ length: 33 }, (_, i): [number, number] => {
  const t = i / 32, b = (a: number, c: number, d: number, e: number, k: number) => a * (1 - k) ** 3 + 3 * c * k * (1 - k) ** 2 + 3 * d * k * k * (1 - k) + e * k ** 3;
  const [x, y] = t < 0.62 ? [b(0, 80, 130, 112, t / 0.62), b(56, 56, 128, 236, t / 0.62)] : [b(112, 120, 158, 158, (t - 0.62) / 0.38), b(236, 292, 326, 400, (t - 0.62) / 0.38)];
  return [Math.min(x, 147) / 21.2, (326 - y) / 21.2];
}).concat([[6.7, -6], [6.2, -8.2], [4.5, -8.6], [0, -8.7]]);
const outline = (v: number): [number, number] => { const k = v * (SHAPE.length - 1), i = Math.min(SHAPE.length - 2, Math.floor(k)), t = k - i; return [SHAPE[i][0] + (SHAPE[i + 1][0] - SHAPE[i][0]) * t, SHAPE[i][1] + (SHAPE[i + 1][1] - SHAPE[i][1]) * t]; };
const DEEP = 0.88;
/** Lo que sobresale la cara en un punto. */
const depth = (x: number, y: number) => { const k = SHAPE.findIndex((s) => s[1] < y), [a, b] = [SHAPE[k - 1], SHAPE[k]], t = (a[1] - y) / (a[1] - b[1]), w = a[0] + (b[0] - a[0]) * t; return DEEP * Math.sqrt(Math.max(0, w * w - x * x)); };
const EYES: V3[] = [[-2.55, 7.55, depth(-2.55, 7.55)], [2.45, 7.55, depth(2.45, 7.55)]];
const LENS = 2.17;
/** Cada ojo mira un poco hacia su lado. */
const facing = (i: number) => (i ? 0.2 : -0.2);
const around = (i: number, x: number, y: number, z: number): V3 => { const a = facing(i), [cx, cy, cz] = EYES[i]; return [cx + x * Math.cos(a) + z * Math.sin(a), cy + y, cz + z * Math.cos(a) - x * Math.sin(a)]; };

/** Un casquete para cada ojo: u y v son también sus coordenadas. */
const cap = (i: number, k: number, out: number, up: number) => (u: number, v: number): V3 => { const a = -u * TAU; return around(i, Math.cos(a) * v * k, Math.sin(a) * v * k, up + out * Math.sqrt(Math.max(0, 1 - v * v * 0.82))); };
const disc = (_: V3, u: number, v: number): V2 => [Math.cos(u * TAU) * v, -Math.sin(u * TAU) * v];

let kinds: string[] = [];
const shape = (make: () => Clay) => once((g) => make().bake(g));
const pieces = {
  table: shape(() => new Clay()
    // El centro añil, fijo: por aquí corre el dado.
    .add(72, 5, lathe((v) => [9 + 4.75 * v, 0]), { c: (_, v) => mix(rgb('#4743c4'), rgb('#3936a8'), v), gloss: 0.8 })
    .add(72, 10, torus(13.72, 0.3, 0.02), { c: GOLD, metal: 1 })
    // El aro de laca y el hueco.
    .add(72, 16, torus(8.72, 0.68, 0.1, 0.6), { c: CORAL, gloss: 1.4 })
    .add(72, 12, lathe((v) => [8.2 - v * 0.7, 0.1 - v * 8.5]), { c: (_, v) => mix(rgb('#8f1d3c'), rgb('#0b0722'), step(0, 0.42, v)), gloss: 0.25, open: (_, v) => 1 - step(0, 0.7, v) * 0.96 })
    .add(36, 2, lathe((v) => [7.6 * v, -8.4]), { c: rgb('#0b0722'), gloss: 0, open: 0.04 })
    // La base blanca con su canto.
    .add(96, 4, lathe((v) => [13.9 + 8 * v, 0]), { c: WHITE, gloss: 0.9 })
    .add(96, 10, lathe((v) => { const a = v * Math.PI * 0.5; return [21.9 + Math.sin(a) * 0.8, -0.8 + Math.cos(a) * 0.8]; }), { c: WHITE, gloss: 0.9 })
    .add(96, 6, lathe((v) => [22.7 - v * v * 0.9, -0.8 - 2.2 * v]), { c: (_, v) => mix(rgb('#d9d3fa'), rgb('#7a72c4'), v), gloss: 0.7, open: (_, v) => 1 - 0.35 * v })),
  // Una losa y su bolita de oro, repetidas alrededor: cambian el color, el dibujo y el número.
  ring: shape(() => { const [f, bend, uv] = tile(), a = SLICE / 2, bead = egg(Math.sin(a) * 21.6, 0.02, Math.cos(a) * 21.6, [0.46, 0.4, 0.46]);
  const ring = new Clay().add(32, 10, f, { c: WHITE, gloss: 1.25, uv, open: (_, v) => 0.5 + 0.5 * step(0, 0.35, v) }, bend), end = ring.v.length;
  return ring.add(14, 6, (u, v) => bead(u, v * 0.5), { c: GOLD, metal: 1 }).round(kinds.length, SLICE, (o, k, i, j) => {
    if (j >= end) return;
    const at = CELLS.indexOf(kinds[i]), [cx, cy] = cell(at), c = rgb(TONES[kinds[i]]);
    o[k + 6] = c[0]; o[k + 7] = c[1]; o[k + 8] = c[2]; o[k + 12] = i + 1;
    o[k + 13] = at < 0 ? -1 : (cx + o[k + 13] * CELL) / SIDE; o[k + 14] = at < 0 ? -1 : 1 - (cy + o[k + 14] * CELL) / SIDE;
  }); }),
  // La cotorra. t dice qué la mueve: 1 mandíbula, 2 cresta.
  bird: shape(() => { const bird = new Clay()
    .add(56, 68, lathe((v) => outline(v)), { c: GREEN, gloss: 0.9, uv: ([x, y, z], _, v) => onSheet(z < 0 ? Math.sign(x) * outline(v)[0] : x, Math.max(y, -3.4)) }, ([x, y, z]) => [x, y, z * DEEP]);
  for (const i of [0, 1]) {
    bird.add(48, 12, (u, v) => { const a = u * TAU, b = v * TAU, r = LENS + Math.cos(b) * 0.33; return around(i, Math.cos(a) * r, Math.sin(a) * r, 0.62 + Math.sin(b) * 0.36); }, { c: INK, gloss: 1.6 });
    const s = i ? 1 : -1, from = around(i, s * 2.2, 0.35, 0.6);
    bird.add(12, 10, loft(bezier(from, [from[0] + s * 0.75, from[1] + 0.25, from[2] - 0.9], [s * 5.62, 8, 0.6]), () => 0.3, () => 0.3), { c: INK, gloss: 1.6 });
  }
  const a = around(0, 2.1, 0.45, 0.66), b = around(1, -2.1, 0.45, 0.66);
  bird.add(12, 8, loft(bezier(a, [(a[0] + b[0]) / 2, 8.75, a[2] + 0.45], b), () => 0.32, () => 0.32), { c: INK, gloss: 1.6 });
  // El pico: sale de entre las gafas, engorda y acaba en punta hacia abajo.
  const hook = (t: number, k: number) => (t < k ? Math.sqrt(1 - ((t - k) / k) ** 2) : (1 - ((t - k) / (1 - k)) ** 1.9) ** 0.92);
  const round = (t: number, k: number) => Math.sqrt(Math.max(0, 1 - ((t - k) / (t < k ? k : 1 - k)) ** 2));
  const bill = loft(bezier([0, 6.75, 4.5], [0, 6.9, 6.6], [0, 5.2, 7.3], [0, 3.7, 7.1], [0, 2.35, 5.5]), (t) => 2.2 * hook(t, 0.44), (t) => 1.45 * hook(t, 0.42));
  bird.add(40, 28, bill, { c: (_, v) => mix(rgb('#ffe3a3'), rgb('#ffb63d'), step(0.12, 0.5, v)), gloss: 1.35 });
  for (const s of [-1, 1]) { const [x, y, z] = bill(0.75 + s * 0.075, 0.33); bird.add(12, 8, egg(x, y, z - 0.06, [0.17, 0.21, 0.14]), { c: rgb('#8a5312'), gloss: 0.5 }); }
  // Abajo: la mandíbula, el fondo de la boca y la lengua.
  bird.add(28, 14, loft(bezier([0, 3.7, 4.7], [0, 3.1, 5.9], [0, 2.5, 6.4], [0, 2.1, 5.9]), (t) => 1.35 * round(t, 0.4), (t) => 0.8 * round(t, 0.4)), { c: rgb('#e39a2f'), gloss: 1.1, t: 1 })
    .add(24, 10, loft(bezier([0, 4, 4.7], [0, 3.5, 5.9], [0, 2.95, 6.25]), (t) => 1.08 * round(t, 0.4), (t) => 0.6 * round(t, 0.4)), { c: rgb('#7a1836'), gloss: 0.7, t: 1 })
    .add(20, 10, egg(0, 3.72, 5.55, [0.6, 0.3, 0.72]), { c: rgb('#ff7b8a'), gloss: 1.2, t: 1 });
  // La cresta: tres plumas.
  for (const [x, y, top, wide] of [[-0.9, 0.2, [-2.2, 15.4, -0.6], 0.8], [0.1, 0, [0.6, 16.5, -0.9], 0.98], [1, 0.1, [2.9, 15.1, -0.7], 0.78]] as [number, number, V3, number][]) {
    bird.add(20, 16, loft(bezier<V3>([x * 0.7, 12, -0.2], [x * 1.5 - 0.5, 13.6 + y, 0.3], top), (t) => wide * Math.sin(Math.PI * Math.min(1, 0.22 + t * 0.78)) ** 0.8, (t) => 0.5 * Math.sin(Math.PI * Math.min(1, 0.3 + t * 0.7)) ** 0.8), { c: (_, v) => mix(rgb('#0c6f40'), rgb('#22b06c'), v), gloss: 1, t: (_, v) => 2 + v * 0.99 });
  }
  return bird; }),
  eyes: shape(() => [0, 1].reduce((c, i) => c.add(40, 12, cap(i, 2.02, 0.85, -0.35), { c: [1, 1, 1], t: i, uv: disc }), new Clay())),
  lens: shape(() => [0, 1].reduce((c, i) => c.add(40, 10, cap(i, 1.98, 0.5, 0.35), { c: [1, 1, 1], t: i, uv: disc }), new Clay())),
  // Las alas, apoyadas en el aro: tres plumas cada una, con la punta azul.
  hands: shape(() => { const hands = new Clay();
  for (const s of [-1, 1]) {
    for (let k = 0; k < 3; k++) {
      const out = 0.62 + k * 0.17, x = Math.sin(out) * s, z = Math.cos(out);
      const p = bezier<V3>([s * (4.6 + k * 0.5), 2.6 + k * 0.7, 3.4 - k * 0.9], [x * 7.6, 3.2 + k * 0.35, z * 7.6], [x * 9.4, 1.7 + k * 0.2, z * 9.4], [x * 10.6, 0.3, z * 10.6]);
      hands.add(18, 16, loft(p, (t) => 1.1 * Math.sin(Math.PI * Math.min(1, 0.26 + t * 0.74)) ** 0.5, (t) => 0.68 * Math.sin(Math.PI * Math.min(1, 0.26 + t * 0.74)) ** 0.5, [x, 0.6, z]), { c: (_, v) => mix(mix(rgb('#0f8a50'), rgb('#17a562'), v), BLUE, step(0.6, 0.66, v)), gloss: 1, t: s });
    }
  }
  return hands; }),
  // La ficha: su base torneada y, encima, la medalla donde va la foto, vuelta hacia quien mira.
  pawn: shape(() => { const back = ([x, y, z]: V3): V3 => { const c = Math.cos(RISE), q = Math.sin(RISE); return [x, COIN + y * c + z * q, z * c - y * q]; };
  const coin = (r: (v: number) => [number, number]) => (u: number, v: number): V3 => { const [k, h] = r(v), a = -u * TAU; return [Math.cos(a) * k, Math.sin(a) * k, h]; };
  return new Clay()
    .add(44, 30, lathe(PAWN), { c: CORAL, gloss: 1.5 })
    .add(40, 8, torus(1.32, 0.26, 1.72), { c: rgb('#ff8793'), gloss: 1.5 })
    .add(56, 14, coin((v) => { const a = v * Math.PI; return [2.72 + Math.sin(a) * 0.3, -0.42 * Math.cos(a) * -1]; }), { c: WHITE, gloss: 1.2 }, back)
    .add(56, 2, coin((v) => [2.72 * v, 0.42]), { c: WHITE, gloss: 0.6 }, back)
    .add(56, 2, coin((v) => [2.72 * (1 - v), -0.42]), { c: rgb('#cfc8f5'), gloss: 0.6 }, back); }),
  // Una medalla de pie, de radio 1: canto de porcelana, filo de oro y un pie corto. Encima va la foto.
  coin: shape(() => { const ring = (r: (v: number) => V2) => (u: number, v: number): V3 => { const [k, z] = r(v), a = -u * TAU; return [Math.sin(a) * k, Math.cos(a) * k, z]; };
  return new Clay()
    .add(64, 12, ring((v) => { const a = v * Math.PI; return [0.93 + Math.sin(a) * 0.09, -0.13 * Math.cos(a)]; }), { c: WHITE, gloss: 1.3 })
    .add(64, 8, ring((v) => { const a = v * TAU; return [0.885 - Math.cos(a) * 0.045, 0.125 + Math.sin(a) * 0.045]; }), { c: GOLD, metal: 1 })
    .add(48, 2, ring((v) => [0.94 * (1 - v), 0.12]), { c: rgb('#cfc8f5'), gloss: 0.5 })
    .add(48, 2, ring((v) => [0.94 * v, -0.13]), { c: rgb('#cfc8f5'), gloss: 0.5 }); }),
  // Donde se apoya: un pie torneado que se queda en la losa cuando la medalla salta.
  foot: shape(() => { const oval = (f: (v: number) => V2) => (u: number, v: number): V3 => { const [k, y] = f(v), a = -u * TAU; return [Math.sin(a) * (k + 0.2) * Math.min(1, k * 40), y, Math.cos(a) * k]; };
  return new Clay()
    .add(48, 14, oval((v) => { const a = Math.min(1, v / 0.75) * Math.PI * 0.5; return v < 0.75 ? [0.27 * Math.sin(a) ** 0.55, 0.06 + 0.13 * Math.cos(a) ** 0.7] : [0.27, 0.06 - 0.12 * ((v - 0.75) / 0.25)]; }), { c: INK, gloss: 1.4 })
    .add(48, 8, oval((v) => { const a = v * TAU; return [0.275 - 0.028 * Math.cos(a), 0.03 + 0.028 * Math.sin(a)]; }), { c: GOLD, metal: 1 }); }),
  // La aguja: una lágrima de esmalte con el borde de tinta y su eje de oro. Gira en el eje.
  needle: shape(() => { const TIP = 0.34, drop = (a: number) => { const f = Math.sqrt(a * a + 0.012); return f < Math.PI / 2 - TIP ? 1 / Math.sin(f + TIP) : 1; };
  const plate = (R: number, z: number, h: number, bevel: number) => (u: number, v: number): V3 => { const a = (u - 0.5) * TAU, e = Math.min(1, v / 0.55) * Math.PI * 0.5, k = v < 0.55 ? R - bevel * (1 - Math.cos(e)) : (R - bevel) * (1 - (v - 0.55) / 0.45), d = drop(a) * k; return [-Math.sin(a) * d, Math.cos(a) * d, z + (v < 0.55 ? h * Math.sin(e) : h)]; };
  return new Clay()
    .add(72, 12, plate(1.42, 0, 0.5, 0.34), { c: INK, gloss: 1.5 })
    .add(72, 12, plate(1.42, 0, -0.3, 0.2), { c: INK, gloss: 1 })
    .add(72, 12, plate(1.06, 0.42, 0.42, 0.36), { c: (_, __, p) => mix(rgb('#ffce45'), rgb('#ff9d1f'), step(3, -1, p[1])), gloss: 1.5 })
    .add(30, 10, (u, v) => { const a = -u * TAU, k = Math.cos(v * Math.PI * 0.5); return [Math.sin(a) * 0.5 * k, Math.cos(a) * 0.5 * k, 0.78 + 0.34 * Math.sin(v * Math.PI * 0.5)]; }, { c: INK, gloss: 1.6 })
    .add(24, 8, (u, v) => { const a = -u * TAU, k = Math.cos(v * Math.PI * 0.5); return [Math.sin(a) * 0.24 * k, Math.cos(a) * 0.24 * k, 1.06 + 0.14 * Math.sin(v * Math.PI * 0.5)]; }, { c: GOLD, metal: 1 }); }),
  // El eje, torneado en oro como el de una ruleta de casino, sobre un cono de esmalte que gira con el aro.
  spindle: shape(() => { const lines: V2[] = [[8.05, 0.1], [7.6, 0.5], [3.5, 2.2], [3.3, 2.35], [3.3, 2.35], [3.45, 2.62], [3.1, 2.95], [2.3, 3.05], [1.7, 3.35], [1.25, 4.1], [1.05, 5], [1.1, 5.35], [1.62, 5.62], [1.95, 6.2], [1.82, 6.85], [1.2, 7.3], [0.8, 7.75], [0.72, 8.3], [0.95, 8.75], [1.28, 9.35], [1.12, 10.05], [0.62, 10.5], [0.36, 10.95], [0.22, 11.6], [0, 11.85]];
  const curve = (v: number): V2 => { const k = v * (lines.length - 1), i = Math.min(lines.length - 2, Math.floor(k)), t = k - i, a = lines[Math.max(0, i - 1)], b = lines[i], c = lines[i + 1], d = lines[Math.min(lines.length - 1, i + 2)]; const q = (n: 0 | 1) => 0.5 * (2 * b[n] + (c[n] - a[n]) * t + (2 * a[n] - 5 * b[n] + 4 * c[n] - d[n]) * t * t + (3 * b[n] - a[n] - 3 * c[n] + d[n]) * t * t * t); return [Math.max(0, q(0)), q(1)]; };
  const cone = (v: number): V2 => curve((1 - v) * (3 / (lines.length - 1))), metal = (v: number) => curve((4 + (1 - v) * (lines.length - 5)) / (lines.length - 1));
  const s = new Clay();
  // Ocho paños de esmalte, con un hilo de oro entre cada dos.
  for (let k = 0; k < 8; k++) { const a = (k * TAU) / 8; s.add(8, 12, (u, v) => { const [r, y] = cone(v), b = a + (u - 0.5) * (TAU / 8); return [Math.sin(-b) * r, y, Math.cos(-b) * r]; }, { c: (_, v) => mix(rgb(k % 2 ? '#fb4b61' : '#4a46cf'), rgb(k % 2 ? '#c4213f' : '#2b2894'), v), gloss: 1.35 });
    s.add(8, 12, loft((t) => { const [r, y] = cone(t), b = a + TAU / 16; return [Math.sin(-b) * r, y + 0.02, Math.cos(-b) * r]; }, () => 0.13, () => 0.13, [0, 1, 0]), { c: GOLD, metal: 1 }); }
  s.add(56, 96, lathe(metal), { c: GOLD, metal: 1 });
  // Cuatro brazos con su bola.
  for (let k = 0; k < 4; k++) { const a = (k * TAU) / 4 + 0.4, x = Math.sin(a), z = Math.cos(a); s.add(12, 10, loft((t) => { const r = 1.5 + 4 * t; return [x * r, 6.2 + 0.25 * Math.sin(t * Math.PI), z * r]; }, (t) => 0.36 - 0.12 * Math.sin(t * Math.PI), (t) => 0.36 - 0.12 * Math.sin(t * Math.PI), [0, 1, 0]), { c: GOLD, metal: 1 }).add(22, 14, egg(x * 5.9, 6.2, z * 5.9, [0.86, 0.86, 0.86]), { c: CORAL, gloss: 1.6 }).add(16, 6, (u, v) => { const t = torus(0.42, 0.13)(u, v), side: V3 = [z, 0, -x], q = 5.25; return [x * (q + t[1]) + side[0] * t[0], 6.2 + t[2], z * (q + t[1]) + side[2] * t[0]]; }, { c: GOLD, metal: 1 }); }
  return s; }),
  // Lo que sujeta la aguja al canto de la mesa.
  arm: shape(() => new Clay().add(28, 16, egg(0, -1.1, 23.1, [1.5, 1.35, 2.1]), { c: INK, gloss: 1.3 })),
  brow: shape(() => new Clay().add(14, 18, (u, v) => { const a = -u * TAU, k = Math.sin(Math.PI * Math.min(1, Math.max(0, v))) ** 0.36; return [v, Math.cos(a) * k, Math.sin(a) * k]; }, { c: INK, gloss: 1.2 })),
};

/* ── Lo que se mueve ── */
export interface Bird {
  /** Cuánto sale del hueco (0: en su sitio), estirón (1: normal), ladeo e inclinación hacia atrás. */
  up: number; tall: number; sway: number; lean: number;
  yaw: number; pitch: number; roll: number;
  look: [number, number]; /** Párpado de arriba y de abajo (0 abierto, 1 cerrado a la mitad del ojo), y lo inclinado que está. */ lid: [number, number]; slant: number; low: [number, number]; pupil: number;
  jaw: number; crest: [number, number, number]; /** Las cejas: altura, inclinación y curva. */ brow: [number, number, number][];
  /** Vuelo: dónde está de verdad, a qué tamaño y cuánto recoge lo de abajo. */ fly: V3; size: number; tuck: number;
  /** Las alas: 0 dentro del hueco, 1 apoyadas en el aro. */ hands: [number, number];
}
export interface Table { /** Cuánto ha crecido la mesa al aparecer. */ grow: number; turn: number; /** Losa hundida y cuánto; losa encendida y cuánto. */ press: [number, number]; glow: [number, number]; /** Una ola que sale del hueco: por dónde va y lo alta que es. */ wave: [number, number]; pawn: [number, number, number]; die: Die | null; bird: Bird }
export const calmBird = (): Bird => ({ up: 0, tall: 1, sway: 0, lean: 0.2, yaw: 0, pitch: -0.12, roll: 0, look: [0, 0], lid: [0.4, 0.4], slant: 0.12, low: [0, 0], pupil: 1, jaw: 0, crest: [0, 0, 0], brow: [[0, 0.1, 0.6], [0.5, 0.05, 0.8]], fly: [0, 0, 0], size: 1, tuck: 0, hands: [1, 1] });

const BIRD = `
uniform vec4 uBody, uHead, uFly, uTuft; uniform float uJaw;
vec3 spinX(vec3 p, float a){ float c = cos(a), s = sin(a); return vec3(p.x, p.y*c - p.z*s, p.y*s + p.z*c); }
vec3 spinY(vec3 p, float a){ float c = cos(a), s = sin(a); return vec3(p.x*c + p.z*s, p.y, p.z*c - p.x*s); }
vec3 spinZ(vec3 p, float a){ float c = cos(a), s = sin(a); return vec3(p.x*c - p.y*s, p.x*s + p.y*c, p.z); }
/** Coloca un punto de la cotorra. t: 1 mandíbula, de 2 a 3 cresta. */
void pose(inout vec3 p, inout vec3 n, float t){
  if (t > .5 && t < 1.5) { vec3 o = vec3(0., 3.7, 4.6); p = spinX(p - o, uJaw) + o; n = spinX(n, uJaw); }
  if (t > 1.99) { float k = t - 2.; k *= k; p.x += (uTuft.x + (p.x > .9 ? uTuft.z : p.x < -.5 ? -uTuft.z : 0.))*k; p.z += uTuft.y*k; p.y -= dot(uTuft.xy, uTuft.xy)*k*.12; }
  if (uTuft.w > 0. && p.y < -2.) { float d = -2. - p.y; p.y = -2. - mix(d, d*.22, uTuft.w); p.xz *= 1. - .1*uTuft.w*d*.3; }
  float wide = 1./sqrt(uBody.y); p = vec3(p.x*wide, (p.y + 3.)*uBody.y - 3., p.z*wide); n = normalize(n/vec3(wide, uBody.y, wide));
  float k = smoothstep(-1.5, 3.6, p.y); vec3 o = vec3(0., 2.4, 0.);
  p = spinZ(spinX(spinY(p - o, uHead.x*k), uHead.y*k), uHead.z*k) + o; n = spinZ(spinX(spinY(n, uHead.x*k), uHead.y*k), uHead.z*k);
  // Se dobla como un junco: la base no se mueve.
  float b = clamp((p.y + 5.)/13., 0., 1.4); o = vec3(0., -5., 0.); p = spinX(spinZ(p - o, uBody.z*b), -uBody.w*b) + o; n = spinX(spinZ(n, uBody.z*b), -uBody.w*b);
  p.y += uBody.x; p = p*uFly.w + uFly.xyz;
  // Dentro del hueco no pasa del fondo: por debajo de la mesa no asoma nada.
  if (uFly.y < .5) p.y = max(p.y, -8.7);
}
`;
const SHADE = `
uniform vec4 uBall[4]; uniform vec3 uHollow;
/** La luz que llega a un punto de la mesa: x, la de la ventana; y, la de alrededor. */
vec2 reach(vec3 p, vec3 n){ vec2 l = vec2(1.);
  for (int i = 0; i < 4; i++) if (uBall[i].w > 0.) { l.x = min(l.x, ball(p, uBall[i])); l.y *= mix(1., near(p, n, uBall[i]), .8); }
  return l; }
`;
const clay = once((g) => program(g, PARTS, `
attribute vec3 aP, aN, aC; attribute vec4 aM; attribute vec2 aU; uniform float uGrow, uHush; uniform vec4 uKind, uRing, uWave; uniform vec3 uAt; uniform vec4 uArc[2];
varying vec3 vP, vN, vC; varying vec4 vM; varying vec2 vU; ${CAMERA} ${BIRD}
void main(){
  vec3 p = aP, n = aN; vC = aC; vM = vec4(aM.xyz, 0.); vU = aU;
  if (uKind.x < .5) {} // la mesa, quieta
  else if (uKind.x < 1.5) { // el aro de losas
    float a = uRing.x + (aM.w > .5 ? (aM.w - 1.)*${SLICE.toFixed(6)} : 0.), far = length(p.xz);
    if (aM.w > .5) {
      if (abs(aM.w - 1. - uRing.y) < .5) p.y -= uRing.z;
      vM.w = abs(aM.w - 1. - uWave.z) < .5 ? uWave.w : -uHush;
    }
    p = spinY(p, uRing.x); n = spinY(n, uRing.x);
    if (aM.w > .5 && uWave.y > 0.) { float d = abs(far - uWave.x)/5.; p.y += uWave.y*exp(-d*d*2.5); }
  } else if (uKind.x < 2.5) pose(p, n, aM.w); // la cotorra
  else if (uKind.x < 3.5) { // las alas: cada una sube y se agarra
    float h = aM.w < 0. ? uKind.y : uKind.z; p.y += h < 1. ? (h - 1.)*7. : (h - 1.)*2.6; p.xz *= mix(.72, 1., min(h, 1.)); p.y *= mix(1., uBody.y, .25);
  } else if (uKind.x < 4.5) { float s = uAt.z; p = vec3(p.x/sqrt(s), p.y*s, p.z/sqrt(s))*uKind.z; p += vec3(uKind.y, uAt.x + .62, uAt.y); } // la ficha
  else if (uKind.x > 5.5) { // lo que está de pie, de cara a quien mira: gira en su plano, se estira y va a su sitio
    float c = cos(uKind.w), q = sin(uKind.w), s = uAt.z; p = vec3(p.x*c - p.y*q, p.x*q + p.y*c, p.z)*uKind.z; n = vec3(n.x*c - n.y*q, n.x*q + n.y*c, n.z);
    p = vec3(p.x/sqrt(s), p.y*s, p.z); p = vec3(p.x, p.y*uCam.x + p.z*uCam.y, p.z*uCam.x - p.y*uCam.y); n = vec3(n.x, n.y*uCam.x + n.z*uCam.y, n.z*uCam.x - n.y*uCam.y);
    p += vec3(uKind.y, uAt.x, uAt.y); vM.w = -uHush;
  } else { // una ceja: un tubo a lo largo de una curva
    float t = p.x, r = uArc[1].w; vec3 a = uArc[0].xyz, c = uArc[1].xyz, b = vec3(uKind.y, uKind.z, uKind.w), d = normalize(mix(b - a, c - b, t));
    vec3 q = mix(mix(a, b, t), mix(b, c, t), t), e = normalize(cross(d, vec3(0., 0., 1.))), f = cross(e, d);
    n = normalize(e*p.y + f*p.z + d*(t - .5)*.6); p = q + (e*p.y + f*p.z*.8)*r; vU = vec2(-1.); pose(p, n, 0.);
  }
  if (uKind.x < 1.5 || uKind.x > 2.5 && uKind.x < 4.5 || uKind.x > 5.5) p *= uGrow;
  vP = p; vN = n; gl_Position = seen(p);
}`, `
precision highp float; varying vec3 vP, vN, vC; varying vec4 vM; varying vec2 vU; uniform sampler2D uArt; uniform vec4 uCam, uKind, uRing, uStand;
${EYE} ${LIGHT} ${FOOT} ${SHADE}
/** La sombra de las medallas que están de pie en el aro: cada una es un disco vuelto hacia quien mira. uStand: ángulo entre dos, radio, altura y lo que se echa atrás. */
float crew(vec3 p){
  if (uStand.x <= 0.) return 1.;
  float k = floor((atan(p.x, p.z) - uRing.x)/uStand.x + .5), l = 1., R = uStand.y; vec2 far = -KEY.xz/KEY.y, up = vec2(0., -uCam.y) + far*uCam.x;
  for (int j = -1; j < 2; j++) {
    float a = (k + float(j))*uStand.x + uRing.x; vec2 q = p.xz - vec2(sin(a), cos(a))*${REST.toFixed(2)} - vec2(0., uStand.w) - far*(uStand.z - p.y);
    float t = q.y/up.y, s = q.x - up.x*t; l *= 1. - .62*smoothstep(1.12, .8, length(vec2(s, t))/R);
    vec2 f = p.xz - vec2(sin(a), cos(a))*${REST.toFixed(2)} - vec2(0., uStand.w + R*uCam.y); l *= 1. - .5*smoothstep(1., .2, length(f*vec2(.62, 1.))/(R*.42));
  }
  return l;
}
void main(){
  vec3 n = normalize(vN), v = normalize(eye() - vP), c = vC; float open = vM.z, key = 1.;
  if (vU.x >= 0.) {
    vec4 t = texture2D(uArt, vU);
    if (uKind.x < 1.5) {
      // Los dibujos van incrustados: su borde también coge la luz.
      float e = .0024; vec2 d = vec2(texture2D(uArt, vU + vec2(e, 0.)).a - texture2D(uArt, vU - vec2(e, 0.)).a, texture2D(uArt, vU + vec2(0., e)).a - texture2D(uArt, vU - vec2(0., e)).a);
      n = normalize(n - vec3(d.x, 0., -d.y)*.34);
    }
    c = c*(1. - t.a) + t.rgb;
  }
  c = pow(c, vec3(2.2));
  if (uKind.x < 1.5 || uKind.x > 2.5 && uKind.x < 4.5 || uKind.x > 5.5) {
    vec2 l = reach(vP, n); key = l.x; open *= l.y; if (vP.y > -.6) { float u = under(vP.xz); key *= u; open *= mix(1., u, .6); }
    if (uKind.x < 1.5) { float u = crew(vP); key *= u; open *= mix(1., u, .5); }
  } else {
    // Dentro del hueco no hay luz.
    float d = smoothstep(-5.5, 1.2, vP.y - uHollow.x); open *= mix(.05, 1., d); key *= smoothstep(-3., 1.6, vP.y - uHollow.x);
  }
  vec3 r = lit(c, n, v, vM.x, vM.y, .1, key, open);
  if (vM.w < 0.) r = mix(r, vec3(dot(r, vec3(.3, .5, .2)))*vec3(.5, .48, .8), -vM.w*.6)*(1. + vM.w*.5); else r += c*vM.w*1.1 + vec3(1., .8, .4)*vM.w*.12;
  // Un borde de luz detrás, del color de la pared: separa la figura del fondo.
  if (uKind.x > 1.5 && uKind.x < 2.5) r += uBack*c*pow(1. - clamp(dot(n, v), 0., 1.), 2.5)*.55*open*(.4 + .6*smoothstep(-.3, .6, n.y));
  gl_FragColor = vec4(shown(r), 1.);
}`));

/** El ojo entero en una pieza: blanco, pupila, brillo y párpados que se cierran por donde haga falta. */
const eye = once((g) => program(g, PARTS, `
attribute vec3 aP, aN; attribute vec4 aM; attribute vec2 aU; varying vec3 vP, vN; varying vec2 vU; varying float vI; ${CAMERA} ${BIRD}
void main(){ vec3 p = aP, n = aN; pose(p, n, 0.); vP = p; vN = n; vU = aU; vI = aM.w; gl_Position = seen(p); }`, `
#extension GL_OES_standard_derivatives : enable
precision highp float; varying vec3 vP, vN; varying vec2 vU; varying float vI; uniform vec4 uCam, uLid, uGaze; uniform float uSlant, uGlass; uniform vec3 uHollow;
${EYE} ${LIGHT}
void main(){
  vec3 n = normalize(vN), v = normalize(eye() - vP); float side = vI < .5 ? -1. : 1., open = mix(.05, 1., smoothstep(-5.5, 1.2, vP.y - uHollow.x)); vec2 p = vU;
  if (uGlass > .5) { // el cristal: solo sus reflejos
    vec3 r = reflect(-v, n); float f = pow(1. - clamp(dot(n, v), 0., 1.), 4.); vec2 q = p + r.xy*.1;
    float w = smoothstep(.05, .0, abs(q.x*.72 + q.y - 0.62) - .13) + .55*smoothstep(.04, .0, abs(q.x*.72 + q.y - .28) - .035); w *= smoothstep(1.02, .8, length(p));
    float a = clamp(w*.34 + f*.5, 0., .75)*open; gl_FragColor = vec4(vec3(a), a); return;
  }
  float top = (vI < .5 ? uLid.x : uLid.y), low = (vI < .5 ? uLid.z : uLid.w), px = fwidth(p.y)*1.2;
  // El borde de cada párpado, curvo como el ojo.
  float yt = 1.05 - top*1.05 - uSlant*p.x*side*top - p.x*p.x*mix(.1, -.1, top), yb = -1.05 + low*1.05 + low*.5*(1. - p.x*p.x) - .25*low;
  yb = min(yb, yt - .02 + .02*step(low, .01));
  vec2 g = uGaze.xy*vec2(.34, .3), d = p - g - vec2(-side*.05, -.03); float r = length(d);
  vec3 c = mix(vec3(1.), vec3(.80, .78, .95), smoothstep(.72, 1., length(p))*.75 + .25*smoothstep(-.1, .35, p.y - yt + .35)*step(.02, top));
  float iris = smoothstep(uGaze.z + px, uGaze.z - px, r); c = mix(c, mix(vec3(.020, .012, .085), vec3(.10, .065, .30), smoothstep(uGaze.z*.35, uGaze.z*1.02, r)*smoothstep(.1, -.5, d.y/uGaze.z)), iris);
  vec2 s = d - vec2(-.125, .15)*uGaze.z/.4; c = mix(c, vec3(1.), smoothstep(.135*uGaze.z/.4 + px, .135*uGaze.z/.4 - px, length(s))); s = d - vec2(.13, -.15)*uGaze.z/.4; c = mix(c, vec3(.72, .7, 1.), .8*smoothstep(.06*uGaze.z/.4 + px, .06*uGaze.z/.4 - px, length(s)));
  float up = smoothstep(yt - px, yt + px, p.y), dn = smoothstep(yb + px, yb - px, p.y), lid = max(up, dn); vec3 skin = vec3(.028, .40, .14);
  // El canto del párpado, con su raya.
  float e = up > .5 ? p.y - yt : yb - p.y; skin = mix(vec3(.016, .012, .075), skin, smoothstep(.05, .05 + px*2., e)); skin *= 1. + .5*smoothstep(.02, .22, e)*smoothstep(.5, .15, e);
  c = mix(c, skin, lid); n = normalize(n + vec3(0., (up > .5 ? -1. : 1.)*.35*smoothstep(.25, .0, e)*lid, 0.));
  float key = smoothstep(-3., 1.6, vP.y - uHollow.x); vec3 q = lit(c, n, v, mix(.5, .8, lid), 0., .12, key, open); q += c*(1. - lid)*.2*open; // el blanco no se apaga
  gl_FragColor = vec4(shown(q), 1.);
}`));

let texture: WebGLTexture | null = null, from: HTMLCanvasElement | null = null;
const loaded = once((g) => {
  texture = g.createTexture(); g.bindTexture(g.TEXTURE_2D, texture);
  g.pixelStorei(g.UNPACK_FLIP_Y_WEBGL, true); g.pixelStorei(g.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true);
  g.texImage2D(g.TEXTURE_2D, 0, g.RGBA, g.RGBA, g.UNSIGNED_BYTE, from!); g.generateMipmap(g.TEXTURE_2D);
  g.texParameteri(g.TEXTURE_2D, g.TEXTURE_MIN_FILTER, g.LINEAR_MIPMAP_LINEAR);
  const x = g.getExtension('EXT_texture_filter_anisotropic'); if (x) g.texParameterf(g.TEXTURE_2D, x.TEXTURE_MAX_ANISOTROPY_EXT, 4);
  return texture;
});
/** Deja todo listo antes de enseñarlo, a ratos cortos: crear las piezas a mitad de una animación daría un tirón. */
export async function prepare(g: WebGLRenderingContext, art: HTMLCanvasElement, ring: string[]) {
  from = art; kinds = ring;
  clay(g); eye(g); warmDice(g);
  for (const make of [...Object.values(pieces), loaded]) { await breath(); make(g); }
  await compiled(g);
}

/** El aro con una losa por hueco y una clavija de oro entre cada dos. `low`: quien ya jugó en esta vuelta, con la losa apagada. */
export function crewRing(g: WebGLRenderingContext, tones: V3[], low: boolean[]): Shape {
  const n = tones.length, slice = TAU / n, [f, bend] = tile(slice), a = slice / 2, x = Math.sin(a) * 21.45, z = Math.cos(a) * 21.45, night = rgb('#34318c');
  const ring = new Clay().add(48, 10, f, { c: WHITE, gloss: 1.25, open: (_, v) => 0.5 + 0.5 * step(0, 0.35, v) }, bend), end = ring.v.length;
  const post = (p: V3): V3 => [p[0] + x, p[1], p[2] + z];
  return ring.add(16, 8, lathe((v) => [0.26 + 0.34 * v ** 4, 1.5 * (1 - v)]), { c: GOLD, metal: 1 }, post).add(18, 12, egg(x, 1.72, z, [0.6, 0.6, 0.6]), { c: GOLD, metal: 1 })
    .round(n, slice, (o, k, i, j) => {
      if (j >= end) return;
      const c = low[i] ? mix(tones[i], night, 0.74) : tones[i];
      o[k + 6] = c[0]; o[k + 7] = c[1]; o[k + 8] = c[2]; o[k + 12] = i + 1;
      if (low[i] && o[k + 1] > 0) o[k + 1] -= 0.24;
    }).bake(g);
}
/** Quien está en el aro: su ángulo, su tamaño, lo apagado que está, su trozo de la lámina de fotos y, si ha salido, cuánto ha volado hacia el centro. */
export interface Medal { a: number; size: number; hush: number; cell: [number, number, number]; /** Radio de la foto dentro de su trozo. */ fill: number; fly: number; hide?: boolean }
export interface Crew { ring: Shape; slice: number; /** Radio de las medallas. */ size: number; medals: Medal[]; faces: WebGLTexture;
  grow: number; turn: number; /** Quién ha salido, cuánto se hunde su losa y cuánto se enciende. */ pick: number; press: number; glow: number;
  /** Lo doblada que está la aguja. */ needle: number; /** Lo que se apaga todo menos quien ha salido. */ hush: number }
/** Dónde está el centro de una medalla. Al salir, salta de su losa al centro de la mesa. */
export const seat = (size: number, m: Pick<Medal, 'a' | 'size' | 'fly'>, rise: number): V3 => {
  const R = size * m.size, c = Math.cos(rise), q = Math.sin(rise), f = m.fly, hop = Math.sin(Math.PI * Math.min(1, Math.max(0, f))) * 4;
  const on: V3 = [Math.sin(m.a) * REST, 0.86 + R * c, Math.cos(m.a) * REST + 1.2 - R * q], out: V3 = [0, 9.5, 5.2];
  return [on[0] + (out[0] - on[0]) * f, on[1] + (out[1] - on[1]) * f + hop * c, on[2] + (out[2] - on[2]) * f + hop * q];
};
/** La foto, encima de la porcelana y debajo de un cristal: el brillo se mueve según pasa. */
const photo = once((g) => program(g, PARTS, `
attribute vec3 aP; uniform vec4 uAt; uniform float uGrow; varying vec2 vQ; varying vec3 vP; ${CAMERA}
void main(){ vQ = aP.xz; vec3 p = uAt.xyz + vec3(aP.x*uAt.w, aP.z*uAt.w*uCam.x, -aP.z*uAt.w*uCam.y); vP = p*uGrow; gl_Position = seen(vP); }`, `
precision highp float; varying vec2 vQ; varying vec3 vP; uniform sampler2D uFaces; uniform vec4 uCell; uniform float uHush, uFill;
void main(){
  vec4 t = texture2D(uFaces, uCell.xy + vec2(vQ.x*.5 + .5, .5 - vQ.y*.5)*uCell.zw); vec3 c = t.rgb; float r = length(vQ)/uFill;
  float glass = smoothstep(1., .96, r), band = vQ.x*.72 + vQ.y*.7 - .3 + vP.x*.035;
  c += t.a*glass*(.16*smoothstep(.13, .11, abs(band))+ .08*smoothstep(.05, .035, abs(band + .22)) + .1*smoothstep(.55, 1., r)*smoothstep(-.2, .9, vQ.y));
  c *= 1. - .28*glass*smoothstep(.72, 1., r)*smoothstep(.1, 1., vQ.y*.8 - vQ.x*.4 + .3);
  c = mix(c, vec3(dot(c, vec3(.3, .55, .15)))*vec3(.62, .6, .86), uHush*.7)*(1. - uHush*.35);
  gl_FragColor = vec4(c, t.a);
}`));
const leaf = once((g) => new Clay().add(1, 1, (u, v) => [u * 2 - 1, 0, v * 2 - 1], { c: [0, 0, 0] }).bake(g));
/** Lo que hace falta para sortear, además de la mesa. */
const warmCrew = (g: WebGLRenderingContext) => { photo(g); leaf(g); for (const k of ['table', 'coin', 'foot', 'needle', 'arm', 'spindle'] as const) pieces[k](g); };
/** Deja la ruleta de la partida lista para el primer sorteo. */
export async function prepareWheel(g: WebGLRenderingContext) { clay(g); await breath(); warmCrew(g); await compiled(g); }


export type Glow = [V3, V3, V3];
/** La luz de noche, sobre el añil de la partida. */
export const NIGHT: Glow = [[1, 0.99, 1], [0.4, 0.37, 0.86], [0.045, 0.04, 0.3]];
/** La luz de la pared amarilla del inicio. */
export const SUNNY: Glow = [[1, 0.97, 0.88], [0.86, 0.62, 0.2], [0.13, 0.12, 0.42]];
export function drawTable(g: WebGLRenderingContext, s: Table, cam: Camera, glow = SUNNY) {
  const p = clay(g), b = s.bird, y = b.up, put = (k: keyof typeof pieces) => draw(g, pieces[k](g));
  const light = (q: Program) => { g.uniform3fv(q.to('uSky'), glow[0]); g.uniform3fv(q.to('uBack'), glow[1]); g.uniform3fv(q.to('uFloor'), glow[2]); };
  const pose = (q: Program) => {
    g.uniform4f(q.to('uBody'), y, b.tall, b.sway, b.lean); g.uniform4f(q.to('uHead'), b.yaw, b.pitch, b.roll, 0); g.uniform4f(q.to('uTuft'), b.crest[0], b.crest[1], b.crest[2], b.tuck);
    g.uniform4f(q.to('uFly'), ...b.fly, b.size); g.uniform1f(q.to('uJaw'), b.jaw); g.uniform3f(q.to('uHollow'), b.fly[1] > 0.5 ? -20 : 0, 0, 0);
  };
  g.useProgram(p.id); aim(g, p, cam); light(p); pose(p);
  g.activeTexture(g.TEXTURE0); g.bindTexture(g.TEXTURE_2D, loaded(g)); g.uniform1i(p.to('uArt'), 0);
  // Quién da sombra: la cabeza, el pecho y la ficha.
  const h = (at: number, r: number): number[] => [b.fly[0], Math.max(-3, (at + y) * b.size) + b.fly[1], b.fly[2] - at * 0.18, r * b.size];
  g.uniform4fv(p.to('uBall'), [...h(7.4, 5.9), ...h(1.2, 6), 0, 1.2 + s.pawn[0], s.pawn[1], 1.9, 0, COIN + s.pawn[0], s.pawn[1], 2.7]);
  setFeet(g, p, s.die ? [footprint(s.die, 0)] : []);
  g.uniform4f(p.to('uStand'), 0, 0, 0, 0); g.uniform1f(p.to('uHush'), 0);
  const kind = (...a: [number, number, number, number]) => g.uniform4f(p.to('uKind'), ...a);
  g.uniform1f(p.to('uGrow'), s.grow);
  kind(0, 0, 0, 0); g.uniform4f(p.to('uRing'), s.turn, s.press[0], s.press[1], 0); g.uniform4f(p.to('uWave'), s.wave[0], s.wave[1], s.glow[0], s.glow[1]);
  if (s.grow > 0.01) { put('table'); kind(1, 0, 0, 0); put('ring'); }
  kind(3, b.hands[0], b.hands[1], 0); if (b.hands[0] + b.hands[1] > 0.02) put('hands');
  if (s.pawn[0] < 30) { kind(4, 0, 1, 0); g.uniform3f(p.to('uAt'), s.pawn[0], s.pawn[1], s.pawn[2]); put('pawn'); }
  kind(2, 0, 0, 0); put('bird');
  for (const i of [0, 1]) {
    const [up, tilt, arc] = b.brow[i], side = i ? 1 : -1, z = (x: number, q: number) => depth(x * 0.96, Math.min(11.2, q)) + 0.3, cx = side * 2.55 - 0.05, cy = 10.35 + up, w = 1.85, x0 = cx - w, x1 = cx + w, y0 = cy - tilt * side * -1 * w, y1 = cy + tilt * side * -1 * w;
    g.uniform4fv(p.to('uArc'), [x0, y0, z(x0, y0), 0, x1, y1, z(x1, y1), 0.3]); kind(5, cx, cy + arc * 1.7, z(cx, cy + arc) + 0.3); put('brow');
  }
  const e = eye(g);
  g.useProgram(e.id); aim(g, e, cam); light(e); pose(e);
  g.uniform4f(e.to('uLid'), ...b.lid, ...b.low); g.uniform4f(e.to('uGaze'), b.look[0], -b.look[1], 0.4 * b.pupil, 0); g.uniform1f(e.to('uSlant'), b.slant); g.uniform1f(e.to('uGlass'), 0);
  put('eyes');
  return () => { // los cristales van al final, encima de todo lo suyo
    g.useProgram(e.id); g.uniform1f(e.to('uGlass'), 1); g.enable(g.BLEND); g.blendFunc(g.ONE, g.ONE_MINUS_SRC_ALPHA); g.depthMask(false); put('lens'); g.disable(g.BLEND); g.depthMask(true);
  };
}

/** La ruleta de la partida: la mesa, una losa y una medalla por persona, el eje de oro y la aguja delante. */
export function drawWheel(g: WebGLRenderingContext, w: Crew, cam: Camera, glow = NIGHT) {
  const p = clay(g), put = (k: keyof typeof pieces) => draw(g, pieces[k](g)), rise = cam.rise;
  g.useProgram(p.id); aim(g, p, cam);
  g.uniform3fv(p.to('uSky'), glow[0]); g.uniform3fv(p.to('uBack'), glow[1]); g.uniform3fv(p.to('uFloor'), glow[2]);
  g.activeTexture(g.TEXTURE0); g.bindTexture(g.TEXTURE_2D, w.faces); g.uniform1i(p.to('uArt'), 0);
  // Dan sombra el eje, las medallas y, cuando vuela, la de quien sale.
  const won = w.medals[w.pick], at = seat(w.size, won, rise), R = w.size * won.size;
  g.uniform4fv(p.to('uBall'), [0, 4, 0, 2.6, 0, 8.2, 0, 1.7, ...(won.fly > 0.02 ? [...at, R * 0.92] : [0, 0, 0, 0]), 0, 0, 0, 0]);
  setFeet(g, p, []);
  const stand = seat(w.size, { a: 0, size: 1, fly: 0 }, rise);
  g.uniform4f(p.to('uStand'), w.slice, w.size, stand[1], stand[2] - REST);
  const kind = (...a: [number, number, number, number]) => g.uniform4f(p.to('uKind'), ...a), hush = (k: number) => g.uniform1f(p.to('uHush'), k), to = (y: number, z: number) => g.uniform3f(p.to('uAt'), y, z, 1);
  g.uniform1f(p.to('uGrow'), w.grow); g.uniform4f(p.to('uRing'), w.turn, w.pick, w.press, 0); g.uniform4f(p.to('uWave'), 0, 0, w.pick, w.glow);
  hush(w.hush);
  kind(0, 0, 0, 0); put('table'); kind(1, 0, 0, 0); draw(g, w.ring); put('spindle');
  for (const m of w.medals) {
    const [x, y, z] = seat(w.size, m, rise);
    hush(m.hush); kind(6, x, w.size * m.size, 0); to(y, z); put('coin');
    // El pie se queda en su losa cuando ella salta.
    kind(4, Math.sin(m.a) * REST, w.size, 0); to(0, Math.cos(m.a) * REST + 1.2); put('foot');
  }
  hush(0); kind(0, 0, 0, 0); put('arm'); kind(6, 0, 1, w.needle); to(0.9, 24.9); put('needle');
  // Las fotos, de la más lejana a la más cercana.
  const q = photo(g);
  g.useProgram(q.id); aim(g, q, cam); g.uniform1f(q.to('uGrow'), w.grow); g.uniform1i(q.to('uFaces'), 0);
  g.enable(g.BLEND); g.blendFunc(g.ONE, g.ONE_MINUS_SRC_ALPHA); g.depthMask(false);
  for (const m of [...w.medals].sort((a, b) => Math.cos(a.a) - Math.cos(b.a) + (a.fly - b.fly) * 3)) {
    if (m.hide) continue;
    const [x, y, z] = seat(w.size, m, rise), r = w.size * m.size, up = (m.fill < 0.9 ? 0.2 : 0.14) * r;
    g.uniform4f(q.to('uAt'), x, y + up * Math.sin(rise), z + up * Math.cos(rise), (r * 0.86) / m.fill); g.uniform4f(q.to('uCell'), m.cell[0], m.cell[1], m.cell[2], m.cell[2]); g.uniform1f(q.to('uHush'), m.hush); g.uniform1f(q.to('uFill'), m.fill);
    draw(g, leaf(g));
  }
  g.disable(g.BLEND); g.depthMask(true);
}
