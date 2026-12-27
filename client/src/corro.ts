/*
 * La mesa vista desde arriba: dónde se sienta cada quien y cuánto sitio queda en el centro. Todo en píxeles de su caja.
 * El primero va abajo en el medio, y los demás siguen hacia su izquierda, a la misma distancia unos de otros por el borde.
 */
/** `dx`, `dy`: hacia dentro de la mesa. `fin`: cuánto hay desde su centro, en esa dirección, hasta donde acaban su foto y su rótulo. */
export interface Sitio { x: number; y: number; dx: number; dy: number; fin: number }
/** Las cartas de los demás, en lados de foto. Miran al centro y asoman algo más de la mitad por debajo de la foto o del rótulo. */
export const NAIPE = { w: 0.42, h: 0.53, sale: 0.03 };
export interface Corro {
  /** Todo el sitio que hay, con la mesa en el medio. */
  ancho: number; alto: number;
  /** Nadie pisa a nadie. */
  cabe: boolean;
  /** Lo más ancho que puede ser un rótulo, y el tamaño de la letra. */
  rot: number; em: number;
  /** El lado de cada foto. */
  u: number;
  /** El borde de la mesa pasa por el centro de las fotos. */
  x: number; y: number; w: number; h: number; r: number;
  sitios: Sitio[];
  /** Mi carta, delante de mí. */
  carta: Caja;
  /** Lo que queda libre en el medio, y cuánto sería sin una sola carta en la mesa. */
  centro: Caja; amplio: Caja;
}
/** `x`, `y`: su centro. */
export interface Caja { x: number; y: number; w: number; h: number }
export interface Medidas {
  max: number; min: number;
  /** Lo que sobresale por encima de la foto (la corona) y por debajo (el rótulo con el nombre). */
  sube: number; baja: number;
  /** Entre una persona y la de al lado. */
  aire: number;
  /** Mi carta, cuando está sobre la mesa, y lo que se aparta de mi foto. Sin ella, `null`. */
  carta: { w: number; h: number; lejos: number } | null;
  /** Lo que como poco hace falta en el centro, y con lo que ya se está a gusto. */
  hueco: { w: number; h: number }; bien: { w: number; h: number };
}

/** El punto a `s` píxeles de camino por el borde, desde abajo en el medio y hacia la izquierda. */
type Punto = Omit<Sitio, 'fin'>;
function borde(s: number, x: number, y: number, w: number, h: number, r: number): Punto {
  const a = w / 2 - r, b = h - 2 * r, q = (Math.PI * r) / 2;
  const [l, t, R, B] = [x + r, y + r, x + w - r, y + h - r];
  const arc = (cx: number, cy: number, from: number, k: number): Punto => { const g = from + (k / r); return { x: cx + r * Math.cos(g), y: cy + r * Math.sin(g), dx: -Math.cos(g), dy: -Math.sin(g) }; };
  if (s < a) return { x: x + w / 2 - s, y: y + h, dx: 0, dy: -1 };
  if ((s -= a) < q) return arc(l, B, Math.PI / 2, s);
  if ((s -= q) < b) return { x, y: B - s, dx: 1, dy: 0 };
  if ((s -= b) < q) return arc(l, t, Math.PI, s);
  if ((s -= q) < 2 * a) return { x: l + s, y, dx: 0, dy: 1 };
  if ((s -= 2 * a) < q) return arc(R, t, -Math.PI / 2, s);
  if ((s -= q) < b) return { x: x + w, y: t + s, dx: -1, dy: 0 };
  if ((s -= b) < q) return arc(R, B, 0, s);
  return { x: R - (s - q), y: y + h, dx: 0, dy: -1 };
}

/** Hacia dentro, a veces lo último que hay es la foto y a veces una esquina o el pie del rótulo. */
function fin({ dx, dy }: Punto, u: number, ancho: number, baja: number): number {
  const t = Math.min(Math.abs(dx) > 0.01 ? ancho / 2 / Math.abs(dx) : 1e9, dy > 0.01 ? (u / 2 + baja) / dy : 1e9);
  return t * dy > u / 2 - baja / 3 ? Math.max(u / 2, t) : u / 2;
}

/**
 * `anchos`: lo que mide el rótulo de cada quien. Se prueba con las fotos más grandes, y se van achicando hasta que nadie se pisa y en el centro cabe lo que hace falta.
 * Si no hay manera, ceden las dos cosas a la vez, y no solo las fotos.
 */
export function corro(W: number, H: number, anchos: number[], m: Medidas): Corro {
  const n = anchos.length;
  let last: Corro | null = null;
  for (const f of [1, 0.93, 0.86, 0.79, 0.72, 0.65]) {
    for (let u = m.max; u >= Math.max(m.min, m.max * (f * 0.9 - 0.18)); u -= 2) {
      const { free, plan } = prueba(u);
      if (free && Math.min(plan.centro.w, plan.amplio.w) >= m.hueco.w * f && plan.centro.h >= m.hueco.h * f) return plan;
      if (free && !last) last = plan;
    }
  }
  return last ?? prueba(m.min).plan;

  function prueba(u: number) {
    const wide = anchos.map((a) => Math.max(u + 6, a));
    const side = Math.max(...wide) / 2;
    const [x, y] = [side, u / 2 + m.sube];
    const [w, h] = [W - 2 * side, H - y - u / 2 - m.baja];
    const r = Math.min(w, h) / 2;
    const all = 2 * (w + h) - (8 - 2 * Math.PI) * r;
    const sitios = anchos.map((a, i): Sitio => { const p = borde((all * i) / n, x, y, w, h, r); return { ...p, fin: fin(p, u, a, m.baja) }; });
    const free = sitios.every((p, i) => sitios.every((q, j) => j <= i
      || Math.abs(p.x - q.x) >= (wide[i] + wide[j]) / 2 + m.aire || Math.abs(p.y - q.y) >= u + m.baja + m.aire));
    // Acostada, mi carta va a mi derecha, si cabe: arriba le quitaría alto al centro.
    const me = sitios[0], k = m.carta, flat = !!k && w > h && (sitios[n - 1].y < me.y - u || sitios[n - 1].x - me.x > u + k.w + 14);
    const carta: Caja = !k ? { x: me.x, y: me.y, w: 0, h: 0 } : { w: k.w, h: k.h, ...(flat ? { x: me.x + u / 2 + k.w / 2 + 8, y: me.y - k.h / 2 + u * 0.12 } : { x: me.x, y: me.y - u / 2 - k.h / 2 - k.lejos }) };
    // Todo lo que hay alrededor del centro: la gente con su rótulo, las cartas de los demás y la mía.
    const mid = x + w / 2, half = y + h / 2;
    const gente = sitios.map((p, i) => ({ x: p.x, y: p.y, w: wide[i] / 2 + 6, top: p.y - u / 2 - 7, end: p.y + u / 2 + m.baja + 7 }));
    const cartas = sitios.slice(k ? 1 : 0).map((p) => {
      const [cx, cy, a, b] = [p.x + p.dx * (p.fin + NAIPE.sale * u), p.y + p.dy * (p.fin + NAIPE.sale * u), (NAIPE.w * u) / 2, (NAIPE.h * u) / 2];
      const [hw, hh] = [Math.abs(p.dx) * b + Math.abs(p.dy) * a, Math.abs(p.dy) * b + Math.abs(p.dx) * a];
      return { x: cx, y: p.y, w: hw + 5, top: cy - hh - 5, end: cy + hh + 5 };
    });
    if (k) cartas.push({ x: carta.x, y: me.y, w: k.w / 2 + 6, top: carta.y - k.h / 2 - 8, end: 0 });
    // El hueco va centrado a lo ancho. De todos los posibles, el que más sirve: ni un pasillo ni una rendija.
    const hueco = (con: boolean) => {
      let caja: Caja = { x: mid, y: half, w: 0, h: 0 }, best = -1;
      for (let a = w / 2 - 10; a >= 40; a -= 4) {
        const over = a - (w / 2 - r), rim = over > 0 ? r - Math.sqrt(Math.max(0, r * r - over * over)) : 0;
        let [top, end] = [y + rim + 12, y + h - rim - 12];
        for (const q of con ? [...gente, ...cartas] : gente) {
          if (Math.abs(q.x - mid) >= a + q.w) continue;
          if (q.y < half) top = Math.max(top, q.end); else end = Math.min(end, q.top);
        }
        const score = Math.min(1, (2 * a) / m.bien.w) * Math.min(1, (end - top) / m.bien.h) + (Math.min(2 * a, 2 * m.bien.w) * Math.min(end - top, 2 * m.bien.h)) / 1e7;
        if (end > top && score > best) { best = score; caja = { x: mid, y: (top + end) / 2, w: 2 * a, h: end - top }; }
      }
      return caja;
    };
    return { free, plan: { ancho: W, alto: H, cabe: free, rot: 0, em: 16, u, x, y, w, h, r, sitios, carta, centro: hueco(true), amplio: hueco(false) } as Corro };
  }
}

/** Lo que baja el rótulo por debajo de la foto, en el teléfono. */
export const ROTULO = 27;
/** Lo que mide el rótulo de un nombre, sin pasar de `rot`. */
export const rotulo = (name: string, rot: number, vh = 0) => Math.min(rot, vh ? Math.max(8, name.length * 1.32 + 2.2) * vh : Math.max(48, name.length * 7.5 + 17));
/**
 * El reparto de sitios para una caja de `W` por `H`. `names`: lo que dice cada rótulo. `vh`: en la TV todo se mide en centésimas de su alto; en el teléfono, cero.
 * La mesa no es ni muy larga ni muy ancha, para que todos se vean, y queda centrada en su caja.
 */
export function sentar(W: number, H: number, names: string[], carta: boolean, vh = 0): Corro {
  const w = Math.min(W, H * 2.3), h = Math.min(H, W * 1.76), wide = w > h, low = h < 470;
  const rot = vh ? 20 * vh : Math.round(Math.min(84, Math.max(64, W * 0.215)));
  let c: Corro | undefined;
  // Con mucha gente en poco sitio, lo que cede son los nombres largos.
  for (const r of [rot, rot * 0.86, rot * 0.74, rot * 0.64]) {
    if (c?.cabe) break;
    c = corro(w, h, names.map((x) => rotulo(x, r, vh)), {
      max: Math.round(vh ? 13 * vh : Math.min(96, Math.max(58, Math.min(w, h * 1.05) * 0.205))), min: vh ? Math.round(6 * vh) : 36,
      sube: vh ? 2.4 * vh : 12, baja: vh ? 2.9 * vh : ROTULO, aire: vh || 4,
      // En un teléfono bajo, mi carta es más chica y queda medio metida debajo de mi foto.
      carta: !carta ? null : low ? { w: 36, h: 45, lejos: -5 } : { w: 44, h: 55, lejos: 6 },
      hueco: wide ? { w: w * 0.4, h: Math.min(vh ? 27 * vh : 150, h * 0.42) } : { w: w * 0.44, h: Math.min(230, h * 0.52 - 92) },
      bien: vh ? { w: 46 * vh, h: 30 * vh } : { w: 172, h: 190 },
    });
    c.rot = r;
  }
  const [x, y] = [(W - w) / 2, (H - h) / 2], s = c!;
  const move = <T extends { x: number; y: number }>(p: T): T => ({ ...p, x: p.x + x, y: p.y + y });
  return { ...move(s), ancho: W, alto: H, em: vh ? 2.75 * vh : 16, sitios: s.sitios.map(move), carta: move(s.carta), centro: move(s.centro), amplio: move(s.amplio) };
}
