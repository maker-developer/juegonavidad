import assert from 'node:assert/strict';
import { test } from 'node:test';
import { NAIPE, ROTULO, rotulo, sentar, type Caja } from '../client/src/corro.ts';

const NAMES = ['Tú', 'Leo', 'Marisol', 'Eva', 'Tito', 'Maximili…', 'Pau', 'Yuri', 'Nora', 'Beto', 'Lía', 'Gael'];
/** El sitio que le queda a la mesa en cada pantalla, de un teléfono de los pequeños a la TV. `vh`: solo en la TV. */
const SCREENS: [string, number, number, number][] = [
  ['320×568', 300, 405, 0], ['375×667', 355, 500, 0], ['360×640', 340, 480, 0], ['393×852', 373, 652, 0],
  ['667×375 acostado', 403, 349, 0], ['844×390 acostado', 580, 364, 0], ['820×1180', 540, 1010, 0], ['1280×800', 540, 634, 0], ['TV de 1080', 1186, 640, 10.8], ['TV de 720', 790, 426, 7.2],
];
interface Rect { l: number; t: number; r: number; b: number }
const cross = (a: Rect, b: Rect, slack = 0) => a.l < b.r - slack && b.l < a.r - slack && a.t < b.b - slack && b.t < a.b - slack;
const box = (c: Caja): Rect => ({ l: c.x - c.w / 2, r: c.x + c.w / 2, t: c.y - c.h / 2, b: c.y + c.h / 2 });

for (const [name, W, H, vh] of SCREENS) test(`la mesa en ${name}: caben de 4 a 12 personas y nadie tapa a nadie`, () => {
  for (let n = 4; n <= 12; n++) {
    const at = `${name} con ${n}`;
    const c = sentar(W, H, NAMES.slice(0, n), !vh, vh), low = vh ? 2.9 * vh : ROTULO;
    assert.equal(c.sitios.length, n);
    assert.ok(c.cabe, `${at}: caben`);
    assert.ok(Math.abs(c.sitios[0].x - W / 2) < 1 && c.sitios.every((p) => p.y <= c.sitios[0].y + 0.01), `${at}: la primera persona va abajo en el medio`);
    assert.ok(c.sitios[1].x < W / 2 && c.sitios[n - 1].x > W / 2, `${at}: la siguiente va a su izquierda`);
    const photos = c.sitios.map((p): Rect => ({ l: p.x - c.u / 2, r: p.x + c.u / 2, t: p.y - c.u / 2, b: p.y + c.u / 2 }));
    const plates = c.sitios.map((p, i): Rect => { const w = rotulo(NAMES[i], c.rot, vh) / 2; return { l: p.x - w, r: p.x + w, t: photos[i].b, b: photos[i].b + low }; });
    const people = [...photos, ...plates];
    for (const q of people) assert.ok(q.l >= -0.5 && q.t >= -0.5 && q.r <= W + 0.5 && q.b <= H + 0.5, `${at}: nadie se sale de la pantalla`);
    for (let i = 0; i < n; i++) for (let j = i + 1; j < n; j++) for (const a of [photos[i], plates[i]]) for (const b of [photos[j], plates[j]]) assert.ok(!cross(a, b), `${at}: ${NAMES[i]} y ${NAMES[j]} no se pisan`);
    // El centro, con las cartas en la mesa y sin ellas.
    for (const [what, free] of [['con cartas', c.centro], ['sin cartas', c.amplio]] as const) {
      assert.ok(people.every((q) => !cross(q, box(free))), `${at}: el centro ${what} está libre`);
      assert.ok(free.w >= (vh ? 30 * vh : 126) && free.h >= (vh ? 20 * vh : 108), `${at}: en el centro ${what} cabe lo que se dice (${free.w | 0}×${free.h | 0})`);
    }
    assert.ok(c.amplio.w * c.amplio.h >= c.centro.w * c.centro.h * 0.98, `${at}: al recoger las cartas hay más sitio`);
    c.sitios.slice(vh ? 0 : 1).forEach((p, i) => {
      const [x, y] = [p.x + p.dx * (p.fin + NAIPE.sale * c.u), p.y + p.dy * (p.fin + NAIPE.sale * c.u)], [a, b] = [(NAIPE.w * c.u) / 2, (NAIPE.h * c.u) / 2];
      const [w, h] = [Math.abs(p.dx) * b + Math.abs(p.dy) * a, Math.abs(p.dy) * b + Math.abs(p.dx) * a];
      assert.ok(!cross({ l: x - w, r: x + w, t: y - h, b: y + h }, box(c.centro)), `${at}: la carta ${i} no se mete en el centro`);
    });
    if (!vh) {
      const mine = box(c.carta);
      assert.ok(!cross(mine, box(c.centro)), `${at}: mi carta no tapa el centro`);
      [...photos.slice(1), ...plates.slice(1)].forEach((q) => assert.ok(!cross(mine, q, 1), `${at}: mi carta no tapa a nadie`));
    }
  }
});
