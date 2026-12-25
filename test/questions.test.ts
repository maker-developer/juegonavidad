process.env.TIME_SCALE = '0.002';
import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { Difficulty } from '../shared/types.ts';

const { Room } = await import('../server/game.ts');
const { QUESTIONS } = await import('../server/questions/index.ts');
const BY_TEXT = new Map(QUESTIONS.map((q) => [q.text, q]));
const sala = (n: number) => {
  const room = new Room('TEST', () => {}) as any;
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
    if (q && q !== last) { last = q; out.push(q.text); }
    // Si ese nivel ya se agotó, el botón no deja escogerlo y decide el reloj.
    if (room.phase === 'difficulty') room.act(room.get(room.turn.targetId), { type: 'difficulty', value: level() });
    if (room.phase !== 'bet' || room.turn.question === last) room.fire();
    if (room.turnCount >= turns) room.gameEndsAt = 0;
  }
  assert.equal(room.phase, 'podium');
  return out;
}

test('el banco tiene de sobra en cada nivel y ninguna pregunta repetida', () => {
  assert.ok(QUESTIONS.length >= 100);
  for (const d of [1, 2, 3]) assert.ok(QUESTIONS.filter((q) => q.difficulty === d).length >= 35, `nivel ${d}`);
  assert.equal(new Set(QUESTIONS.map((q) => q.id)).size, QUESTIONS.length);
  for (const q of QUESTIONS) {
    assert.equal(new Set(q.options.map((o) => o.toLowerCase())).size, 4, q.text);
    assert.ok(q.text.length <= 110 && q.options.every((o) => o.length <= 48), q.text);
  }
});

test('en 60 partidas largas de 9 personas no se repite ninguna, aunque todos pidan siempre lo mismo', () => {
  const pick = [() => 1, () => 2, () => 3, () => 1 + Math.floor(Math.random() * 3)] as (() => Difficulty)[];
  let most = 0;
  for (let k = 0; k < 60; k++) {
    const room = sala(9);
    const out = playAll(room, pick[k % 4], 72);
    assert.equal(new Set(out).size, out.length);
    most = Math.max(most, out.length);
    room.destroy();
  }
  assert.ok(most < QUESTIONS.length, `hasta ${most} de ${QUESTIONS.length}`);
  console.log(`preguntas en la partida más larga: ${most} de ${QUESTIONS.length}`);
});

test('las que alguien ya vio salen solo cuando se acaban las nuevas', () => {
  const room = sala(3);
  const seen = QUESTIONS.slice(0, 60).map((q) => q.id);
  room.sawBefore([...seen, 'no-existe', 7, null]);
  const ids = Array.from({ length: QUESTIONS.length }, () => BY_TEXT.get(room.draw(2).text)!.id);
  assert.equal(new Set(ids).size, QUESTIONS.length);
  assert.ok(ids.slice(0, QUESTIONS.length - 60).every((id) => !seen.includes(id)));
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
