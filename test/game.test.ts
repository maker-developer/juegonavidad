process.env.TIME_SCALE = '0.002';
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { calm, speedPoints } from '../shared/puntos.ts';
import type { Action, RoomView } from '../shared/types.ts';

const { Room } = await import('../server/game.ts');
const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));

type R = InstanceType<typeof Room>;
function sala(n: number, rnd?: () => number) {
  const room: R = new Room('TEST', () => {}, rnd);
  for (let i = 0; i < n; i++) room.join(`J${i}`, null);
  return room;
}
const by = (room: R, id: string) => room.get(id)!;
const correct = (room: R): number => (room as any).turn.question.answer;

/** Lleva la sala hasta la fase pedida saltando esperas. */
function until(room: R, phase: string) {
  for (let i = 0; i < 400 && room.phase !== phase; i++) (room as any).fire();
  assert.equal(room.phase, phase);
}

const settle = (room: InstanceType<typeof Room>) => (room as any).fire();

test('quien apuesta ve la pregunta sin las opciones; quien responde y la TV no la ven, y la respuesta no le llega a nadie', () => {
  const room = sala(4);
  room.act(room.players[0], { type: 'start', minutes: 30 });
  until(room, 'bet');
  const target = room.view(null).turn!.targetId;
  assert.equal(room.view(target).turn!.question, null);
  assert.equal(room.view(null).turn!.question, null);
  const other = room.players.find((p) => p.id !== target)!;
  const secret = (room as any).turn.question;
  assert.deepEqual(room.view(other.id).turn!.question, { category: secret.category, text: secret.text, options: [], correct: null });
  for (const o of secret.options) assert.ok(!JSON.stringify(room.view(other.id).turn).includes(JSON.stringify(o)), `se ve la opción «${o}»`);
  assert.ok(room.view(target).turn!.category);
  room.act(room.get(target)!, { type: 'bet', value: true });
  assert.equal((room as any).turn.bets.size, 0);
  room.destroy();
});

test('acierto: puntos para quien responde y +20 para quien apostó bien; se responde al terminar las apuestas', () => {
  const room = sala(3);
  room.act(room.players[0], { type: 'start', minutes: 30 });
  until(room, 'difficulty');
  const target = by(room, room.view(null).turn!.targetId);
  room.act(target, { type: 'difficulty', value: 3 });
  const [a, b] = room.players.filter((p) => p !== target);
  room.act(a, { type: 'bet', value: true });
  assert.equal(room.phase, 'bet');
  room.act(b, { type: 'bet', value: false });
  assert.equal(room.phase, 'answer');
  room.act(a, { type: 'answer', value: correct(room) });
  assert.equal(room.phase, 'answer', 'solo responde quien tiene el turno');
  (room as any).endsAt = Date.now() + 20_000 * 0.002;
  room.act(target, { type: 'answer', value: correct(room) });
  // Un instante de suspenso: se ve lo que marcó, pero no si acertó, y ya no puede cambiarlo.
  assert.deepEqual([room.phase, room.view(a.id).turn!.answer, room.view(a.id).turn!.question!.correct, target.score], ['answer', correct(room), null, 300]);
  room.act(target, { type: 'answer', value: (correct(room) + 1) % 4 });
  settle(room);
  assert.equal(room.phase, 'reveal');
  assert.equal(room.view(a.id).best.answer?.id, target.id);
  assert.deepEqual([target.score, a.score, b.score], [600, 320, 300]);
  room.destroy();
});

test('cuanto más tarda, menos gana: nada se pierde al leer, y nunca baja de la mitad', () => {
  const short = calm('¿Capital de Perú?', ['Lima', 'Quito', 'Bogotá', 'La Paz'], 1);
  const long = calm('¿'.repeat(110), ['x'.repeat(18), 'x'.repeat(18), 'x'.repeat(18), 'x'.repeat(18)], 3);
  assert.ok(short >= 1500 && short < long && long <= 8000);
  assert.equal(speedPoints(300, long, long), 300);
  for (const free of [short, long]) {
    let last = 300;
    for (let ms = 0; ms <= 20_000; ms += 250) { const n = speedPoints(300, ms, free); assert.ok(n <= last && n >= 150 && n % 10 === 0); last = n; }
    assert.equal(last, 150);
  }
  const room = sala(3);
  room.act(room.players[0], { type: 'start', minutes: 30 });
  until(room, 'difficulty');
  const target = by(room, room.view(null).turn!.targetId);
  room.act(target, { type: 'difficulty', value: 3 });
  until(room, 'answer');
  (room as any).endsAt = Date.now() + 2;
  room.act(target, { type: 'answer', value: correct(room) });
  settle(room);
  assert.deepEqual([target.score, room.view(null).turn!.worth], [450, 150]);
  room.destroy();
});

test('robo: gana la mitad o pierde 50, y anular lo deja todo como estaba', () => {
  const room = sala(3);
  const host = room.players[0];
  room.act(host, { type: 'start', minutes: 30 });
  until(room, 'difficulty');
  const target = by(room, room.view(null).turn!.targetId);
  const [a, b] = room.players.filter((p) => p !== target);
  a.score = 10;
  room.act(target, { type: 'difficulty', value: 2 });
  until(room, 'answer');
  const wrong = (correct(room) + 1) % 4;
  room.act(target, { type: 'answer', value: wrong });
  settle(room);
  assert.equal(room.phase, 'steal');
  room.act(target, { type: 'buzz' });
  assert.equal(room.phase, 'steal', 'no puede robarse a sí mismo');
  room.act(a, { type: 'buzz' });
  room.act(b, { type: 'buzz' });
  assert.equal(room.view(null).turn!.thiefId, a.id);
  room.act(a, { type: 'answer', value: (correct(room) + 2) % 4 });
  settle(room);
  assert.equal(a.score, -40, 'se puede bajar de cero');
  room.act(host, { type: 'annul' });
  assert.equal(room.phase, 'bet');
  assert.deepEqual([a.score, target.stats.asked], [10, 0]);
  until(room, 'answer');
  room.act(target, { type: 'answer', value: (correct(room) + 1) % 4 });
  settle(room);
  room.act(b, { type: 'buzz' });
  room.act(b, { type: 'answer', value: correct(room) });
  settle(room);
  assert.equal(b.score, 400);
  assert.equal(room.view(null).best.answer?.id, b.id);
  room.act(host, { type: 'annul' });
  assert.equal(room.view(null).best.answer, null, 'anular también borra el récord');
  room.destroy();
});

test('tablero: comer, estar a salvo, escudo y vuelta completa', () => {
  const room = sala(3) as any;
  room.act(room.players[0], { type: 'start', minutes: 30 });
  until(room, 'roll');
  const p = by(room, room.turn.targetId);
  const [o, s] = room.players.filter((x: unknown) => x !== p);
  const scores = () => [p.score, o.score, s.score];
  Object.assign(p, { score: 0, pos: 2 }); Object.assign(o, { score: 0, pos: 2 }); Object.assign(s, { score: 0, pos: 2, shield: true });
  room.land(p, false);
  assert.deepEqual([scores(), o.pos, s.pos, s.shield], [[50, -50, 0], 0, 2, false]);
  Object.assign(p, { score: 0, pos: 8 }); Object.assign(o, { score: 0, pos: 8 });
  room.land(p, false);
  assert.deepEqual([p.score, o.pos], [0, 8]);
  Object.assign(p, { score: 0, pos: 2 }); s.pos = 10;
  room.land(p, true);
  assert.equal(p.score, 200);
  room.destroy();
});

test('tercer doble seguido vuelve a la salida', () => {
  const room = sala(2) as any;
  room.act(room.players[0], { type: 'start', minutes: 30 });
  until(room, 'roll');
  const p = by(room, room.turn.targetId);
  p.pos = 5;
  room.turn.right = true;
  room.move.count = 2;
  room.rnd = () => 0.5;
  room.roll();
  assert.equal(room.move.back, true);
  room.fire();
  assert.equal(p.pos, 0);
  room.destroy();
});

test('pausa, desconexión de quien falta por apostar y relevo del anfitrión', async () => {
  const room = sala(4);
  const host = room.players[0];
  room.act(host, { type: 'start', minutes: 30 });
  until(room, 'bet');
  room.act(host, { type: 'pause' });
  await wait(120);
  assert.equal(room.phase, 'bet');
  room.act(host, { type: 'pause' });
  const target = room.view(null).turn!.targetId;
  const others = room.players.filter((p) => p.id !== target);
  others.slice(1).forEach((p) => room.act(p, { type: 'bet', value: true }));
  assert.equal(room.phase, 'bet');
  room.setConnected(others[0], false);
  assert.equal(room.phase, 'answer');
  room.setConnected(host, false);
  room.ensureHost();
  assert.notEqual(room.hostId, host.id);
  room.players.forEach((p) => room.setConnected(p, false));
  assert.notEqual(room.view(null).paused, null, 'sin nadie conectado, se pausa sola');
  room.setConnected(host, true);
  assert.equal(room.view(null).paused, null);
  room.destroy();
});

test('Alejandro puede empezar solo con robots, y nadie más', async () => {
  const other = sala(1);
  other.act(other.players[0], { type: 'start', minutes: 15 });
  assert.equal(other.phase, 'lobby');

  const room: R = new Room('TEST', () => {});
  const me = room.join('Alejandro', null);
  room.act(me, { type: 'start', minutes: 15 });
  assert.equal(room.players.length, 4);
  room.setConnected(me, false);
  room.ensureHost();
  assert.equal(room.hostId, me.id, 'un robot no puede quedar de anfitrión');
  assert.notEqual(room.view(null).paused, null, 'sin personas, se pausa');
  room.setConnected(me, true);
  const seen = new Set<string>();
  const limit = Date.now() + 20000;
  while (room.phase !== 'podium' && Date.now() < limit) {
    seen.add(room.phase);
    await wait(1);
  }
  assert.equal(room.phase, 'podium');
  assert.ok(room.players.filter((p) => p !== me).some((p) => p.stats.right > 0 && p.stats.bets > 0));
  room.act(me, { type: 'again' });
  assert.deepEqual(room.players, [me]);

  const real: R = new Room('TEST', () => {});
  const host = real.join('Alejandro', null);
  real.join('Yusimí', null);
  real.act(host, { type: 'start', minutes: 15 });
  assert.equal(real.players.length, 2, 'con gente de verdad no entran robots');
  real.destroy();
});

test('30 partidas completas con 9 jugadores al azar terminan con turnos parejos', async () => {
  const minis = new Set<string>();
  let turns = 0;
  await Promise.all(Array.from({ length: 30 }, async (_, k) => {
    const room = sala(9);
    room.act(room.players[0], { type: 'start', minutes: 30 });
    const limit = Date.now() + 25000;
    for (let i = 0; Date.now() < limit && room.phase !== 'podium'; i++) {
      const v: RoomView = room.view(null);
      if (v.mini) minis.add(v.mini.kind);
      const p = room.players[Math.floor(Math.random() * 9)];
      const n = Math.floor(Math.random() * 4);
      const id = room.players[Math.floor(Math.random() * 9)].id;
      const moves: Action[] = [
        { type: 'difficulty', value: ((n % 3) + 1) as 1 }, { type: 'bet', value: n > 1 }, { type: 'answer', value: n },
        { type: 'buzz' }, { type: 'roll' }, { type: 'pick', id }, { type: 'mini', value: n }, { type: 'mini', value: id }, { type: 'mini', value: n * 480 },
        { type: 'mini', value: v.mini?.range ? v.mini.range.min + n : 0 }, { type: 'mini', value: v.mini?.duel?.[n % 2] ?? id },
        { type: 'finalBet', value: n * 90 }, { type: 'finalAnswer', value: n }, { type: 'tieAnswer', value: n },
      ];
      moves.forEach((m) => room.act(p, m));
      if (k < 3 && i === 700) room.act(room.players[0], { type: 'kick', id: room.players[5].id });
      if (i % 5 === 0) await wait(1);
      if (k < 3 && room.players.length < 9) { room.join('Tarde', null); }
    }
    assert.equal(room.phase, 'podium');
    const count = room.players.map((p) => p.turns);
    assert.equal(new Set(count).size, 1, `turnos: ${count}`);
    turns = Math.max(turns, count[0]);
    assert.ok(room.view(null).awards!.length > 0);
    room.destroy();
  }));
  assert.ok(turns >= 1);
  assert.deepEqual([...minis].sort(), ['bomba', 'duelo', 'memoria', 'minoria', 'ojimetro', 'probable', 'reflejos', 'relampago']);
});
