process.env.TIME_SCALE = '0.002';
import assert from 'node:assert/strict';
import { test } from 'node:test';
import express from 'express';
import { PACKS, POLL_MAX, type ChatMessage, type Story } from '../shared/types.ts';
import { deviceOf, Faults, scrub } from '../server/fallos.ts';
import type { PlayedRow } from '../server/marcas.ts';
import { groupTable } from '../server/tabla.ts';
import { soon, world, type User } from './ayuda.ts';

const { Room } = await import('../server/game.ts');
const w = await world();

test('tabla: victorias, rachas, rivalidades y récords', () => {
  const people = [{ id: 'a', name: 'Ana' }, { id: 'b', name: 'Beto' }, { id: 'c', name: 'Caro' }];
  const row = (g: number, u: string, place: number, score: number, more: Partial<PlayedRow> = {}): PlayedRow => ({ game_id: `g${g}`, user_id: u, place, score, asked: 4, right_: 2, steals: 0, bets_won: 1, fast: null, reflex: null, victims: {}, ended_at: new Date(2026, 11, g), pack: 'cuba', ...more });
  const t = groupTable(people, [
    row(4, 'b', 1, 900, { steals: 2, victims: { Ana: 2 } }), row(4, 'a', 2, 500, { fast: 900 }),
    row(3, 'b', 1, 700), row(3, 'c', 3, 100),
    row(2, 'a', 1, 1200, { reflex: 210 }), row(2, 'b', 2, 800, { victims: { Ana: 1, Caro: 1 } }),
    row(1, 'a', 1, 5000), // jugó con otra gente: no cuenta para este grupo
    row(1, 'z', 2, 9000),
  ]);
  assert.equal(t.games, 3);
  assert.deepEqual(t.rows.map((r) => [r.id, r.wins, r.games, r.streak]), [['b', 2, 3, 2], ['a', 1, 2, 0], ['c', 0, 1, 0]]);
  assert.deepEqual(t.rows[0].victim, { name: 'Ana', times: 3 });
  assert.deepEqual(t.duels.find((d) => [d.a, d.b].sort().join('') === 'ab'), { a: 'a', b: 'b', won: 1, lost: 1 });
  assert.deepEqual(t.duels.find((d) => d.a === 'b' && d.b === 'c'), { a: 'b', b: 'c', won: 1, lost: 0 });
  assert.deepEqual(Object.fromEntries(t.records.map((r) => [r.kind, [r.id, r.value]])), { puntos: ['a', 1200], robos: ['b', 2], rapida: ['a', 900], reflejos: ['a', 210] });
  assert.deepEqual(t.last.map((x) => [x.id, x.people]), [['b', 2], ['b', 2], ['a', 2]]);
  assert.deepEqual(groupTable(people, []), { games: 0, rows: [], duels: [], records: [], last: [] });
  // Quien abandona pierde aunque fuera ganando: ni récord de puntos, ni racha. Y la que dejaron todos no sale entre las últimas.
  const left = groupTable(people, [
    row(6, 'a', 99, 8000), row(6, 'b', 99, 10),
    row(5, 'b', 1, 300), row(5, 'a', 99, 7000),
    row(4, 'a', 1, 900), row(4, 'b', 2, 100),
  ]);
  assert.deepEqual(left.rows.map((r) => [r.id, r.wins, r.games, r.best]).sort(), [['a', 1, 3, 900], ['b', 1, 3, 300]]);
  assert.equal(left.records.find((r) => r.kind === 'puntos')!.value, 900);
  assert.deepEqual(left.last.map((x) => [x.id, x.score]), [['b', 300], ['a', 900]]);
});

const group = async (owner: User, name: string, who: User[]) => {
  const r = await owner.ask('chat:grupo', { name, people: who.map((x) => x.me.id) });
  assert.equal(r.ok, true, r.error);
  return r.chat as string;
};
const names = ['Rita', 'Saul', 'Tere', 'Ugo'];
let users: User[] = [];

test('crónica: sale una vez, donde toca, y el aviso es para quien se la perdió', async () => {
  users = [];
  for (const n of names) users.push(await w.login(n));
  const [a, b, c, d] = users;
  for (const x of [b, c, d]) await w.befriend(a, x);
  const home = await group(a, 'La casa', [b, c]);
  const work = await group(a, 'El trabajo', [b, d]);
  const far = await group(a, 'Otra gente', [d]);
  const sub = await c.ask('avisos', { endpoint: 'https://fcm.googleapis.com/fcm/send/c', keys: { p256dh: 'x', auth: 'y' } });
  await a.ask('avisos', { endpoint: 'https://fcm.googleapis.com/fcm/send/a', keys: { p256dh: 'x', auth: 'y' } });
  assert.equal(sub.ok, true, sub.error);
  c.s.emit('visible', false); await soon();
  const stories = (u: User, chat: string) => u.messages().filter((m) => m.chat === chat && m.kind === 'cronica');

  // Sin invitación a un grupo, va a todos donde jugó más de la mitad.
  const { room } = await w.game('CRON', [[a, 900, { steals: 2, log: { victims: { Saul: 2 } } }], [b, -150, { asked: 3, right: 0 }]]);
  assert.equal(stories(c, home).length, 1);
  assert.equal(stories(d, work).length, 1);
  assert.equal(stories(a, far).length, 0, 'solo una persona de ese grupo jugó');
  const s = stories(a, home)[0].story as Story;
  assert.deepEqual(s.top.map((p) => [p.name, p.place, p.score]), [['Rita', 1, 900], ['Saul', 2, -150]]);
  assert.match(s.lines.find((l) => l.icon === 'robo')!.text, /Rita le robó 2 veces a Saul/);
  assert.match(s.lines.find((l) => l.icon === 'ridiculo')!.text, /Saul/);
  assert.equal(stories(a, home)[0].from, '');
  w.accounts.record(room); await soon(200);
  assert.equal(stories(a, home).length, 1, 'una sola por partida');
  assert.equal(w.pushed.filter((p) => p.endpoint.endsWith('/c') && p.body.includes('crónica')).length, 1, 'quien se la perdió sí');
  assert.ok(!w.pushed.some((p) => p.endpoint.endsWith('/a')), 'quien jugó no recibe aviso');

  // Si se armó desde un grupo, se cuenta solo ahí.
  w.rooms.set('INVI', { code: 'INVI' });
  a.peer.data = { code: 'INVI', playerId: 'x' };
  const inv = await a.ask('chat:enviar', { chat: home, kind: 'invitacion', body: 'INVI', key: 'inv1' });
  assert.equal(inv.ok, true, inv.error);
  await w.game('INVI', [[b, 300], [a, 200]]);
  assert.equal(stories(a, home).length, 2);
  assert.equal(stories(a, work).length, 1, 'en el otro no se repite');
  // Nadie puede borrarla ni hacerse pasar por la cotorra.
  assert.equal((await a.ask('chat:borrar', { id: stories(a, home)[0].id })).ok, false);
  assert.equal((await a.ask('chat:enviar', { chat: home, kind: 'cronica', body: 'x', key: 'falsa' })).ok, false);

  // Se va una a media partida: gana la otra, y la cotorra lo cuenta tal cual.
  const quit = new Room('ADIO', (r) => w.accounts.record(r)) as any;
  const [x, y] = [a, b].map((u) => { const p = quit.join(u.me.name, null); quit.link(p, u.me); return p; });
  quit.act(x, { type: 'start', minutes: 15, pack: 'mundo' }); clearTimeout(quit.timer);
  Object.assign(x.stats, { asked: 2, right: 1 }); Object.assign(y.stats, { asked: 2, right: 2 }); y.score = 5000;
  quit.quit(y.id); await soon(200);
  const tale = stories(a, home).at(-1)!;
  assert.equal(tale.body, 'Ganó Rita: su rival se fue');
  assert.deepEqual([tale.story!.forfeit, tale.story!.people, tale.story!.top.map((p) => p.name)], [true, 2, ['Rita']]);
  assert.match(tale.story!.lines.find((l) => l.icon === 'ridiculo')!.text, /Saul se fue a media partida/);
  // Si nadie llegó a jugar nada, no hay nada que contar.
  const none = new Room('NADA', (r) => w.accounts.record(r)) as any;
  const [q, z] = [a, b].map((u) => { const p = none.join(u.me.name, null); none.link(p, u.me); return p; });
  none.act(q, { type: 'start', minutes: 15, pack: 'mundo' }); none.quit(z.id); await soon(200);
  assert.equal(stories(a, home).at(-1)!.id, tale.id);

  const { table } = await c.ask('chat:tabla', { chat: home });
  assert.equal(table.games, 4);
  assert.deepEqual(table.rows.map((r: any) => r.wins), [3, 1]);
  assert.equal((await c.ask('chat:tabla', { chat: work })).ok, false, 'la tabla es del grupo');
});

test('marcos: solo los ganados, el mejor solo, y avisa al ganarlo', async () => {
  const [a, b, , d] = users;
  assert.ok(a.earned.some((t) => t.id === 'corona') && a.earned.some((t) => t.id === 'estreno'));
  assert.equal(new Set(a.earned.map((t) => t.id)).size, a.earned.length, 'cada insignia se anuncia una vez');
  const mine = async (u: User) => (await u.ask('cuenta')).me;
  assert.equal((await mine(a)).frame, 'corona');
  assert.equal((await mine(d)).frame, null, 'sin partidas no hay marco');
  assert.equal((await d.ask('cuenta:guardar', { frame: 'corona' })).ok, false);
  assert.equal((await a.ask('cuenta:guardar', { frame: 'leyenda' })).ok, false);
  assert.equal((await a.ask('cuenta:guardar', { frame: 'estreno' })).me.frame, 'estreno');
  // Escogido queda escogido, aunque gane otro mejor.
  const { room } = await w.game('MARC', [[a, 700], [b, 100]]);
  assert.equal((await mine(a)).frame, 'estreno');
  assert.equal(room.view(null).players.find((p: any) => p.name === 'Rita').frame, 'estreno', 'también en la partida');
  assert.equal((await a.ask('cuenta:guardar', { frame: '' })).me.frame, null);
  assert.equal((await mine(a)).autoFrame, false);
  assert.equal((await a.ask('cuenta:guardar', { frame: 'auto' })).me.frame, 'corona');
  assert.equal((await b.ask('chats')).chats.find((x: any) => x.name === 'La casa').members.find((x: any) => x.id === a.me.id).frame, 'corona', 'y en los chats');
});

const AUDIO = Buffer.concat([Buffer.from([0x1a, 0x45, 0xdf, 0xa3]), Buffer.alloc(3000, 7)]);
const voice = { kind: 'voz', body: '', audio: AUDIO, ms: 2400, wave: Array.from({ length: 36 }, (_, i) => i % 32) };

test('voz: se oye por partes, solo quien está en el chat, y se borra de verdad', async () => {
  const [a, b, c] = users;
  const dm = (await a.ask('chat:con', { id: b.me.id })).chat;
  const r = await a.ask('chat:enviar', { chat: dm, ...voice, key: 'v1' });
  assert.equal(r.ok, true, r.error);
  await soon();
  const got = b.messages().find((m) => m.kind === 'voz')!;
  assert.equal(got.voice!.ms, 2400);
  assert.equal(got.voice!.wave.length, 36);
  const get = (u: User, headers: Record<string, string> = {}) => fetch(`${w.url}/chat-voz/${got.id}`, { headers: { cookie: u.cookie, ...headers } });
  const whole = await get(b);
  assert.equal(whole.status, 200);
  assert.match(whole.headers.get('content-type')!, /^audio\/webm/);
  assert.equal(Buffer.compare(Buffer.from(await whole.arrayBuffer()), AUDIO), 0);
  const part = await get(b, { Range: 'bytes=0-1' });
  assert.equal(part.status, 206);
  assert.equal(part.headers.get('content-range'), `bytes 0-1/${AUDIO.length}`);
  assert.equal((await part.arrayBuffer()).byteLength, 2);
  assert.equal((await get(b, { Range: `bytes=${AUDIO.length + 5}-` })).status, 416);
  assert.notEqual((await get(c)).status, 200, 'quien no está en el chat no la oye');

  const bad = async (more: object, key: string) => assert.equal((await a.ask('chat:enviar', { chat: dm, ...voice, ...more, key })).ok, false, key);
  await bad({ audio: Buffer.from('<html>no es audio</html>') }, 'tipo');
  await bad({ audio: 'texto' }, 'texto');
  await bad({ audio: Buffer.concat([AUDIO, Buffer.alloc(1_000_001)]) }, 'pesada');
  assert.equal((await a.ask('chat:borrar', { id: got.id })).ok, true);
  assert.notEqual((await get(b)).status, 200);
  assert.equal((await w.db.query('select 1 from message_photos where message_id = $1', [got.id])).length, 0);
});

test('encuesta: un voto por persona, se cambia, se quita y no se cuela nadie', async () => {
  const [a, b, c, d] = users;
  const home = (await a.ask('chats')).chats.find((x: any) => x.name === 'La casa').id;
  const poll = { kind: 'encuesta', body: '¿Cuándo?', options: ['Hoy', 'Mañana'] };
  for (const [i, options] of [[], ['Una'], ['Hoy', 'Hoy'], ['Hoy', 5]].entries()) assert.equal((await a.ask('chat:enviar', { chat: home, ...poll, options, key: `mala${i}` })).ok, false, JSON.stringify(options));
  assert.equal((await a.ask('chat:enviar', { chat: home, ...poll, options: [...'abcdefghijk'], key: 'larga' })).message.poll.options.length, POLL_MAX, 'las que sobran se quitan');
  assert.ok(Object.keys(PACKS).length <= POLL_MAX, 'la encuesta de qué preguntas ofrece todos los paquetes');
  const m: ChatMessage = (await a.ask('chat:enviar', { chat: home, ...poll, key: 'e1' })).message;
  assert.deepEqual(m.poll, { options: ['Hoy', 'Mañana'], votes: [[], []] });
  const vote = (u: User, option: unknown) => u.ask('chat:votar', { id: m.id, option });
  await vote(b, 1); await vote(c, 1);
  assert.deepEqual((await vote(b, 0)).message.poll.votes, [[b.me.id], [c.me.id]]);
  assert.deepEqual((await vote(c, null)).message.poll.votes, [[b.me.id], []]);
  for (const bad of [2, -1, 0.5, '0']) assert.equal((await vote(b, bad)).ok, false);
  assert.equal((await vote(d, 0)).ok, false, 'no está en el grupo');
  await soon();
  assert.ok(a.events.some((e) => e.kind === 'cambio' && e.message.id === m.id), 'todos ven el voto al momento');
  await a.ask('chat:borrar', { id: m.id });
  assert.equal((await vote(b, 0)).ok, false);
  assert.equal((await w.db.query('select 1 from poll_votes where message_id = $1', [m.id])).length, 0);
});

test('fallos: se cuentan juntos y no dicen de quién', async () => {
  const clean = scrub('no se pudo con pepe@correo.com en https://sitio.app/assets/index-AbC.js?token=abc');
  assert.ok(!/pepe|correo|sitio|token/.test(clean) && clean.includes('index-AbC.js'), clean);
  // Así los escribe el iPhone. Si se borrara entero, como un correo, no habría manera de encontrarlo.
  assert.equal(scrub('Rl@https://sitio.app/assets/Sala-DEsX1234.js:1:2048\n@https://sitio.app/?sala=KMPT:3:7\nasync*go@[native code]'), 'Rl Sala-DEsX1234.js:1:2048\n :3:7\nasync*go@[native code]');
  assert.equal(deviceOf('Mozilla/5.0 (iPhone; CPU iPhone OS 17_4_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.4 Mobile/15E148 Safari/604.1'), 'iPhone, iOS 17.4.1');
  const app = express();
  const faults = new Faults();
  await faults.open(w.db);
  faults.routes(app);
  const server = app.listen(0);
  await new Promise((ok) => server.once('listening', ok));
  const url = `http://localhost:${(server.address() as any).port}/api/fallo`;
  const send = (body: unknown, from = '81.2.3.4') => fetch(url, { method: 'POST', body: typeof body === 'string' ? body : JSON.stringify(body), headers: { 'user-agent': 'Android 13 Chrome/120', 'x-forwarded-for': `${from}, 10.0.0.1` } }).then((r) => r.status);
  const quiet = console.error; console.error = () => {};
  try {
    const f = { message: 'x is undefined, ana@correo.com', stack: 'TypeError: x\n at y (https://a.b/assets/index-Abcd1234.js:1:20)', screen: 'movil ph-bet', build: 'index-Abcd1234' };
    assert.equal(await send(f), 204);
    assert.equal(await send({ ...f, stack: f.stack.replace('Abcd1234', 'Zyxw9876') }), 204);
    for (const junk of ['no es json', { message: 5 }, {}, 'null']) assert.equal(await send(junk), 204);
    await soon(120);
    const all = await w.db.query('select * from faults');
    assert.equal(all.length, 1, 'el mismo fallo en otra versión es el mismo');
    assert.equal(all[0].times, 2);
    assert.ok(!JSON.stringify(all).includes('ana@'));
    for (let i = 0; i < 40; i++) await send({ message: `otro ${'abcdefghijklmnopqrstuvwxyz'[i % 26]}${i}` });
    await soon(120);
    const full = (await w.db.query('select 1 from faults')).length;
    assert.ok(full <= 25, 'nadie llena la libreta');
    // El tope es de cada casa: lo que mande una no calla a las demás, aunque todas pasen por la misma puerta.
    await send({ message: 'uno de otra casa' }, '92.5.6.7');
    await soon(120);
    assert.equal((await w.db.query('select 1 from faults')).length, full + 1);
  } finally { console.error = quiet; server.close(); }
});
