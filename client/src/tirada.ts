/**
 * La tirada: dados que caen, botan, ruedan y chocan de verdad. Primero se calcula entera, y después se pintan los puntos de modo que
 * la cara que queda arriba sea la que decidió el servidor. Medidas en medios dados: la mesa es y = 0 y un dado quieto está en y = 1.
 */
import { blend, cross, dot, matrix, mul, spun, turn, unit, type Quat, type V3 } from './estudio.ts';

export interface Pose { p: V3; q: Quat }
export interface Roll { poses: Pose[][]; /** Segundos hasta que se quedan quietos. */ time: number; /** Hacia dónde apunta, en cada dado, la cara que quedó arriba. */ up: V3[]; hits: { t: number; k: number }[] }
export interface Start { p: V3; v: V3; q: Quat; w: V3 }

const STEP = 1 / 240, FPS = 60, G = 68, ROUND = 0.3, ARM = 1 - ROUND, INERTIA = 2 / 3;
const CORNERS: V3[] = [0, 1, 2, 3, 4, 5, 6, 7].map((i) => [i & 1 ? ARM : -ARM, i & 2 ? ARM : -ARM, i & 4 ? ARM : -ARM]);

export const random = (seed: number) => () => { seed = (seed + 0x6d2b79f5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
/** El eje del dado que mira más hacia arriba. */
function top(q: Quat): V3 {
  const m = matrix(q), r = [m[1], m[4], m[7]], i = [0, 1, 2].reduce((a, b) => (Math.abs(r[b]) > Math.abs(r[a]) ? b : a), 0);
  return [0, 1, 2].map((k) => (k === i ? Math.sign(r[i]) : 0)) as V3;
}
/** El giro que falta para que esa cara quede plana. */
function level(q: Quat): Quat {
  const [x, y, z] = spun(matrix(q), top(q)), s = Math.hypot(x, z);
  return s < 1e-6 ? q : unit(mul(turn(-z, 0, x, Math.atan2(s, y)), q));
}

type Body = { p: V3; v: V3; q: Quat; w: V3 };
/** Hasta dónde llega el tapete: ahí está el borde, y los dados rebotan. */
const WALL = [3.5, 0, 3.6];
/** `guide` empuja el dado en cada paso; sin ella, la mesa es apenas honda y los dados terminan hacia el centro. */
function run(start: Start[], limit: number, guide?: (d: Body) => void): Roll | null {
  const b = start.map((s) => ({ p: [...s.p] as V3, v: [...s.v] as V3, q: [...s.q] as Quat, w: [...s.w] as V3, still: 0, hit: -1 }));
  const poses: Pose[][] = [], hits: Roll['hits'] = [];
  for (let n = 0, t = 0; t < limit; n++, t += STEP) {
    if (n % (240 / FPS) === 0) poses.push(b.map((d) => ({ p: [...d.p] as V3, q: [...d.q] as Quat })));
    for (const d of b) {
      if (d.still > 0.05) continue;
      d.v[1] -= G * STEP;
      if (guide) guide(d);
      else if (d.p[1] < 2) { d.v[0] -= d.p[0] * 3 * STEP; d.v[2] -= d.p[2] * 5 * STEP; }
      for (let i = 0; i < 3; i++) d.p[i] += d.v[i] * STEP;
      if (!guide) for (const i of [0, 2]) if (Math.abs(d.p[i]) > WALL[i] && d.p[i] * d.v[i] > 0) {
        if (Math.abs(d.v[i]) > 4) hits.push({ t, k: Math.min(0.7, Math.abs(d.v[i]) / 26) });
        d.v[i] *= -0.5; d.w[2 - i] *= -0.4; d.p[i] = Math.sign(d.p[i]) * WALL[i];
      }
      const [wx, wy, wz] = d.w;
      d.q = unit(mul(turn(wx, wy, wz, Math.hypot(wx, wy, wz) * STEP), d.q));
      const m = matrix(d.q);
      let deep = 0, touch = false;
      const arms = CORNERS.map((c) => spun(m, c));
      for (const a of arms) {
        const under = d.p[1] + a[1] - ROUND;
        if (under > 0) continue;
        deep = Math.max(deep, -under);
        const c: V3 = [a[0], a[1] - ROUND, a[2]];
        const u: V3 = [d.v[0] + d.w[1] * c[2] - d.w[2] * c[1], d.v[1] + d.w[2] * c[0] - d.w[0] * c[2], d.v[2] + d.w[0] * c[1] - d.w[1] * c[0]];
        if (u[1] >= 0) continue;
        touch = true;
        const bounce = Math.min(0.46, Math.max(0, (-u[1] - 1.6) * 0.09));
        const jn = (-(1 + bounce) * u[1]) / (1 + (c[0] * c[0] + c[2] * c[2]) / INERTIA);
        const slide = Math.hypot(u[0], u[2]) || 1e-9, dx = -u[0] / slide, dz = -u[2] / slide;
        const cross: V3 = [c[1] * dz - 0, c[2] * dx - c[0] * dz, -c[1] * dx];
        const jt = Math.min(0.42 * jn, slide / (1 + (cross[0] ** 2 + cross[1] ** 2 + cross[2] ** 2) / INERTIA));
        const j: V3 = [dx * jt, jn, dz * jt];
        for (let i = 0; i < 3; i++) d.v[i] += j[i];
        d.w[0] += (c[1] * j[2] - c[2] * j[1]) / INERTIA; d.w[1] += (c[2] * j[0] - c[0] * j[2]) / INERTIA; d.w[2] += (c[0] * j[1] - c[1] * j[0]) / INERTIA;
        if (-u[1] > 3.5 && t - d.hit > 0.06) { hits.push({ t, k: Math.min(1, -u[1] / 24) }); d.hit = t; }
      }
      d.p[1] += deep * 0.8;
      if (touch) { const k = Math.exp(-2.6 * STEP); for (let i = 0; i < 3; i++) { d.w[i] *= k; if (i !== 1) d.v[i] *= k; } }
      const slow = Math.hypot(...d.v) < 0.9 && Math.hypot(...d.w) < 1.1 && Math.max(...[m[1], m[4], m[7]].map(Math.abs)) > 0.985 && d.p[1] < 1.06;
      d.still = slow ? d.still + STEP : 0;
    }
    if (b.length === 2) {
      const [x, y] = b, d = [0, 1, 2].map((i) => y.p[i] - x.p[i]), l = Math.hypot(...d) || 1, gap = l - 2.62;
      if (gap < 0) {
        const near = d.reduce((s, v, i) => s + (v / l) * (y.v[i] - x.v[i]), 0);
        for (let i = 0; i < 3; i++) {
          const n1 = d[i] / l, push = (near < 0 ? -near * 0.7 : 0) + -gap * 5;
          if (i !== 1 || l < 1.8) { x.v[i] -= n1 * push; y.v[i] += n1 * push; }
        }
        x.still = y.still = 0;
        if (near < -5) hits.push({ t, k: Math.min(1, -near / 26) });
      }
    }
    if (b.every((d) => d.still > 0.05)) {
      // El último asentamiento: de casi plano a plano del todo.
      const from = b.map((d) => ({ p: [...d.p] as V3, q: d.q }));
      for (let i = 1; i <= 5; i++) poses.push(from.map((f) => ({ p: [f.p[0], f.p[1] + (1 - f.p[1]) * (i / 5), f.p[2]] as V3, q: blend(f.q, level(f.q), i / 5) })));
      return { poses, time: poses.length / FPS, up: b.map((d) => top(d.q)), hits };
    }
  }
  return null;
}

const spin = (r: () => number): Quat => unit([r() - 0.5, r() - 0.5, r() - 0.5, r() - 0.5]);
/** Prueba varias tiradas y se queda con la que mejor cae: a tiempo, cerca del centro, sin montarse y con las caras casi de frente. */
export function throwDice(n: number, seed: number, from: { vx: number; vy: number; vz: number; q?: Quat[] } & ({ x: number; y: number; z: number; p?: undefined } | { p: V3[] }), best = 1.32): Roll {
  const r = random(seed), start = Date.now();
  let win: Roll | null = null, score = Infinity;
  for (let k = 0; k < 40 && (!win || (k < 14 && Date.now() - start < 9)); k++) {
    const kick = 0.8 + r() * 0.45;
    const roll = run(Array.from({ length: n }, (_, i) => {
      const side = n === 1 ? 0 : i ? 1 : -1;
      const v: V3 = [from.vx * kick + side * (0.6 + r() * 1.4), from.vy * (0.9 + r() * 0.25), from.vz * kick + (r() - 0.5) * 3];
      // Gira en el sentido en que avanza, con algo de desorden.
      return { p: from.p ? from.p[i] : [from.x + side * 1.6, from.y + (i ? 0.7 : 0), from.z], v, q: from.q?.[i] ?? spin(r), w: [v[2] * 0.7 + (r() - 0.5) * 15 - 5, (r() - 0.5) * 9, -v[0] * 0.75 + (r() - 0.5) * 11] as V3 };
    }), 2.6);
    if (!roll) continue;
    const end = roll.poses[roll.poses.length - 1];
    const skew = end.reduce((s, d) => { const m = matrix(d.q), a = Math.abs(((Math.atan2(m[2], m[0]) + Math.PI * 2.25) % (Math.PI / 2)) - Math.PI / 4); return s + Math.abs(Math.PI / 4 - a - 0.3) * 0.7; }, 0);
    // Uno al lado del otro: si uno queda delante, tapa al otro y al letrero.
    const gap = n === 2 ? Math.abs(Math.abs(end[0].p[0] - end[1].p[0]) - 3.4) + Math.max(0, Math.abs(end[0].p[2] - end[1].p[2]) - 0.6) * 2.4 : 0;
    const off = Math.abs(end.reduce((s, d) => s + d.p[0], 0) / n) * 0.35 + Math.abs(end.reduce((s, d) => s + d.p[2], 0) / n) * 0.35;
    const s = Math.max(0, roll.time - best) * 12 + Math.max(0, best - 0.3 - roll.time) * 8 + skew + gap + off;
    if (s < score) { score = s; win = roll; }
  }
  if (!win) return still(n, 0);
  // Lo que se quedó lejos del centro se corrige repartido por el camino: no se nota.
  const end = win.poses[win.poses.length - 1], last = win.poses.length - 1, x = end.reduce((s, d) => s + d.p[0], 0) / n, z = end.reduce((s, d) => s + d.p[2], 0) / n;
  win.poses.forEach((f, i) => { const k = Math.min(1, i / last / 0.8), e = k * k * (3 - 2 * k); f.forEach((d) => { d.p[0] -= x * e; d.p[2] -= z * e; }); });
  return win;
}

/** La vuelta a la mesa del inicio: el dado sale de donde está, corre por la pista alrededor de la cotorra y se para en `goal`. Los ángulos van de quien mira hacia la derecha. */
export function lap(from: Pose, seed: number, track: { r: number; slack: number; goal: number }): Roll {
  const r = random(seed), { slack } = track, R = track.r;
  let win: Roll | null = null, score = Infinity;
  for (let k = 0; k < 10; k++) {
    let at = Math.atan2(from.p[0], from.p[2]);
    const A = 21 + r() * 5, go = Math.sqrt(2 * A * (track.goal - at) * R) * 0.94, out = Math.sin(at), front = Math.cos(at);
    const roll = run([{ p: from.p, q: from.q, v: [front * go, 13 + r() * 4, -out * go], w: [-out * go * 0.5 + (r() - 0.5) * 12, (r() - 0.5) * 8, -front * go * 0.5 + (r() - 0.5) * 12] }], 3.2, (d) => {
      const far = Math.hypot(d.p[0], d.p[2]), nx = d.p[0] / far, nz = d.p[2] / far, now = Math.atan2(nx, nz);
      at += Math.atan2(Math.sin(now - at), Math.cos(now - at));
      let on = d.v[0] * nz - d.v[2] * nx, off = d.v[0] * nx + d.v[2] * nz;
      const e = far - R, left = (track.goal - at) * R;
      // La pista tiene dos paredes. Entre ellas el dado va suelto.
      if (Math.abs(e) > slack) { const k = e - Math.sign(e) * slack; d.p[0] -= nx * k * 0.3; d.p[2] -= nz * k * 0.3; if (off * e > 0) off *= -0.3; }
      off -= off * 2 * STEP;
      if (left > 1.2 && d.p[1] < 1.9) on += (Math.sqrt(2 * A * left) - on) * 9 * STEP;
      const turned = (on / far) * STEP, c = Math.cos(turned), s = Math.sin(turned), [ax, az] = [nx * c + nz * s, nz * c - nx * s];
      d.v[0] = az * on + ax * off; d.v[2] = -ax * on + az * off;
      const [wx, , wz] = d.w; d.w[0] = wx * c + wz * s; d.w[2] = wz * c - wx * s;
    });
    if (!roll) continue;
    const { p } = roll.poses[roll.poses.length - 1][0], miss = Math.atan2(p[0], p[2]) - track.goal, off = Math.abs(Math.atan2(Math.sin(miss), Math.cos(miss)));
    const s = off * 9 + Math.abs(roll.time - 1.95) * 2;
    if (s < score) { score = s; win = roll; }
  }
  return win ?? { ...still(1), poses: [[from]], up: [top(from.q)] };
}

/** Quietos, como quedan sobre la mesa. */
export function still(n: number, seed = 0): Roll {
  const yaw = [[0.42, -0.36], [-0.32, 0.4], [0.3, 0.52]][seed % 3];
  return { poses: [Array.from({ length: n }, (_, i) => ({ p: [n === 1 ? 0 : i ? 1.72 : -1.72, 1, i ? -0.28 : 0.28] as V3, q: turn(0, 1, 0, yaw[i]) }))], time: 0, up: Array.from({ length: n }, () => [0, 1, 0] as V3), hits: [] };
}
export function poseAt(r: Roll, t: number): Pose[] {
  const x = Math.min(r.poses.length - 1, Math.max(0, t * FPS)), i = Math.floor(x), a = r.poses[i], b = r.poses[Math.min(i + 1, r.poses.length - 1)];
  return a.map((d, k) => ({ p: d.p.map((v, j) => v + (b[k].p[j] - v) * (x - i)) as V3, q: blend(d.q, b[k].q, x - i) }));
}

/** El dado de siempre: las caras opuestas suman siete, y 1, 2 y 3 giran como en los de verdad. */
const FACE: [V3, number][] = [[[0, 0, 1], 1], [[0, 0, -1], 6], [[0, 1, 0], 2], [[0, -1, 0], 5], [[1, 0, 0], 3], [[-1, 0, 0], 4]];

/** De aquí en adelante no son puntos sino letras. */
export const LETTER = 10;
export const ABC = 'ABCDEFGHJLMNOPRSTV';
export const asDie = (letter: string) => LETTER + Math.max(0, ABC.indexOf(letter));
/** En las letras, además de cuál va en cada lado hay que decidir hacia dónde mira: la de arriba y las de frente, derechas. */
function spell(up: V3, q: Quat, value: number): number[] {
  const m = matrix(q);
  return [0, 1, 2, 3, 4, 5].map((i) => {
    const sign = i < 3 ? 1 : -1, side = (k: number, s: number): V3 => [0, 1, 2].map((j) => (j === (i + k) % 3 ? s : 0)) as V3, [x, y] = [spun(m, side(1, sign)), spun(m, side(2, 1))], top = dot(side(0, sign), up) > 0.5;
    // Los cuatro cuartos de vuelta: hacia dónde queda la derecha de la letra, y hacia dónde su parte de arriba.
    const turns = [[x, y], [y, x.map((v) => -v)], [x.map((v) => -v), y.map((v) => -v)], [y.map((v) => -v), x]].map(([right, high]) => (top ? right[0] : high[1]));
    return LETTER + ((value - LETTER + (top ? 0 : 3 + i * 2)) % ABC.length) * 4 + turns.indexOf(Math.max(...turns));
  });
}
/** Lo que lleva cada lado (+x +y +z, −x −y −z) para que el que mira hacia `up` lleve `value`. `q`: cómo va a quedar puesto. */
export const paint = (up: V3, q: Quat, value: number) => (value < LETTER ? label(up, value) : spell(up, q, value));

/** Qué número va en cada lado (+x +y +z, −x −y −z) para que `up` lleve `value`. */
export function label(up: V3, value: number): number[] {
  const from = FACE.find(([, v]) => v === value)![0], side = FACE.find(([a]) => dot(a, from) === 0)![0], third = cross(from, side);
  const e: V3 = Math.abs(up[0]) ? [0, 1, 0] : [1, 0, 0], g = cross(up, e);
  return ([[1, 0, 0], [0, 1, 0], [0, 0, 1], [-1, 0, 0], [0, -1, 0], [0, 0, -1]] as V3[]).map((a) => {
    const c = [0, 1, 2].map((i) => dot(a, up) * from[i] + dot(a, e) * side[i] + dot(a, g) * third[i]) as V3;
    return FACE.find(([f]) => dot(f, c) > 0.5)![1];
  });
}
