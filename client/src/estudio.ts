/**
 * El estudio: un solo lienzo de 3D que se muda a la pantalla que lo necesita. Sin librerías.
 * Donde no lo haya, cada pieza tiene su versión plana.
 */
export type V3 = [number, number, number];
export type Quat = [number, number, number, number];

export const sheet = typeof document === 'undefined' ? null! : document.createElement('canvas');
let gl: WebGLRenderingContext | null | undefined;
/** Si el teléfono quita el contexto y lo devuelve, todo se vuelve a crear. */
let age = 1;

export function studio(): WebGLRenderingContext | null {
  if (gl !== undefined) return gl;
  gl = null;
  try {
    // Sin tarjeta gráfica de verdad sale mejor la versión plana. Los navegadores de las pruebas no la tienen.
    const g = sheet.getContext('webgl', { antialias: true, alpha: true, failIfMajorPerformanceCaveat: !navigator.webdriver });
    if (g?.getExtension('OES_standard_derivatives')) gl = g;
  } catch { /* sin 3D */ }
  sheet.addEventListener('webglcontextlost', (e) => e.preventDefault());
  sheet.addEventListener('webglcontextrestored', () => { gl!.getExtension('OES_standard_derivatives'); age++; });
  return gl;
}
/** De qué contexto es lo que hay: cambia cuando el teléfono lo quita y lo devuelve. */
export const epoch = () => age;
/** Algo que se crea una vez por contexto. */
export function once<T>(make: (g: WebGLRenderingContext) => T): (g: WebGLRenderingContext) => T {
  let made: T, at = 0;
  return (g) => { if (at !== age) { made = make(g); at = age; } return made; };
}

export interface Program { id: WebGLProgram; to(name: string): WebGLUniformLocation | null }
const making: { id: WebGLProgram; parts: WebGLShader[] }[] = [];
/** Lo pone a compilar y sigue: preguntar enseguida si ya está dejaría la pantalla parada. */
export function program(g: WebGLRenderingContext, attributes: string[], vertex: string, fragment: string): Program {
  const id = g.createProgram()!, parts: WebGLShader[] = [];
  for (const [kind, text] of [[g.VERTEX_SHADER, vertex], [g.FRAGMENT_SHADER, fragment]] as const) {
    const s = g.createShader(kind)!;
    g.shaderSource(s, text); g.compileShader(s); g.attachShader(id, s); parts.push(s);
  }
  attributes.forEach((n, i) => g.bindAttribLocation(id, i, n));
  g.linkProgram(id);
  making.push({ id, parts });
  const to = new Map<string, WebGLUniformLocation | null>();
  return { id, to: (n) => { if (!to.has(n)) to.set(n, g.getUniformLocation(id, n)); return to.get(n)!; } };
}

export const breath = (ms = 0) => new Promise<void>((ok) => setTimeout(ok, ms));
/** Espera a que esté todo compilado, sin parar la pantalla. Si algo no compila, falla aquí y no a mitad de un dibujo. */
export async function compiled(g: WebGLRenderingContext) {
  const own = !!g.getExtension('KHR_parallel_shader_compile');
  for (const { id, parts } of making.splice(0)) {
    for (let i = 0; own && i < 200 && !g.isContextLost() && !g.getProgramParameter(id, 0x91b1); i++) await breath(10);
    if (!g.getProgramParameter(id, g.LINK_STATUS) && !g.isContextLost()) throw new Error(parts.map((s) => g.getShaderInfoLog(s)).join(' ') || g.getProgramInfoLog(id) || 'sombreador');
  }
}

/** La cámara mira al centro desde delante y arriba. `x`, `y`: corrimiento en píxeles; `unit`: píxeles por unidad en el centro. */
export interface Camera { rise: number; far: number; unit: number; x: number; y: number; w: number; h: number }
export const CAMERA = `
uniform vec4 uCam, uView;
vec4 seen(vec3 w){ float z = uCam.z - (w.y*uCam.y + w.z*uCam.x), k = 2.*uCam.w*uCam.z;
  return vec4(k*w.x/uView.x + uView.z*z, k*(w.y*uCam.x - w.z*uCam.y)/uView.y + uView.w*z, (z - uCam.z)/uCam.z*z, z); }
`;
export const EYE = 'vec3 eye(){ return vec3(0., uCam.y, uCam.x)*uCam.z; }';
export function aim(g: WebGLRenderingContext, p: Program, c: Camera) {
  g.uniform4f(p.to('uCam'), Math.cos(c.rise), Math.sin(c.rise), c.far, c.unit);
  g.uniform4f(p.to('uView'), c.w, c.h, (2 * c.x) / c.w, (-2 * c.y) / c.h);
}
/** Dónde cae un punto en la pantalla, en píxeles desde el centro de la cámara, y cuánto se agranda ahí. */
export function project(c: Camera, [x, y, z]: V3): V3 {
  const cos = Math.cos(c.rise), sin = Math.sin(c.rise), k = c.far / (c.far - (y * sin + z * cos));
  return [x * k * c.unit, (z * sin - y * cos) * k * c.unit, k];
}

/**
 * La luz: una ventana grande arriba a la izquierda, un reflejo estrecho a la derecha y el color de lo que haya alrededor.
 * Es la misma para todo, y así parece del mismo sitio.
 */
export const LIGHT = `
uniform vec3 uSky, uBack, uFloor;
const vec3 KEY = vec3(-.4746, .7911, .3859);
float box(vec2 p, vec2 b, float r){ vec2 q = abs(p) - b + r; return length(max(q, 0.)) + min(max(q.x, q.y), 0.) - r; }
vec3 around(vec3 d, float blur){
  vec3 c = mix(uFloor, uBack, smoothstep(-.35, .25, d.y)); c = mix(c, uSky, smoothstep(.1, .9, d.y));
  vec3 a = normalize(cross(vec3(0., 1., 0.), KEY)), b = cross(KEY, a); float k = dot(d, KEY);
  vec2 q = vec2(dot(d, a), dot(d, b))/max(k, .03);
  float pane = smoothstep(blur, -blur, box(q, vec2(.6, .4), .14))*step(0., k);
  pane *= 1. - .5*smoothstep(.03, .012, abs(q.x))*step(blur, .12);
  float strip = smoothstep(.965 - blur*.25, .995, dot(d, normalize(vec3(.88, .34, .33))));
  // Un estudio es oscuro salvo las ventanas: así los colores salen llenos.
  return c*.34 + vec3(1., .985, .95)*(pane*2. + .6*strip);
}
/** Plástico o laca: color por debajo y barniz por encima. Con metal, el color es el del reflejo. */
vec3 lit(vec3 color, vec3 n, vec3 v, float gloss, float metal, float blur, float key, float open){
  float d = clamp((dot(n, KEY) + .22)/1.22, 0., 1.)*key;
  vec3 near = mix(uFloor, uSky, n.y*.5 + .5);
  vec3 c = color*(near*.52*open + vec3(1., .985, .95)*d*.86);
  float f = pow(1. - clamp(dot(n, v), 0., 1.), 5.);
  vec3 r = around(reflect(-v, n), blur)*open*mix(.35 + .65*key, 1., .4);
  return mix(c + r*(.042 + .75*f)*gloss, (r*1.15 + near*.55*open + d*.35)*mix(color, vec3(1.), f*.6), metal);
}
vec3 shown(vec3 c){ c = mix(c, 1. - exp(-c*1.2), smoothstep(.75, 1.7, max(c.r, max(c.g, c.b)))); return pow(clamp(c, 0., 1.), vec3(.4545)); }
/** La sombra blanda de una bola, y lo que tapa cuando está pegada. */
float ball(vec3 p, vec4 s){ vec3 o = p - s.xyz; float b = dot(o, KEY), h = b*b - dot(o, o) + s.w*s.w, d = sqrt(max(0., s.w*s.w - h)) - s.w, t = -b - sqrt(max(h, 0.));
  return t < 0. ? 1. : smoothstep(0., 1., 3.2*d/t); }
float near(vec3 p, vec3 n, vec4 s){ vec3 d = s.xyz - p; float l = length(d); return 1. - clamp(dot(n, d)/l, 0., 1.)*min(1., s.w*s.w/(l*l)); }
`;
const colors = new Map<string, V3>();
/** Se pregunta por el mismo color en cada punto: se lee una vez. */
export const rgb = (hex: string): V3 => { let c = colors.get(hex); if (!c) colors.set(hex, (c = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255) as V3)); return c; };
export const linear = (hex: string): V3 => rgb(hex).map((v) => v ** 2.2) as V3;

/** Barro para modelar: superficies hechas con una función, con su color y su acabado punto a punto. */
export interface Skin { c: V3 | ((u: number, v: number, p: V3) => V3); gloss?: number; metal?: number; /** Cuánta luz le llega. */ open?: number | ((u: number, v: number, p: V3) => number); /** Lo que mueve cada punto: depende de la pieza. */ t?: number | ((u: number, v: number) => number); uv?: (p: V3, u: number, v: number) => [number, number] }
export const WIDE = 15;
export class Clay {
  private room = new Float32Array(WIDE * 512);
  private size = 0;
  private i: number[] = [];
  /** Los números de cada punto, en el orden de `PARTS`. */
  get v() { return this.room.subarray(0, this.size); }
  /** Sitio para `n` puntos más. Devuelve dónde empieza. */
  private more(n: number) {
    const from = this.size; this.size += n * WIDE;
    if (this.size > this.room.length) { const next = new Float32Array(Math.max(this.size, this.room.length * 2)); next.set(this.room.subarray(0, from)); this.room = next; }
    return from;
  }
  /** `f(u, v)` da el punto. `at` lo lleva a su sitio: el color y el dibujo se deciden antes de moverlo. */
  add(nu: number, nv: number, f: (u: number, v: number) => V3, s: Skin, at?: (p: V3) => V3) {
    let k = this.more((nu + 1) * (nv + 1));
    const base = k / WIDE, o = this.room, g = at ? (u: number, v: number) => at(f(u, v)) : f, e = 0.0015;
    for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) {
      const u = i / nu, v = j / nv, raw = f(u, v), p = at ? at(raw) : raw;
      // En los polos la normal se toma un pelo más adentro.
      const w = Math.min(0.998, Math.max(0.002, v)), a = g(u - e, w), b = g(u + e, w), c = g(u, w - e), d = g(u, w + e);
      const x0 = b[0] - a[0], x1 = b[1] - a[1], x2 = b[2] - a[2], y0 = d[0] - c[0], y1 = d[1] - c[1], y2 = d[2] - c[2];
      const n0 = x1 * y2 - x2 * y1, n1 = x2 * y0 - x0 * y2, n2 = x0 * y1 - x1 * y0, l = Math.sqrt(n0 * n0 + n1 * n1 + n2 * n2) || 1;
      const color = typeof s.c === 'function' ? s.c(u, v, raw) : s.c, uv = s.uv?.(raw, u, v);
      o[k++] = p[0]; o[k++] = p[1]; o[k++] = p[2]; o[k++] = n0 / l; o[k++] = n1 / l; o[k++] = n2 / l; o[k++] = color[0]; o[k++] = color[1]; o[k++] = color[2];
      o[k++] = s.gloss ?? 1; o[k++] = s.metal ?? 0; o[k++] = typeof s.open === 'function' ? s.open(u, v, raw) : s.open ?? 1; o[k++] = typeof s.t === 'function' ? s.t(u, v) : s.t ?? 0; o[k++] = uv ? uv[0] : -1; o[k++] = uv ? uv[1] : -1;
    }
    for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) { const a = base + j * (nu + 1) + i, b = a + nu + 1; this.i.push(a, b, a + 1, a + 1, b, b + 1); }
    return this;
  }
  /** Repite lo ya modelado, dando la vuelta a la mesa: `n` veces en total, cada una `angle` más allá. `skin` cambia lo que toque de cada punto, que está en `o[k]`; `j` es su sitio en el original. */
  round(n: number, angle: number, skin: (o: Float32Array, k: number, turn: number, j: number) => void) {
    const size = this.size, tris = this.i.length;
    const from = this.more(((n - 1) * size) / WIDE), o = this.room;
    for (let q = 1; q < n; q++) {
      const s = Math.sin(angle * q), c = Math.cos(angle * q), at = from + (q - 1) * size;
      o.copyWithin(at, 0, size);
      for (let k = at; k < at + size; k += WIDE) for (let m = k; m <= k + 3; m += 3) { const x = o[m], z = o[m + 2]; o[m] = x * c + z * s; o[m + 2] = z * c - x * s; }
      for (let i = 0; i < tris; i++) this.i.push(this.i[i] + (q * size) / WIDE);
    }
    for (let q = 0; q < n; q++) for (let k = q * size; k < (q + 1) * size; k += WIDE) skin(o, k, q, k - q * size);
    return this;
  }
  bake(g: WebGLRenderingContext): Shape {
    const v = g.createBuffer()!, i = g.createBuffer()!;
    g.bindBuffer(g.ARRAY_BUFFER, v); g.bufferData(g.ARRAY_BUFFER, this.v, g.STATIC_DRAW);
    g.bindBuffer(g.ELEMENT_ARRAY_BUFFER, i); g.bufferData(g.ELEMENT_ARRAY_BUFFER, new Uint16Array(this.i), g.STATIC_DRAW);
    return { v, i, n: this.i.length };
  }
}
export interface Shape { v: WebGLBuffer; i: WebGLBuffer; n: number }
export const PARTS = ['aP', 'aN', 'aC', 'aM', 'aU'];
export function draw(g: WebGLRenderingContext, s: Shape) {
  g.bindBuffer(g.ARRAY_BUFFER, s.v); g.bindBuffer(g.ELEMENT_ARRAY_BUFFER, s.i);
  [3, 3, 3, 4, 2].reduce((at, n, k) => { g.enableVertexAttribArray(k); g.vertexAttribPointer(k, n, g.FLOAT, false, WIDE * 4, at * 4); return at + n; }, 0);
  g.drawElements(g.TRIANGLES, s.n, g.UNSIGNED_SHORT, 0);
}

const TAU = Math.PI * 2;
/** Una fila entera de puntos pregunta lo mismo: se contesta una vez. */
const recall = <T>(f: (v: number) => T) => { const keys = [NaN, NaN, NaN, NaN], said: T[] = []; let k = 0; return (v: number): T => { const i = keys.indexOf(v); if (i >= 0) return said[i]; k = (k + 1) % 4; keys[k] = v; return (said[k] = f(v)); }; };
/** Torno: un perfil que da la vuelta. */
export const lathe = (profile: (v: number) => [number, number], r = recall(profile)) => (u: number, v: number): V3 => { const [x, y] = r(v), a = -u * TAU; return [Math.sin(a) * x, y, Math.cos(a) * x]; };
export const torus = (R: number, r: number, y = 0, tall = r) => lathe((v) => [R - Math.cos(v * TAU) * r, y + Math.sin(v * TAU) * tall]);
export const egg = (x: number, y: number, z: number, [a, b, c]: V3) => (u: number, v: number): V3 => { const s = Math.sin(v * Math.PI), t = -u * TAU; return [x + a * s * Math.sin(t), y + b * Math.cos(v * Math.PI), z + c * s * Math.cos(t)]; };
/** Una forma que recorre una curva: `w` y `h` dan el ancho y el grueso en cada punto. `out`: hacia dónde mira el grueso. */
export function loft(path: (t: number) => V3, w: (t: number) => number, h: (t: number) => number, out: V3 = [0, 0, 1]) {
  const at = recall((v) => {
    const e = 0.01, t = Math.min(1 - e, Math.max(e, v)), a = path(t - e), b = path(t + e), d = norm([b[0] - a[0], b[1] - a[1], b[2] - a[2]]), side = norm(cross(d, out));
    return { p: path(v), side, up: cross(side, d), w: w(v), h: h(v) };
  });
  return (u: number, v: number): V3 => {
    const { p, side, up, w, h } = at(v), k = -u * TAU, s = Math.cos(k) * w, q = Math.sin(k) * h;
    return [p[0] + side[0] * s + up[0] * q, p[1] + side[1] * s + up[1] * q, p[2] + side[2] * s + up[2] * q];
  };
}
export const bezier = <T extends number[]>(...k: T[]) => (t: number): T => { let p = k; while (p.length > 1) p = p.slice(1).map((q, i) => q.map((x, j) => p[i][j] + (x - p[i][j]) * t) as T); return p[0]; };

export const cross = (a: V3, b: V3): V3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
export const dot = (a: V3, b: V3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
export const norm = (a: V3): V3 => { const l = Math.sqrt(a[0] * a[0] + a[1] * a[1] + a[2] * a[2]) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };
export const mul = (a: Quat, b: Quat): Quat => [
  a[3] * b[0] + a[0] * b[3] + a[1] * b[2] - a[2] * b[1], a[3] * b[1] - a[0] * b[2] + a[1] * b[3] + a[2] * b[0],
  a[3] * b[2] + a[0] * b[1] - a[1] * b[0] + a[2] * b[3], a[3] * b[3] - a[0] * b[0] - a[1] * b[1] - a[2] * b[2],
];
export const unit = (q: Quat): Quat => { const l = Math.hypot(...q) || 1; return q.map((x) => x / l) as Quat; };
export const turn = (x: number, y: number, z: number, a: number): Quat => { const l = Math.hypot(x, y, z) || 1, s = Math.sin(a / 2) / l; return [x * s, y * s, z * s, Math.cos(a / 2)]; };
/** Por columnas, como la quiere el sombreador. */
export const matrix = ([x, y, z, w]: Quat): number[] => [
  1 - 2 * (y * y + z * z), 2 * (x * y + w * z), 2 * (x * z - w * y), 2 * (x * y - w * z), 1 - 2 * (x * x + z * z), 2 * (y * z + w * x), 2 * (x * z + w * y), 2 * (y * z - w * x), 1 - 2 * (x * x + y * y),
];
export const spun = (m: number[], [x, y, z]: V3): V3 => [m[0] * x + m[3] * y + m[6] * z, m[1] * x + m[4] * y + m[7] * z, m[2] * x + m[5] * y + m[8] * z];
export const blend = (a: Quat, b: Quat, t: number): Quat => { const s = a[0] * b[0] + a[1] * b[1] + a[2] * b[2] + a[3] * b[3] < 0 ? -1 : 1; return unit(a.map((v, i) => v + (b[i] * s - v) * t) as Quat); };
