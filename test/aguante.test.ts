process.env.TIME_SCALE = '0.002';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { createServer } from 'node:http';
import type { AddressInfo } from 'node:net';
import { after, before, test } from 'node:test';
import express from 'express';
import { Server, type Socket as Peer } from 'socket.io';
import { io as connect, type Socket } from 'socket.io-client';
import type { ChatEvent, ChatMessage, Session } from '../shared/types.ts';
const { Accounts } = await import('../server/cuentas.ts');
const { openDb } = await import('../server/db.ts');
const { Room } = await import('../server/game.ts');
const { cut, line, whole } = await import('../server/texto.ts');

/* Lo que no debe romper nada: la base caída, medio emoji, archivos rotos, un reinicio en mal momento y quien ya no es tu amistad. */

const real = (await openDb('memoria'))!;
let down = false;
const db: typeof real = { query: async (text, params) => { if (down) throw new Error('la base no contesta'); return real.query(text, params) as any; } };
const app = express();
const http = createServer(app);
const io = new Server(http);
const rooms = new Map<string, InstanceType<typeof Room>>();
const mails = new Map<string, string>();
const accounts = new Accounts(db, io, { photo: () => null, calm: 20, room: (c) => rooms.get(c), rooms: () => rooms.values(), mail: { send: async (to, code) => { mails.set(to, code); } } });
const peers: Peer[] = [], open: Socket[] = [];
let url = '';
before(async () => {
  await accounts.start();
  accounts.routes(app);
  io.on('connection', (s) => { peers.push(s); accounts.attach(s); });
  await new Promise<void>((ok) => http.listen(0, ok));
  url = `http://localhost:${(http.address() as AddressInfo).port}`;
});
after(() => { open.forEach((s) => s.close()); io.close(); setTimeout(() => process.exit(), 200).unref(); });

const post = (path: string, body: object, cookie = '') => fetch(url + path, { method: 'POST', headers: { 'Content-Type': 'application/json', cookie }, body: JSON.stringify(body) });
async function phone(cookie: string) {
  const s = connect(url, { extraHeaders: { cookie }, transports: ['websocket'], forceNew: true });
  open.push(s);
  const chat: ChatEvent[] = [];
  s.on('chat', (e) => chat.push(e));
  await new Promise<void>((ok) => s.on('connect', ok));
  return { s, cookie, chat, ask: (event: string, data: object = {}): Promise<any> => s.timeout(4000).emitWithAck(event, data), peer: peers.find((p) => p.id === s.id)! };
}
async function login(name: string, email = `${name.toLowerCase()}@prueba.test`) {
  await post('/api/codigo', { email });
  const r = await post('/api/entrar', { email, code: mails.get(email), name });
  const x = await phone(r.headers.getSetCookie().find((c) => c.startsWith('sesion='))!.split(';')[0]);
  return { ...x, me: ((await x.ask('cuenta')) as Session).me! };
}
const soon = (ms = 60) => new Promise((ok) => setTimeout(ok, ms));

test('los textos se cortan sin partir emojis ni banderas, y sin lo que la base rechaza', () => {
  assert.equal(line('  Maria   Elena 😀😀 ', 13), 'Maria Elena', 'medio emoji no cabe: se queda fuera entero');
  assert.equal(line('Maria Elena 🇨🇺', 14), 'Maria Elena');
  assert.equal(line('Alejandro 🇨🇺', 14), 'Alejandro 🇨🇺');
  assert.equal(line('👨‍👩‍👧‍👦👨‍👩‍👧‍👦', 14), '👨‍👩‍👧‍👦');
  assert.equal(line('a\u0000b\ud83d', 14), 'ab');
  assert.equal(line({ toString: 1 }, 14), '');
  assert.equal(cut('hola', 10), 'hola');
  assert.equal(whole('ñandú 😀'), 'ñandú 😀');
});

test('la base se cae justo al conectar: no se le trata como a quien no tiene cuenta, y al volver todo sigue sin reconectar', async () => {
  const { cookie, me } = await login('Rita');
  down = true;
  const tab = await phone(cookie);
  const out = (await tab.ask('cuenta')) as Session;
  assert.deepEqual([out.me, out.wait], [null, true]);
  assert.equal((await tab.ask('amigos')).error, 'No se pudo. Prueba otra vez.', 'no dice que entre con su cuenta');
  down = false;
  const back = (await tab.ask('cuenta')) as Session;
  assert.deepEqual([back.me?.id, back.wait], [me.id, undefined]);
  assert.equal((await tab.ask('amigos')).ok, true);
  assert.equal(((await (await phone('')).ask('cuenta')) as Session).wait, undefined, 'quien no tiene cuenta sabe enseguida que no la tiene');
});

test('una partida que acaba con la base caída se guarda al volver, y al apagarse el servidor no se pierde', async () => {
  const [a, b] = [await login('Uno'), await login('Dos')];
  const room = new Room('CAID', () => {}) as any;
  const [p, q] = [room.join('Uno', null), room.join('Dos', null)];
  room.link(p, a.me);
  room.link(q, b.me);
  room.act(p, { type: 'start', minutes: 15, pack: 'mundo' });
  clearTimeout(room.timer);
  Object.assign(room, { phase: 'podium' });
  Object.assign(p, { score: 900 });
  Object.assign(q, { score: 100 });
  down = true;
  accounts.record(room);
  await soon();
  assert.equal((await real.query('select 1 from results')).length, 0);
  down = false;
  await accounts.settle();
  const rows = await real.query('select user_id, place, victims from results order by place');
  assert.deepEqual(rows.map((r) => [r.user_id, r.place]), [[a.me.id, 1], [b.me.id, 2]]);
  room.destroy();
});

test('bloquearse las dos personas: quitar el de una no quita el de la otra', async () => {
  const [a, b] = [await login('Tere'), await login('Raul')];
  const blocked = async (x: typeof a) => (await x.ask('amigos:bloqueados')).blocked.length;
  await a.ask('amigos:cambiar', { op: 'bloquear', id: b.me.id });
  await b.ask('amigos:cambiar', { op: 'bloquear', id: a.me.id });
  assert.deepEqual([await blocked(a), await blocked(b)], [1, 1]);
  await a.ask('amigos:cambiar', { op: 'desbloquear', id: b.me.id });
  assert.deepEqual([await blocked(a), await blocked(b)], [0, 1]);
  assert.equal((await a.ask('amigos:alias', { alias: b.me.alias })).ok, false, 'para quien sigue bloqueado, no existe');
  await b.ask('amigos:cambiar', { op: 'desbloquear', id: a.me.id });
  assert.equal((await a.ask('amigos:alias', { alias: b.me.alias })).ok, true);
});

test('en un chat de dos, quien ya no es tu amistad no reacciona, ni vota, ni se le ve leer o escribir', async () => {
  const [a, b] = [await login('Olga'), await login('Hugo')];
  await a.ask('amigos:cambiar', { op: 'pedir', id: b.me.id });
  await b.ask('amigos:cambiar', { op: 'aceptar', id: a.me.id });
  const { chat } = await a.ask('chat:con', { id: b.me.id });
  const send = async (d: object) => (await a.ask('chat:enviar', { chat, ...d })).message as ChatMessage;
  const said = await send({ kind: 'texto', body: 'hola' }), poll = await send({ kind: 'encuesta', body: '¿vienes?', options: ['sí', 'no'] });
  assert.equal((await b.ask('chat:reaccion', { id: said.id, emoji: '❤️' })).ok, true);
  await a.ask('amigos:cambiar', { op: 'quitar', id: b.me.id });
  await soon();
  a.chat.length = 0;
  assert.equal((await b.ask('chat:reaccion', { id: said.id, emoji: '😂' })).ok, false);
  assert.equal((await b.ask('chat:votar', { id: poll.id, option: 0 })).ok, false);
  await b.ask('chat:escribe', { chat });
  assert.equal((await b.ask('chat:leido', { chat, id: poll.id })).ok, true, 'lo suyo sí queda como leído');
  await soon();
  assert.deepEqual(a.chat, []);
  assert.equal((await b.ask('cuenta')).unread, 0);
});

test('un carácter nulo o un objeto donde va un texto no rompen nada', async () => {
  const a = await login('Vera');
  for (const [event, data] of [['chat:tabla', { chat: 'g:\u0000x' }], ['charla:entrar', { chat: '\u0000', tab: 'a' }], ['amigos:buscar', { q: 'a\u0000na' }], ['amigos:cambiar', { op: 'pedir', id: { a: 1 } }], ['chat:abrir', { chat: ['x'] }]] as const) {
    assert.notEqual((await a.ask(event, data)).error, 'No se pudo. Prueba otra vez.', event);
  }
  assert.equal((await fetch(`${url}/cara/%00`)).status, 404);
});

test('al salir de la cuenta, las demás pestañas de ese navegador también quedan fuera, y otros aparatos no', async () => {
  const one = await login('Lina'), two = await phone(one.cookie), other = await login('Lina');
  const cut = new Promise<string>((ok) => two.s.on('disconnect', ok));
  await post('/api/salir', {}, one.cookie);
  assert.equal(await cut, 'io server disconnect');
  assert.equal((await other.ask('cuenta')).me.id, one.me.id);
});

test('el servidor de verdad: un envío roto no llena el registro, y al apagarlo se cierra enseguida', async () => {
  const PORT = 3981, home = `http://localhost:${PORT}`;
  const server = spawn(process.execPath, ['--import', 'tsx', 'server/index.ts'], { env: { ...process.env, PORT: String(PORT), DATABASE_URL: 'memoria' } });
  let log = '';
  for (const s of [server.stdout, server.stderr]) s.on('data', (d) => { log += d; });
  const end = new Promise<number | null>((ok) => server.on('exit', ok));
  try {
    for (let i = 0; i < 200 && !(await fetch(`${home}/salud`).then((r) => r.ok, () => false)); i++) await soon(100);
    const send = (body: string) => fetch(`${home}/api/codigo`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body }).then((r) => r.status);
    assert.deepEqual([await send('{mal'), await send(JSON.stringify({ email: 'x'.repeat(9000) }))], [400, 413]);
    assert.doesNotMatch(log, /SyntaxError|PayloadTooLarge|node_modules/);
    const s = connect(home, { transports: ['websocket'], reconnection: false });
    await new Promise<void>((ok) => s.on('connect', ok));
    const lost = new Promise<string>((ok) => s.on('disconnect', ok));
    const t0 = Date.now();
    server.kill('SIGTERM');
    assert.equal(await lost, 'transport close', 'el teléfono busca enseguida el servidor nuevo');
    assert.equal(await end, 0);
    assert.ok(Date.now() - t0 < 3000);
  } finally { server.kill('SIGKILL'); }
});
