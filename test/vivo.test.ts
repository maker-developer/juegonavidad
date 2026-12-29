import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { after, before, test } from 'node:test';
import { io, type Socket } from 'socket.io-client';
import { GAMES, type Game, type LiveCard, type RoomView, type Wisher } from '../shared/types.ts';
import { BUNCH, BYTES, type Aire } from '../shared/voz.ts';

// El servidor de verdad, con cuentas de verdad y la base en memoria. El reloj va diez veces más rápido.
const PORT = 3980, URL = `http://localhost:${PORT}`;
let log = '';
const server = spawn(process.execPath, ['--import', 'tsx', 'server/index.ts'], { env: { ...process.env, PORT: String(PORT), TIME_SCALE: '0.1', DATABASE_URL: 'memoria' } });
server.stdout.on('data', (d) => { log += d; });
server.stderr.on('data', (d) => { log += d; });
const open: Socket[] = [];
const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));
async function until(what: () => boolean, why: string, ms = 8000) {
  for (const t = Date.now(); !what(); await wait(15)) assert.ok(Date.now() - t < ms, `${why}\n${log.slice(-800)}`);
}
/** Un teléfono. Con `cookie`, con su cuenta abierta. */
async function phone(cookie = '') {
  const s = io(URL, { forceNew: true, reconnection: false, transports: ['websocket'], extraHeaders: { cookie, 'x-forwarded-for': `10.0.0.${open.length}` } });
  open.push(s);
  const heard: string[] = [];
  const p = { s, heard, room: null as RoomView | null, n: -1, wishes: [] as Wisher[], cheers: [] as Record<string, number>[], pass: '', over: false, token: '', ask: (event: string, data: object = {}): Promise<any> => s.timeout(5000).emitWithAck(event, data) };
  s.onAny((event: string) => heard.push(event));
  s.on('estado', (r) => { p.room = r; });
  s.on('vivo', (d) => { p.n = d.n; if (d.wishes) p.wishes = d.wishes; });
  s.on('publico', (d) => p.cheers.push(d));
  s.on('vivo:pasa', (d) => { p.pass = d.code; });
  s.on('vivo:fin', () => { p.over = true; p.room = null; });
  await new Promise<void>((ok, no) => { s.on('connect', ok); s.on('connect_error', no); });
  return p;
}
type Phone = Awaited<ReturnType<typeof phone>>;
let mails = 0;
async function user(name: string) {
  const email = `${name.toLowerCase()}${++mails}@prueba.test`, headers = { 'Content-Type': 'application/json', 'x-forwarded-for': `10.1.0.${mails}` };
  await fetch(`${URL}/api/codigo`, { method: 'POST', headers, body: JSON.stringify({ email }) });
  await until(() => log.includes(`código para ${email}: `), 'no llegó el correo');
  const code = new RegExp(`código para ${email}: (\\d{6})`).exec(log)![1];
  const r = await fetch(`${URL}/api/entrar`, { method: 'POST', headers, body: JSON.stringify({ email, code, name }) });
  assert.equal(r.status, 200);
  const p = await phone(r.headers.getSetCookie().find((c) => c.startsWith('sesion='))!.split(';')[0]);
  return { ...p, p, id: (await p.ask('cuenta')).me.id as string, name };
}
type User = Awaited<ReturnType<typeof user>>;
const befriend = async (a: User, b: User) => { await a.ask('amigos:cambiar', { op: 'pedir', id: b.id }); assert.ok((await b.ask('amigos:cambiar', { op: 'aceptar', id: a.id })).ok); };
/** Una sala con esa gente. La primera persona manda. */
async function party(people: User[], game = 'domino') {
  const [first, ...rest] = people, r = await first.ask('crear', { name: first.name, game });
  assert.ok(r.ok, r.error);
  for (const u of rest) { const x = await u.ask('unirse', { code: r.code, name: u.name }); assert.ok(x.ok, x.error); }
  await until(() => people.every((u) => u.p.room?.players.length === people.length), 'no entraron');
  return r.code as string;
}
const door = async (u: User, d: string) => { u.s.emit('accion', { type: 'door', door: d }); await until(() => u.p.room?.door === d, `la puerta no pasó a ${d}`); return u.p.room!.air!; };
const list = async (p: { ask: Phone['ask'] }): Promise<LiveCard[]> => { await wait(510); const r = await p.ask('vivos'); assert.ok(r.ok, r.error); return r.list; };

let ana: User, leo: User, eva: User, sol: User, guest: Phone;
before(async () => {
  for (let i = 0; i < 200 && !(await fetch(`${URL}/salud`).then((r) => r.ok, () => false)); i++) await wait(100);
  ana = await user('Ana'); leo = await user('Leo'); eva = await user('Eva'); sol = await user('Sol');
  guest = await phone();
  await befriend(ana, eva);
});
after(() => { open.forEach((s) => s.close()); server.kill(); });

test('una sala nace privada: no sale en la lista ni se puede mirar', async () => {
  await party([ana, leo]);
  assert.deepEqual([ana.p.room!.door, ana.p.room!.air], ['privada', null]);
  assert.deepEqual(await list(guest), []);
  // Solo decide quien manda.
  leo.s.emit('accion', { type: 'door', door: 'publica' });
  await wait(150);
  assert.equal(ana.p.room!.door, 'privada');
});

test('en vivo: cualquiera mira, sin cuenta, lo mismo que una TV y nada más', async () => {
  const air = await door(ana, 'publica');
  assert.match(air, /^[a-z0-9]{8}$/);
  const [card] = await list(guest);
  assert.deepEqual([card.id, card.game, card.host, card.count, card.playing, card.watching, card.friend, card.people.map((p) => p.name)], [air, 'domino', 'Ana', 2, false, 0, false, ['Ana', 'Leo']]);
  assert.ok(!JSON.stringify(card).includes(ana.p.room!.code), 'el código no sale en la lista');
  assert.equal((await list(eva))[0].friend, true);
  assert.ok((await guest.ask('mirar', { id: air })).ok);
  await until(() => guest.room?.phase === 'lobby' && ana.p.n === 1 && leo.p.n === 1, 'no cuenta al público');
  ana.s.emit('accion', { type: 'start', game: 'domino' });
  await until(() => guest.room?.phase === 'tile' && ana.p.room?.phase === 'tile', 'el público no ve la partida');
  const seen = guest.room!, text = JSON.stringify(seen);
  assert.deepEqual([seen.me, seen.mira, seen.tv, seen.code, ana.p.room!.tv], [null, true, false, air, false], 'mirar no es poner una TV');
  assert.ok(ana.p.room!.domino!.mine?.length, 'quien juega ve sus fichas');
  assert.equal(seen.domino!.mine, null, 'quien mira, no');
  assert.ok(!text.includes(ana.p.room!.code) && !/"alias":"/.test(text), 'ni el código ni el alias de nadie');
  assert.deepEqual(guest.heard.filter((e) => ['respaldo', 'usadas', 'sala:chat', 'sala:chats', 'voz:gente', 'voz:habla'].includes(e)), []);
  // A media partida no se abre más, pero se puede cerrar.
  assert.equal((await list(guest))[0].playing, true);
});

test('quien mira no toca nada, y sus reacciones llegan juntas', async () => {
  const before = JSON.stringify([ana.p.room!.phase, ana.p.room!.domino!.turn, ana.p.room!.players.length]);
  for (const a of [{ type: 'finish' }, { type: 'pause' }, { type: 'kick', id: ana.p.room!.players[1].id }, { type: 'door', door: 'privada' }]) guest.s.emit('accion', a);
  assert.equal((await guest.ask('sala:chat', { body: 'hola' })).ok, false);
  assert.equal((await guest.ask('voz:hola', { tab: 'x', mic: true })).ok, false);
  await wait(100);
  assert.equal(JSON.stringify([ana.p.room!.phase, ana.p.room!.domino!.turn, ana.p.room!.players.length]), before);
  const other = await phone();
  assert.ok((await other.ask('mirar', { id: ana.p.room!.air })).ok);
  await until(() => ana.p.n === 2, 'no son dos');
  guest.s.emit('reaccion', { emoji: '🔥' }); other.s.emit('reaccion', { emoji: '🔥' }); other.s.emit('reaccion', { emoji: 'x' });
  await until(() => ana.p.cheers.length === 1 && guest.cheers.length === 1, 'no llegó el aplauso');
  assert.deepEqual(ana.p.cheers[0], { '🔥': 2 });
  leo.s.emit('reaccion', { emoji: '👏' });
  await until(() => guest.heard.includes('reaccion'), 'el público no ve las reacciones de quienes juegan');
  other.s.close();
  await until(() => ana.p.n === 1, 'quien se va deja de contar');
});

test('quiero jugar: hace falta cuenta, lo ve quien manda y entra cuando acaba la partida', async () => {
  const no = await guest.ask('quiero', { on: true, name: 'Invitado' });
  assert.deepEqual([no.ok, no.login], [false, true]);
  const air = ana.p.room!.air!;
  assert.ok((await sol.ask('mirar', { id: air })).ok);
  assert.deepEqual(await sol.ask('quiero', { on: true }), { ok: true, on: true });
  await until(() => ana.p.wishes.length === 1, 'quien manda no se entera');
  assert.deepEqual([ana.p.wishes[0].name, leo.p.wishes.length], ['Sol', 0]);
  assert.equal((await leo.ask('quiero:responder', { id: sol.id, yes: true })).ok, false);
  assert.equal((await ana.ask('quiero:responder', { id: sol.id, yes: true })).ok, false, 'a media partida no');
  ana.s.emit('accion', { type: 'finish' });
  await until(() => ana.p.room?.phase === 'podium' && guest.room?.phase === 'podium', 'no hubo podio');
  ana.s.emit('accion', { type: 'again' });
  await until(() => ana.p.room?.phase === 'lobby', 'no volvió a la sala');
  assert.ok((await ana.ask('quiero:responder', { id: sol.id, yes: true })).ok);
  await until(() => !!sol.p.pass, 'no le dejaron pasar');
  assert.ok((await sol.ask('unirse', { code: sol.p.pass, name: 'Sol' })).ok);
  await until(() => ana.p.room!.players.length === 3 && ana.p.n === 1 && !ana.p.wishes.length, 'no entró, o sigue contando como público');
  assert.deepEqual([sol.p.room!.mira, sol.p.room!.code], [undefined, sol.p.pass]);
  // Un «no» no se le dice a nadie más que a quien lo da.
  assert.ok((await eva.ask('mirar', { id: air })).ok);
  await eva.ask('quiero', { on: true });
  await until(() => ana.p.wishes.length === 1, 'no llegó la segunda');
  assert.ok((await ana.ask('quiero:responder', { id: eva.id, yes: false })).ok);
  await until(() => !ana.p.wishes.length, 'sigue ahí');
  assert.deepEqual(await eva.ask('quiero', { on: true }), { ok: true, on: true });
  await wait(600);
  assert.equal(ana.p.wishes.length, 0, 'insistir no molesta');
});

test('quien mira oye a quien lo permite, sin saber su dirección ni poder hablar', async () => {
  const open: string[][] = [], got: string[] = [], tab = 'pestaña', id = ana.p.room!.me!, piece = (last = false) => { const b = Buffer.alloc(BYTES); b[3] = last ? 1 : 0; return b; };
  guest.s.on('voz:publico', (x: Aire) => open.push(x.open));
  guest.s.on('voz:tanda', (who: string, b: Uint8Array) => got.push(`${who} ${b.length / BYTES}`));
  assert.ok((await guest.ask('voz:oigo', { on: true })).ok);
  assert.ok((await ana.ask('voz:hola', { tab, mic: true })).ok);
  assert.ok((await leo.ask('voz:hola', { tab, mic: false })).ok);
  ana.s.emit('voz:habla', { on: true });
  for (let i = 0; i < BUNCH; i++) ana.s.emit('voz:trozo', piece());
  await wait(150);
  assert.deepEqual([open.flat(), got, guest.heard.includes('voz:habla')], [[], [], false], 'sin permiso no sale nada');
  ana.s.emit('voz:aire', { al: 'publica' });
  await until(() => open.at(-1)?.[0] === id, 'no supo que ya se puede oír');
  for (let i = 0; i < BUNCH; i++) ana.s.emit('voz:trozo', piece());
  ana.s.emit('voz:trozo', piece(true));
  await until(() => got.length === 2, 'no le llegó la voz');
  assert.deepEqual(got, [`${id} ${BUNCH}`, `${id} 1`]);
  assert.deepEqual(guest.heard.filter((e) => ['voz:gente', 'voz:de', 'voz:trozo', 'voz:hace-falta'].includes(e)), [], 'nada de lo que usan los teléfonos para conectarse');
  assert.equal(leo.p.heard.includes('voz:tanda'), false);
  ana.s.emit('voz:habla', { on: false });
});

test('solo amistades: quien no lo es sale, y el enlace no le abre', async () => {
  const air = await door(ana, 'amistades');
  await until(() => guest.over, 'quien no tiene cuenta sigue mirando');
  await wait(100);
  assert.equal(eva.p.over, false);
  const r = await guest.ask('mirar', { id: air });
  assert.deepEqual([r.ok, r.login], [false, true]);
  assert.equal((await leo.ask('salir')).ok, true);
  assert.equal((await leo.ask('mirar', { id: air })).ok, false, 'no es amistad de quien manda');
  assert.deepEqual([(await list(guest)).length, (await list(leo)).length, (await list(eva)).length], [0, 0, 1]);
});

test('con un bloqueo de por medio no se ven, ni en una partida pública', async () => {
  const air = await door(ana, 'publica');
  await sol.ask('amigos:cambiar', { op: 'bloquear', id: leo.id });
  assert.equal((await list(leo)).length, 0);
  assert.equal((await leo.ask('mirar', { id: air })).ok, false);
  assert.equal((await list(guest)).length, 1);
});

test('el enlace enseña su tarjeta, las fotos se piden con él, y al cerrar se acaba para todos', async () => {
  const air = ana.p.room!.air!;
  const html = await (await fetch(`${URL}/vivo/${air}`)).text();
  if (html.includes('og:title')) assert.match(html, /og:title" content="Dominó en vivo"/);
  assert.equal((await fetch(`${URL}/foto/${air}/${ana.p.room!.players[0].id}`)).status, 404, 'sin foto, 404');
  guest.over = false;
  assert.ok((await guest.ask('mirar', { id: air })).ok);
  await door(ana, 'privada');
  await until(() => guest.over && eva.p.over, 'siguen mirando');
  assert.equal((await guest.ask('mirar', { id: air })).ok, false);
  const s = await guest.ask('sincronizar');
  assert.equal(s.ok, false);
  await until(() => ana.p.n === 0, 'aún cuenta público');
});

test('todos los juegos se pueden mirar, y cambiar de juego no echa al público', async () => {
  const air = await door(ana, 'publica');
  guest.over = false;
  assert.ok((await guest.ask('mirar', { id: air })).ok);
  assert.equal(Object.keys(GAMES).length, 8);
  for (const game of Object.keys(GAMES) as Game[]) {
    ana.s.emit('accion', { type: 'setup', game });
    await until(() => ana.p.room?.game === game && guest.room?.game === game, `quien mira no ve la sala de ${game}`);
    assert.deepEqual([ana.p.room!.door, guest.over, guest.room!.mira], ['publica', false, true], game);
  }
});

test('el parchís se mira entero, y quien mira no tira ni mueve', async () => {
  ana.s.emit('accion', { type: 'setup', game: 'parchis', tokens: 2, dice: 2 });
  ana.s.emit('accion', { type: 'start', game: 'parchis' });
  await until(() => ana.p.room?.phase === 'throw' && guest.room?.phase === 'throw', 'el público no ve la partida');
  assert.equal((await list(guest))[0].game, 'parchis');
  // Una tirada recién empezada: queda reloj de sobra para comprobar que nada se mueve.
  const old = guest.room!.endsAt;
  await until(() => guest.room?.phase === 'throw' && guest.room.endsAt !== old && ana.p.room?.endsAt === guest.room.endsAt, 'no empezó otra tirada', 20_000);
  // El mismo tablero, los mismos dados y el mismo turno, sin ser nadie en la mesa.
  const seen = guest.room!, mine = ana.p.room!;
  assert.deepEqual([seen.me, seen.code, seen.air], [null, mine.air, mine.air]);
  assert.deepEqual(seen.parchis, mine.parchis);
  assert.ok(seen.parchis!.turn !== null && seen.parchis!.seats[seen.parchis!.turn], 'se sabe a quién le toca');
  const before = JSON.stringify(mine.parchis);
  for (const a of [{ type: 'roll' }, { type: 'hop', i: 0, count: 5, n: mine.parchis!.n }, { type: 'seat', id: ana.p.room!.players[0].id, at: 2 }, { type: 'setup', tokens: 4 }, { type: 'pairs' }]) guest.s.emit('accion', a);
  await wait(120);
  assert.equal(JSON.stringify(ana.p.room!.parchis), before, 'quien mira cambió la partida');
  // La partida sigue, y el público la sigue viendo igual que quien juega.
  const turns = new Set<number>(), hands = setInterval(() => {
    for (const { p, s } of [ana, sol]) if (p.room?.phase === 'throw' && p.room.parchis!.seats[p.room.parchis!.turn!] === p.room.me) s.emit('accion', { type: 'roll' });
  }, 40);
  await until(() => { const v = guest.room?.parchis; if (v?.turn != null) turns.add(v.turn); return turns.size === 2; }, 'el turno no pasa', 20_000);
  await until(() => JSON.stringify(guest.room?.parchis) === JSON.stringify(ana.p.room?.parchis), 'el público ve otra cosa');
  clearInterval(hands);
  ana.s.emit('accion', { type: 'finish' });
  await until(() => guest.room?.phase === 'podium', 'el público no ve el podio');
  ana.s.emit('accion', { type: 'again' });
  await until(() => ana.p.room?.phase === 'lobby', 'no volvió a la sala');
});

test('si se van todos los que jugaban, se acaba para el público', async () => {
  const air = await door(ana, 'publica');
  guest.over = false;
  assert.ok((await guest.ask('mirar', { id: air })).ok);
  await ana.ask('salir'); await sol.ask('salir');
  await until(() => guest.over, 'sigue mirando una sala vacía');
  assert.deepEqual(await list(guest), []);
});
