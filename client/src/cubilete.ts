/**
 * El cubilete: una sola tirada que pasa de pantalla en pantalla. Los dados que se agitan en la mano son los mismos que vuelan, botan y quedan
 * quietos en la siguiente. El número lo decide el servidor: se pinta en el aire, cuando ya van girando.
 */
import { drawDice, drawShade, hasLetters, warmDice, warmLetters, type Die } from './dado3d.ts';
import { breath, compiled, linear, mul, rgb, sheet, studio, turn, unit, type Camera, type V3 } from './estudio.ts';
import { clack } from './sound.ts';
import { LETTER, paint, poseAt, still, throwDice, type Pose, type Roll } from './tirada.ts';
import { calm } from './transicion.ts';

const RISE = 0.62, FAR = 17;
/** La luz del tapete añil y la del amarillo de «te toca a ti». */
const NIGHT = { light: ['#ffffff', '#a9a4ee', '#3b3796'].map(linear), ink: rgb('#0e0a26') }, SUN = { light: ['#fff6df', '#ffd979', '#d58a1c'].map(linear), ink: rgb('#5a2c00') };
const mix = (a: V3, b: V3, t: number) => a.map((x, i) => x + (b[i] - x) * t) as V3;
const ease = (t: number) => { t = Math.min(1, Math.max(0, t)); return t * t * (3 - 2 * t); };
/** Aparecen creciendo y se pasan un poco. */
const pop = (t: number) => { t = Math.min(1, Math.max(0, t / 0.36)) - 1; return Math.max(0.001, 1 + 2.7 * t * t * t + 1.7 * t * t); };
/** Moverse por la pantalla sin acercarse ni alejarse: `x` hacia la derecha y `y` hacia abajo, en medios dados. */
const across = (x: number, y: number): V3 => [x, -y * Math.cos(RISE), y * Math.sin(RISE)];
/** Lo que tardan en subir desde el dedo, a qué altura llegan, y lo que tarda una pantalla en colocarse. */
const AIR = 0.28, HOVER = 5.4, SETTLE = 700;

let weak = false;
export const can3d = () => !weak && !document.documentElement.classList.contains('viejo') && !!studio() && !studio()!.isContextLost();
/** Se dejan compilados al entrar en la partida: hacerlo en la primera tirada daría un tirón. */
export async function warmCup() {
  if (!can3d()) return;
  const g = studio()!;
  try { warmDice(g); await breath(30); await compiled(g); } catch { weak = true; }
}

/** Con el dado de letras hay que traer además las letras. */
export async function warmAbc() {
  if (!can3d()) return;
  const g = studio()!;
  try { await warmLetters(g); await breath(30); await compiled(g); } catch { blank = true; }
}
let blank = false;
/** ¿Se puede ver esto en 3D ahora mismo? */
export const canShow = (values: number[]) => can3d() && (values[0] < LETTER || (hasLetters() && !blank));

const FLAT = [0, 0, 0, 1] as const;
interface Spot { x: number; y: number; u: number }
interface Hand { x: number; y: number; vx: number; vy: number }
class Cup {
  private box: HTMLElement | null = null;
  private main!: HTMLElement;
  private lost = () => {};
  private mode: 'mano' | 'aire' | 'rueda' | 'quieto' = 'quieto';
  private count = 0;
  private values: number[] | null = null;
  private pose: Pose[] = [];
  private faces: number[][] = [];
  private next: { faces: number[][]; at: number } | null = null;
  private grip: Hand[] = [];
  /** A dónde lleva el dedo los dados, en píxeles. Sin dedo, vuelven solos. */
  private finger: [number, number] | null = null;
  private shaken = 0;
  private air: { at: number; from: V3[]; v: V3[]; spin: V3[] } | null = null;
  private roll: { path: Roll; at: number; heard: number } | null = null;
  private own = false;
  private quiet = false;
  /** Su sitio en esta pantalla y dónde estaban en la anterior: van de uno a otro sin saltar. */
  private seat: Spot = { x: 0, y: 0, u: 1 };
  private was: Spot | null = null;
  private since = 0;
  private born = 0;
  private seen = -1e9;
  private tone = 0;
  private toneTo = 0;
  private t = 0;
  private raf = 0;
  private last = 0;
  private dirty = false;
  private frame = { x: 0, y: 0, css: '' };
  private fine = Math.min(2.5, globalThis.devicePixelRatio || 1);
  private late: number[] = [];

  show(box: HTMLElement, mode: 'mano' | 'rueda' | 'quieto', values: number[], lost: () => void) {
    const now = performance.now(), fresh = now - this.seen > 900 || values.length !== this.count, held = this.mode, near = box.closest('.centro, .clara');
    this.was = fresh ? null : this.now(now);
    this.box = box; this.main = box.closest('main')!; this.lost = lost; this.count = values.length; this.since = now; this.quiet = calm();
    this.main.append(sheet);
    this.toneTo = near?.classList.contains('clara') ? 1 : 0;
    if (fresh) { this.tone = this.toneTo; this.pose = []; this.air = this.roll = this.next = null; this.born = mode === 'rueda' ? -1e9 : now; }
    if (mode === 'mano') {
      this.mode = 'mano'; this.own = false; this.finger = null; this.roll = this.air = null; this.values = null;
      this.grip = values.map(() => ({ x: 0, y: 0, vx: 0, vy: 0 }));
      this.faces = values.map((v) => paint([0, 1, 0], [...FLAT], v));
    } else if (mode === 'rueda' && !this.quiet) {
      this.values = values;
      // Si ya van por el aire, caen desde ahí. Si estaban en la mesa o en la mano, saltan. Y si no había, entran por la izquierda.
      if (fresh) this.launch(now, { x: -10.5, y: 3.4, z: 2.5, vx: 16, vy: 7, vz: -3 });
      else if (held !== 'aire') this.launch(now, { p: this.pose.map((d) => d.p), q: this.pose.map((d) => d.q), vx: 1.5, vy: 20, vz: -1 });
    } else if (held !== 'rueda' && held !== 'quieto' || fresh || this.values?.join() !== values.join()) {
      this.mode = 'quieto'; this.own = false; this.values = values; this.roll = this.air = this.next = null;
      this.pose = still(this.count).poses[0]; this.faces = values.map((v, i) => paint([0, 1, 0], this.pose[i].q, v));
    }
    const watch = 'ResizeObserver' in window ? new ResizeObserver(() => { this.dirty = true; this.wake(); }) : null;
    watch?.observe(this.main); watch?.observe(box);
    this.last = 0; this.beat(now);
    return () => { watch?.disconnect(); if (this.box !== box) return; this.seen = performance.now(); cancelAnimationFrame(this.raf); this.raf = 0; this.box = null; sheet.remove(); };
  }

  /** El dedo: cuánto se ha movido desde que los agarró. */
  hold(x: number | null, y = 0) { this.finger = x === null ? null : [x, y]; this.wake(); }
  /** Los suelta con la velocidad del dedo, en píxeles por segundo. */
  toss(vx: number, vy: number) {
    if (this.mode !== 'mano' || !this.box) return;
    this.finger = null;
    if (this.quiet) return;
    const u = this.seat.u, cap = (v: number) => Math.max(-34, Math.min(34, v / u));
    const v = Math.hypot(vx, vy) < 160 ? [0, 22, -3] : across(cap(vx), cap(vy));
    this.air = { at: performance.now(), from: this.pose.map((p) => p.p), v: this.pose.map((_, i) => [v[0] + (this.count > 1 ? (i ? 2 : -2) : 0), v[1] + i * 2, v[2]]), spin: this.pose.map((_, i) => [-12 - i * 3 + v[1] * 0.12, 5 - i * 9, (v[0] >= 0 ? -10 : 10) - v[0] * 0.2]) };
    this.mode = 'aire'; this.own = true; this.wake();
  }
  private launch(now: number, from: Parameters<typeof throwDice>[2]) {
    const path = throwDice(this.count, (Math.random() * 1e9) | 0, from, 1.2);
    this.roll = { path, at: now, heard: 0 }; this.air = null;
    this.next = { faces: this.values!.map((v, i) => paint(path.up[i], path.poses[path.poses.length - 1][i].q, v)), at: this.mode === 'rueda' || this.mode === 'aire' || !this.pose.length ? 0 : now + 170 };
    this.mode = 'rueda';
  }

  private measure() {
    const r = this.box!.getBoundingClientRect(), u = parseFloat(getComputedStyle(this.box!).fontSize) * 1.9;
    // La mesa va algo más abajo, para que lo que quede en el medio sean los dados. En la mano, que flotan, más todavía.
    this.seat = { x: r.left + r.width / 2, y: r.top + r.height / 2 + (this.mode === 'mano' ? 1.75 : 0.72) * u, u };
  }
  private now(t: number): Spot {
    const s = this.seat, w = this.was, k = ease((t - this.since) / 380);
    return w && k < 1 ? { x: w.x + (s.x - w.x) * k, y: w.y + (s.y - w.y) * k, u: w.u + (s.u - w.u) * k } : s;
  }
  /** El lienzo: toda la pantalla mientras vuelan; quietos, lo justo. */
  private fit(wide: boolean) {
    const m = this.main.getBoundingClientRect(), { x, y, u } = this.seat, half = u * (this.count > 1 ? 6 : 4.4), f = this.fine;
    const x0 = Math.max(0, m.left, wide ? 0 : x - half), y0 = Math.max(0, m.top, wide ? 0 : y - u * 5), x1 = Math.min(innerWidth, m.right, wide ? 1e9 : x + half), y1 = Math.min(innerHeight, m.bottom, wide ? 1e9 : y + u * 4);
    const w = Math.max(1, Math.round((x1 - x0) * f)), h = Math.max(1, Math.round((y1 - y0) * f));
    if (sheet.width !== w || sheet.height !== h) { sheet.width = w; sheet.height = h; }
    const css = `position:absolute;z-index:5;pointer-events:none;left:${x0 - m.left}px;top:${y0 - m.top}px;width:${w / f}px;height:${h / f}px`;
    if (css !== sheet.style.cssText) sheet.style.cssText = css;
    this.frame = { x: x0, y: y0, css };
  }

  wake() { if (!this.raf && this.box) { this.last = 0; this.raf = requestAnimationFrame((t) => this.beat(t)); } }
  private beat(t: number) {
    this.raf = 0;
    if (!this.box) return;
    const g = studio();
    if (!g || g.isContextLost()) { weak = true; this.lost(); return; }
    const now = performance.now(), dt = this.last ? Math.min(0.05, (t - this.last) / 1000) : 1 / 60, moving = now - this.since < SETTLE, wide = () => moving || !!this.finger || this.mode === 'aire' || this.mode === 'rueda';
    // Si el aparato no llega, menos puntos. Si ni así, la próxima vez salen los planos.
    if (this.last && wide() && !navigator.webdriver && this.late.push(t - this.last) === 20) {
      const mean = this.late.reduce((a, b) => a + b) / 20; this.late = [];
      if (mean > 40) { if (this.fine > 0.8) this.fine *= 0.7; else weak = true; }
    }
    this.last = t;
    if (moving || this.dirty) { this.dirty = false; this.measure(); }
    const again = this.tick(now, dt) || moving;
    this.fit(wide());
    this.paint(g, now);
    if (again) this.raf = requestAnimationFrame((n) => this.beat(n));
  }

  private tick(now: number, dt: number): boolean {
    if (!this.quiet) this.t += dt;
    this.tone += (this.toneTo - this.tone) * Math.min(1, dt * 9);
    if (this.next && now >= this.next.at) { this.faces = this.next.faces; this.next = null; }
    if (this.mode === 'mano') {
      const { u } = this.seat, [fx, fy] = this.finger ?? [0, 0];
      this.pose = this.grip.map((h, i) => {
        const side = this.count > 1 ? (i ? 1 : -1) : 0, k = i ? 420 : 620, c = i ? 27 : 36, was = h.vx;
        for (let left = dt; left > 1e-6; left -= 1 / 240) { const s = Math.min(left, 1 / 240); h.vx += ((fx / u - h.x) * k - h.vx * c) * s; h.vy += ((fy / u - h.y) * k - h.vy * c) * s; h.x += h.vx * s; h.y += h.vy * s; }
        // Al agitarlos suenan.
        if (this.finger && Math.sign(was) !== Math.sign(h.vx) && Math.abs(was - h.vx) > 5 && now - this.shaken > 90) { this.shaken = now; clack(0.09); navigator.vibrate?.(6); }
        const p = across(h.x, h.y), t = this.t * 1.7 + i * 2.1;
        const q = mul(turn(1, 0, 0, h.y * 0.34 + 0.1 * Math.sin(t)), mul(turn(0, 0, 1, -h.x * 0.34), turn(0, 1, 0, (side || 0.8) * 0.5 + 0.22 * Math.sin(t * 0.6))));
        return { p: [side * 1.78 + p[0], 2.35 + (this.finger ? 0.5 : 0) + 0.24 * Math.sin(t * 1.15) + p[1], p[2]] as V3, q: unit(q) };
      });
      return !this.quiet || !!this.finger || this.grip.some((h) => Math.hypot(h.x, h.y, h.vx, h.vy) > 0.01);
    }
    if (this.mode === 'aire') {
      const a = this.air!, s = (now - a.at) / 1000, k = Math.min(1, s / AIR), k2 = k * k, k3 = k2 * k;
      // Del dedo a lo alto, llegando casi parados. Si el servidor tarda, siguen arriba dando vueltas.
      this.pose = this.pose.map((d, i) => {
        const end: V3 = [this.count > 1 ? (i ? 1.6 : -1.6) : 0, HOVER + (i ? 0.7 : 0), 0.4];
        const p = end.map((e, j) => (2 * k3 - 3 * k2 + 1) * a.from[i][j] + (k3 - 2 * k2 + k) * AIR * a.v[i][j] + (3 * k2 - 2 * k3) * e) as V3;
        p[1] += Math.sin(Math.max(0, s - AIR) * 5 + i) * 0.25 * Math.min(1, Math.max(0, s - AIR) * 3);
        const [x, y, z] = a.spin[i];
        return { p, q: unit(mul(turn(x, y, z, Math.hypot(x, y, z) * dt), d.q)) };
      });
      if (this.values && s >= AIR) this.launch(now, { p: this.pose.map((d) => d.p), q: this.pose.map((d) => d.q), vx: Math.max(-4, Math.min(4, a.v[0][0] || 1.5)), vy: -3, vz: -2.5 });
      return true;
    }
    if (this.roll) {
      const { path } = this.roll, s = (now - this.roll.at) / 1000;
      this.pose = poseAt(path, s);
      while (this.roll.heard < path.hits.length && path.hits[this.roll.heard].t <= s) { const h = path.hits[this.roll.heard++]; clack(0.34 * h.k); if (this.own && h.k > 0.25) navigator.vibrate?.(Math.round(6 + h.k * 12)); }
      if (s < path.time) return true;
      this.roll = null; this.mode = 'quieto';
    }
    return !!this.next || Math.abs(this.toneTo - this.tone) > 0.01;
  }

  private paint(g: WebGLRenderingContext, now: number) {
    const { x, y } = this.frame, { width: w, height: h } = sheet, s = this.now(now), f = this.fine;
    const cam: Camera = { rise: RISE, far: FAR, unit: s.u * f, x: (s.x - x) * f - w / 2, y: (s.y - y) * f - h / 2, w, h };
    g.viewport(0, 0, w, h); g.clearColor(0, 0, 0, 0); g.clear(g.COLOR_BUFFER_BIT | g.DEPTH_BUFFER_BIT); g.enable(g.DEPTH_TEST);
    const dice: Die[] = this.pose.map((d, i) => { const size = this.quiet ? 1 : pop((now - this.born) / 1000 - i * 0.07); return { q: d.q, p: [d.p[0], this.mode === 'quieto' ? d.p[1] - 1 + size : d.p[1], d.p[2]], size, faces: this.faces[i] }; });
    // Lejos de la mesa no hay sombra.
    const off = this.mode === 'mano' ? Math.hypot(this.grip[0].x, this.grip[0].y) : this.mode === 'aire' ? 4 * (1 - ease((now - this.air!.at) / 1000 / AIR)) : 0;
    if (off < 4) drawShade(g, dice, cam, mix(NIGHT.ink, SUN.ink, this.tone), 0.85 * (1 - off / 4));
    drawDice(g, dice, cam, (p) => { (['uSky', 'uBack', 'uFloor'] as const).forEach((n, i) => g.uniform3fv(p.to(n), mix(NIGHT.light[i], SUN.light[i], this.tone))); });
  }
}
export const cup = new Cup();
if (typeof document !== 'undefined') {
  document.addEventListener('visibilitychange', () => cup.wake());
  sheet.addEventListener('webglcontextrestored', () => cup.wake());
}
