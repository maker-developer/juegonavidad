import { Fragment, memo, type CSSProperties, type ReactNode } from 'react';

/** Dibujo del árbol, los regalos y la noche habanera. Todo en un lienzo lógico de 1600 × 900. */
export const TREE = { x: 800, top: 96, base: 728, half: 352 };
export const halfAt = (y: number) => Math.max(0, (TREE.half * (y - TREE.top)) / (TREE.base - TREE.top));

export function seeded(seed: number) {
  return () => {
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const mix = (a: number[], b: number[], t: number) => `rgb(${a.map((v, i) => Math.round(v + (b[i] - v) * t)).join()})`;

// ───────── Dónde va cada cosa ─────────

const ROWS = [
  [0, 0, 0, 0], [0, 1, 0, 0], [0, 1, 1, 0], [0, 1, 2, 0], [0, 1, 1, 2], [0, 1, 2, 2], [0, 1, 2, 3], [1, 1, 2, 3],
  [1, 2, 2, 3], [1, 2, 3, 3], [1, 2, 3, 4], [1, 2, 4, 4], [1, 2, 4, 5], [1, 3, 4, 5], [1, 3, 5, 5],
];
export interface Slot { x: number; y: number; d: number }
/** Sitio de cada bola grande según cuánta gente hay. */
export function slots(n: number): Slot[] {
  const d = n <= 9 ? 108 : 92;
  return ROWS[Math.min(n, 14)].flatMap((count, row) => {
    const y = [258, 388, 520, 648][row];
    const wide = halfAt(y) - d / 2 - 14;
    const gap = count > 1 ? Math.min((2 * wide) / (count - 1), 172) : 0;
    return Array.from({ length: count }, (_, i) => {
      const x = (i - (count - 1) / 2) * gap;
      return { x: TREE.x + x, y: y + 16 * (1 - (x / (wide + 40)) ** 2) - 8, d };
    });
  });
}

/** Guirnaldas de luces: curvas que cruzan el árbol entre las filas de bolas. */
const SWAGS = [[196, 232], [318, 356], [448, 482], [578, 612], [700, 726]];
const swag = ([y1, y2]: number[], i: number) => {
  const flip = i % 2 ? -1 : 1;
  const a = { x: TREE.x - flip * (halfAt(y1) - 4), y: y1 };
  const b = { x: TREE.x + flip * (halfAt(y2) - 6), y: y2 };
  return { a, b, c: { x: TREE.x, y: (y1 + y2) / 2 + 34 + i * 7 } };
};
const on = (s: ReturnType<typeof swag>, t: number) => ({
  x: (1 - t) ** 2 * s.a.x + 2 * t * (1 - t) * s.c.x + t * t * s.b.x,
  y: (1 - t) ** 2 * s.a.y + 2 * t * (1 - t) * s.c.y + t * t * s.b.y,
});
const LAMP = ['#ffe39a', '#ff6b76', '#8fe8ff', '#ffe39a', '#9df0a9'];
export const BEADS = SWAGS.map((y, i) => { const { a, b, c } = swag(y, i); return `M${a.x} ${a.y}Q${c.x} ${c.y} ${b.x} ${b.y}`; });
export const LIGHTS = SWAGS.flatMap((y, i) => {
  const s = swag(y, i);
  const count = 7 + i * 4;
  return Array.from({ length: count }, (_, k) => ({ ...on(s, (k + 0.5) / count), color: LAMP[(k + i) % LAMP.length], group: k % 3 }));
});

// ───────── El árbol, aguja por aguja ─────────

/** Se dibuja una vez en un lienzo; `lit` añade el resplandor de las luces entre las ramas. */
export function paintTree(c: HTMLCanvasElement, lit: boolean, scale = 1.5) {
  c.width = 860 * scale;
  c.height = 760 * scale;
  const g = c.getContext('2d')!;
  g.scale(scale, scale);
  g.translate(430 - TREE.x, -40);
  const r = seeded(24);
  // Tronco
  const wood = g.createLinearGradient(TREE.x - 34, 0, TREE.x + 34, 0);
  wood.addColorStop(0, '#3a2216'); wood.addColorStop(0.45, '#7a4a2c'); wood.addColorStop(1, '#2c180f');
  g.fillStyle = wood;
  g.fillRect(TREE.x - 32, 690, 64, 96);
  // Fondo oscuro para que no se vea la noche entre las ramas
  g.fillStyle = '#0b3328';
  g.beginPath();
  g.moveTo(TREE.x, TREE.top + 8);
  for (let y = TREE.top + 30; y < TREE.base - 6; y += 22) g.lineTo(TREE.x + halfAt(y) * (0.8 + r() * 0.1), y);
  for (let y = TREE.base - 6; y > TREE.top + 30; y -= 22) g.lineTo(TREE.x - halfAt(y) * (0.8 + r() * 0.1), y);
  g.fill();

  const dark = [10, 58, 44];
  const mid = [28, 116, 76];
  const tip = [122, 196, 128];
  g.lineCap = 'round';
  const tiers = 19;
  for (let i = tiers - 1; i >= 0; i--) {
    const y = TREE.top + 4 + ((TREE.base - TREE.top - 46) * i) / (tiers - 1);
    const reach = halfAt(y + 44) * 1.02 + 10;
    const count = 9 + Math.round(i * 1.15);
    const order = Array.from({ length: count }, (_, k) => (k / (count - 1)) * 2 - 1).sort((a, b) => Math.abs(b) - Math.abs(a));
    for (const side of order) {
      const s = side + (r() - 0.5) * 0.12;
      const long = reach * (0.92 + r() * 0.14);
      const x0 = TREE.x + s * long * 0.2;
      const y0 = y - 8;
      const x1 = TREE.x + s * long;
      const y1 = y + 34 + (1 - Math.abs(s)) * (20 + i * 1.3) + r() * 8;
      const cx = TREE.x + s * long * 0.66;
      const cy = y + 4 + (1 - Math.abs(s)) * 14;
      const steps = Math.max(9, Math.round(Math.hypot(x1 - x0, y1 - y0) / 5.5));
      for (let k = 0; k <= steps; k++) {
        const t = k / steps;
        const x = (1 - t) ** 2 * x0 + 2 * t * (1 - t) * cx + t * t * x1;
        const yy = (1 - t) ** 2 * y0 + 2 * t * (1 - t) * cy + t * t * y1;
        const dx = 2 * (1 - t) * (cx - x0) + 2 * t * (x1 - cx);
        const dy = 2 * (1 - t) * (cy - y0) + 2 * t * (y1 - cy);
        const dir = Math.atan2(dy, dx);
        // La luz viene de arriba a la izquierda.
        const light = Math.min(1, t * 0.85 + (s < 0 ? 0.1 : -0.04) + (r() - 0.5) * 0.3);
        for (const turn of [-0.85, 0.85, -0.3, 0.3]) {
          const a = dir + turn + (r() - 0.5) * 0.35;
          const l = (9 + r() * 8) * (0.75 + 0.35 * (1 - t));
          g.strokeStyle = light < 0.55 ? mix(dark, mid, Math.max(0, light) / 0.55) : mix(mid, tip, (light - 0.55) / 0.45);
          g.lineWidth = 1.5 + r() * 0.9;
          g.beginPath();
          g.moveTo(x, yy);
          g.lineTo(x + Math.cos(a) * l, yy + Math.sin(a) * l);
          g.stroke();
        }
      }
      // Un toque de escarcha en las puntas
      if (r() < 0.55) {
        g.fillStyle = 'rgba(235,248,255,.8)';
        for (let k = 0; k < 6; k++) {
          g.beginPath();
          g.arc(x1 + (r() - 0.5) * 20, y1 + (r() - 0.5) * 9, 0.8 + r() * 1.7, 0, 7);
          g.fill();
        }
      }
    }
  }
  if (lit) {
    g.globalCompositeOperation = 'source-atop';
    for (const p of LIGHTS) {
      const glow = g.createRadialGradient(p.x, p.y, 0, p.x, p.y, 74);
      glow.addColorStop(0, 'rgba(255,214,110,.3)'); glow.addColorStop(1, 'rgba(255,190,80,0)');
      g.fillStyle = glow;
      g.fillRect(p.x - 74, p.y - 74, 148, 148);
    }
  }
}

// ───────── Adornos pequeños ─────────

const TINY = ['oro', 'rojo', 'azul', 'oro', 'plata', 'rojo'];
export const Ornaments = memo(function Ornaments({ taken }: { taken: Slot[] }) {
  const r = seeded(7);
  const list: { x: number; y: number; d: number; kind: string }[] = [];
  for (let i = 0; i < 700 && list.length < 30; i++) {
    const y = 176 + r() * 530;
    const x = TREE.x + (r() * 2 - 1) * (halfAt(y) - 16);
    const d = 9 + r() * 6;
    const free = taken.every((s) => Math.hypot(s.x - x, s.y + 12 - y) > s.d / 2 + 34)
      && list.every((o) => Math.hypot(o.x - x, o.y - y) > 52) && LIGHTS.every((l) => Math.hypot(l.x - x, l.y - y) > 17);
    if (free) list.push({ x, y, d, kind: i % 6 === 5 ? 'lazo' : TINY[list.length % TINY.length] });
  }
  return (
    <g>
      {list.map((o, i) => (o.kind === 'lazo' ? (
        <g key={i} transform={`translate(${o.x} ${o.y}) scale(.62)`}><Bow color="#e23a4e" dark="#9c1528" /></g>
      ) : (
        <g key={i}>
          <rect x={o.x - 2.5} y={o.y - o.d - 4} width="5" height="5" rx="1" fill="#d9a94a" />
          <circle cx={o.x} cy={o.y} r={o.d} fill={`url(#${o.kind})`} />
          <ellipse cx={o.x - o.d * 0.34} cy={o.y - o.d * 0.4} rx={o.d * 0.26} ry={o.d * 0.17} fill="#fff" opacity=".75" transform={`rotate(-35 ${o.x - o.d * 0.34} ${o.y - o.d * 0.4})`} />
        </g>
      )))}
    </g>
  );
});

export const Bow = ({ color, dark }: { color: string; dark: string }) => (
  <g>
    <path d="M-3 4 C-10 18 -16 26 -24 32 L-12 31 L-9 40 C-2 28 2 16 3 6Z M3 4 C10 18 16 26 24 32 L12 31 L9 40 C2 28 -2 16 -3 6Z" fill={dark} />
    <path d="M0 2 C-10 -20 -38 -24 -38 -4 C-38 14 -12 12 0 2Z M0 2 C10 -20 38 -24 38 -4 C38 14 12 12 0 2Z" fill={color} />
    <path d="M-4 0 C-14 -10 -27 -12 -29 -4 C-28 4 -14 5 -4 0Z M4 0 C14 -10 27 -12 29 -4 C28 4 14 5 4 0Z" fill={dark} opacity=".55" />
    <rect x="-7" y="-7" width="14" height="15" rx="6" fill={color} />
  </g>
);

export function Star() {
  const pts = Array.from({ length: 10 }, (_, i) => {
    const a = (i * Math.PI) / 5 - Math.PI / 2;
    const q = i % 2 ? 19 : 46;
    return [Math.cos(a) * q, Math.sin(a) * q];
  });
  return (
    <g>
      {pts.map(([x, y], i) => {
        const [x2, y2] = pts[(i + 1) % 10];
        return <path key={i} d={`M0 0 L${x} ${y} L${x2} ${y2}Z`} fill={i % 2 ? 'var(--s1)' : 'var(--s2)'} />;
      })}
    </g>
  );
}

// ───────── Regalos ─────────

interface Box { x: number; w: number; h: number; a: string; b: string; rib: string; ribDark: string; look: 'liso' | 'rayas' | 'lunares' | 'rombos'; y?: number }
const BACK: Box[] = [
  { x: 474, w: 96, h: 118, a: '#1f8a6a', b: '#12594a', rib: '#ffe2a0', ribDark: '#cf9d3c', look: 'rombos', y: 776 },
  { x: 604, w: 112, h: 84, a: '#f4efe4', b: '#cfc4ae', rib: '#d6293e', ribDark: '#8f1526', look: 'lunares', y: 774 },
  { x: 900, w: 104, h: 96, a: '#2c62c9', b: '#173a86', rib: '#f4f7ff', ribDark: '#a9bbe6', look: 'liso', y: 774 },
  { x: 1034, w: 92, h: 128, a: '#d9364b', b: '#8f1526', rib: '#ffd877', ribDark: '#c48f27', look: 'rayas', y: 776 },
];
const FRONT: Box[] = [
  { x: 398, w: 104, h: 70, a: '#e0a52a', b: '#a86c0d', rib: '#b81f35', ribDark: '#7a1020', look: 'lunares' },
  { x: 530, w: 86, h: 74, a: '#c92f46', b: '#861326', rib: '#fff3da', ribDark: '#d3bd8c', look: 'liso' },
  { x: 646, w: 118, h: 56, a: '#138a8f', b: '#0a5560', rib: '#ffd877', ribDark: '#c48f27', look: 'rayas' },
  { x: 836, w: 92, h: 66, a: '#fff6e6', b: '#d8c7a6', rib: '#168a5c', ribDark: '#0c5539', look: 'rombos' },
  { x: 958, w: 112, h: 60, a: '#c92f46', b: '#861326', rib: '#ffd877', ribDark: '#c48f27', look: 'lunares' },
  { x: 1098, w: 100, h: 82, a: '#1f8a6a', b: '#12594a', rib: '#f05468', ribDark: '#a31c30', look: 'rayas' },
];
function GiftBox({ b, i }: { b: Box; i: number }) {
  const y = (b.y ?? 796) - b.h;
  const id = `caja${b.x}`;
  const lid = Math.max(15, b.h * 0.2);
  const line = b.w * 0.15;
  return (
    <svg className={`layer gift g${i % 4}`} viewBox="0 0 1600 900" style={{ transformOrigin: `${b.x + b.w / 2}px ${y + b.h}px` }}>
      <defs>
        <linearGradient id={id}><stop offset="0" stopColor={b.a} /><stop offset=".62" stopColor={b.a} /><stop offset="1" stopColor={b.b} /></linearGradient>
        <clipPath id={`${id}c`}><rect x={b.x} y={y + lid} width={b.w} height={b.h - lid} rx="3" /></clipPath>
      </defs>
      <ellipse cx={b.x + b.w / 2} cy={y + b.h + 1} rx={b.w * 0.58} ry="8" fill="#04122b" opacity=".45" />
      <rect x={b.x} y={y + lid} width={b.w} height={b.h - lid} rx="3" fill={`url(#${id})`} />
      <g clipPath={`url(#${id}c)`} fill={b.rib} opacity=".34">
        {b.look === 'rayas' && Array.from({ length: 12 }, (_, k) => <path key={k} d={`M${b.x - 60 + k * 20} ${y + b.h} l${b.h} ${-b.h} h8 l${-b.h} ${b.h}Z`} />)}
        {b.look === 'lunares' && Array.from({ length: 40 }, (_, k) => <circle key={k} cx={b.x + 9 + (k % 8) * 17 + (Math.floor(k / 8) % 2) * 8} cy={y + lid + 9 + Math.floor(k / 8) * 15} r="3.6" />)}
        {b.look === 'rombos' && Array.from({ length: 40 }, (_, k) => <path key={k} d={`M${b.x + 8 + (k % 6) * 20 + (Math.floor(k / 6) % 2) * 10} ${y + lid + 4 + Math.floor(k / 6) * 16} l5 7 l-5 7 l-5 -7Z`} />)}
      </g>
      <rect x={b.x + b.w / 2 - line / 2} y={y + lid} width={line} height={b.h - lid} fill={b.rib} />
      <rect x={b.x + b.w / 2 + line / 2 - 4} y={y + lid} width="4" height={b.h - lid} fill={b.ribDark} opacity=".6" />
      <rect x={b.x} y={y + lid} width={b.w} height="6" fill="#04122b" opacity=".22" />
      <rect x={b.x - 5} y={y} width={b.w + 10} height={lid} rx="4" fill={`url(#${id})`} />
      <rect x={b.x - 5} y={y} width={b.w + 10} height="4" rx="2" fill="#fff" opacity=".28" />
      <rect x={b.x + b.w / 2 - line / 2} y={y} width={line} height={lid} fill={b.rib} />
      <g transform={`translate(${b.x + b.w / 2} ${y - 3}) scale(${Math.min(1, b.w / 100)})`}><Bow color={b.rib} dark={b.ribDark} /></g>
    </svg>
  );
}
export const Gifts = memo(({ front }: { front?: boolean }) => <>{(front ? FRONT : BACK).map((b, i) => <GiftBox key={b.x} b={b} i={i + (front ? 1 : 0)} />)}</>);

// ───────── La noche: Morro, Capitolio, palmas y trineo ─────────

const rs = seeded(91);
const STARS = Array.from({ length: 120 }, (_, i) => ({ x: rs() * 1600, y: rs() * 425, r: 0.7 + rs() * 1.7, group: i % 3 })).filter((s) => Math.hypot(s.x - 1392, s.y - 138) > 74);
const HOUSES = Array.from({ length: 30 }, (_, i) => ({ x: i * 56 - 20 + rs() * 14, w: 44 + rs() * 26, h: 34 + rs() * 74, win: Array.from({ length: 6 }, () => rs() < 0.5) }));

/** Penca de palma real: un nervio curvo con sus hojas colgando. */
function frond(angle: number, long: number) {
  const ex = Math.cos(angle) * long;
  const ey = Math.sin(angle) * long + long * 0.34;
  const cx = Math.cos(angle) * long * 0.6;
  const cy = Math.sin(angle) * long * 0.92 - long * 0.12;
  let d = '';
  for (let k = 1; k <= 26; k++) {
    const t = k / 26;
    const x = 2 * t * (1 - t) * cx + t * t * ex;
    const y = 2 * t * (1 - t) * cy + t * t * ey;
    const l = long * 0.26 * Math.sin(Math.PI * Math.min(1, t * 0.86 + 0.14));
    const s = Math.cos(angle) >= 0 ? 1 : -1;
    d += `M${x.toFixed(1)} ${y.toFixed(1)}q${(s * l * 0.3).toFixed(1)} ${(l * 0.3).toFixed(1)} ${(s * l * 0.32).toFixed(1)} ${l.toFixed(1)}M${x.toFixed(1)} ${y.toFixed(1)}q${(s * l * 0.5).toFixed(1)} ${(-l * 0.1).toFixed(1)} ${(s * l * 0.62).toFixed(1)} ${(l * 0.45).toFixed(1)}`;
  }
  return { spine: `M0 0Q${cx.toFixed(1)} ${cy.toFixed(1)} ${ex.toFixed(1)} ${ey.toFixed(1)}`, leaves: d };
}
const FRONDS = [-2.95, -2.55, -2.2, -1.85, -1.5, -1.2, -0.85, -0.5, -0.12, 0.2, 2.95].map((a, i) => frond(a, 128 + (i % 3) * 14));
interface Palm { x: number; y: number; h: number; k: number }
const PALMS: Palm[] = [{ x: 116, y: 800, h: 330, k: 1.05 }, { x: 1500, y: 806, h: 372, k: 1.15 }, { x: 1412, y: 790, h: 214, k: 0.72 }];
const Trunk = ({ x, y, h }: Palm) => (
  <g transform={`translate(${x} ${y})`}>
    <path d={`M-13 0 C-10 ${-h * 0.4} -12 ${-h * 0.6} -6 ${-h} L6 ${-h} C12 ${-h * 0.6} 10 ${-h * 0.4} 13 0Z`} fill="#25406b" />
    <path d={`M4 0 C6 ${-h * 0.4} 8 ${-h * 0.6} 3 ${-h} L6 ${-h} C12 ${-h * 0.6} 10 ${-h * 0.4} 13 0Z`} fill="#142a50" />
    {Array.from({ length: Math.floor(h / 24) }, (_, i) => <circle key={i} cx={i % 2 ? 9 : -9} cy={-14 - i * 24} r="4" fill={LAMP[i % 5]} />)}
    <path d={`M-7 ${-h + 6} C-10 ${-h - 26} -6 ${-h - 44} 0 ${-h - 52} C6 ${-h - 44} 10 ${-h - 26} 7 ${-h + 6}Z`} fill="#1c5c58" />
  </g>
);
const Crown = ({ x, y, h, k }: Palm) => (
  <g transform={`translate(${x} ${y - h - 44}) scale(${k})`}>
    {FRONDS.map((f, i) => <g key={i} fill="none" strokeLinecap="round" stroke={i % 2 ? '#17685c' : '#0f4a4c'}><path d={f.leaves} strokeWidth="3.4" /><path d={f.spine} strokeWidth="4" stroke="#2a8a72" /></g>)}
  </g>
);

const Reindeer = ({ x, y }: { x: number; y: number }) => (
  <g transform={`translate(${x} ${y})`}>
    <path d="M5 17 C10 12 18 14 25 14 L31 5 C32 2 36 1 39 3 L43 6 L38 8 L35 9 L31 18 C29 23 24 23 20 22 L11 23 C6 24 3 21 5 17Z" />
    <path d="M9 21 L1 27 M13 22 L8 31 M25 20 L34 24 M23 21 L31 30 M34 3 L31 -6 M33 -1 L28 -3 M36 2 L39 -6 M37 -2 L42 -4 M5 16 L2 14" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
  </g>
);
const Sleigh = () => (
  <g fill="currentColor">
    <path d="M58 6 L330 10" stroke="currentColor" strokeWidth="1.2" fill="none" />
    <path d="M0 4 C2 20 8 24 18 24 H46 C58 24 62 14 60 4 C54 10 46 12 40 10 C36 0 26 -2 20 2 C12 4 6 0 0 -4Z" />
    <path d="M-2 32 H52 C64 32 68 24 66 16 M12 24 V32 M44 24 V32" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" />
    <path d="M2 2 C-6 -14 8 -26 20 -18 C28 -12 24 2 20 4Z" />
    <path d="M26 8 C24 -8 30 -14 36 -14 C44 -14 46 -4 46 8Z M30 -15 C30 -24 42 -24 42 -15Z M29 -18 C30 -28 40 -30 46 -26 L40 -24 L43 -18Z" />
    {[90, 150, 210, 270].map((x, i) => <Reindeer key={x} x={x} y={-8 - i * 3} />)}
  </g>
);

export const Night = memo(function Night() {
  const layer = (className: string, children: ReactNode, style?: CSSProperties) => <svg className={`capa ${className}`} viewBox="0 0 1600 900" style={style}>{children}</svg>;
  return (
    <>
      {layer('', <>
      <defs>
        <linearGradient id="cielo" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#081a40" /><stop offset=".42" stopColor="#15407a" /><stop offset=".6" stopColor="#3f73a4" /><stop offset=".7" stopColor="#f0b184" /><stop offset=".74" stopColor="#f7cf9d" />
        </linearGradient>
        <linearGradient id="mar" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#6d8fae" /><stop offset=".3" stopColor="#1f5284" /><stop offset="1" stopColor="#0c2a55" /></linearGradient>
        <linearGradient id="suelo" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#e6eefb" /><stop offset=".16" stopColor="#a9c0e2" /><stop offset="1" stopColor="#2c4c80" /></linearGradient>
        <radialGradient id="halo"><stop offset="0" stopColor="#fff6d8" stopOpacity=".6" /><stop offset=".4" stopColor="#ffe9b0" stopOpacity=".2" /><stop offset="1" stopColor="#ffe9b0" stopOpacity="0" /></radialGradient>
        <linearGradient id="faro"><stop offset="0" stopColor="#fff6cf" stopOpacity=".75" /><stop offset="1" stopColor="#fff6cf" stopOpacity="0" /></linearGradient>
      </defs>
      <rect width="1600" height="900" fill="url(#cielo)" />
      <circle cx="1392" cy="138" r="190" fill="url(#halo)" />
      <circle cx="1392" cy="138" r="58" fill="#fff3cf" />
      <g fill="#ecd9a5"><circle cx="1372" cy="122" r="11" /><circle cx="1410" cy="156" r="15" /><circle cx="1414" cy="112" r="6" /><circle cx="1376" cy="164" r="5" /></g>

      {/* La ciudad */}
      <g fill="#274a78">
        {HOUSES.map((h, i) => <g key={i}><rect x={h.x} y={650 - h.h} width={h.w} height={h.h + 6} />{h.win.map((w, k) => w && <rect key={k} x={h.x + 8 + (k % 3) * 14} y={650 - h.h + 10 + Math.floor(k / 3) * 18} width="6" height="9" fill="#ffd98a" />)}</g>)}
      </g>
      <g fill="#1b3a67">
        <path d="M186 652 V596 H226 V574 H374 V596 H414 V652Z" />
        <path d="M252 574 V548 H348 V574Z M262 548 C262 500 280 478 300 474 C320 478 338 500 338 548Z M294 474 V452 H306 V474Z M298 452 L300 432 L302 452Z" />
        <g fill="#2f5b93">{[266, 280, 294, 308, 322, 336].map((x) => <rect key={x} x={x - 3} y="552" width="4" height="20" />)}<path d="M274 540 C276 510 286 492 298 486 C288 500 286 520 286 540Z" /></g>
        <g fill="#ffd98a">{Array.from({ length: 13 }, (_, i) => <rect key={i} x={196 + i * 16.5} y="608" width="6" height="26" rx="3" />)}</g>
      </g>
      <rect y="650" width="1600" height="130" fill="url(#mar)" />
      {/* El Morro */}
      </>)}
      {[0, 1, 2].map((n) => <Fragment key={n}>{layer(`tw t${n}`, <g fill="#fff">{STARS.filter((s) => s.group === n).map((s, i) => <circle key={i} cx={s.x} cy={s.y} r={s.r} />)}</g>)}</Fragment>)}
      <svg className="sleigh" viewBox="-12 -34 350 80" width="350" height="80" color="#0a1c40"><Sleigh /></svg>
      {layer('waves', <g stroke="#ffe2b0" strokeWidth="2.5" strokeLinecap="round">
        {Array.from({ length: 34 }, (_, i) => <path key={i} d={`M${(i * 173) % 1600} ${658 + (i % 7) * 11} h${16 + (i % 5) * 11}`} opacity={0.5 - (i % 7) * 0.055} />)}
      </g>)}
      {layer('beam', <path d="M1296 500 L1936 420 L1936 580Z" fill="url(#faro)" />, { transformOrigin: '1296px 500px' })}
      {layer('', <>
      <g transform="translate(1296 0)">
        <path d="M-150 664 L-128 628 L-96 622 L-84 598 L92 598 L104 620 L160 626 L204 664Z" fill="#17335c" />
        <path d="M-84 598 h176 v-9 h-14 v5 h-16 v-5 h-16 v5 h-16 v-5 h-16 v5 h-16 v-5 h-16 v5 h-16 v-5 h-16 v5 h-16 v-5 h-18Z" fill="#17335c" />
        <path d="M-15 594 L-11 514 H11 L15 594Z" fill="#dfe6f2" /><path d="M3 594 L3 514 H11 L15 594Z" fill="#a4b5d0" />
        <rect x="-16" y="508" width="32" height="7" rx="2" fill="#35568a" /><rect x="-9" y="490" width="18" height="18" fill="#ffeaa8" /><path d="M-12 490 C-10 478 10 478 12 490Z" fill="#35568a" />
        <circle cy="499" r="42" fill="url(#halo)" />
      </g>

      <path d="M0 782 C260 716 520 742 800 736 C1090 742 1350 716 1600 782 V900 H0Z" fill="url(#suelo)" />
      {PALMS.map((p) => <Trunk key={p.x} {...p} />)}
      </>)}
      {PALMS.map((p) => <Fragment key={p.x}>{layer('crown', <Crown {...p} />, { transformOrigin: `${p.x}px ${p.y - p.h - 40}px`, animationDelay: `${-p.x / 300}s` })}</Fragment>)}
    </>
  );
});
