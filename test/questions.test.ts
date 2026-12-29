process.env.TIME_SCALE = '0.002';
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { PACKS as INFO, type Difficulty, type Pack } from '../shared/types.ts';

const { Room } = await import('../server/game.ts');
const { BANK, QUESTIONS } = await import('../server/questions/index.ts');
const BY_TEXT = new Map(QUESTIONS.map((q) => [q.text, q]));
const PACKS = Object.keys(INFO) as Pack[];
const SOLO = PACKS.filter((p) => p !== 'mezcla');
const sala = (n: number, pack: Pack = 'cuba') => {
  const room = new Room('TEST', () => {}) as any;
  room.pack = pack;
  for (let i = 0; i < n; i++) room.join(`J${i}`, null);
  return room;
};
/** Juega la partida entera sin esperas y devuelve las preguntas que salieron. */
function playAll(room: any, level: () => Difficulty, turns: number) {
  const out: string[] = [];
  let last: unknown = null;
  room.act(room.get(room.hostId), { type: 'start', minutes: 60 });
  for (let i = 0; i < 20000 && room.phase !== 'podium'; i++) {
    const q = room.tie?.question ?? room.final?.question ?? room.mini?.question ?? room.turn?.question;
    // Las cuentas, los dilemas y ojo vivo no salen del banco: no llevan tema y pueden repetir el texto.
    if (q && q !== last) { last = q; if (q.category) out.push(q.text); }
    // Si ese nivel ya se agotó, el botón no deja escogerlo y decide el reloj.
    if (room.phase === 'difficulty') room.act(room.get(room.turn.targetId), { type: 'difficulty', value: level() });
    if (room.phase !== 'bet' || room.turn.question === last) room.fire();
    if (room.turnCount >= turns) room.gameEndsAt = 0;
  }
  assert.equal(room.phase, 'podium');
  return out;
}

test('cada paquete tiene de sobra en cada nivel, el del mundo no es menor que el de Cuba y ninguna pregunta se repite', () => {
  for (const pack of PACKS) for (const d of [1, 2, 3]) assert.ok(BANK[pack].filter((q) => q.difficulty === d).length >= 35, `${pack}, nivel ${d}`);
  assert.ok(BANK.mundo.length >= BANK.cuba.length);
  assert.equal(BANK.mezcla.length, SOLO.reduce((n, p) => n + BANK[p].length, 0));
  // Un tema con el mismo nombre en dos paquetes confundiría el reparto de temas.
  const temas = SOLO.flatMap((p) => [...new Set(BANK[p].map((q) => q.category))]);
  assert.equal(new Set(temas).size, temas.length);
  // Con pocos temas saldrían dos parecidas casi seguidas.
  for (const p of SOLO) assert.ok(new Set(BANK[p].map((q) => q.category)).size >= 6, p);
  assert.equal(new Set(QUESTIONS.map((q) => q.id)).size, QUESTIONS.length);
  for (const q of QUESTIONS) {
    assert.equal(new Set(q.options.map((o) => o.toLowerCase())).size, 4, q.text);
    assert.ok(q.text.length <= 110 && q.options.every((o) => o.length <= 48), q.text);
  }
});

for (const pack of PACKS) test(`${pack}: en 60 partidas largas de 9 personas no se repite ninguna ni sale una de otro paquete`, () => {
  const mine = new Set(BANK[pack].map((q) => q.text));
  const pick = [() => 1, () => 2, () => 3, () => 1 + Math.floor(Math.random() * 3)] as (() => Difficulty)[];
  let most = 0;
  for (let k = 0; k < 60; k++) {
    const room = sala(9, pack);
    const out = playAll(room, pick[k % 4], 72);
    assert.equal(new Set(out).size, out.length);
    assert.ok(out.every((t) => mine.has(t)));
    most = Math.max(most, out.length);
    room.destroy();
  }
  assert.ok(most < mine.size, `hasta ${most} de ${mine.size}`);
  console.log(`preguntas en la partida más larga (${pack}): ${most} de ${mine.size}`);
});

test('las que alguien ya vio salen solo cuando se acaban las nuevas', () => {
  const room = sala(3);
  const bank = BANK.cuba;
  const seen = bank.slice(0, 60).map((q) => q.id);
  room.sawBefore([...seen, 'no-existe', 7, null]);
  const ids = Array.from({ length: bank.length }, () => BY_TEXT.get(room.draw(2).text)!.id);
  assert.equal(new Set(ids).size, bank.length);
  assert.ok(ids.slice(0, bank.length - 60).every((id) => !seen.includes(id)));
  assert.ok(room.draw(1).text, 'agotado todo el banco, el juego sigue');
  room.destroy();
});

test('nivel agotado: se ofrece solo lo que queda, y la pregunta vale lo que su nivel', () => {
  const room = sala(3);
  room.act(room.players[0], { type: 'start', minutes: 30 });
  while (room.phase !== 'difficulty') room.fire();
  QUESTIONS.filter((q) => q.difficulty === 3).forEach((q) => room.used.add(q.id));
  assert.deepEqual(room.view(null).turn.levels, [1, 2]);
  const target = room.get(room.turn.targetId);
  room.act(target, { type: 'difficulty', value: 3 });
  assert.equal(room.phase, 'difficulty');
  room.chooseDifficulty(3);
  assert.deepEqual([room.turn.difficulty, room.turn.worth], [2, 200]);
  room.destroy();
});

test('el paquete lo elige quien crea la sala, y sin selector o con uno inventado sigue el que había', () => {
  const start = (extra: object) => {
    const room = sala(3);
    room.act(room.players[1], { type: 'start', minutes: 30, pack: 'mezcla' });
    assert.equal(room.phase, 'lobby');
    room.act(room.players[0], { type: 'start', minutes: 30, ...extra });
    const { pack } = room.view(null);
    const back = Room.restore(JSON.parse(JSON.stringify(room.saved)), () => {});
    assert.equal(back.pack, pack);
    back.destroy();
    room.destroy();
    return pack;
  };
  assert.equal(start({ pack: 'mundo' }), 'mundo');
  assert.equal(start({ pack: 'mezcla' }), 'mezcla');
  // La sala de estas pruebas nace con el paquete de Cuba; una de verdad, con el de todo el mundo.
  for (const pack of [undefined, 'toString', 7, null]) assert.equal(start({ pack }), 'cuba');
  const fresh = new Room('TEST', () => {});
  assert.equal(fresh.pack, 'mundo');
  fresh.destroy();
});

test('en Mezcla sale parecido de cada paquete, tenga los temas que tenga', () => {
  const home = new Map(SOLO.flatMap((p) => BANK[p].map((q) => [q.text, p] as const)));
  const out = new Map<Pack, number>();
  for (let k = 0; k < 40; k++) {
    const room = sala(6, 'mezcla');
    for (let i = 0; i < 40; i++) {
      const p = home.get(room.draw((1 + Math.floor(Math.random() * 3)) as Difficulty, room.players[i % 6]).text)!;
      out.set(p, (out.get(p) ?? 0) + 1);
    }
    room.destroy();
  }
  for (const p of SOLO) assert.ok(out.get(p)! > 1600 * 0.11 && out.get(p)! < 1600 * 0.23, `${p}: ${out.get(p)} de 1600`);
});

test('los temas varían: nunca dos seguidos iguales y la misma persona rara vez repite', () => {
  let repeats = 0;
  let total = 0;
  for (let k = 0; k < 40; k++) {
    const room = sala(9);
    const p = room.players[0];
    let last = '';
    for (let i = 0; i < 6; i++) {
      for (const x of room.players) {
        const q = room.draw((1 + Math.floor(Math.random() * 3)) as Difficulty, x);
        assert.notEqual(q.category, last);
        last = q.category;
      }
    }
    total += p.themes.length;
    repeats += p.themes.length - new Set(p.themes).size;
    room.destroy();
  }
  assert.ok(repeats / total < 0.25, `repitió tema ${repeats} de ${total}`);
});
