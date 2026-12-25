/** Nieve, fuegos artificiales, confeti, corazones y estrellas fugaces en un solo lienzo. */
interface Bit {
  kind: 'chispa' | 'cohete' | 'papel' | 'corazon' | 'fugaz';
  x: number; y: number; vx: number; vy: number; life: number; max: number; size: number; color: string; spin: number;
}
const FIRE = ['#ffd34d', '#ff5a6e', '#7ee0ff', '#ffffff', '#8cf0a8', '#ff9d4d', '#f7a8ff'];
const PAPER = ['#d6293e', '#f2b01e', '#1fa36f', '#2f6fde', '#ffffff'];
const any = <A,>(list: A[]) => list[Math.floor(Math.random() * list.length)];

export class Sparks {
  private g: CanvasRenderingContext2D;
  private bits: Bit[] = [];
  private flakes: { x: number; y: number; r: number; v: number; w: number }[] = [];
  private raf = 0;
  private last = 0;
  /** Baja la cantidad de partículas en las TV lentas. */
  private quality = 1;
  private slow = 0;
  onBoom: () => void = () => {};
  /** La TV no da abasto: conviene quitar animaciones. */
  onSlow: () => void = () => {};
  private frames = 0;
  private since = 0;

  constructor(private c: HTMLCanvasElement) {
    this.g = c.getContext('2d')!;
    this.resize();
    window.addEventListener('resize', this.resize);
    this.raf = requestAnimationFrame(this.frame);
  }
  stop() { cancelAnimationFrame(this.raf); window.removeEventListener('resize', this.resize); }

  private resize = () => {
    this.c.width = innerWidth;
    this.c.height = innerHeight;
    const k = innerHeight / 900;
    this.flakes = Array.from({ length: 70 }, () => ({
      x: Math.random() * innerWidth, y: Math.random() * innerHeight, r: (1 + Math.random() * 2.6) * k,
      v: (18 + Math.random() * 34) * k, w: Math.random() * 6,
    }));
  };

  rocket() {
    const w = this.c.width;
    const h = this.c.height;
    const side = Math.random() < 0.5 ? 0.05 + Math.random() * 0.27 : 0.68 + Math.random() * 0.27;
    const top = h * (0.1 + Math.random() * 0.32);
    const max = 0.9 + Math.random() * 0.4;
    this.bits.push({ kind: 'cohete', x: w * side, y: h * 0.86, vx: (Math.random() - 0.5) * 40, vy: (top - h * 0.86) / max, life: 0, max, size: 3, color: any(FIRE), spin: 0 });
  }
  burst(x: number, y: number, color = any(FIRE), count = 80, power = 1) {
    const k = (this.c.height / 900) * power;
    const second = Math.random() < 0.5 ? color : any(FIRE);
    const n = Math.round(count * this.quality);
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2 + Math.random() * 0.1;
      const v = (i % 3 ? 260 : 150) * k * (0.75 + Math.random() * 0.35);
      this.bits.push({ kind: 'chispa', x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, life: 0, max: 1.1 + Math.random() * 0.8, size: 2.4 * Math.max(0.8, k), color: i % 3 ? color : second, spin: 0 });
    }
  }
  confetti() {
    const w = this.c.width;
    const h = this.c.height;
    for (let i = 0; i < 150 * this.quality; i++) {
      const left = i % 2 === 0;
      this.bits.push({ kind: 'papel', x: left ? 0 : w, y: h * 0.8, vx: (left ? 1 : -1) * w * (0.1 + Math.random() * 0.42), vy: -h * (0.5 + Math.random() * 0.75), life: 0, max: 4.5, size: (7 + Math.random() * 7) * (h / 900), color: any(PAPER), spin: Math.random() * 7 });
    }
  }
  hearts() {
    const h = this.c.height;
    for (let i = 0; i < 46 * this.quality; i++) {
      this.bits.push({ kind: 'corazon', x: Math.random() * this.c.width, y: h * (1.02 + Math.random() * 0.5), vx: 0, vy: -h * (0.18 + Math.random() * 0.14), life: 0, max: 7, size: (16 + Math.random() * 26) * (h / 900), color: any(['#ff5a6e', '#ff8fa0', '#d6293e', '#ffc2cb']), spin: Math.random() * 6 });
    }
  }
  stars() {
    const w = this.c.width;
    for (let i = 0; i < 22 * this.quality; i++) {
      setTimeout(() => this.bits.push({ kind: 'fugaz', x: w * (0.2 + Math.random()), y: -10, vx: -w * 0.42, vy: w * 0.2, life: 0, max: 1.9, size: 2.2, color: '#fff', spin: 0 }), i * 160);
    }
  }

  private frame = (now: number) => {
    const real = (now - this.last) / 1000;
    const dt = Math.min(0.05, real);
    this.last = now;
    if (real > 0.045 && real < 1 && this.bits.length) { if (++this.slow > 25 && this.quality > 0.4) { this.quality -= 0.2; this.slow = 0; } }
    this.frames++;
    if (now - this.since > 4000) {
      const fps = (this.frames * 1000) / (now - this.since);
      // La primera medida incluye la carga y no cuenta.
      if (this.since && now - this.since < 5000 && fps < 16) this.onSlow();
      this.frames = 0;
      this.since = now;
    }
    const { g, c } = this;
    g.clearRect(0, 0, c.width, c.height);
    g.fillStyle = 'rgba(255,255,255,.75)';
    g.beginPath();
    for (const f of this.flakes) {
      f.y += f.v * dt;
      f.x += Math.sin(now / 1700 + f.w) * 14 * dt;
      if (f.y > c.height + 5) { f.y = -5; f.x = Math.random() * c.width; }
      g.moveTo(f.x + f.r, f.y);
      g.arc(f.x, f.y, f.r, 0, 7);
    }
    g.fill();
    const next: Bit[] = [];
    for (const b of this.bits) {
      b.life += dt;
      const px = b.x;
      const py = b.y;
      b.x += b.vx * dt;
      b.y += b.vy * dt;
      if (b.life >= b.max) {
        if (b.kind === 'cohete') { this.burst(b.x, b.y, b.color, 120, 1.35); this.onBoom(); }
        continue;
      }
      next.push(b);
      const left = 1 - b.life / b.max;
      g.globalAlpha = Math.min(1, left * 1.6);
      if (b.kind === 'chispa' || b.kind === 'cohete' || b.kind === 'fugaz') {
        if (b.kind === 'chispa') { b.vx *= 1 - 1.5 * dt; b.vy = b.vy * (1 - 1.5 * dt) + 95 * dt; }
        const tail = b.kind === 'fugaz' ? 9 : b.kind === 'cohete' ? 4 : 3;
        g.strokeStyle = b.color;
        g.lineWidth = b.size;
        g.lineCap = 'round';
        g.beginPath();
        g.moveTo(b.x, b.y);
        g.lineTo(b.x - (b.x - px) * tail, b.y - (b.y - py) * tail);
        g.stroke();
      } else if (b.kind === 'papel') {
        b.vx *= 1 - 0.9 * dt;
        b.vy += c.height * 0.55 * dt;
        b.vy = Math.min(b.vy, c.height * 0.2);
        g.save();
        g.translate(b.x, b.y);
        g.rotate(b.spin + b.life * 3);
        g.scale(1, Math.cos(b.spin + b.life * 7));
        g.fillStyle = b.color;
        g.fillRect(-b.size / 2, -b.size / 3, b.size, b.size * 0.66);
        g.restore();
      } else {
        const s = b.size;
        const x = b.x + Math.sin(b.life * 2 + b.spin) * 18;
        g.fillStyle = b.color;
        g.beginPath();
        g.moveTo(x, b.y + s * 0.35);
        g.bezierCurveTo(x - s * 0.7, b.y - s * 0.1, x - s * 0.4, b.y - s * 0.65, x, b.y - s * 0.25);
        g.bezierCurveTo(x + s * 0.4, b.y - s * 0.65, x + s * 0.7, b.y - s * 0.1, x, b.y + s * 0.35);
        g.fill();
      }
    }
    g.globalAlpha = 1;
    this.bits = next.slice(-1400);
    this.raf = requestAnimationFrame(this.frame);
  };
}
