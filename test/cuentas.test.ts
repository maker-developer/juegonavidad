process.env.TIME_SCALE = '0.002';
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import type { AddressInfo } from 'node:net';
import { after, before, test } from 'node:test';
import express from 'express';
import { Server, type Socket as Peer } from 'socket.io';
import { io as connect, type Socket } from 'socket.io-client';
import type { Card, Notice, Session, Stats } from '../shared/types.ts';
const { Accounts } = await import('../server/cuentas.ts');
const { openDb } = await import('../server/db.ts');
const { Room } = await import('../server/game.ts');

// Con TEST_DATABASE se prueba contra un Postgres de verdad, vacío.
const db = (await openDb(process.env.TEST_DATABASE ?? 'memoria'))!;
const app = express();
const http = createServer(app);
const io = new Server(http);
const rooms = new Map<string, InstanceType<typeof Room>>();
const mails = new Map<string, string>();
const pushed: { endpoint: string; body: string }[] = [];
let identity: Record<string, unknown> = {};
let gone = false;
const accounts = new Accounts(db, io, {
  photo: (v) => (typeof v === 'string' && v.startsWith('data:image/jpeg;base64,') ? { type: 'image/jpeg', data: Buffer.from(v.slice(23), 'base64') } : null),
  calm: 20, room: (c) => rooms.get(c), rooms: () => rooms.values(), mail: { send: async (to, code) => { mails.set(to, code); } },
  google: { id: 'cliente', secret: 'x', exchange: async () => identity },
  push: (async (sub: any, body: string) => { if (gone) throw Object.assign(new Error('ya no'), { statusCode: 410 }); pushed.push({ endpoint: sub.endpoint, body }); }) as any,
});
const peers: Peer[] = [];
let url = '';
const open: Socket[] = [];

before(async () => {
  await accounts.start();
  accounts.routes(app);
  io.on('connection', (s) => { peers.push(s); accounts.attach(s); });
  await new Promise<void>((ok) => http.listen(0, ok));
  url = `http://localhost:${(http.address() as AddressInfo).port}`;
});
after(() => { open.forEach((s) => s.close()); io.close(); setTimeout(() => process.exit(), 200).unref(); });

const post = (path: string, body: object, cookie = '') => fetch(url + path, { method: 'POST', headers: { 'Content-Type': 'application/json', cookie }, body: JSON.stringify(body) });
const session = (r: Response) => r.headers.getSetCookie().find((c) => c.startsWith('sesion='))?.split(';')[0] ?? '';
async function login(name: string) {
  const email = `${name.toLowerCase()}@prueba.test`;
  assert.equal((await post('/api/codigo', { email })).status, 200);
  const r = await post('/api/entrar', { email, code: mails.get(email), name });
  assert.equal(r.status, 200);
  const cookie = session(r);
  const s = connect(url, { extraHeaders: { cookie }, transports: ['websocket'], forceNew: true });
  open.push(s);
  await new Promise<void>((ok) => s.on('connect', ok));
  const ask = (event: string, data: object = {}): Promise<any> => s.timeout(4000).emitWithAck(event, data);
  const notices: Notice[] = [];
  s.on('aviso', (n) => notices.push(n));
  const me = ((await ask('cuenta')) as Session).me!;
  return { s, ask, notices, me, cookie, peer: peers.find((p) => p.id === s.id)! };
}
const soon = () => new Promise((ok) => setTimeout(ok, 60));

test('entrar con código: caduca al usarse, no se adivina y no revela el correo', async () => {
  const email = 'ana@prueba.test';
  await post('/api/codigo', { email });
  const code = mails.get(email)!;
  const wrong = code === '000000' ? '111111' : '000000';
  for (let i = 0; i < 5; i++) assert.equal((await post('/api/entrar', { email, code: wrong })).status, 400);
  assert.equal((await post('/api/entrar', { email, code })).status, 400, 'tras 5 fallos el bueno tampoco vale');
  await post('/api/codigo', { email });
  const r = await post('/api/entrar', { email, code: mails.get(email), name: 'Ana' });
  assert.match(r.headers.getSetCookie()[0], /HttpOnly; SameSite=Lax/);
  assert.equal((await post('/api/entrar', { email, code: mails.get(email) })).status, 400, 'un solo uso');
  assert.ok(!JSON.stringify(await db.query('select * from sessions')).includes(session(r).slice(7)), 'la sesión no se guarda en claro');
});

test('entrar con Google: exige el estado, valida para quién es y une la cuenta del mismo correo', async () => {
  const go = await fetch(url + '/entrar/google', { redirect: 'manual' });
  const state = new URL(go.headers.get('location')!).searchParams.get('state')!;
  const cookie = `google=${state}`;
  const back = (st: string, c = cookie) => fetch(`${url}/entrar/google/vuelta?code=x&state=${st}`, { redirect: 'manual', headers: { cookie: c } });
  const good = { aud: 'cliente', iss: 'https://accounts.google.com', exp: Date.now() / 1000 + 60, sub: '77', email: 'ana@prueba.test', email_verified: true, given_name: 'Ana' };
  identity = good;
  assert.equal((await back('otro')).headers.get('location'), '/?cuenta=no');
  assert.equal((await back(state, '')).headers.get('location'), '/?cuenta=no');
  identity = { ...good, aud: 'ajeno' };
  assert.equal((await back(state)).headers.get('location'), '/?cuenta=no');
  identity = good;
  const r = await back(state);
  assert.equal(r.headers.get('location'), '/?cuenta=si');
  assert.ok(session(r));
  assert.equal((await db.query(`select 1 from users where email = 'ana@prueba.test' and google = '77'`)).length, 1);
  assert.equal((await db.query('select 1 from users')).length, 1, 'no se duplicó');
  identity = { ...good, sub: '78', email_verified: false };
  await back(state);
  assert.equal((await db.query(`select email from users where google = '78'`))[0].email, null, 'un correo sin verificar no abre la cuenta de nadie');
});

test('amistades: buscar, pedir, aceptar, bloquear y no aparecer en la búsqueda', async () => {
  const [leo, yane, papo] = [await login('Leo'), await login('Yane'), await login('Papo')];
  assert.equal((await leo.ask('amigos:buscar', { q: 'y' })).found.length, 0, 'con una letra no se busca');
  assert.equal((await leo.ask('amigos:buscar', { q: '%%' })).found.length, 0);
  const [found] = (await leo.ask('amigos:buscar', { q: 'yan' })).found as Card[];
  assert.deepEqual([found.id, found.rel], [yane.me.id, null]);
  assert.ok(!JSON.stringify(found).includes('prueba.test'), 'el correo no se enseña');
  assert.equal((await leo.ask('amigos:cambiar', { op: 'pedir', id: yane.me.id })).rel, 'enviada');
  assert.equal((await leo.ask('amigos:cambiar', { op: 'aceptar', id: yane.me.id })).ok, false, 'nadie acepta su propia solicitud');
  await soon();
  assert.equal(yane.notices[0].kind, 'solicitud');
  assert.equal(((await yane.ask('cuenta')) as Session).pending, 1);
  assert.equal((await yane.ask('cuenta:datos', { id: leo.me.id })).ok, false);
  assert.equal((await yane.ask('amigos:cambiar', { op: 'aceptar', id: leo.me.id })).rel, 'amigo');
  assert.deepEqual((await leo.ask('amigos')).friends.map((f: Card) => [f.name, f.rel, f.status]), [['Yane', 'amigo', 'libre']]);
  // Los dos se piden a la vez.
  await leo.ask('amigos:cambiar', { op: 'pedir', id: papo.me.id });
  assert.equal((await papo.ask('amigos:cambiar', { op: 'pedir', id: leo.me.id })).rel, 'amigo');
  // Bloqueo: desaparece para la otra persona y no puede deshacerlo.
  await papo.ask('amigos:cambiar', { op: 'bloquear', id: leo.me.id });
  assert.equal((await leo.ask('amigos:buscar', { q: 'papo' })).found.length, 0);
  assert.equal((await leo.ask('amigos:alias', { alias: papo.me.alias })).ok, false);
  await leo.ask('amigos:cambiar', { op: 'desbloquear', id: papo.me.id });
  await leo.ask('amigos:cambiar', { op: 'quitar', id: papo.me.id });
  await leo.ask('amigos:cambiar', { op: 'pedir', id: papo.me.id });
  assert.equal((await papo.ask('amigos')).friends.length, 0);
  assert.equal((await papo.ask('amigos:bloqueados')).blocked.length, 1);
  await papo.ask('cuenta:guardar', { findable: false });
  assert.equal((await yane.ask('amigos:buscar', { q: 'papo' })).found.length, 0);
  assert.equal((await yane.ask('amigos:alias', { alias: papo.me.alias })).card.name, 'Papo', 'con su enlace sí se le encuentra');
});

test('al instante: la otra persona se entera de los cambios y de quién entra, juega o se va', async () => {
  const [nora, ivan, otro] = [await login('Nora'), await login('Ivan'), await login('Otro')];
  const heard = (x: typeof nora) => { const all: string[] = []; x.s.on('amistades', () => all.push('amistades')); x.s.on('presencia', (p) => all.push(`${p.id === ivan.me.id ? 'Ivan' : p.id}:${p.status}`)); return all; };
  const [n, i, o] = [heard(nora), heard(ivan), heard(otro)];
  const flush = async (l: string[]) => { await soon(); return l.splice(0); };
  await nora.ask('amigos:cambiar', { op: 'pedir', id: ivan.me.id });
  assert.deepEqual([await flush(n), await flush(i)], [[], ['amistades']], 'quien lo hace ya lo sabe por la respuesta');
  await ivan.ask('amigos:cambiar', { op: 'aceptar', id: nora.me.id });
  assert.deepEqual(await flush(n), ['amistades']);

  // Empieza a jugar, lo sacan de la sala y se va.
  const room: any = { code: 'PRES', phase: 'spin', turn: null, players: [{ id: 'p1', user: { id: ivan.me.id } }], get: () => undefined };
  rooms.set('PRES', room);
  ivan.peer.data = { code: 'PRES', playerId: 'p1' };
  accounts.turn(room); accounts.turn(room);
  assert.deepEqual(await flush(n), ['Ivan:jugando'], 'una sola vez, aunque la sala cambie mucho');
  room.players = []; accounts.turn(room); ivan.peer.data = {};
  assert.deepEqual(await flush(n), ['Ivan:libre'], 'también si lo sacaron');
  rooms.delete('PRES');
  ivan.s.disconnect(); ivan.s.connect();
  await new Promise<void>((ok) => ivan.s.once('connect', ok));
  assert.deepEqual(await flush(n), [], 'un corte breve no se cuenta');
  ivan.s.disconnect();
  assert.deepEqual(await flush(n), ['Ivan:fuera']);
  ivan.s.connect();
  assert.deepEqual(await flush(n), ['Ivan:libre']);

  // Bloquear y quitar se ven igual desde el otro lado.
  await flush(i);
  await ivan.ask('amigos:cambiar', { op: 'bloquear', id: nora.me.id });
  assert.deepEqual(await flush(n), ['amistades']);
  await nora.ask('amigos:cambiar', { op: 'quitar', id: ivan.me.id });
  await nora.ask('amigos:cambiar', { op: 'pedir', id: ivan.me.id });
  assert.deepEqual(await flush(i), [], 'quien bloqueó no recibe nada más');
  ivan.s.disconnect();
  assert.deepEqual([await flush(n), await flush(o)], [[], []], 'sin amistad no se cuenta quién está');
});

test('buscar como busca la gente: acentos, cualquier palabra, una letra mal, orden y gente conocida', async () => {
  const me = await login('Zoe');
  const put = (id: string, alias: string, name: string, findable = true) => db.query('insert into users (id, alias, name, findable) values ($1, $2, $3, $4)', [id, alias, name, findable]);
  await put('u1', 'yusimi_h', 'Yusimí Peña'); await put('u2', 'pena22', 'Raúl'); await put('u3', 'maximo', 'Máximo Gómez'); await put('u4', 'gomita', 'Lázara'); await put('u5', 'oculto9', 'Máximo Oculto', false);
  const names = async (q: string) => ((await me.ask('amigos:buscar', { q })).found as Card[]).map((c) => c.name);
  assert.deepEqual(await names('yusimi'), ['Yusimí Peña']);
  assert.deepEqual(await names('YUSIMÍ'), ['Yusimí Peña']);
  assert.deepEqual(await names('pena'), ['Raúl', 'Yusimí Peña'], 'primero el alias que empieza así, luego el apellido');
  assert.deepEqual(await names('peña yus'), ['Yusimí Peña'], 'las palabras en cualquier orden');
  assert.deepEqual(await names('@maximo'), ['Máximo Gómez'], 'quien no quiere salir no sale');
  assert.deepEqual(await names('gom'), ['Lázara', 'Máximo Gómez']);
  assert.deepEqual(await names('yuzimi'), ['Yusimí Peña'], 'una letra mal');
  assert.deepEqual(await names('maxmio'), ['Máximo Gómez'], 'dos letras cruzadas');
  assert.deepEqual(await names('xqwzk'), []);
  assert.deepEqual(await names("' or 1=1 --"), []);
  assert.deepEqual(await names('100%'), []);
  // Conoce a la amistad de su amistad y a quien jugó con ella.
  assert.deepEqual((await me.ask('amigos:conocidos')).known, []);
  const link = (x: string, y: string, state: string) => db.query('insert into friends (a, b, state, by_id) values (least($1::text, $2::text), greatest($1::text, $2::text), $3, $1)', [x, y, state]);
  await link(me.me.id, 'u1', 'amigos'); await link('u1', 'u3', 'amigos'); await link('u1', 'u5', 'amigos');
  await db.query(`insert into games (id, pack, minutes, players) values ('g1', 'cuba', 15, 2)`);
  for (const [id, place] of [[me.me.id, 1], ['u4', 2]]) await db.query(`insert into results (game_id, user_id, place, score, asked, right_, steals, bets_won, topics, victims) values ('g1', $1, $2, 0, 0, 0, 0, 0, '{}', '{}')`, [id, place]);
  const known = (await me.ask('amigos:conocidos')).known as Card[];
  assert.deepEqual(known.map((c) => [c.name, c.games ?? 0, c.mutual ?? 0]), [['Lázara', 1, 0], ['Máximo Gómez', 0, 1]]);
  assert.equal(((await me.ask('amigos:buscar', { q: 'yusimi' })).found as Card[])[0].rel, 'amigo');
  await db.query(`delete from users where id like 'u_'`);
  await db.query(`delete from games where id = 'g1'`);
});

test('avisos: uno de muestra al activarlos, y al empezar la partida o al tocarte si estás en otra cosa', async () => {
  const ana = await login('Anita');
  pushed.length = 0;
  const keys = { p256dh: 'x', auth: 'y' };
  assert.equal((await ana.ask('avisos', { endpoint: 'https://fcm.googleapis.com/ana', keys, hello: true })).ok, true);
  await soon();
  assert.match(pushed[0].body, /Avisos activados/);
  const player = { id: 'p1', user: { id: ana.me.id } };
  const room: any = { code: 'TURN', phase: 'lobby', turn: null, players: [player], get: () => player };
  accounts.turn(room);
  room.phase = 'spin'; accounts.turn(room); await soon();
  assert.equal(pushed.length, 1, 'tiene el juego delante');
  ana.s.emit('visible', false); await soon();
  room.phase = 'difficulty'; room.turn = { n: 1, targetId: 'p1' };
  accounts.turn(room); accounts.turn(room); await soon();
  assert.equal(pushed.length, 2, 'una vez por turno');
  assert.deepEqual([JSON.parse(pushed[1].body).title, JSON.parse(pushed[1].body).url], ['¡Te toca!', '/?sala=TURN&ya']);
  await db.query('delete from pushes');
});

test('perfil: alias único y con reglas, foto propia', async () => {
  const [a, b] = [await login('Dayana'), await login('Maikel')];
  assert.equal((await a.ask('cuenta:guardar', { alias: 'La_Dura' })).me.alias, 'la_dura');
  assert.match((await b.ask('cuenta:guardar', { alias: 'LA_DURA' })).error, /otra persona/);
  for (const alias of ['ab', 'con espacio', 'ñandú', 'admin']) assert.equal((await b.ask('cuenta:guardar', { alias })).ok, false, alias);
  assert.equal((await fetch(`${url}/cara/${a.me.id}`)).status, 404);
  assert.equal((await a.ask('cuenta:guardar', { photo: 'data:image/jpeg;base64,/9j/AA==' })).me.photo, 1);
  const r = await fetch(`${url}/cara/${a.me.id}`);
  assert.deepEqual([r.headers.get('content-type'), (await r.arrayBuffer()).byteLength], ['image/jpeg', 4]);
  assert.equal((await a.ask('cuenta:guardar', { photo: 'data:text/html;base64,AAAA' })).ok, false);
});

test('invitar: llega dentro del juego o como aviso, y solo a amistades', async () => {
  const [leo, yane, ajeno] = [await login('Ernesto'), await login('Lola'), await login('Rey')];
  await leo.ask('amigos:cambiar', { op: 'pedir', id: yane.me.id });
  await yane.ask('amigos:cambiar', { op: 'aceptar', id: leo.me.id });
  assert.match((await leo.ask('amigos:invitar', { id: yane.me.id })).error, /sala/);
  const room = new Room('BCDF', () => {});
  rooms.set('BCDF', room);
  const p = room.join('Ernesto', null);
  leo.peer.data = { code: 'BCDF', playerId: p.id };
  accounts.link(leo.peer, room, p);
  await soon();
  assert.equal(room.view(null).players[0].alias, leo.me.alias);
  assert.ok(!JSON.stringify(room.view(null)).includes(leo.me.id), 'la sala solo enseña el alias');
  assert.equal((await leo.ask('amigos:invitar', { id: ajeno.me.id })).ok, false);
  assert.equal((await leo.ask('amigos:invitar', { id: yane.me.id })).how, 'dentro');
  assert.equal((await leo.ask('amigos:invitar', { id: yane.me.id })).ok, false, 'sin insistir');
  const n = yane.notices.find((x) => x.kind === 'invitacion')!;
  assert.equal(n.kind === 'invitacion' && n.code, 'BCDF');

  // Con el juego cerrado, al teléfono.
  const keys = { p256dh: 'x', auth: 'y' };
  assert.equal((await yane.ask('avisos', { endpoint: 'https://localhost/robo', keys })).ok, false, 'solo a servicios de avisos conocidos');
  assert.equal((await yane.ask('avisos', { endpoint: 'https://fcm.googleapis.com/abc', keys })).ok, true);
  yane.s.close();
  await soon();
  assert.equal((await leo.ask('amigos')).friends[0].status, 'fuera');
  (accounts as any).limit.hits.clear();
  assert.equal((await leo.ask('amigos:invitar', { id: yane.me.id })).how, 'aviso');
  assert.match(pushed.at(-1)!.body, /Ernesto te invita a jugar.*\?sala=BCDF/);
  gone = true;
  (accounts as any).limit.hits.clear();
  assert.equal((await leo.ask('amigos:invitar', { id: yane.me.id })).how, 'fuera');
  gone = false;
  assert.equal((await db.query('select 1 from pushes')).length, 0, 'un aviso muerto se borra');
});

test('resultados: se guardan una vez, dan estadísticas y rivalidad, y se van con la cuenta', async () => {
  const [a, b] = [await login('Alina'), await login('Beto')];
  await a.ask('amigos:cambiar', { op: 'pedir', id: b.me.id });
  await b.ask('amigos:cambiar', { op: 'aceptar', id: a.me.id });
  const play = async (code: string, scoreA: number, scoreB: number, late = false) => {
    const room = new Room(code, (r) => accounts.record(r)) as any;
    const [pa, pb, guest] = [room.join('Alina', null), room.join('Beto', null), room.join('Invitada', null)];
    room.link(pa, a.me);
    if (!late) room.link(pb, b.me);
    room.act(pa, { type: 'start', minutes: 15, pack: 'mundo' });
    clearTimeout(room.timer);
    Object.assign(pa, { score: scoreA }); Object.assign(pb, { score: scoreB }); guest.score = 0;
    pa.stats.asked = 4; pa.stats.right = 4; pa.stats.steals = 2; pa.log = { topics: { Historia: [3, 3], Música: [1, 3] }, victims: { Beto: 2 }, fast: 1800, reflex: 250 };
    room.phase = 'podium';
    accounts.record(room); accounts.record(room);
    // Quien jugó sin cuenta y entra al ver el podio también guarda su partida.
    if (late) room.link(pb, b.me);
    await soon();
    accounts.record(room);
    clearTimeout(room.timer);
    return room;
  };
  await play('CCCC', 900, 100);
  await play('DDDD', 100, 900, true);
  const last = await play('FFFF', 500, 200);
  await soon();
  assert.equal((await db.query('select 1 from games')).length, 3);
  assert.equal((await db.query('select 1 from results')).length, 6);
  const st = (await b.ask('cuenta:datos', { id: a.me.id })).stats as Stats;
  assert.deepEqual([st.games, st.wins, st.podiums, st.right, st.steals, st.fast, st.reflex], [3, 2, 3, 12, 6, 1800, 250]);
  assert.deepEqual([st.topic, st.victim], [{ name: 'Historia', right: 9, asked: 9 }, { name: 'Beto', times: 6 }]);
  assert.deepEqual(st.trophies.filter((t) => t.won).map((t) => t.id), ['estreno', 'corona', 'perfecto', 'rayo', 'gato']);
  assert.deepEqual((await a.ask('amigos')).friends[0].duel, [2, 1]);
  // La copia de seguridad conserva de quién es cada puesto.
  assert.equal(last.saved.players[0].user.alias, a.me.alias);
  rooms.set('FFFF', last);
  assert.equal((await a.ask('cuenta:borrar')).ok, true);
  assert.equal((await db.query('select 1 from results where user_id = $1', [a.me.id])).length, 0);
  assert.equal((await b.ask('amigos')).friends.length, 0);
  assert.equal(last.view(null).players[0].alias, null);
  assert.equal(((await a.ask('cuenta')) as Session).me, null);
});

test('una cuenta ocupa un solo puesto, y a solas no hay partida que guardar', async () => {
  const c = await login('Caro');
  const room = new Room('GGGG', (r) => accounts.record(r)) as any;
  const [x, y] = [room.join('Uno', null), room.join('Dos', null)];
  room.link(x, c.me); room.link(y, c.me);
  assert.equal(y.user, null);
  room.quit(y.id);
  Object.assign(x, { in: true }); room.gameId = 'a-solas'; room.phase = 'podium';
  accounts.record(room);
  await soon();
  assert.equal((await db.query(`select 1 from games where id = 'a-solas'`)).length, 0);
});

test('abandonar es perder: se apunta en el acto, la partida sigue, y a quien sacan no se le cuenta', async () => {
  const [a, b, c, d] = [await login('Nadia'), await login('Omar'), await login('Pilar'), await login('Quico')];
  await a.ask('amigos:cambiar', { op: 'pedir', id: b.me.id });
  await b.ask('amigos:cambiar', { op: 'aceptar', id: a.me.id });
  const room = new Room('ABAN', (r) => { accounts.record(r); accounts.turn(r); }) as any;
  room.arm = function (ms: number) { this.stop(); this.endsAt = Date.now() + ms; this.timer = setTimeout(() => {}, 1e8); this.timer.unref(); };
  const [pa, pb, pc, pd] = [a, b, c, d].map((u) => { const p = room.join(u.me.name, null); room.link(p, u.me); return p; });
  room.act(pa, { type: 'start', minutes: 15, pack: 'mundo' });
  const saved = async () => { await soon(); return (await db.query('select user_id, place from results where game_id = $1 order by place, user_id', [room.gameId])).map((r) => [r.user_id, r.place]); };
  const game = async () => (await db.query('select players, ended_at from games where id = $1', [room.gameId]))[0];
  assert.deepEqual(await saved(), []);
  Object.assign(pb, { score: 9000 }); Object.assign(pb.stats, { asked: 4, right: 4 });
  room.quit(pb.id);
  assert.deepEqual([room.playing, await saved()], [true, [[b.me.id, 99]]], 'no hace falta esperar al final');
  assert.equal((await game()).players, 4);
  const st = (await b.ask('cuenta:datos', { id: b.me.id })).stats as Stats;
  assert.deepEqual([st.games, st.wins, st.podiums, st.right], [1, 0, 0, 4]);
  assert.deepEqual(st.trophies.filter((t) => t.won).map((t) => t.id), [], 'ni la terminó ni la hizo perfecta');
  room.act(pa, { type: 'kick', id: pc.id });
  assert.equal((await saved()).length, 1);
  await db.query(`update games set ended_at = now() - interval '1 hour' where id = $1`, [room.gameId]);
  room.quit(pd.id);
  assert.deepEqual([room.phase, room.forfeit], ['podium', true]);
  assert.deepEqual(await saved(), [[a.me.id, 1], ...[b.me.id, d.me.id].sort().map((id) => [id, 99])]);
  const g = await game();
  assert.ok(g.players === 4 && Date.now() - +new Date(g.ended_at) < 60_000, 'la hora es la del final');
  accounts.record(room);
  assert.equal((await saved()).length, 3);
  assert.deepEqual((await a.ask('amigos')).friends[0].duel, [1, 0]);
  assert.equal(((await a.ask('cuenta:datos', { id: a.me.id })).stats as Stats).wins, 1);
  room.destroy();
});

test('antes de darle la partida por perdida se le avisa: una vez si se paró por su culpa y otra si sigue sin volver', async () => {
  const [a, b, c] = [await login('Selma'), await login('Tito'), await login('Uma')];
  await b.ask('avisos', { endpoint: 'https://fcm.googleapis.com/tito', keys: { p256dh: 'x', auth: 'y' } });
  const got = () => pushed.filter((x) => x.endpoint.endsWith('/tito')).map((x) => JSON.parse(x.body).title as string);
  const seat = (code: string, who: (typeof a)[]) => {
    const room = new Room(code, (r) => accounts.turn(r)) as any;
    room.arm = function (ms: number) { this.stop(); this.endsAt = Date.now() + ms; this.timer = setTimeout(() => {}, 1e8); this.timer.unref(); };
    room.alarm = () => {};
    const seats = who.map((u) => { const p = room.join(u.me.name, null); room.link(p, u.me); return p; });
    room.act(seats[0], { type: 'start', minutes: 15, pack: 'mundo' });
    return { room, seats };
  };
  await soon(); pushed.length = 0;
  // Entre dos: la partida se para y se le llama enseguida.
  const two = seat('AVI2', [a, b]);
  two.room.setConnected(two.seats[1], false); await soon();
  assert.deepEqual(got(), [], 'si tiene el juego delante no hace falta');
  b.s.emit('visible', false); await soon();
  two.room.changed(); two.room.changed(); await soon();
  assert.deepEqual(got(), ['Te están esperando']);
  assert.equal(JSON.parse(pushed.at(-1)!.body).url, '/?sala=AVI2&ya');
  two.room.setConnected(two.seats[1], true); two.room.setConnected(two.seats[1], false); await soon();
  assert.equal(got().length, 2, 'se fue otra vez');
  two.room.destroy(); pushed.length = 0;
  // Entre tres siguen sin esperar: al minuto se le recuerda, y no se insiste.
  const three = seat('AVI3', [a, b, c]);
  await soon(); pushed.length = 0;
  three.room.setConnected(three.seats[1], false); await soon();
  assert.deepEqual(got(), []);
  three.seats[1].awayAt -= 61_000; three.room.changed(); three.room.changed(); await soon();
  assert.deepEqual(got(), ['La partida sigue sin ti']);
  three.room.destroy();
  b.s.emit('visible', true);
  await db.query('delete from pushes');
});
