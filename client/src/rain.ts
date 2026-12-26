/**
 * Lluvia de fotos: cientos de bolitas con las caras de todos que caen y se quedan amontonadas al pie del árbol.
 * El sitio final de cada una se calcula antes de soltarla (rueda hasta encajar entre las de abajo), así
 * el montón nunca tiembla y la TV solo dibuja las que van por el aire.
 */
export const PILE = { floor: 799, top: 600 };
interface Dot { x: number; y: number; r: number; who: number; turn: number; from: number; at: number; done: boolean }
export interface Someone { name: string; src: string | null }
const RIMS = ['#ffd877', '#ffffff', '#e23a50', '#ffd877', '#2fa978'];

/** Altura del montón: alto a los lados y bajito delante del árbol. */
const room = (x: number) => {
  const d = Math.abs(x - 800);
  return d < 400 ? 44 : d < 480 ? 44 + (d - 400) * 1.1 : Math.min(132, Math.max(40, 40 + (800 - d) * 0.9));
};

function pile(count: number): Dot[] {
  const dots: Dot[] = [];
  const rest = (x: number, r: number) => {
    let y = PILE.floor - r;
    let on: Dot | null = null;
    for (const d of dots) {
      const dx = x - d.x;
      const s = r + d.r;
      if (Math.abs(dx) >= s) continue;
      const top = d.y - Math.sqrt(s * s - dx * dx);
      if (top < y) { y = top; on = d; }
    }
    return { y, on };
  };
  for (let miss = 0; miss < 16 && dots.length < 460;) {
    const r = 11 + Math.random() * 5.5;
    let best: { x: number; y: number; free: number } | null = null;
    for (let k = 0; k < 4; k++) {
      let x = r + Math.random() * (1600 - 2 * r);
      let now = rest(x, r);
      for (let i = 0; i < 40 && now.on; i++) {
        const nx = x + (x >= now.on.x ? 2 : -2);
        if (nx < r || nx > 1600 - r) break;
        const next = rest(nx, r);
        if (next.y < now.y) break;
        x = nx;
        now = next;
      }
      const free = now.y - r - (PILE.floor - room(x));
      if (!best || free > best.free) best = { x, y: now.y, free };
    }
    if (best!.free < -6) { miss++; continue; }
    dots.push({ x: best!.x, y: best!.y, r, who: dots.length % count, turn: (Math.random() - 0.5) * 1.3, from: (Math.random() - 0.5) * 150, at: 0, done: false });
  }
  // Que no queden juntas dos caras iguales por ir en orden.
  for (const d of dots) d.who = Math.floor(Math.random() * count);
  return dots;
}

export class Rain {
  private dots: Dot[] = [];
  private faces: HTMLCanvasElement[] = [];
  private raf = 0;
  private start = 0;
  private dead = false;
  private a: CanvasRenderingContext2D;
  private b: CanvasRenderingContext2D;
  constructor(private air: HTMLCanvasElement, private ground: HTMLCanvasElement, private q: number) {
    air.width = air.height = 1;
    ground.width = 1600 * q;
    ground.height = (PILE.floor - PILE.top) * q;
    this.a = air.getContext('2d')!;
    this.b = ground.getContext('2d')!;
  }
  stop() { this.dead = true; cancelAnimationFrame(this.raf); this.air.width = this.air.height = 1; }

  async people(list: Someone[]) {
    this.faces = await Promise.all(list.map(async (p, i) => {
      const c = document.createElement('canvas');
      c.width = c.height = 72;
      const g = c.getContext('2d')!;
      g.beginPath();
      g.arc(36, 36, 33, 0, 7);
      g.fillStyle = ['#d6293e', '#1f8a6a', '#2c62c9', '#e0a52a'][i % 4];
      g.fill();
      g.save();
      g.clip();
      let ok = false;
      if (p.src) {
        const img = new Image();
        img.src = p.src;
        ok = await new Promise<boolean>((done) => { img.onload = () => done(true); img.onerror = () => done(false); });
        if (ok) g.drawImage(img, 0, 0, 72, 72);
      }
      if (!ok) {
        g.fillStyle = '#fff';
        g.font = '600 38px Fredoka Variable, sans-serif';
        g.textAlign = 'center';
        g.fillText([...p.name][0]?.toUpperCase() ?? '?', 36, 50);
      }
      const shine = g.createRadialGradient(24, 18, 0, 24, 18, 26);
      shine.addColorStop(0, 'rgba(255,255,255,.6)');
      shine.addColorStop(1, 'rgba(255,255,255,0)');
      g.fillStyle = shine;
      g.fillRect(0, 0, 72, 72);
      g.restore();
      g.lineWidth = 5;
      g.strokeStyle = RIMS[i % RIMS.length];
      g.stroke();
      return c;
    }));
  }

  private draw(g: CanvasRenderingContext2D, d: Dot, x: number, y: number, turn: number) {
    g.save();
    g.translate(x * this.q, y * this.q);
    g.rotate(turn);
    const r = d.r * this.q;
    g.drawImage(this.faces[d.who % this.faces.length], -r, -r, r * 2, r * 2);
    g.restore();
  }

  /** Las suelta todas; `quick` las deja ya caídas. */
  fall(quick = false) {
    if (this.dead || !this.faces.length) return;
    cancelAnimationFrame(this.raf);
    this.b.clearRect(0, 0, this.ground.width, this.ground.height);
    this.dots = pile(this.faces.length);
    if (quick) {
      for (const d of this.dots) this.draw(this.b, d, d.x, d.y - PILE.top, d.turn);
      return;
    }
    this.dots.forEach((d, i) => { d.at = (i / this.dots.length) * 5400 + Math.random() * 60; });
    this.air.width = 1600 * this.q;
    this.air.height = PILE.floor * this.q;
    this.start = performance.now();
    this.raf = requestAnimationFrame(this.frame);
  }

  private frame = (now: number) => {
    const { a, dots } = this;
    a.clearRect(0, 0, this.air.width, this.air.height);
    let left = 0;
    for (const d of dots) {
      if (d.done) continue;
      left++;
      const t = (now - this.start - d.at) / 1000;
      if (t < 0) continue;
      const FALL = 1.05;
      if (t >= FALL + 0.52) {
        d.done = true;
        this.draw(this.b, d, d.x, d.y - PILE.top, d.turn);
        continue;
      }
      const f = Math.min(1, t / FALL);
      let y = -30 + (d.y + 30) * f * f;
      if (t > FALL) {
        const u = t - FALL;
        const [span, high, off] = u < 0.32 ? [0.32, 26, 0] : [0.2, 8, 0.32];
        const v = (u - off) / span;
        y -= high * 4 * v * (1 - v);
      }
      this.draw(a, d, d.x + d.from * (1 - f), y, d.turn + (1 - f) * d.from * 0.05);
    }
    if (left) this.raf = requestAnimationFrame(this.frame);
    else this.air.width = this.air.height = 1;
  };
}
