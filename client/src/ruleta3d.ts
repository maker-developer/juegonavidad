/**
 * La ruleta de la partida: la mesa del inicio con una losa y una medalla por persona, y un eje de oro en el centro. Las clavijas
 * tropiezan con la aguja, y la foto de quien queda delante salta al centro. A quién le toca lo decide el servidor.
 */
import { REST, crewRing, drawWheel, seat, type Crew, type Medal } from './mesa3d.ts';
import { epoch, project, rgb, type Camera, type V3 } from './estudio.ts';
import { TINTS, FRAMES } from './marcos.ts';
import { clack } from './sound.ts';

const TAU = Math.PI * 2, LAPS = 5;
/** Lo que gira y lo que tarda en ponerse en marcha, en segundos. Lo que sobra hasta la pantalla siguiente es para quien ha salido. */
export const PUSH = 0.24, SPIN = 4.1, SHOWN = PUSH + SPIN + 0.16;
export interface Face { id: string; name: string; color: string; photo: string | null; frame: string | null }
const smooth = (a: number, b: number, x: number) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

/** La parte del giro que lleva hecha en cada momento: arranca de un empujón y se va parando sola. */
const DONE = (() => { const a = [0]; for (let i = 0; i < 400; i++) a.push(a[i] + smooth(0, 0.075, (i + 0.5) / 400) * (1 - (i + 0.5) / 400) ** 1.95); return a.map((x) => x / a[400]); })();
const done = (s: number) => { const k = Math.min(1, Math.max(0, s)) * 400, i = Math.min(399, Math.floor(k)); return DONE[i] + (DONE[i + 1] - DONE[i]) * (k - i); };
/** Un número que sale igual en todas las pantallas. */
const chance = (s: string) => { let h = 2166136261; for (const c of s) h = Math.imul(h ^ c.charCodeAt(0), 16777619); return ((h >>> 0) % 1000) / 1000; };

/* ── Las fotos, todas en una lámina ── */
interface Album { key: string; size: number; ids: string[]; cells: Medal['cell'][]; fill: number[]; sheet: HTMLCanvasElement; texture: WebGLTexture | null; age: number }
let album: Album | null = null;
const keyOf = (f: Face[], side: number) => `${side}|${f.map((p) => [p.id, p.photo, p.color, p.frame, p.name[0]].join()).join('|')}`;
const picture = async (src: string) => { const i = new Image(); i.src = src; await i.decode(); return i; };
/** Se pinta en cuanto se sabe quién juega: al sortear ya está lista. */
export async function paintFaces(faces: Face[], side: number) {
  const key = keyOf(faces, side);
  if (album?.key === key) return;
  const cols = Math.ceil(Math.sqrt(faces.length)), cell = Math.floor(side / cols), sheet = document.createElement('canvas');
  sheet.width = sheet.height = side;
  const x = sheet.getContext('2d')!;
  await document.fonts?.load('700 40px "Fredoka Variable"').catch(() => {});
  const fill: number[] = [], cells: Medal['cell'][] = [];
  await Promise.all(faces.map(async (p, i) => {
    const art = p.frame ? FRAMES[p.frame] : undefined, k = art ? 50 / 86 : 0.97, half = cell / 2, R = half * k, cx = (i % cols) * cell + half, cy = Math.floor(i / cols) * cell + half;
    fill[i] = k; cells[i] = [(cx - half) / side, (cy - half) / side, cell / side];
    const img = p.photo ? await picture(p.photo).catch(() => null) : null, rim = art ? await picture(`data:image/svg+xml,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="-26 -26 172 172" width="${cell}" height="${cell}"><defs>${TINTS}</defs>${art}</svg>`)}`).catch(() => null) : null;
    x.save(); x.beginPath(); x.arc(cx, cy, R, 0, TAU); x.clip();
    const g = x.createLinearGradient(cx, cy - R, cx, cy + R); g.addColorStop(0, `${p.color}`); g.addColorStop(1, p.color); x.fillStyle = g; x.fillRect(cx - R, cy - R, R * 2, R * 2);
    if (img) { const m = Math.min(img.naturalWidth, img.naturalHeight); x.drawImage(img, (img.naturalWidth - m) / 2, (img.naturalHeight - m) / 2, m, m, cx - R, cy - R, R * 2, R * 2); }
    else { x.fillStyle = '#fff'; x.font = `700 ${R}px "Fredoka Variable", system-ui, sans-serif`; x.textAlign = 'center'; x.textBaseline = 'alphabetic'; const c = [...p.name][0]?.toUpperCase() ?? '?', m = x.measureText(c); x.shadowColor = '#0e0a2659'; x.shadowOffsetY = R * 0.05; x.fillText(c, cx, cy + (m.actualBoundingBoxAscent - m.actualBoundingBoxDescent) / 2); }
    x.restore();
    if (rim) x.drawImage(rim, cx - half, cy - half, cell, cell);
  }));
  album = { key, size: side, ids: faces.map((p) => p.id), cells, fill, sheet, texture: null, age: 0 };
}
export const painted = (faces: Face[]) => !!album && faces.every((p) => album!.ids.includes(p.id));
/** Las lleva a la tarjeta gráfica. */
export function uploadFaces(g: WebGLRenderingContext) {
  if (!album || (album.texture && album.age === epoch())) return;
  if (!album.texture || album.age !== epoch()) album.texture = g.createTexture();
  album.age = epoch();
  g.activeTexture(g.TEXTURE1); g.bindTexture(g.TEXTURE_2D, album.texture);
  g.pixelStorei(g.UNPACK_FLIP_Y_WEBGL, false); g.pixelStorei(g.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true);
  g.texImage2D(g.TEXTURE_2D, 0, g.RGBA, g.RGBA, g.UNSIGNED_BYTE, album.sheet); g.generateMipmap(g.TEXTURE_2D);
  g.texParameteri(g.TEXTURE_2D, g.TEXTURE_MIN_FILTER, g.LINEAR_MIPMAP_LINEAR); g.texParameteri(g.TEXTURE_2D, g.TEXTURE_WRAP_S, g.CLAMP_TO_EDGE); g.texParameteri(g.TEXTURE_2D, g.TEXTURE_WRAP_T, g.CLAMP_TO_EDGE);
  g.activeTexture(g.TEXTURE0);
}

/** Persigue su meta, se pasa un poco y vuelve. */
class Pull { v = 0; constructor(public x: number, public to: number, private k: number, private c: number) {} tick(dt: number) { for (let left = dt; left > 1e-6; left -= 1 / 240) { const h = Math.min(left, 1 / 240); this.v += ((this.to - this.x) * this.k - this.v * this.c) * h; this.x += this.v * h; } } }

/** Un sorteo, de principio a fin. */
export class Draw {
  t = 0;
  won = false;
  readonly crew: Crew;
  private n: number;
  private ids: string[];
  private low: boolean[];
  private from: number;
  private rest: number;
  private to: number;
  private off = new Pull(0, 0, 130, 17);
  private grow = new Pull(0.82, 1, 210, 17);
  private fly = new Pull(0, 0, 95, 13);
  private hush = new Pull(0, 0, 70, 16);
  private needle = new Pull(0, 0, 900, 34);
  private shake = new Pull(0, 0, 420, 15);
  private gate = NaN;
  private heard = 0;

  /** `wheel`: quienes juegan; `open`: quienes pueden salir; `target`: quien sale. `seed`: para que en todas las pantallas se pare igual. */
  constructor(g: WebGLRenderingContext, wheel: Face[], open: string[], target: string, seed: string) {
    // Con poca gente cada persona lleva varias losas: la mesa siempre está llena.
    const times = Math.max(1, Math.ceil(8 / wheel.length)), all = Array.from({ length: times }, () => wheel).flat(), slice = TAU / all.length;
    this.ids = all.map((p) => p.id); this.n = all.length; this.low = all.map((p) => !open.includes(p.id));
    const mine = this.ids.map((id, i) => (id === target ? i : -1)).filter((i) => i >= 0), pick = mine[Math.floor(chance(seed) * mine.length)] ?? 0;
    // Se para cerca de una clavija: casi se pasa, o casi no llega. Luego la aguja la acaba de encajar.
    this.to = (chance(`${seed}*`) < 0.5 ? -1 : 1) * (0.2 + 0.2 * chance(`${seed}+`)) * slice;
    this.rest = -pick * slice; this.from = this.rest + this.to + LAPS * TAU;
    const at = album!.ids;
    this.crew = { ring: crewRing(g, all.map((p) => rgb(p.color)), this.low), slice, size: Math.min(4.3, REST * Math.tan(slice / 2) * 0.88), faces: album!.texture!, grow: 0.82, turn: this.from, pick, press: 0, glow: 0, needle: 0, hush: 0,
      medals: all.map((p, i) => ({ a: 0, fly: 0, size: 1, hush: this.low[i] ? 0.85 : 0, cell: album!.cells[at.indexOf(p.id)], fill: album!.fill[at.indexOf(p.id)] })) };
    this.tick(0, true);
  }
  /** Llega de golpe a donde toca: quien entra tarde, o quien no quiere movimiento. */
  skip(t: number) { for (let left = t; left > 1e-6; left -= 1 / 30) this.tick(Math.min(left, 1 / 30), true); }
  tick(dt: number, quiet = false) {
    this.t += dt;
    const { crew, t } = this, { slice, medals } = crew;
    if (!this.won && t >= PUSH + SPIN) { this.won = true; this.off.x = this.to; this.fly.to = 1; this.fly.v = 2; this.hush.to = 1; this.shake.v = 9; }
    if (this.won) { this.off.tick(dt); crew.turn = this.rest + this.off.x; } else crew.turn = this.from + (this.rest + this.to - this.from) * done((t - PUSH) / SPIN);
    // Una clavija que pasa dobla la aguja y la suelta. Despacio, antes la va empujando.
    const at = crew.turn / slice + 0.5, gate = Math.floor(at), passed = Number.isNaN(this.gate) ? 0 : Math.abs(gate - this.gate), speed = passed / Math.max(dt, 1e-3), near = at - gate;
    this.gate = gate;
    if (passed && !this.won) { this.needle.v += Math.min(15, 8 + speed * 0.4); if (!quiet && t - this.heard > 0.045) { this.heard = t; clack(speed > 14 ? 0.09 : 0.2); } }
    this.needle.to = near < 0.2 && !this.won ? ((0.2 - near) / 0.2) * 0.4 : 0;
    for (const x of [this.needle, this.grow, this.fly, this.hush, this.shake]) x.tick(dt);
    crew.needle = this.needle.x; crew.grow = this.grow.x;
    const w = this.fly.x, calm = Math.min(1, Math.max(0, this.hush.x));
    crew.hush = calm * 0.8; crew.press = 0.3 * Math.min(1, Math.max(0, w)); crew.glow = 0.5 * calm;
    medals.forEach((m, i) => { const me = i === crew.pick; m.a = crew.turn + i * slice; m.fly = me ? w : 0; m.size = me ? 1 + (8.1 / crew.size - 1) * w : 1; m.hush = me ? 0 : Math.max(this.low[i] ? 0.85 : 0, calm * 0.85); });
  }
  /** Lo que mide en unidades de la mesa: para saber cuánto cabe. */
  static readonly WIDE = 46.5;
  static readonly TALL = 43;
  /** La cámara baja al empezar y se acerca cuando alguien sale. */
  camera(unit: number, w: number, h: number): Camera {
    const e = 1 - (1 - Math.min(1, this.t / 0.75)) ** 3, z = Math.min(1.1, Math.max(0, this.fly.x)), u = unit * (1 + 0.05 * z);
    return { rise: 1.02 - 0.22 * e, far: 92, unit: u, x: 0, y: -1.6 * u + this.shake.x * u * 0.12, w, h };
  }
  draw(g: WebGLRenderingContext, cam: Camera) {
    g.viewport(0, 0, cam.w, cam.h); g.clearColor(0, 0, 0, 0); g.clear(g.COLOR_BUFFER_BIT | g.DEPTH_BUFFER_BIT); g.enable(g.DEPTH_TEST);
    drawWheel(g, this.crew, cam);
  }
  /** Dónde ha quedado la foto de quien sale: el centro y el radio, en píxeles del lienzo. */
  spot(cam: Camera): V3 { const m = this.crew.medals[this.crew.pick], [x, y, k] = project(cam, seat(this.crew.size, m, cam.rise)); return [x + cam.w / 2 + cam.x, y + cam.h / 2 + cam.y, this.crew.size * m.size * 0.86 * k * cam.unit]; }
  free(g: WebGLRenderingContext) { g.deleteBuffer(this.crew.ring.v); g.deleteBuffer(this.crew.ring.i); }
}
