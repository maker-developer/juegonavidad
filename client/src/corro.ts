/*
 * La mesa vista desde arriba: dónde se sienta cada quien y cuánto sitio queda en el centro. Todo en píxeles de su caja.
 * El primero va abajo en el medio, y los demás siguen hacia su izquierda, a la misma distancia unos de otros por el borde.
 */
/** `dx`, `dy`: hacia dentro de la mesa. */
export interface Sitio { x: number; y: number; dx: number; dy: number }
export interface Corro {
  /** El lado de cada foto. */
  u: number;
  /** El borde de la mesa pasa por el centro de las fotos. */
  x: number; y: number; w: number; h: number; r: number;
  sitios: Sitio[];
  /** Mi carta, delante de mí. */
  carta: Caja;
  /** Lo que queda libre en el medio, y cuánto sería si mi carta no estuviera en la mesa. */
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
  /** Lo que como poco hace falta en el centro. */
  hueco: { w: number; h: number };
}

/** El punto a `s` píxeles de camino por el borde, desde abajo en el medio y hacia la izquierda. */
function borde(s: number, x: number, y: number, w: number, h: number, r: number): Sitio {
  const a = w / 2 - r, b = h - 2 * r, q = (Math.PI * r) / 2;
  const [l, t, R, B] = [x + r, y + r, x + w - r, y + h - r];
  const arc = (cx: number, cy: number, from: number, k: number): Sitio => { const g = from + (k / r); return { x: cx + r * Math.cos(g), y: cy + r * Math.sin(g), dx: -Math.cos(g), dy: -Math.sin(g) }; };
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
      if (free && plan.centro.w >= m.hueco.w * f && plan.centro.h >= m.hueco.h * f) return plan;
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
    const sitios = anchos.map((_, i) => borde((all * i) / n, x, y, w, h, r));
    const free = sitios.every((p, i) => sitios.every((q, j) => j <= i
      || Math.abs(p.x - q.x) >= (wide[i] + wide[j]) / 2 + m.aire || Math.abs(p.y - q.y) >= u + m.baja + m.aire));
    // Acostada, mi carta va a mi derecha: arriba le quitaría alto al centro.
    const flat = w > h, me = sitios[0], k = m.carta;
    const carta: Caja = !k ? { x: me.x, y: me.y, w: 0, h: 0 } : { w: k.w, h: k.h, ...(flat ? { x: me.x + u / 2 + k.w / 2 + 8, y: me.y - k.h / 2 + u * 0.12 } : { x: me.x, y: me.y - u / 2 - k.h / 2 - k.lejos }) };
    // El hueco va centrado a lo ancho. De todos los posibles, el que más sirve: ni un pasillo ni una rendija.
    const mid = x + w / 2;
    const hueco = (con: boolean) => {
      let caja: Caja = { x: mid, y: y + h / 2, w: 0, h: 0 }, best = -1;
      for (let half = w / 2 - 10; half >= 40; half -= 4) {
        const over = half - (w / 2 - r), rim = over > 0 ? r - Math.sqrt(Math.max(0, r * r - over * over)) : 0;
        let [top, end] = [y + rim + 12, y + h - rim - 12];
        sitios.forEach((p, i) => {
          if (Math.abs(p.x - mid) >= half + wide[i] / 2 + 6) return;
          if (p.y < y + h / 2) top = Math.max(top, p.y + u / 2 + m.baja + 7); else end = Math.min(end, p.y - u / 2 - 7);
        });
        if (con && k && Math.abs(carta.x - mid) < half + k.w / 2 + 6) end = Math.min(end, carta.y - k.h / 2 - 8);
        const score = Math.min(2 * half, 330) * Math.min(end - top, 330);
        if (end > top && score > best) { best = score; caja = { x: mid, y: (top + end) / 2, w: 2 * half, h: end - top }; }
      }
      return caja;
    };
    return { free, plan: { u, x, y, w, h, r, sitios, carta, centro: hueco(true), amplio: hueco(false) } as Corro };
  }
}

/** Lo que baja el rótulo por debajo de la foto, en el teléfono, y lo más ancho que puede ser. */
export const ROTULO = 27;
export const rotulo = (W: number) => Math.round(Math.min(84, Math.max(64, W * 0.215)));
/**
 * El reparto de sitios para una caja de `W` por `H`. `names`: lo que dice cada rótulo. `vh`: en la TV todo se mide en centésimas de su alto; en el teléfono, cero.
 * La mesa no es ni muy larga ni muy ancha, para que todos se vean, y queda centrada en su caja.
 */
export function sentar(W: number, H: number, names: string[], carta: boolean, vh = 0): Corro {
  const w = Math.min(W, H * 2.3), h = Math.min(H, W * 1.76), wide = w > h, low = h < 470;
  const c = corro(w, h, names.map((x) => (vh ? Math.min(20, Math.max(8, x.length * 1.32 + 2.2)) * vh : Math.min(rotulo(W), Math.max(48, x.length * 7.5 + 17)))), {
    max: Math.round(vh ? 13 * vh : Math.min(96, Math.max(58, Math.min(w, h * 1.05) * 0.205))), min: vh ? Math.round(6 * vh) : 36,
    sube: vh ? 2.4 * vh : 12, baja: vh ? 2.9 * vh : ROTULO, aire: vh || 4,
    // En un teléfono bajo, mi carta es más chica y queda medio metida debajo de mi foto.
    carta: !carta ? null : low ? { w: 36, h: 45, lejos: -5 } : { w: 44, h: 55, lejos: 6 },
    hueco: wide ? { w: w * 0.4, h: Math.min(vh ? 27 * vh : 150, h * 0.42) } : { w: w * 0.44, h: Math.min(230, h * 0.52 - 92) },
  });
  const [x, y] = [(W - w) / 2, (H - h) / 2];
  const move = <T extends { x: number; y: number }>(p: T): T => ({ ...p, x: p.x + x, y: p.y + y });
  return { ...move(c), sitios: c.sitios.map(move), carta: move(c.carta), centro: move(c.centro), amplio: move(c.amplio) };
}
