process.env.TIME_SCALE = '0.02';
import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { Action, DueloEnd } from '../shared/types.ts';
import { soon, world, type User } from './ayuda.ts';

const w = await world();
const { Room } = await import('../server/game.ts');
const { tell } = await import('../server/tabla.ts');

/** Una partida de verdad entre dos cuentas, con quien se diga llevando las blancas. */
function table(code: string, game: 'ajedrez' | 'damas', white: User, black: User) {
  const room = new Room(code, (r) => { w.accounts.record(r); w.accounts.turn(r); }) as any;
  w.rooms.set(code, room);
  const seats = [white, black].map((u) => { const p = room.join(u.me.name, null); room.link(p, u.me); return p; });
  room.act(seats[0], { type: 'start', game, clock: 0 });
  while (room.view(null).duelo.seats[0] !== seats[0].id) { room.duelo.seats.reverse(); room.changed(); }
  room.act(seats[1], { type: 'hand', value: 0 });
  if (room.view(null).duelo.seats[0] !== seats[0].id) room.duelo.seats.reverse();
  room.act(seats[0], { type: 'skip' });
  assert.equal(room.phase, 'think');
  const go = (...list: string[]) => list.forEach((x) => {
    const { turn, n } = room.view(null).duelo, path = [x.slice(0, 2), x.slice(2)].map((s) => 'abcdefgh'.indexOf(s[0]) + (+s[1] - 1) * 8);
    room.act(seats[turn], { type: 'piece', path, n } as Action);
    assert.equal(room.view(null).duelo.n, n + 1, x);
  });
  return { room, seats, go };
}
const rows = async (id: string) => (await w.db.query('select r.user_id, r.place, g.pack from results r join games g on g.id = r.game_id where r.game_id = $1 order by r.place', [id])) as { user_id: string; place: number; pack: string }[];

test('la victoria se apunta a quien gana, y unas tablas a nadie; la crónica cuenta cómo fue', async () => {
  const [ana, beto] = [await w.login('Ana'), await w.login('Beto')];
  const a = table('AJAA', 'ajedrez', ana, beto);
  a.go('f2f3', 'e7e5', 'g2g4', 'd8h4');
  assert.equal(a.room.view(null).duelo.end, 'mate');
  await soon(400);
  assert.equal(a.room.phase, 'podium');
  assert.deepEqual((await rows(a.room.gameId)).map((r) => [r.user_id, r.place, r.pack]), [[beto.me.id, 1, 'ajedrez'], [ana.me.id, 2, 'ajedrez']]);
  const story = tell(a.room)!;
  assert.equal(story.title, '¡Jaque mate!');
  assert.equal(story.lines[0].text, 'Beto le dio jaque mate a Ana en 2 jugadas.');
  a.room.destroy();

  const b = table('AJBB', 'damas', ana, beto);
  b.go('b3a4', 'g6h5');
  b.room.act(b.seats[0], { type: 'draws' });
  b.room.act(b.seats[1], { type: 'draws' });
  await soon(400);
  assert.equal(b.room.phase, 'podium');
  assert.deepEqual((await rows(b.room.gameId)).map((r) => r.place), [2, 2]);
  assert.match(tell(b.room)!.lines[0].text, /hicieron tablas en 1 jugada: se dieron la mano\.$/);
  const won = (await w.db.query('select user_id, count(*) filter (where place = 1)::int n from results group by user_id')) as { user_id: string; n: number }[];
  assert.deepEqual([ana, beto].map((u) => won.find((x) => x.user_id === u.me.id)!.n), [0, 1]);
  b.room.destroy();
});

test('cada final tiene su frase, sin huecos', async () => {
  const [ana, beto] = [await w.login('Cira'), await w.login('Dani')];
  for (const [end, won] of [['mate', 0], ['vacio', 1], ['bloqueo', 0], ['tiempo', 1], ['rendido', 0], ['ahogado', null], ['material', null], ['repetida', null], ['jugadas', null], ['final', null], ['acuerdo', null], ['tiempo', null], ['corte', null]] as [DueloEnd, 0 | 1 | null][]) for (const game of ['ajedrez', 'damas'] as const) {
    const { room } = table('AJCC', game, ana, beto);
    Object.assign(room.duelo.m, { won, end, stage: 'acaba' });
    room.duelo.m.deeds[1] = { eaten: 6, checks: 4, crowned: 1, chain: 4, blows: game === 'damas' ? 1 : 0, spent: 9, moves: 9 };
    room.toPodium();
    const story = tell(room)!;
    assert.ok(story.lines.length >= 2 && story.title.startsWith('¡'), `${game} ${end}`);
    for (const x of story.lines) assert.doesNotMatch(x.text, /undefined|null|NaN|nadie ganó/, `${game} ${end}: ${x.text}`);
    room.destroy();
  }
});

test('a quien no está mirando se le avisa cuando le toca mover', async () => {
  const [ana, beto] = [await w.login('Eva'), await w.login('Fito')];
  assert.ok((await beto.ask('avisos', { endpoint: 'https://fcm.googleapis.com/fcm/send/fito', keys: { p256dh: 'a', auth: 'b' } })).ok);
  (w.accounts as any).chat.hidden.add(beto.peer);
  w.pushed.length = 0;
  const { room, go } = table('AJDD', 'ajedrez', ana, beto);
  await soon(100);
  w.pushed.length = 0;
  for (const k of [...(w.accounts as any).limit.hits.keys()]) (w.accounts as any).limit.hits.delete(k);
  go('e2e4');
  await soon(100);
  const mine = w.pushed.map((x) => JSON.parse(x.body));
  assert.deepEqual(mine.map((x) => [x.title, x.body, x.go]), [['¡Te toca!', 'Es tu turno de mover.', 'Jugar']]);
  room.destroy();
});
