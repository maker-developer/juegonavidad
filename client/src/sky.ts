import { STARS } from './treeArt.tsx';

/** Lo que se mueve en el cielo y el mar, en un solo lienzo: estrellas, trineo, faro y reflejos. */
const DEER = new Path2D('M5 17 C10 12 18 14 25 14 L31 5 C32 2 36 1 39 3 L43 6 L38 8 L35 9 L31 18 C29 23 24 23 20 22 L11 23 C6 24 3 21 5 17Z');
const DEER_LINES = new Path2D('M9 21 L1 27 M13 22 L8 31 M25 20 L34 24 M23 21 L31 30 M34 3 L31 -6 M33 -1 L28 -3 M36 2 L39 -6 M37 -2 L42 -4 M5 16 L2 14');
const SLEIGH = new Path2D('M0 4 C2 20 8 24 18 24 H46 C58 24 62 14 60 4 C54 10 46 12 40 10 C36 0 26 -2 20 2 C12 4 6 0 0 -4Z M2 2 C-6 -14 8 -26 20 -18 C28 -12 24 2 20 4Z M26 8 C24 -8 30 -14 36 -14 C44 -14 46 -4 46 8Z M30 -15 C30 -24 42 -24 42 -15Z M29 -18 C30 -28 40 -30 46 -26 L40 -24 L43 -18Z');
const RUNNER = new Path2D('M-2 32 H52 C64 32 68 24 66 16 M12 24 V32 M44 24 V32');
const WAVES = Array.from({ length: 34 }, (_, i) => ({ x: (i * 173) % 1600, y: 658 + (i % 7) * 11, w: 16 + (i % 5) * 11, a: 0.5 - (i % 7) * 0.055 }))
  .filter((w) => ![116, 1412, 1500].some((palm) => w.x < palm + 20 && w.x + w.w > palm - 40));

export class Sky {
  private raf = 0;
  private last = 0;
  private box = [0, 0, 1];
  private g: CanvasRenderingContext2D;
  constructor(private c: HTMLCanvasElement) {
    this.g = c.getContext('2d')!;
    this.raf = requestAnimationFrame(this.frame);
  }
  stop() { cancelAnimationFrame(this.raf); this.c.width = this.c.height = 1; }
  size(w: number, h: number, cover: number) {
    this.box = [w, h, cover];
    this.c.width = w;
    this.c.height = h;
    this.last = 0;
  }

  private frame = (now: number) => {
    this.raf = requestAnimationFrame(this.frame);
    // El cielo no necesita más de unos 24 cuadros por segundo.
    if (now - this.last < 40) return;
    this.last = now;
    const { g } = this;
    const [w, h, k] = this.box;
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.clearRect(0, 0, w, h);
    g.setTransform(k, 0, 0, k, w / 2 - 800 * k, h / 2 - 450 * k);
    const s = now / 1000;
    g.fillStyle = '#fff';
    for (let n = 0; n < 6; n++) {
      g.globalAlpha = 0.66 + 0.34 * Math.sin(s * (1.3 + n * 0.17) + n * 1.9);
      g.beginPath();
      for (let i = n; i < STARS.length; i += 6) { const p = STARS[i]; g.moveTo(p.x + p.r, p.y); g.arc(p.x, p.y, p.r, 0, 7); }
      g.fill();
    }
    // Trineo
    const t = (s % 46) / 30;
    if (t < 1) {
      g.save();
      g.translate(-420 + 2160 * t, 330 - 300 * Math.sin((t * Math.PI) / 2));
      g.rotate(-0.13 * (1 - t));
      g.scale(0.8, 0.8);
      g.globalAlpha = 1;
      g.fillStyle = g.strokeStyle = '#0a1c40';
      g.lineCap = 'round';
      g.lineWidth = 1.2;
      g.beginPath(); g.moveTo(58, 6); g.lineTo(330, 10); g.stroke();
      g.fill(SLEIGH);
      g.lineWidth = 2.6;
      g.stroke(RUNNER);
      g.lineWidth = 2;
      for (let i = 0; i < 4; i++) {
        g.save();
        g.translate(90 + i * 60, -8 - i * 3 + Math.sin(s * 5 + i) * 1.6);
        g.fill(DEER);
        g.stroke(DEER_LINES);
        g.restore();
      }
      g.restore();
    }
    // Reflejos en el mar
    const drift = 13 * Math.sin(s);
    g.strokeStyle = '#ffe2b0';
    g.lineWidth = 2.5;
    g.lineCap = 'round';
    for (const v of WAVES) {
      g.globalAlpha = v.a * (0.8 + 0.2 * Math.cos(s));
      g.beginPath(); g.moveTo(v.x + drift, v.y); g.lineTo(v.x + drift + v.w, v.y); g.stroke();
    }
    // Luz del Morro
    const turn = Math.cos((s * Math.PI * 2) / 9);
    if (Math.abs(turn) > 0.04) {
      const light = g.createLinearGradient(1296, 0, 1296 + 640 * turn, 0);
      light.addColorStop(0, `rgba(255,246,207,${0.7 * Math.abs(turn)})`);
      light.addColorStop(1, 'rgba(255,246,207,0)');
      g.globalAlpha = 1;
      g.fillStyle = light;
      g.beginPath(); g.moveTo(1296, 500); g.lineTo(1296 + 640 * turn, 420); g.lineTo(1296 + 640 * turn, 580); g.fill();
    }
    g.globalAlpha = 1;
  };
}
