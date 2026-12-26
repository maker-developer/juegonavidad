process.env.TIME_SCALE = '0.002';
import assert from 'node:assert/strict';
import { test } from 'node:test';

const { Room } = await import('../server/game.ts');
const sala = (n: number) => {
  const room = new Room('TEST', () => {}) as any;
  for (let i = 0; i < n; i++) room.join(`J${i}`, null);
  return room;
};
/** Llega al resultado de la final con los puntos dados. */
function final(scores: number[]) {
  const room = sala(scores.length);
  room.act(room.players[0], { type: 'start', minutes: 15 });
  room.act(room.players[0], { type: 'finish' });
  assert.equal(room.phase, 'finalBet');
  room.players.forEach((p: any) => room.act(p, { type: 'finalBet', value: 0 }));
  room.fire();
  scores.forEach((s, i) => { room.players[i].score = s; });
  assert.equal(room.phase, 'finalResult');
  return room;
}
const good = (room: any) => room.tie.question.answer;
const places = (room: any) => room.view(null).players.map((p: any) => p.place);

test('la final premia la rapidez con 15, 10 y 5', () => {
  const room = sala(5);
  room.act(room.players[0], { type: 'start', minutes: 15 });
  room.act(room.players[0], { type: 'finish' });
  room.players.forEach((p: any) => room.act(p, { type: 'finalBet', value: 100 }));
  assert.equal(room.phase, 'finalAsk');
  const ok = room.final.question.answer;
  [3, 0, 4, 1].forEach((i) => room.act(room.players[i], { type: 'finalAnswer', value: ok }));
  room.act(room.players[2], { type: 'finalAnswer', value: (ok + 1) % 4 });
  assert.deepEqual(room.players.map((p: any) => p.score), [410, 400, 200, 415, 405]);
  room.act(room.players[0], { type: 'annul' });
  assert.equal(room.phase, 'finalAsk');
  assert.deepEqual(room.players.map((p: any) => p.score), [300, 300, 300, 300, 300], 'anular devuelve los puntos');
  room.destroy();
});

test('sin empate arriba va directo al podio; los demás empates se ordenan por lo jugado', () => {
  const room = final([500, 200, 200, 200, 200]);
  Object.assign(room.players[2].stats, { right: 3 });
  Object.assign(room.players[3].stats, { right: 1, steals: 2 });
  Object.assign(room.players[1].stats, { right: 1 });
  Object.assign(room.players[4].stats, { right: 1 });
  room.fire();
  assert.equal(room.phase, 'podium');
  assert.deepEqual(places(room), [1, 4, 2, 3, 4], 'iguales en todo comparten puesto');
  assert.deepEqual(room.view(null).players.map((p: any) => p.edge),
    [null, null, 'más respuestas acertadas', 'más preguntas robadas', null]);
  room.destroy();
});

test('muerte súbita: solo juegan los empatados, un intento cada uno, y gana la primera correcta', () => {
  const room = final([700, 700, 100, 700]);
  assert.deepEqual(places(room), [1, 1, 4, 1], 'mientras se juega comparten puesto');
  room.fire();
  assert.equal(room.phase, 'tieIntro');
  room.fire();
  assert.equal(room.phase, 'tieAsk');
  const [a, b, c, d] = room.players;
  assert.equal(room.view(a.id).tie.question.correct, null);
  room.act(c, { type: 'tieAnswer', value: good(room) });
  assert.equal(room.phase, 'tieAsk', 'quien no empató no juega');
  room.act(a, { type: 'tieAnswer', value: (good(room) + 1) % 4 });
  room.act(a, { type: 'tieAnswer', value: good(room) });
  assert.equal(room.phase, 'tieAsk', 'un solo intento');
  room.act(d, { type: 'tieAnswer', value: good(room) });
  assert.equal(room.phase, 'tieResult');
  room.act(b, { type: 'tieAnswer', value: good(room) });
  assert.equal(room.tie.winner, d.id);
  room.fire();
  assert.equal(room.phase, 'podium');
  const v = room.view(null).players;
  assert.deepEqual([v[3].place, v[3].edge], [1, 'muerte súbita']);
  assert.equal(v[2].place, 4);

  // El podio sigue igual si el servidor se reinicia.
  const back = Room.restore(JSON.parse(JSON.stringify(room.saved)), () => {}) as any;
  assert.equal(back.view(null).players[3].place, 1);
  room.act(room.players[0], { type: 'again' });
  assert.deepEqual([room.phase, room.view(null).tie], ['lobby', null]);
  room.destroy();
});

test('si nadie acierta tres veces decide lo jugado, y si todo es igual, la suerte: siempre gana una sola persona', () => {
  const wins = new Set<string>();
  for (let k = 0; k < 40; k++) {
    const room = final([400, 400, 400]);
    if (k === 0) room.players[1].stats.betsWon = 2;
    room.fire();
    for (let i = 1; i <= 3; i++) {
      room.fire();
      assert.deepEqual([room.phase, room.tie.round], ['tieAsk', i]);
      room.players.forEach((p: any) => room.act(p, { type: 'tieAnswer', value: (good(room) + 1) % 4 }));
      assert.equal(room.phase, 'tieResult');
    }
    room.fire();
    assert.equal(room.phase, 'podium');
    const first = room.view(null).players.filter((p: any) => p.place === 1);
    assert.equal(first.length, 1);
    if (k === 0) assert.deepEqual([first[0].name, first[0].edge], ['J1', 'más apuestas ganadas']);
    else { assert.equal(first[0].edge, 'la suerte'); wins.add(first[0].name); }
    room.destroy();
  }
  assert.equal(wins.size, 3, 'la suerte no favorece siempre a la misma persona');
});

test('desconexiones, expulsión y anulación en pleno desempate no lo traban', () => {
  let room = final([400, 400, 400, 0]);
  room.fire(); room.fire();
  room.setConnected(room.players[1], false);
  room.act(room.players[0], { type: 'tieAnswer', value: (good(room) + 1) % 4 });
  assert.equal(room.phase, 'tieAsk');
  room.act(room.players[2], { type: 'tieAnswer', value: (good(room) + 1) % 4 });
  assert.equal(room.phase, 'tieResult', 'no espera a quien se fue');
  room.act(room.players[0], { type: 'annul' });
  assert.deepEqual([room.phase, room.tie.round], ['tieAsk', 1]);
  room.act(room.players[0], { type: 'kick', id: room.players[1].id });
  assert.equal(room.phase, 'tieAsk');
  room.act(room.players[0], { type: 'kick', id: room.players[1].id });
  assert.equal(room.phase, 'podium');
  room.destroy();

  room = final([0, 400, 400]);
  room.setConnected(room.players[1], false);
  room.setConnected(room.players[2], false);
  room.fire();
  assert.equal(room.phase, 'podium', 'si se fueron los empatados no se espera por ellos');
  room.destroy();
});
