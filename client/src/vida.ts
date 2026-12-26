/** Lo que se mueve en la mesa del inicio: muelles, gestos, mirada, la vuelta del dado y la entrada de la cotorra. No sabe nada de la página. */
import { matrix, project, spun, turn, type Camera, type V3 } from './estudio.ts';
import { COIN, REST, RISE, SLICES, calmBird, type Table } from './mesa3d.ts';
import { label, lap, poseAt, type Pose, type Roll } from './tirada.ts';

export type Mood = 'pilla' | 'feliz' | 'susto' | 'duerme';

/** Persigue su meta, se pasa un poco y vuelve. */
class Spring {
  v = 0; to: number;
  constructor(public x: number, public k = 170, public c = 17) { this.to = x; }
  tick(dt: number) { this.v += ((this.to - this.x) * this.k - this.v * this.c) * dt; this.x += this.v * dt; }
  set(x: number) { this.x = this.to = x; this.v = 0; }
}
const spring = (k: number, c: number) => (x: number) => new Spring(x, k, c);

/** Cada gesto, en números. Al cambiar de uno a otro todo pasa por en medio. */
const FACE: Record<Mood, { lid: number[]; low: number; slant: number; pupil: number; jaw: number; brow: number[]; tuft: number }> = {
  pilla: { lid: [0.44, 0.34], low: 0, slant: 0.12, pupil: 1, jaw: 0, brow: [-0.05, 0.1, 0.55, 0.55, 0.06, 0.85], tuft: 0 },
  feliz: { lid: [0.26, 0.26], low: 0.82, slant: -0.06, pupil: 1.06, jaw: 0.46, brow: [0.9, -0.1, 0.8, 0.9, -0.1, 0.8], tuft: 0.55 },
  susto: { lid: [0, 0], low: 0, slant: 0, pupil: 0.6, jaw: 0.6, brow: [1.05, -0.24, 0.6, 1.05, -0.24, 0.6], tuft: -0.3 },
  duerme: { lid: [1.96, 1.96], low: 0.05, slant: -0.05, pupil: 0.9, jaw: 0.07, brow: [-0.2, -0.12, 0.45, -0.2, -0.12, 0.45], tuft: 0.5 },
};
/** Una vuelta y a su sitio, a la derecha de la cotorra. */
const DIE = 1.62, TRACK = { r: 11.45 / DIE, slack: 0.24, goal: 1.26 };
const REST_DIE: Pose = { p: [Math.sin(TRACK.goal) * TRACK.r, 1, Math.cos(TRACK.goal) * TRACK.r], q: turn(0, 1, 0, 0.42) };
const clamp = (x: number, a: number, b: number) => Math.min(b, Math.max(a, x));
const ease = (t: number) => { t = clamp(t, 0, 1); return t * t * (3 - 2 * t); };
const HIDDEN = -15.5;

export class Life {
  t = 0;
  mood: Mood = 'pilla';
  asleep = false;
  /** ¿Se está moviendo algo de verdad? En reposo basta con la mitad de cuadros. */
  live = false;
  /** Un punto de la mesa al que mira. Sin él, mira a quien está delante. */
  watch: V3 | null = null;
  table: Table = { grow: 1, turn: 0, press: [0, 0], glow: [0, 0], wave: [0, 0], pawn: [0, REST, 1], die: null, bird: calmBird() };
  /** Un golpe en la mesa la hunde un instante. */
  shake = spring(420, 15)(0);
  private grow = spring(210, 15)(1);
  value = 5;
  onHit: (k: number) => void = () => {};
  private s = {
    up: spring(230, 17)(0), tall: spring(330, 15)(1), sway: spring(120, 9)(0), lean: spring(140, 15)(0.2), yaw: spring(150, 19)(0), pitch: spring(150, 18)(-0.12), roll: spring(110, 11)(0),
    lx: spring(700, 46)(0), ly: spring(700, 46)(0), lid0: spring(620, 42)(0.44), lid1: spring(620, 42)(0.34), low: spring(300, 28)(0), slant: spring(200, 24)(0.12), pupil: spring(380, 26)(1), jaw: spring(260, 17)(0),
    cx: spring(190, 9)(0), cz: spring(190, 9)(0), tuft: spring(160, 12)(0), h0: spring(420, 24)(1), h1: spring(420, 24)(1), press: spring(520, 20)(0), glow: spring(90, 19)(0), squash: spring(480, 18)(1), hop: spring(500, 14)(0),
    ...(Object.fromEntries([0, 1, 2, 3, 4, 5].map((i) => [`b${i}`, spring(260, 20)(FACE.pilla.brow[i])])) as Record<'b0' | 'b1' | 'b2' | 'b3' | 'b4' | 'b5', Spring>),
  };
  private plan: { at: number; go: () => void }[] = [];
  private roll: { path: Roll; at: number; faces: number[]; heard: number } | null = null;
  private next: Roll | null = null;
  private spot: Pose = REST_DIE;
  private seed = (Math.random() * 1e9) | 0;
  private step = 0;
  private walk: { from: number; at: number } | null = null;
  private wave = { r: 99, h: 0 };
  private flight: { p: V3; size: number } | null = null;
  private blink = 2.4;
  private away: { until: number; to: V3 | null } = { until: 0, to: null };
  private hidden = false;
  private drop = -1;

  constructor(private faces = label([0, 1, 0], 5)) { this.table.die = { ...REST_DIE, p: REST_DIE.p.map((v) => v * DIE) as V3, size: DIE, faces }; }
  /** La losa donde está la ficha. */
  get here() { return this.step % SLICES; }
  get entering() { return this.hidden || !!this.flight || this.drop >= 0; }
  get flying() { return !!this.flight; }
  /** Dentro de `s` segundos de los suyos: si otra pantalla la tapa o el teléfono va lento, su reloj espera con ella. */
  after(s: number, go: () => void) { this.plan.push({ at: this.t + s, go }); }

  /** La primera vez salta desde donde la dejó la pantalla de arranque; después solo asoma. `from`: centro del dibujo en píxeles desde el centro de la mesa, y píxeles por em. */
  enter(cam: Camera, from?: { x: number; y: number; em: number }) {
    const { s } = this;
    this.hidden = true; this.plan = []; this.away.until = 0;
    s.h0.set(0); s.h1.set(0);
    let t = 0.1;
    if (from) {
      // Se busca el sitio y el tamaño que dejan la figura justo encima del dibujo.
      const z = 22; let y = 0, k = 1;
      for (let i = 0; i < 12; i++) { k = project(cam, [0, y, z])[2]; y = (z * Math.sin(RISE) - from.y / (k * cam.unit)) / Math.cos(RISE); }
      const size = from.em / (cam.unit * k);
      this.flight = { p: [from.x / (k * cam.unit), y - 5.7 * size, z - 2.6 * size], size };
      s.up.set(0); s.lean.set(0.32); s.pitch.set(-0.2); s.lid0.set(0); s.lid1.set(0); this.mood = 'feliz';
      s.tall.to = 0.8;
      // La mesa aparece debajo mientras ella va por el aire.
      this.grow.set(0); this.after(0.12, () => { this.grow.to = 1; });
      t = 0.62;
      this.after(0.56, () => this.thump(1));
      // La ficha llega la última, desde arriba.
      this.drop = this.t + t + 1.12;
    } else { s.up.set(HIDDEN); }
    this.after(t + 0.28, () => { s.h0.to = 1; s.h0.v = 9; this.tapRim(0.35); });
    this.after(t + 0.37, () => { s.h1.to = 1; s.h1.v = 9; this.tapRim(0.35); });
    this.after(t + 0.42, () => { this.mood = 'pilla'; s.up.to = -9.3; this.look([-14, 3, 10], 0.27); });
    this.after(t + 0.69, () => this.look([14, 3, 10], 0.27));
    this.after(t + 0.96, () => { s.up.to = -10.9; this.look(null, 0); });
    this.after(t + 1.08, () => { this.hidden = false; this.mood = 'feliz'; s.up.to = 0; s.up.v = 46; s.tall.v = 3.4; s.h0.v = s.h1.v = 5; this.thump(0.55); });
    this.after(t + 1.9, () => { this.mood = 'pilla'; });
  }
  private look(to: V3 | null, seconds: number) { this.away = { until: this.t + seconds, to }; }
  /** Mira un momento a donde le digan. */
  glance(to: V3 | null, seconds = 1.4) { if (!this.entering && !this.roll) this.look(to, seconds); }
  /** Un golpe: la mesa se hunde, las losas hacen una ola y el dado y la ficha saltan. */
  private thump(k: number) { this.shake.v += 9 * k; this.wave = { r: 8, h: 1.1 * k }; this.after(0.12, () => { this.s.hop.v += 13 * k; }); this.after(0.2, () => { this.s.squash.v -= 3 * k; }); this.onHit(k); }
  private tapRim(k: number) { this.shake.v += 2.4 * k; }

  /** Si el servidor duerme, ella también. Al despertar, da un salto. */
  doze(on: boolean) { if (on === this.asleep) return; this.asleep = on; if (!on && !this.entering) { this.mood = 'pilla'; this.feel('feliz'); this.after(1.3, () => this.feel('pilla')); } }
  /** Cosquillas. */
  tickle() {
    if (this.entering) return;
    const { s } = this, was = this.mood;
    this.feel(this.asleep ? 'susto' : 'feliz'); this.after(1, () => { if (!this.roll && !this.walk) this.feel(was === 'susto' ? 'pilla' : was); });
    s.tall.v -= 6.5; s.roll.v += (Math.random() < 0.5 ? -1 : 1) * 2.4; s.jaw.v += 9; s.cx.v += 8 * (Math.random() - 0.5);
  }
  /** Lo que siente al ver dónde cayó la ficha. */
  feel(mood: Mood) {
    if (mood === this.mood) return;
    this.mood = mood; const { s } = this;
    if (mood === 'feliz') { s.up.v += 13; s.tall.v += 1.6; s.h0.v += 7; s.h1.v += 7; } else if (mood === 'susto') { s.up.v -= 11; s.tall.v -= 2.4; s.cz.v += 14; }
  }

  /** Calcula la vuelta siguiente mientras no pasa nada: hacerlo al tirar daría un tirón. */
  ready() { if (!this.next && !this.roll) { this.next = lap(this.spot, ++this.seed, { ...TRACK, goal: TRACK.goal + Math.PI * 2 }); } }
  /** Tira. Devuelve los segundos que tarda en pararse. */
  throwDie(value: number) {
    if (this.roll) { this.spot = poseAt(this.roll.path, this.roll.path.time)[0]; this.table.die!.faces = this.faces = this.roll.faces; this.roll = null; }
    this.ready();
    const path = this.next!;
    this.next = null; this.value = value;
    this.roll = { path, at: this.t, faces: label(path.up[0], value), heard: 0 };
    this.away.until = 0;
    return path.time;
  }
  /** La ficha avanza una casilla: la mesa gira y ella salta. */
  advance() { this.walk = { from: this.t, at: this.step++ }; this.s.press.to = 0; this.s.glow.to = 0; }
  /** La ficha se queda: la losa se hunde y se enciende. */
  land() { this.s.press.v += 7; this.s.glow.to = 0.5; }

  tick(dt: number) {
    this.t += dt;
    if (this.asleep && this.mood === 'pilla' && !this.entering) this.mood = 'duerme';
    const { s, table: k, t } = this, b = k.bird, asleep = this.mood === 'duerme';
    for (const p of this.plan.filter((p) => p.at <= t)) p.go();
    this.plan = this.plan.filter((p) => p.at > t);

    // El dado
    const d = k.die!;
    if (this.roll) {
      const e = t - this.roll.at, { path } = this.roll, [p] = poseAt(path, e);
      d.p = p.p.map((v) => v * DIE) as V3; d.q = p.q;
      // Las caras se cambian cuando va dando vueltas: nadie lo ve, y queda arriba la que tocaba.
      if (e > 0.13) d.faces = this.faces = this.roll.faces;
      while (this.roll.heard < path.hits.length && path.hits[this.roll.heard].t <= e) { const h = path.hits[this.roll.heard++]; this.onHit(-h.k); }
      if (e >= path.time) { this.roll = null; this.spot = p; }
    }
    const lift = Math.max(0, s.hop.x) * 0.55;
    if (!this.roll) d.p = [this.spot.p[0] * DIE, DIE + lift, this.spot.p[2] * DIE];

    // La ficha y el aro
    let y = lift * 1.2;
    if (this.drop >= 0) {
      const e = (t - this.drop) / 0.34;
      y = 34 * (1 - clamp(e, 0, 1) ** 2);
      if (e >= 1) { this.drop = -1; s.squash.x = 0.8; s.squash.v = -2; s.press.v += 7; this.shake.v += 2.5; this.onHit(0.4); } else s.squash.x = 1.12;
    }
    if (this.walk) {
      const e = (t - this.walk.from) / 0.3, a = this.walk.at;
      k.turn = -((Math.PI * 2) / SLICES) * (a + ease((e - 0.12) / 0.7));
      y += 3.1 * Math.max(0, 1 - ((clamp(e, 0.05, 0.86) - 0.455) / 0.405) ** 2);
      s.squash.to = e < 0.1 ? 0.84 : e < 0.8 ? 1.1 : 1;
      if (e >= 0.86) { this.walk = null; s.squash.to = 1; s.squash.v = -4.2; s.press.v += 3; k.turn = -((Math.PI * 2) / SLICES) * (a + 1); }
    }
    k.press = [this.step % SLICES, s.press.x * 0.35]; k.glow = [this.step % SLICES, Math.max(0, s.glow.x)];
    k.pawn = [y - s.press.x * 0.35, REST, s.squash.x];
    this.wave.r += dt * 46; this.wave.h *= Math.exp(-2.6 * dt);
    k.wave = [this.wave.r, this.wave.r < 30 ? this.wave.h : 0];

    // A dónde mira: los ojos van delante, y la cabeza los sigue
    const f = FACE[this.mood], to = t < this.away.until ? this.away.to : this.roll ? d.p : this.watch;
    let yaw = 0, pitch = -0.12;
    if (asleep) { yaw = 0.06; pitch = 0.2; } else if (to) {
      const x = to[0], z = to[2] - 1.5, h = to[1] - 8 - Math.max(-9, s.up.x);
      // Lo que pasa por detrás se espera por el otro lado.
      yaw = clamp(Math.atan2(x, Math.max(1.5, z + 6)), -0.66, 0.66); pitch = clamp(Math.atan2(-h, Math.hypot(x, z)) * 0.42, -0.2, 0.32);
      s.lx.to = clamp((Math.atan2(x, Math.max(0.5, z)) - s.yaw.x) * 1.5, -1, 1); s.ly.to = clamp((Math.atan2(-h, Math.hypot(x, z)) - s.pitch.x) * 1.2, -0.7, 0.9);
    }
    if (!to || asleep) { s.lx.to = -s.yaw.x * 1.4; s.ly.to = -0.12; }
    if (Math.abs(yaw - s.yaw.to) > 0.7) this.blink = Math.min(this.blink, t + 0.03);
    s.yaw.to = yaw; s.pitch.to = pitch + (this.mood === 'feliz' ? -0.1 : 0); s.roll.to = asleep ? 0.16 : to ? -yaw * 0.12 : 0; s.lean.to = asleep ? 0.06 : 0.2;

    // El gesto
    s.lid0.to = f.lid[0]; s.lid1.to = f.lid[1]; s.low.to = f.low; s.slant.to = f.slant; s.pupil.to = f.pupil; s.jaw.to = f.jaw; s.tuft.to = f.tuft;
    f.brow.forEach((v, i) => { s[`b${i}` as 'b0'].to = v; });
    if (!asleep && t > this.blink) { s.lid0.to = s.lid1.to = 2; if (t > this.blink + 0.085) this.blink = t + (Math.random() < 0.18 ? 0.16 : 1.8 + Math.random() * 3.4); }
    if (this.mood === 'feliz') s.jaw.to = f.jaw + Math.sin(t * 21) * 0.1;

    // El salto del principio
    if (this.flight) {
      const go = 0.13, e = (t - go) / 0.36, { p, size } = this.flight, q = ease(e);
      if (e > 0) {
        s.tall.to = e < 0.35 ? 1.2 : e < 0.7 ? 0.98 : 1.14;
        const high = 9.5 * Math.max(0, 1 - ((clamp(e, 0, 1) - 0.56) / 0.56) ** 2);
        b.fly = [p[0] * (1 - q), p[1] * (1 - q) + high + 1.6 * q, p[2] * (1 - q)]; b.size = size + (1 - size) * q; b.tuck = 1 - ease((e - 0.55) / 0.4);
        s.lean.to = 0.32 - 0.24 * q; s.pitch.to = -0.2 + 0.5 * q;
      } else { b.fly = [...p]; b.size = size; b.tuck = 1; }
      if (e >= 1) { this.flight = null; b.fly = [0, 0, 0]; b.size = 1; b.tuck = 0; s.up.x = 1.6; s.up.v = -62; s.up.to = HIDDEN; s.tall.to = 1; }
    }
    // Mientras está abajo no vuelve a subir de rebote.
    if (this.hidden && !this.flight && s.up.to === HIDDEN && s.up.x < HIDDEN) s.up.set(HIDDEN);

    // El ala se levanta para que pase el dado.
    const angle = Math.atan2(d.p[0], d.p[2]), pass = (side: number) => (this.roll && Math.abs(angle - side * 0.8) < 0.5 && d.p[2] > 0 ? 1.9 : 1);
    if (!this.hidden) { s.h0.to = pass(-1); s.h1.to = this.roll && t - this.roll.at > 1.35 && Math.abs(angle - 0.8) > 0.32 ? 1 : pass(1); }
    s.press.to = 0; s.hop.to = 0;
    // La cresta se queda atrás en cada movimiento.
    s.cx.to = clamp(-s.yaw.v * 0.22 + s.roll.v * 0.3, -2.4, 2.4) + (asleep ? 0.9 : 0); s.cz.to = clamp(s.pitch.v * 0.2 - s.up.v * 0.055, -2.8, 2.2);

    let live = !!this.roll || !!this.walk || !!this.flight || this.plan.length > 0;
    for (let left = dt; left > 1e-6; left -= 1 / 120) { const h = Math.min(left, 1 / 120); for (const x of Object.values(s)) x.tick(h); this.shake.tick(h); }
    for (let left = dt; left > 1e-6; left -= 1 / 120) this.grow.tick(Math.min(left, 1 / 120));
    k.grow = Math.max(0, this.grow.x); d.size = DIE * k.grow; if (k.grow < 0.999) d.p = d.p.map((v) => v * k.grow) as V3;
    for (const x of Object.values(s)) if (Math.abs(x.v) > 0.25) live = true;

    const calm = asleep ? 1.5 : 2.3, wind = Math.sin(t * calm);
    b.up = s.up.x + wind * (asleep ? 0.2 : 0.1) - (asleep ? 0.9 : 0); b.tall = s.tall.x + wind * (asleep ? 0.016 : 0.007); b.sway = s.sway.x + Math.sin(t * 0.8) * 0.008; b.lean = s.lean.x;
    b.yaw = s.yaw.x + Math.sin(t * 0.55) * 0.02; b.pitch = s.pitch.x + Math.sin(t * 0.9 + 1) * 0.012; b.roll = s.roll.x + Math.sin(t * 0.7) * 0.012;
    b.look = [s.lx.x, s.ly.x]; b.lid = [s.lid0.x, s.lid1.x]; b.low = [s.low.x, s.low.x]; b.slant = s.slant.x; b.pupil = s.pupil.x; b.jaw = Math.max(0, s.jaw.x);
    b.crest = [s.cx.x, s.cz.x, s.tuft.x]; b.brow = [[s.b0.x, s.b1.x, s.b2.x], [s.b3.x, s.b4.x, s.b5.x]]; b.hands = [Math.max(0, s.h0.x), Math.max(0, s.h1.x)];
    this.live = live;
  }
  /** El centro de la medalla de la ficha: ahí va la foto. */
  medal(): V3 { const [y, z, k] = this.table.pawn; return [0, COIN * k + 0.62 + y, z]; }
  /** Lo alto de la cabeza, para lo que sale de ella. */
  crown(): V3 { const b = this.table.bird, m = matrix(turn(0, 0, 1, b.roll)), p = spun(m, [0, 12.5, 0]); return [p[0], p[1] + b.up, p[2] - 1.5]; }
}
