process.env.TIME_SCALE = '0.002';
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import type { AddressInfo } from 'node:net';
import { after, before, test } from 'node:test';
import express from 'express';
import { Server, type Socket as Peer } from 'socket.io';
import { io as connect, type Socket } from 'socket.io-client';
import type { ChatEvent, ChatMessage, ChatRow, Notice, Session } from '../shared/types.ts';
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
  room: (c) => rooms.get(c), rooms: () => rooms.values(), mail: { send: async (to, code) => { mails.set(to, code); } },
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
  // Aquí entran más personas desde una misma dirección de las que se permiten en una hora.
  (accounts as any).limit.hits.delete([...(accounts as any).limit.hits.keys()].find((k: string) => k.startsWith('ip:')));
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
  const events: ChatEvent[] = [];
  s.on('chat', (e) => events.push(e));
  const me = ((await ask('cuenta')) as Session).me!;
  return { s, ask, notices, events, me, cookie, peer: peers.find((p) => p.id === s.id)! };
}
const soon = () => new Promise((ok) => setTimeout(ok, 60));


type User = Awaited<ReturnType<typeof login>>;
async function befriend(a: User, b: User) {
  await a.ask('amigos:cambiar', { op: 'pedir', id: b.me.id });
  assert.equal((await b.ask('amigos:cambiar', { op: 'aceptar', id: a.me.id })).ok, true);
}
const say = async (u: User, chat: string, body: string, more: object = {}): Promise<ChatMessage> => {
  const r = await u.ask('chat:enviar', { chat, kind: 'texto', body, ...more });
  assert.equal(r.ok, true, r.error);
  return r.message;
};
const PHOTO = 'data:image/jpeg;base64,' + Buffer.from('una foto').toString('base64');

test('chat privado: solo entre amistades, en vivo, sin repetidos y con lo no leído', async () => {
  const [ana, leo, eva] = [await login('Ana'), await login('Leo'), await login('Eva')];
  assert.equal((await ana.ask('chat:con', { id: leo.me.id })).ok, false, 'todavía no son amistades');
  await befriend(ana, leo);
  const { chat } = await ana.ask('chat:con', { id: leo.me.id });
  assert.equal((await leo.ask('chat:con', { id: ana.me.id })).chat, chat, 'es la misma conversación');
  assert.deepEqual((await leo.ask('chats')).chats, [], 'no sale hasta que alguien escriba');

  const first = await say(ana, chat, '  Hola\n\n\n\n<b>Leo</b>  ', { key: 'k1' });
  assert.equal(first.body, 'Hola\n\n<b>Leo</b>');
  assert.equal((await say(ana, chat, 'Hola', { key: 'k1' })).id, first.id, 'el reintento no se duplica');
  await soon();
  assert.equal(leo.events.filter((e) => e.kind === 'mensaje').length, 1);
  let [row]: ChatRow[] = (await leo.ask('chats')).chats;
  assert.deepEqual([row.name, row.unread, row.last!.id, row.can], ['Ana', 1, first.id, true]);
  assert.equal(((await leo.ask('cuenta')) as Session).unread, 1);

  await leo.ask('chat:leido', { chat, id: 2 ** 30 });
  await soon();
  assert.deepEqual(ana.events.at(-1), { kind: 'leido', chat, user: leo.me.id, id: first.id }, 'no se lee lo que aún no existe');
  assert.equal(((await leo.ask('cuenta')) as Session).unread, 0);

  const answer = await say(leo, chat, '¿Jugamos?', { reply: first.id });
  assert.deepEqual([answer.reply!.name, answer.reply!.id], ['Ana', first.id]);
  await ana.ask('chat:escribe', { chat });
  await soon();
  assert.deepEqual(leo.events.at(-1), { kind: 'escribe', chat, user: ana.me.id });

  // Quien no está en la conversación no ve ni toca nada.
  assert.equal((await eva.ask('chat:abrir', { chat })).ok, false);
  assert.equal((await eva.ask('chat:enviar', { chat, kind: 'texto', body: 'hola' })).ok, false);
  assert.equal((await eva.ask('chat:reaccion', { id: first.id, emoji: '😂' })).ok, false);
  assert.equal((await eva.ask('chat:borrar', { id: first.id })).ok, false);

  // Al bloquear, ya no se puede escribir, pero lo hablado sigue ahí.
  await leo.ask('amigos:cambiar', { op: 'bloquear', id: ana.me.id });
  assert.equal((await ana.ask('chat:enviar', { chat, kind: 'texto', body: 'oye' })).ok, false);
  [row] = (await ana.ask('chats')).chats;
  assert.equal(row.can, false);
  assert.equal((await ana.ask('chat:abrir', { chat })).messages.length, 2);
});

test('bloquear vale también en los grupos: ni mensajes, ni avisos, ni citas, ni «escribiendo»', async () => {
  const [duo, pep, lol] = [await login('Duo'), await login('Pep'), await login('Lol')];
  await befriend(duo, pep); await befriend(duo, lol);
  const { chat } = await duo.ask('chat:grupo', { name: 'Fiesta', people: [pep.me.id, lol.me.id] });
  const before = await say(pep, chat, 'antes del bloqueo');
  assert.equal((await lol.ask('avisos', { endpoint: 'https://fcm.googleapis.com/lol', keys: { p256dh: 'x', auth: 'y' } })).ok, true);
  await lol.ask('amigos:cambiar', { op: 'bloquear', id: pep.me.id });
  await soon();
  lol.events.length = pep.events.length = pushed.length = 0;
  lol.s.emit('visible', false);
  await pep.ask('chat:escribe', { chat });
  const hidden = await say(pep, chat, 'no me leas');
  await soon();
  assert.deepEqual([lol.events, pushed.length], [[], 0], 'ni en vivo ni al teléfono');
  const row = async (u: User) => ((await u.ask('chats')).chats as ChatRow[]).find((c) => c.id === chat)!;
  assert.deepEqual([(await row(lol)).unread, (await row(lol)).last!.kind], [0, 'nota'], 'no cuenta ni sale en la lista');
  assert.equal(((await lol.ask('cuenta')) as Session).unread, 0);
  // Lo de las demás personas llega, sin lo que venga de quien bloqueó.
  await say(duo, chat, 'miren esto', { reply: hidden.id });
  await pep.ask('chat:reaccion', { id: hidden.id + 1, emoji: '🔥' });
  await soon();
  const got = lol.events.filter((e) => e.kind === 'mensaje' || e.kind === 'cambio').map((e) => (e as { message: ChatMessage }).message);
  assert.deepEqual(got.map((m) => [m.body, m.reply, m.reactions]), [['miren esto', null, []], ['miren esto', null, []]]);
  assert.equal(pushed.length, 1);
  const read = async (u: User) => ((await u.ask('chat:abrir', { chat })).messages as ChatMessage[]).filter((m) => m.kind !== 'nota').map((m) => m.body);
  assert.deepEqual(await read(lol), ['miren esto']);
  assert.deepEqual(await read(pep), ['antes del bloqueo', 'no me leas', 'miren esto'], 'quien está bloqueado no nota nada');
  assert.equal((await row(pep)).members.some((m) => m.blocked), false);
  assert.equal((await row(lol)).members.find((m) => m.id === pep.me.id)!.blocked, true);
  await lol.ask('amigos:cambiar', { op: 'desbloquear', id: pep.me.id });
  assert.equal((await read(lol)).length, 3, 'al desbloquear vuelve todo');
  assert.ok(before.id);
  await db.query('delete from pushes');
});

test('foto por HTTP: con cuenta, una sola vez aunque se repita, y le llega a las demás personas', async () => {
  const [ada, bel, cam] = [await login('Ada'), await login('Bel'), await login('Cam')];
  await befriend(ada, bel);
  const { chat } = await ada.ask('chat:con', { id: bel.me.id });
  const put = async (cookie: string, key: string, type = 'image/jpeg') => {
    const r = await fetch(`${url}/api/chat-archivo?${new URLSearchParams({ chat, key, w: '640', h: '480' })}`, { method: 'POST', headers: { 'Content-Type': type, cookie }, body: Buffer.from('una foto') });
    return { status: r.status, ...(await r.json() as any) };
  };
  assert.equal((await put('', 'f1')).status, 401);
  assert.equal((await put(cam.cookie, 'f1')).ok, false, 'no está en la conversación');
  assert.equal((await put(ada.cookie, 'f1', 'text/html')).ok, false);
  const one = await put(ada.cookie, 'f1'), two = await put(ada.cookie, 'f1');
  assert.deepEqual([one.ok, one.message.kind, one.message.w, two.message.id], [true, 'foto', 640, one.message.id]);
  await soon();
  assert.equal(bel.events.filter((e) => e.kind === 'mensaje').length, 1);
  assert.equal(await (await fetch(`${url}/chat-foto/${one.message.id}`, { headers: { cookie: bel.cookie } })).text(), 'una foto');
  // La voz va por el mismo sitio, y se mira que lo sea.
  const voz = (body: Buffer<ArrayBuffer>, key: string) => fetch(`${url}/api/chat-archivo?${new URLSearchParams({ chat, key, ms: '2400', wave: '1.5.31.9' })}`, { method: 'POST', headers: { 'Content-Type': 'audio/webm', cookie: ada.cookie }, body }).then((r) => r.json() as any);
  const clip = await voz(Buffer.concat([Buffer.from([0x1a, 0x45, 0xdf, 0xa3]), Buffer.alloc(500, 7)]), 'v1');
  assert.deepEqual([clip.ok, clip.message.kind, clip.message.voice], [true, 'voz', { ms: 2400, wave: [1, 5, 31, 9] }]);
  assert.equal((await voz(Buffer.alloc(500, 60), 'v2')).ok, false, 'no es audio');
});

test('mandar un mensaje hace pocas consultas', async () => {
  const [gil, hugo] = [await login('Gil'), await login('Hugo')];
  await befriend(gil, hugo);
  const { chat } = await gil.ask('chat:con', { id: hugo.me.id });
  await soon();
  const real = db.query; let n = 0;
  db.query = ((t: string, p?: unknown[]) => { n++; return real(t, p); }) as typeof db.query;
  try { await say(gil, chat, 'hola'); } finally { db.query = real; }
  assert.ok(n <= 5, `fueron ${n}`);
  assert.equal(((await gil.ask('chat:abrir', { chat })).chat as ChatRow).members.find((m) => m.id === gil.me.id)!.read > 0, true, 'lo propio queda leído');
});

test('fotos, stickers, reacciones y borrar', async () => {
  const [mia, teo, ivo] = [await login('Mia'), await login('Teo'), await login('Ivo')];
  await befriend(mia, teo);
  const { chat } = await mia.ask('chat:con', { id: teo.me.id });
  const { message: m } = await mia.ask('chat:enviar', { chat, kind: 'foto', photo: PHOTO, w: 800, h: 600 });
  assert.deepEqual([m.kind, m.w, m.h], ['foto', 800, 600]);
  const see = (u?: User) => fetch(`${url}/chat-foto/${m.id}`, { headers: u ? { cookie: u.cookie } : {} });
  assert.equal(await (await see(teo)).text(), 'una foto');
  assert.deepEqual([(await see(ivo)).status, (await see()).status], [404, 404], 'solo la ven quienes están en la conversación');
  assert.equal((await mia.ask('chat:enviar', { chat, kind: 'foto', photo: 'data:text/html;base64,AAAA' })).ok, false);

  assert.equal((await teo.ask('chat:enviar', { chat, kind: 'sticker', body: 'gane' })).ok, true);
  assert.equal((await teo.ask('chat:enviar', { chat, kind: 'sticker', body: 'constructor' })).ok, false);
  await teo.ask('chat:reaccion', { id: m.id, emoji: '😂' });
  await teo.ask('chat:reaccion', { id: m.id, emoji: '🔥' });
  assert.equal((await teo.ask('chat:reaccion', { id: m.id, emoji: 'x' })).ok, false);
  await soon();
  assert.deepEqual((mia.events.at(-1) as any).message.reactions, [{ emoji: '🔥', by: [teo.me.id] }], 'una por persona');
  assert.equal((await teo.ask('chat:borrar', { id: m.id })).ok, false, 'solo se borra lo propio');
  const gone = (await mia.ask('chat:borrar', { id: m.id })).message;
  assert.deepEqual([gone.deleted, gone.reactions], [true, []]);
  assert.equal((await see(teo)).status, 404, 'la foto se borra de verdad');
});

test('grupos: agregar, historial desde que se entra, sacar, salir y heredar', async () => {
  const [gil, noa, sam, luz] = [await login('Gil'), await login('Noa'), await login('Sam'), await login('Luz')];
  await befriend(gil, noa); await befriend(noa, sam);
  assert.equal((await gil.ask('chat:grupo', { name: 'Familia', people: [luz.me.id] })).ok, false, 'solo se agregan amistades');
  const { chat } = await gil.ask('chat:grupo', { name: ' La  familia ', people: [noa.me.id, luz.me.id] });
  await say(gil, chat, 'secreto');
  assert.equal((await noa.ask('chat:editar', { chat, add: [sam.me.id] })).ok, true);
  await say(gil, chat, 'bienvenido');
  const open = await sam.ask('chat:abrir', { chat });
  assert.deepEqual(open.messages.map((m: ChatMessage) => m.body), ['Noa agregó a Sam', 'bienvenido'], 'no ve lo de antes');
  assert.deepEqual([open.chat.name, open.chat.members.length, open.chat.unread], ['La familia', 3, 1]);

  assert.equal((await noa.ask('chat:editar', { chat, remove: sam.me.id })).ok, false, 'solo quien administra saca');
  assert.equal((await gil.ask('chat:editar', { chat, remove: sam.me.id })).ok, true);
  assert.equal((await sam.ask('chat:abrir', { chat })).ok, false);
  await soon();
  assert.ok(sam.events.some((e) => e.kind === 'lista'));
  assert.equal((await gil.ask('chat:salir', { chat })).ok, true);
  assert.equal((await noa.ask('chat:abrir', { chat })).chat.owner, noa.me.id);
  await noa.ask('chat:salir', { chat });
  assert.equal((await db.query('select 1 from messages where chat_id = $1', [chat])).length, 0, 'un grupo vacío no deja nada');
});

test('avisos del teléfono: solo si no está mirando, sin los silenciados, y la invitación lleva a la sala', async () => {
  const [ona, rex] = [await login('Ona'), await login('Rex')];
  await befriend(ona, rex);
  const { chat } = await ona.ask('chat:con', { id: rex.me.id });
  await rex.ask('avisos', { endpoint: 'https://fcm.googleapis.com/fcm/send/rex', keys: { p256dh: 'a', auth: 'b' } });
  pushed.length = 0;
  await say(ona, chat, 'uno'); await soon();
  assert.equal(pushed.length, 0, 'está mirando');
  rex.s.emit('visible', false); await soon();
  await say(ona, chat, 'dos'); await soon();
  assert.deepEqual(JSON.parse(pushed[0].body), { title: 'Ona', body: 'dos', tag: `chat-${chat}`, url: `/?chat=${encodeURIComponent(chat)}`, go: 'Responder', n: 1 });
  await rex.ask('chat:silenciar', { chat, on: true });
  await say(ona, chat, 'tres'); await soon();
  assert.equal(pushed.length, 1);
  assert.equal(((await rex.ask('cuenta')) as Session).unread, 0, 'silenciado no cuenta');

  assert.equal((await ona.ask('chat:enviar', { chat, kind: 'invitacion' })).ok, false, 'sin sala no hay invitación');
  const room = new Room('CHAT', () => {});
  rooms.set('CHAT', room);
  const p = room.join('Ona', null);
  ona.peer.data = { code: 'CHAT', playerId: p.id };
  const inv = (await ona.ask('chat:enviar', { chat, kind: 'invitacion' })).message as ChatMessage;
  assert.deepEqual([inv.body, inv.open], ['CHAT', true]);
  await soon();
  assert.equal(JSON.parse(pushed[1].body).url, '/?sala=CHAT&ya', 'la invitación sí llega');
  rooms.delete('CHAT'); room.destroy();
  assert.equal((await rex.ask('chat:abrir', { chat })).messages.at(-1).open, false);
});

test('historial por partes, y al borrar la cuenta se va todo lo suyo', async () => {
  const [kim, max] = [await login('Kim'), await login('Max')];
  await befriend(kim, max);
  const { chat } = await kim.ask('chat:con', { id: max.me.id });
  await db.query(`insert into messages (chat_id, user_id, kind, body) select $1, $2, 'texto', 'n' || g from generate_series(1, 90) g`, [chat, kim.me.id]);
  let page = await max.ask('chat:abrir', { chat });
  const all: string[] = [];
  for (let i = 0; i < 5; i++) {
    all.unshift(...page.messages.map((m: ChatMessage) => m.body));
    if (!page.more) break;
    page = await max.ask('chat:abrir', { chat, before: page.messages[0].id });
  }
  assert.deepEqual(all, Array.from({ length: 90 }, (_, i) => `n${i + 1}`));

  const g = (await kim.ask('chat:grupo', { name: 'Dos', people: [max.me.id] })).chat;
  await say(kim, g, 'adiós'); await say(max, g, 'chao');
  assert.equal((await kim.ask('cuenta:borrar')).ok, true);
  const left: ChatRow[] = (await max.ask('chats')).chats;
  assert.deepEqual(left.map((c) => [c.id, c.owner, c.members.length]), [[g, max.me.id, 1]]);
  assert.deepEqual((await max.ask('chat:abrir', { chat: g })).messages.map((m: ChatMessage) => m.body), ['chao']);
  assert.equal((await db.query('select 1 from messages where user_id = $1', [kim.me.id])).length, 0);
});
