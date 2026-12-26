import assert from 'node:assert/strict';
import { randomBytes } from 'node:crypto';
import { test } from 'node:test';
import { TINT_COUNT, tint } from '../client/src/tint.ts';

const light = (hex: string) => {
  const full = hex.length === 4 ? [...hex.slice(1)].map((c) => c + c).join('') : hex.slice(1);
  const [r, g, b] = [0, 2, 4].map((i) => parseInt(full.slice(i, i + 2), 16) / 255).map((v) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};
const contrast = (a: string, b: string) => { const [x, y] = [light(a), light(b)].sort((m, n) => n - m); return (x + 0.05) / (y + 0.05); };

test('colores de las personas: siempre el mismo, bien repartidos y que se leen', () => {
  assert.deepEqual(tint('abc'), tint('abc'));
  const used = new Map<string, number>();
  for (let i = 0; i < 20_000; i++) { const [c] = tint(randomBytes(9).toString('base64url')); used.set(c, (used.get(c) ?? 0) + 1); }
  assert.equal(used.size, TINT_COUNT, 'se usan todos');
  assert.ok(Math.max(...used.values()) < 1.25 * Math.min(...used.values()), 'ninguno sale mucho más que otro');
  for (let i = 0; i < 2000; i++) {
    const [back, letter, name] = tint(String(i));
    assert.ok(contrast(back, letter) >= 4.5, `${back} con ${letter}`);
    assert.ok(contrast(name, '#fff') >= 4.5, `${name} sobre blanco`);
  }
});
