import { CAMERA, Clay, EYE, LIGHT, PARTS, WIDE, aim, draw, matrix, once, program, spun, type Camera, type V3 } from './estudio.ts';
import { photo } from './Horno.tsx';
import { LETTER, type Pose } from './tirada.ts';

/** El dado: resina blanca con los cantos redondos y los puntos, o las letras, hundidos y pintados. Mide 2 de lado. */
export interface Die extends Pose { /** Lo que lleva cada lado: +x +y +z, −x −y −z. */ faces: number[]; size: number }

const ROUND = 0.3, FLAT = 1 - ROUND;
/** Más puntos donde está la curva. */
const GRID = [0, 0.25, 0.5, 0.75, 1].map((t) => -FLAT - ROUND * Math.cos((t * Math.PI) / 2)).concat([0], [1, 0.75, 0.5, 0.25, 0].map((t) => FLAT + ROUND * Math.cos((t * Math.PI) / 2)));
const cube = once((g) => {
  const c = new Clay(), n = GRID.length - 1;
  const at = (k: number) => GRID[Math.min(n, Math.max(0, Math.round(k * n)))];
  for (let axis = 0; axis < 3; axis++) for (const s of [-1, 1]) {
    const from = c.v.length;
    c.add(n, n, (u, v) => { const p: V3 = [0, 0, 0]; p[axis] = s; p[(axis + 1) % 3] = at(u); p[(axis + 2) % 3] = at(v) * s; return p; }, { c: [1, 1, 1] });
    // Del cubo al dado redondeado: cada punto se separa de su esquina lo mismo.
    const o = c.v;
    for (let i = from; i < o.length; i += WIDE) {
      const p = [o[i], o[i + 1], o[i + 2]], q = p.map((x) => Math.min(FLAT, Math.max(-FLAT, x))), d = p.map((x, k) => x - q[k]), l = Math.hypot(...d) || 1;
      for (let k = 0; k < 3; k++) { o[i + k] = q[k] + (d[k] / l) * ROUND; o[i + 3 + k] = d[k] / l; }
    }
  }
  return c.bake(g);
});

const FACES = `
#extension GL_OES_standard_derivatives : enable
precision highp float; varying vec3 vP, vN, vL, vM; uniform mat3 uRot; uniform vec4 uAt; uniform vec3 uPlus, uMinus; uniform vec4 uCam; uniform float uTable;
${EYE} ${LIGHT}`;
/** Qué lado es este punto, qué lleva y sus dos direcciones. */
const SIDE = `
  vec3 a = abs(vM), n = normalize(vN), v = normalize(eye() - vP); float k; vec2 q; vec3 ex, ey; bool back;
  if (a.x > a.y && a.x > a.z) { back = vM.x < 0.; k = back ? uMinus.x : uPlus.x; q = vL.yz; ex = vec3(0., 1., 0.); ey = vec3(0., 0., 1.); }
  else if (a.y > a.z) { back = vM.y < 0.; k = back ? uMinus.y : uPlus.y; q = vL.zx; ex = vec3(0., 0., 1.); ey = vec3(1., 0., 0.); }
  else { back = vM.z < 0.; k = back ? uMinus.z : uPlus.z; q = vL.xy; ex = vec3(1., 0., 0.); ey = vec3(0., 1., 0.); }`;
/** La resina con lo pintado encima. Antes hay que haber dicho `m` (hacia dónde mira la superficie), `paint`, `hole` (la pared en sombra) e `ink`. */
const RESIN = `
  float edge = 1. - max(a.x, max(a.y, a.z));
  // Con luz, la resina se ve clara por dentro; en la sombra tira a lavanda.
  float up = clamp((vP.y - uTable)/(uAt.w*1.5), 0., 1.);
  float sun = clamp(dot(n, KEY)*.8 + .45, 0., 1.);
  vec3 body = mix(vec3(.80, .76, 1.), vec3(.985, .975, 1.), sun);
  vec3 c = lit(body, m, v, .9, 0., .1, 1., mix(.72, 1., up)) + body*vec3(.19, .18, .24)*(1. - sun)*up;
  c += vec3(.05, .045, .07)*smoothstep(.02, .22, edge);
  vec3 drop = lit(ink, m, v, .85, 0., .12, 1. - .75*hole, mix(.6, 1., up)*(1. - .5*hole));
  gl_FragColor = vec4(shown(mix(c, drop, paint)), 1.);`;
const POINT = `
attribute vec3 aP, aN; uniform mat3 uRot; uniform vec4 uAt; varying vec3 vP, vN, vL, vM; ${CAMERA}
void main(){ vL = aP; vM = aN; vN = uRot*aN; vP = uRot*aP*uAt.w + uAt.xyz; gl_Position = seen(vP); }`;

const resin = once((g) => program(g, PARTS, POINT, `${FACES}
/** Los puntos de una cara: a qué distancia está el más cercano. x: distancia; yz: hacia dónde. */
vec3 pip(vec2 p, float n){
  vec2 a = abs(p); float s = .46, big = n < 1.5 ? .3 : .185; vec2 c = vec2(0.);
  if (n > 1.5) {
    float odd = mod(n, 2.); bool mid = odd > .5 && a.x + a.y < s;
    if (!mid) {
      if (n < 3.5) c = p.x + p.y > 0. ? vec2(s) : vec2(-s);
      else { c = sign(p)*s; if (n > 5.5 && a.y < s*.5) c.y = 0.; }
    }
  }
  vec2 d = p - c; return vec3(length(d)/big, d/big);
}
void main(){ ${SIDE}
  vec3 d = pip(q, k); vec2 f = fwidth(q); float w = min(.25, max(f.x, f.y)/(k < 1.5 ? .3 : .185)*.9), paint = smoothstep(1. + w, 1. - w, d.x);
  // El hueco: un cuenco con el borde redondeado. La pared baja hacia el centro.
  vec3 wall = uRot*(ex*d.y + ey*d.z)/max(d.x, .001);
  vec3 m = normalize(n - wall*(d.x < 1. ? d.x*.95 : .6*smoothstep(1.3, 1., d.x)));
  float hole = smoothstep(.55, 1., d.x)*step(d.x, 1.)*clamp(dot(wall, KEY)*1.6, 0., 1.);
  vec3 ink = k < 1.5 ? vec3(.86, .03, .075) : vec3(.013, .010, .058);
  ${RESIN}
}`));

/** Las letras talladas: `uAbc` guarda lo lejos que está cada punto del borde de su letra. */
const carved = once((g) => program(g, PARTS, POINT, `${FACES}
uniform sampler2D uAbc;
float deep(vec2 p, float g){ vec2 u = clamp(vec2(.5) + vec2(p.x, -p.y)/1.72, .01, .99); return texture2D(uAbc, (vec2(mod(g, 8.), floor(g/8. + .001)) + u)/vec2(8., 4.)).r; }
void main(){ ${SIDE}
  // Vista desde fuera, la letra no puede salir al revés.
  if (back) { q.x = -q.x; ex = -ex; }
  float code = k - 10., t = mod(code + .001, 4.), g = floor(code/4. + .001);
  vec2 p = t < 1. ? q : t < 2. ? vec2(q.y, -q.x) : t < 3. ? -q : vec2(-q.y, q.x);
  float d = deep(p, g), w = clamp(fwidth(d)*.75, .008, .2), paint = smoothstep(.5 - w, .5 + w, d); const float e = .03;
  vec2 s = vec2(deep(p + vec2(e, 0.), g) - deep(p - vec2(e, 0.), g), deep(p + vec2(0., e), g) - deep(p - vec2(0., e), g));
  s = t < 1. ? s : t < 2. ? vec2(-s.y, s.x) : t < 3. ? -s : vec2(s.y, -s.x);
  // La pared baja del borde hacia dentro, y el fondo es plano.
  float steep = length(s); vec3 wall = uRot*(ex*s.x + ey*s.y)/max(steep, .001); steep = min(1., steep*3.);
  vec3 m = normalize(n + wall*steep*(d > .5 ? .95*smoothstep(.86, .54, d) : .55*smoothstep(.36, .5, d)));
  float hole = step(.5, d)*smoothstep(.9, .55, d)*steep*clamp(-dot(wall, KEY)*1.6, 0., 1.);
  vec3 ink = vec3(.86, .03, .075);
  ${RESIN}
}`));
/** Las letras, traídas de antemano. Sin ellas el dado saldría en blanco: quien llama se entera y usa el plano. */
let abc: HTMLImageElement | null = null;
const inks = once((g) => {
  const t = g.createTexture();
  g.bindTexture(g.TEXTURE_2D, t);
  g.pixelStorei(g.UNPACK_FLIP_Y_WEBGL, false);
  g.texImage2D(g.TEXTURE_2D, 0, g.LUMINANCE, g.LUMINANCE, g.UNSIGNED_BYTE, abc!);
  g.texParameteri(g.TEXTURE_2D, g.TEXTURE_WRAP_S, g.CLAMP_TO_EDGE); g.texParameteri(g.TEXTURE_2D, g.TEXTURE_WRAP_T, g.CLAMP_TO_EDGE);
  g.texParameteri(g.TEXTURE_2D, g.TEXTURE_MIN_FILTER, g.LINEAR); g.texParameteri(g.TEXTURE_2D, g.TEXTURE_MAG_FILTER, g.LINEAR);
  return t;
});
export const hasLetters = () => !!abc;
export async function warmLetters(g: WebGLRenderingContext) {
  if (!abc) { const im = new Image(); im.src = photo('abc'); await im.decode(); abc = im; }
  cube(g); carved(g); inks(g);
}

/** Los deja listos para la primera tirada. */
export const warmDice = (g: WebGLRenderingContext) => { cube(g); resin(g); };
/** Dibuja los dados. Quien llama pone la luz y la cámara. */
export function drawDice(g: WebGLRenderingContext, dice: Die[], cam: Camera, light: (p: ReturnType<typeof resin>) => void, table = 0) {
  const words = dice[0]?.faces[0] >= LETTER, p = words ? carved(g) : resin(g), s = cube(g);
  g.useProgram(p.id); aim(g, p, cam); light(p); g.uniform1f(p.to('uTable'), table);
  if (words) { g.activeTexture(g.TEXTURE0); g.bindTexture(g.TEXTURE_2D, inks(g)); g.uniform1i(p.to('uAbc'), 0); }
  for (const d of dice) {
    g.uniformMatrix3fv(p.to('uRot'), false, matrix(d.q));
    g.uniform4f(p.to('uAt'), d.p[0], d.p[1], d.p[2], d.size);
    g.uniform3f(p.to('uPlus'), d.faces[0], d.faces[1], d.faces[2]); g.uniform3f(p.to('uMinus'), d.faces[3], d.faces[4], d.faces[5]);
    draw(g, s);
  }
}

/** La huella de un dado en la mesa: por dónde anda, cuánto gira y lo separado que está. La usa quien recibe la sombra. */
export function footprint(d: Die, table = 0): [number[], number[]] {
  const m = matrix(d.q), axes = ([[1, 0, 0], [0, 1, 0], [0, 0, 1]] as V3[]).map((a) => spun(m, a)), flat = axes.reduce((a, b) => (Math.hypot(b[0], b[2]) > Math.hypot(a[0], a[2]) ? b : a));
  const wide = axes.reduce((s, a) => s + Math.abs(a[0] * flat[0] + a[2] * flat[2]), 0) / Math.hypot(flat[0], flat[2]), lift = Math.max(0, d.p[1] - table - d.size);
  return [[d.p[0], d.p[2], Math.atan2(flat[2], flat[0]), lift], [d.size * Math.min(1.35, wide), d.size, 0, 0]];
}
export const FOOT = `
uniform vec4 uFoot[2]; uniform vec4 uSole[2];
/** Cuánta luz queda en la mesa debajo de los dados. */
float under(vec2 p){ float l = 1.;
  for (int i = 0; i < 2; i++) { float s = uSole[i].x; if (s > 0.) {
    float h = uFoot[i].w; vec2 far = -KEY.xz/KEY.y*(h + s*.9); float c = cos(uFoot[i].z), z = sin(uFoot[i].z); mat2 r = mat2(c, -z, z, c);
    vec2 q = p - uFoot[i].xy; float soft = .5*s + h*.8;
    // La sombra de la ventana, alargada, y el contacto justo debajo.
    float a = clamp(dot(q, far)/dot(far, far), 0., 1.); float d = box(r*(q - far*a*.8), vec2(s*.94), s*.4);
    l *= 1. - .5*smoothstep(soft, -soft*.7, d)/(1. + h*.35/s);
    float e = box(r*q, vec2(s*.9), s*.35); l *= 1. - .62*smoothstep(s*.32, -s*.2, e)*max(0., 1. - h/s*1.6);
  } }
  return l; }
`;

/** La sombra sola, para cuando la mesa es la propia pantalla. */
const floor = once((g) => ({
  p: program(g, PARTS, `attribute vec3 aP; uniform vec4 uWide; varying vec2 vP; ${CAMERA} void main(){ vP = aP.xz*uWide.zw + uWide.xy; gl_Position = seen(vec3(vP.x, 0., vP.y)); }`,
    `precision highp float; varying vec2 vP; uniform vec4 uInk; ${LIGHT} ${FOOT} void main(){ float a = (1. - under(vP))*uInk.a; gl_FragColor = vec4(uInk.rgb*a, a); }`),
  s: new Clay().add(1, 1, (u, v) => [u * 2 - 1, 0, v * 2 - 1], { c: [0, 0, 0] }).bake(g),
}));
export function drawShade(g: WebGLRenderingContext, dice: Die[], cam: Camera, ink: V3, dark: number) {
  const { p, s } = floor(g), f = dice.map((d) => footprint(d));
  g.useProgram(p.id); aim(g, p, cam);
  // Solo se pinta donde puede llegar la sombra: cuanto más arriba, más lejos.
  const [x0, z0, x1, z1] = dice.reduce((b, d) => { const h = Math.max(0, d.p[1] - d.size), k = 2.2 * d.size + h * 0.9; return [Math.min(b[0], d.p[0] - k), Math.min(b[1], d.p[2] - k - h * 0.6), Math.max(b[2], d.p[0] + k + h * 0.7), Math.max(b[3], d.p[2] + k)]; }, [99, 99, -99, -99]);
  g.uniform4f(p.to('uWide'), (x0 + x1) / 2, (z0 + z1) / 2, (x1 - x0) / 2, (z1 - z0) / 2); g.uniform4f(p.to('uInk'), ...ink, dark);
  setFeet(g, p, f);
  g.enable(g.BLEND); g.blendFunc(g.ONE, g.ONE_MINUS_SRC_ALPHA); g.depthMask(false);
  draw(g, s);
  g.disable(g.BLEND); g.depthMask(true);
}
export function setFeet(g: WebGLRenderingContext, p: { to(n: string): WebGLUniformLocation | null }, f: [number[], number[]][]) {
  g.uniform4fv(p.to('uFoot'), [...(f[0]?.[0] ?? [0, 0, 0, 0]), ...(f[1]?.[0] ?? [0, 0, 0, 0])]);
  g.uniform4fv(p.to('uSole'), [...(f[0]?.[1] ?? [0, 0, 0, 0]), ...(f[1]?.[1] ?? [0, 0, 0, 0])]);
}
