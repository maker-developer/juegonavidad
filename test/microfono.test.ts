import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import type { AddressInfo } from 'node:net';
import { after, before, test } from 'node:test';
import { Server, type Socket as Peer } from 'socket.io';
import { io as connect, type Socket } from 'socket.io-client';
import { BUNCH, BYTES, FRAME, Packer, unpack, type Aire, type Crew } from '../shared/voz.ts';
import { placeOf, Voices } from '../server/microfono.ts';
import { openDb } from '../server/db.ts';
import { Room } from '../server/game.ts';

// Una sala de verdad con teléfonos de mentira: se mira quién recibe qué.
const http = createServer();
const io = new Server(http);
const rooms = new Map<string, any>();
const db = (await openDb('memoria'))!;
const voices = new Voices(io, (c) => rooms.get(c), { limit: 100_000, perRoom: 60_000, every: 150 });
const open: Socket[] = [];
const peers: Peer[] = [];
let url = '';
before(async () => {
  await voices.open(db);
  io.on('connection', (s) => {
    peers.push(s);
    voices.attach(s, (event, fn) => s.on(event, (d: unknown, reply: unknown) => fn(d && typeof d === 'object' ? d : {}, typeof reply === 'function' ? (reply as any) : () => {})));
  });
  await new Promise<void>((ok) => http.listen(0, ok));
  url = `http://localhost:${(http.address() as AddressInfo).port}`;
});
after(() => { open.forEach((s) => s.close()); io.close(); for (const r of rooms.values()) r.destroy(); setTimeout(() => process.exit(), 200).unref(); });
const soon = (ms = 60) => new Promise((ok) => setTimeout(ok, ms));

/** `from`: la dirección de internet desde la que entra. */
async function phone(from = '200.55.1.1') {
  const s = connect(url, { transports: ['websocket'], forceNew: true, extraHeaders: { 'x-forwarded-for': `${from}, 10.0.0.1` } });
  open.push(s);
  const p = {
    s, id: '', tab: Math.random().toString(36).slice(2, 10), crew: null as Crew | null, heard: [] as [string, number][], notes: [] as any[], talk: [] as string[], needed: false,
    peer: null as unknown as Peer, order: [] as string[],
    hello: (mic: boolean) => s.timeout(2000).emitWithAck('voz:hola', { tab: p.tab, mic }) as Promise<{ ok: boolean }>,
  };
  s.on('voz:gente', (c: Crew) => { p.crew = c; });
  s.on('estado', () => p.order.push('estado'));
  s.on('voz:de', (n) => p.notes.push(n));
  s.on('voz:habla', (x) => p.talk.push(`${x.id}:${x.on}`));
  s.on('voz:hace-falta', (x) => { p.needed = x.on; });
  s.on('voz:trozo', (id: string, b: Uint8Array) => p.heard.push([id, b.length]));
  await new Promise<void>((ok) => s.on('connect', ok));
  p.peer = peers.find((x) => x.id === s.id)!;
  return p;
}
type Phone = Awaited<ReturnType<typeof phone>>;
function sit(room: any, p: Phone, player: any) {
  p.id = player?.id ?? '';
  p.peer.data = { code: room.code, playerId: player?.id ?? null };
  p.peer.join(room.code);
}
/** Una sala con esa gente dentro y la partida empezada. */
async function table(code: string, names: string[], from: string[] = []) {
  // Igual que en `index.ts`: primero la voz, después el estado.
  const room = new Room(code, (r) => { voices.follow(r); io.to(code).emit('estado', {}); }) as any;
  rooms.set(code, room);
  const list: Phone[] = [];
  for (const [i, n] of names.entries()) { const p = await phone(from[i] ?? `200.55.1.${i + 1}`); sit(room, p, room.join(n, null)); list.push(p); }
  return { room, list };
}
const piece = (n = 0) => { const b = Buffer.alloc(BYTES); b[3] = n << 1; return b; };

test('la voz comprimida vuelve casi igual y un trozo perdido no estropea el siguiente', () => {
  const wave = (from: number) => Float32Array.from({ length: FRAME }, (_, i) => { const t = (from + i) / 16_000; return 0.4 * Math.sin(2 * Math.PI * 210 * t) * (0.6 + 0.4 * Math.sin(2 * Math.PI * 4 * t)) + 0.12 * Math.sin(2 * Math.PI * 1300 * t); });
  const p = new Packer();
  const list = Array.from({ length: 12 }, (_, i) => ({ pcm: wave(i * FRAME), b: p.pack(wave(i * FRAME), i === 11) }));
  for (const [i, x] of list.entries()) {
    assert.equal(x.b.length, BYTES);
    // Se abre solo, sin haber oído los de antes.
    const back = unpack(x.b)!;
    assert.deepEqual([back.n, back.last], [i, i === 11]);
    let [noise, power] = [0, 0];
    for (let k = 0; k < FRAME; k++) { noise += (back.pcm[k] - x.pcm[k]) ** 2; power += x.pcm[k] ** 2; }
    if (i) assert.ok(10 * Math.log10(power / noise) > 20, `trozo ${i}: ${(10 * Math.log10(power / noise)).toFixed(1)} dB`);
  }
  assert.equal(unpack(new Uint8Array(10)), null);
  assert.equal(unpack(new Uint8Array(BYTES).fill(255)), null, 'un trozo inventado no rompe nada');
  const loud = unpack(new Packer().pack(new Float32Array(FRAME).fill(5)))!;
  assert.ok(loud.pcm.every((v) => Math.abs(v) <= 1), 'aunque griten, no se pasa');
});

test('misma casa: por la dirección de internet, también con IPv6 y en el wifi de la laptop', () => {
  const at = (ip: string, x?: string) => placeOf({ handshake: { headers: x ? { 'x-forwarded-for': x } : {}, address: ip } } as any);
  assert.equal(at('10.1.1.1', '181.225.3.4, 172.70.1.1'), '181.225.3.4');
  assert.equal(at('::ffff:192.168.1.7'), at('127.0.0.1'));
  assert.equal(at('::1'), 'casa');
  assert.equal(at('', '2001:db8:12:0034:aaaa::1'), at('', '2001:0db8:12:34:bbbb:cccc:1:2'));
  assert.notEqual(at('', '2001:db8:12:34::1'), at('', '2001:db8:12:35::1'));
  assert.equal(at('no es una dirección'), 'casa');
});

test('entrar, abrir el micrófono, presentarse y salir', async () => {
  const { room, list: [ana, leo, eva] } = await table('VOZA', ['Ana', 'Leo', 'Eva']);
  const tv = await phone(); sit(room, tv, null);
  assert.equal((await tv.hello(true)).ok, false, 'la TV no habla');
  for (const p of [ana, leo, eva]) assert.equal((await p.hello(false)).ok, true);
  await soon();
  assert.deepEqual(eva.crew!.people.map((x) => x.id), [ana.id, leo.id, eva.id]);
  assert.ok(ana.crew!.people.every((x) => !x.mic), 'se entra con el micrófono cerrado');
  assert.equal(tv.crew, null);
  await ana.hello(true);
  await soon();
  assert.equal(leo.crew!.people.find((x) => x.id === ana.id)!.mic, true);
  // Lo que necesitan para conectarse pasa solo a quien va dirigido y a su aparato.
  ana.s.emit('voz:a', { to: leo.id, tab: leo.tab, d: 'hola' });
  ana.s.emit('voz:a', { to: leo.id, tab: 'otro', d: 'viejo' });
  ana.s.emit('voz:a', { to: 'nadie', tab: leo.tab, d: 'x' });
  ana.s.emit('voz:a', { to: leo.id, tab: leo.tab, d: 'x'.repeat(20_000) });
  ana.s.emit('voz:a', { to: leo.id, tab: leo.tab, d: { no: 'texto' } });
  await soon();
  assert.deepEqual(leo.notes, [{ from: ana.id, tab: ana.tab, d: 'hola' }]);
  assert.equal(eva.notes.length, 0);
  // Habla: lo ven todos, también la TV. Con el micrófono cerrado, no.
  ana.s.emit('voz:habla', { on: true }); leo.s.emit('voz:habla', { on: true });
  await soon();
  assert.deepEqual(tv.talk, [`${ana.id}:true`]);
  await ana.hello(false);
  await soon();
  assert.deepEqual(tv.talk, [`${ana.id}:true`, `${ana.id}:false`], 'cerrar el micrófono apaga su foto');
  // Otro aparato de la misma persona: manda el último.
  const other = await phone(); sit(room, other, room.get(ana.id));
  await other.hello(true);
  await soon();
  assert.equal(leo.crew!.people.find((x) => x.id === ana.id)!.tab, other.tab);
  assert.equal(ana.crew!.people.find((x) => x.id === ana.id)!.tab, other.tab, 'el de antes se entera');
  // Se va y desaparece para los demás.
  other.s.close();
  await soon(120);
  assert.deepEqual(leo.crew!.people.map((x) => x.id), [leo.id, eva.id]);
  room.act(room.get(room.hostId), { type: 'kick', id: eva.id });
  await soon();
  assert.deepEqual(leo.crew!.people.map((x) => x.id), [leo.id], 'a quien sacan de la sala ya no le llega nada');
});

test('mismo cuarto: se supone por la conexión, se pregunta una vez y vale para los dos', async () => {
  const { room, list: [ana, leo, eva, tito] } = await table('VOZB', ['Ana', 'Leo', 'Eva', 'Tito'], ['181.1.1.1', '181.1.1.1', '181.1.1.1', '190.2.2.2']);
  for (const p of [ana, leo, eva, tito]) await p.hello(false);
  await soon();
  // Tres por el mismo wifi: de entrada, su voz no se repite. Tito está en otra parte y no hay nada que preguntarle.
  assert.deepEqual([ana.crew!.near, tito.crew!.near], [[leo.id, eva.id], []]);
  assert.deepEqual([ana.crew!.ask, tito.crew!.ask], [true, false]);
  // Leo está con Ana en el salón y Eva en su cuarto.
  ana.s.emit('voz:juntos', { ids: [leo.id, 'nadie', ana.id] });
  await soon();
  assert.deepEqual([ana.crew!.near, leo.crew!.near, eva.crew!.near], [[leo.id], [ana.id, eva.id], [leo.id]]);
  assert.deepEqual([ana.crew!.ask, leo.crew!.ask], [false, true], 'a Ana ya no se le pregunta; Leo aún no ha dicho nada de Eva');
  leo.s.emit('voz:juntos', { ids: [ana.id] });
  await soon();
  assert.deepEqual([leo.crew!.near, eva.crew!.near, eva.crew!.ask], [[ana.id], [], false]);
  // Con una TV puesta también se pregunta a quien entra por otra conexión: puede estar en el salón con sus datos.
  sit(room, await phone('181.1.1.1'), null);
  await tito.hello(false);
  await soon();
  assert.equal(tito.crew!.ask, true);
  ana.s.emit('voz:juntos', { ids: [leo.id, tito.id] });
  await soon();
  assert.deepEqual([[...tito.crew!.near].sort(), [...leo.crew!.near].sort()], [[ana.id, leo.id].sort(), [ana.id, tito.id].sort()], 'los que están con Ana están juntos entre sí');
  tito.s.emit('voz:juntos', { ids: 'todos' });
  await soon();
  assert.equal(tito.crew!.near.length, 2, 'un recado raro no cambia nada');
});

test('con datos móviles se pregunta, sin dar nada por hecho', async () => {
  const { list: [ana, leo, eva] } = await table('VOZM', ['Ana', 'Leo', 'Eva'], ['152.206.10.1', '152.206.99.7', '81.40.3.3']);
  for (const p of [ana, leo, eva]) await p.hello(false);
  await soon();
  assert.deepEqual([ana.crew!.near, leo.crew!.near, eva.crew!.near], [[], [], []]);
  assert.deepEqual([ana.crew!.ask, leo.crew!.ask, eva.crew!.ask], [true, true, false], 'Ana y Leo salen por la misma compañía: pueden estar juntos');
});

test('por el servidor: solo a quien lo pide, solo mientras hace falta y sin turnos', async () => {
  const { room, list: [ana, leo, eva] } = await table('VOZC', ['Ana', 'Leo', 'Eva']);
  for (const p of [ana, leo, eva]) await p.hello(false);
  leo.s.emit('voz:pide', { ids: [ana.id, 'nadie', leo.id] });
  await soon();
  assert.equal(ana.needed, false, 'con el micrófono cerrado no manda nada');
  await ana.hello(true);
  await soon();
  assert.equal(ana.needed, true);
  ana.s.emit('voz:trozo', piece());
  ana.s.emit('voz:trozo', Buffer.alloc(5000)); ana.s.emit('voz:trozo', 'texto'); eva.s.emit('voz:trozo', piece());
  await soon();
  assert.deepEqual(leo.heard, [[ana.id, BYTES]], 'solo trozos de verdad, y de quien tiene el micrófono abierto');
  assert.equal(eva.heard.length, 0, 'Eva la oye directo y no gasta servidor');

  // El micrófono no va por turnos: se habla y se oye igual mientras Leo responde, en la pregunta final, en ¡Basta! y en El impostor.
  room.act(room.get(room.hostId), { type: 'start', minutes: 15, pack: 'mundo' });
  clearTimeout(room.timer);
  room.turn = { n: 1, targetId: leo.id, wheel: [], pool: [], difficulty: 1, worth: 100, question: { category: 'x', text: 'x', options: ['a', 'b'], correct: null, answer: 0, difficulty: 1 }, answer: null, thiefId: null, thiefAnswer: null, bets: new Map(), right: null, ms: null, undo: null };
  let n = 1;
  for (const phase of ['answer', 'stealAnswer', 'finalAsk', 'tieAsk', 'write', 'guess', 'podium']) {
    room.phase = phase; clearTimeout(room.timer);
    voices.follow(room);
    ana.s.emit('voz:habla', { on: true }); ana.s.emit('voz:trozo', piece(n++));
    await soon();
    assert.equal(leo.heard.length, n, `se oye en «${phase}»`);
    assert.equal(eva.talk.at(-1), `${ana.id}:true`, `se ve que habla en «${phase}»`);
    ana.s.emit('voz:habla', { on: false });
    await soon();
  }
  room.phase = 'podium';
  leo.s.emit('voz:pide', { ids: [] });
  await soon();
  assert.equal(ana.needed, false, 'ya se oyen directo: deja de pasar por el servidor');
});

test('tope: al gastarse se corta la voz por el servidor, queda apuntado y el juego sigue', async () => {
  const { room, list: [ana, leo] } = await table('VOZD', ['Ana', 'Leo']);
  await ana.hello(true); await leo.hello(false);
  leo.s.emit('voz:pide', { ids: [ana.id] });
  await soon();
  // 60 000 por sala: unos 119 trozos.
  for (let i = 0; i < 200; i++) { ana.s.emit('voz:trozo', piece(i & 127)); if (i % 4 === 3) await soon(4); }
  await soon(120);
  assert.ok(leo.heard.length > 90 && leo.heard.length < 130, `pasaron ${leo.heard.length}`);
  assert.equal(leo.crew!.relay, false);
  assert.equal(ana.needed, false);
  await soon(200);
  const [row] = await db.query(`select key, value from config where key like 'voz:%'`);
  assert.match(row.key, /^voz:\d{4}-\d\d$/);
  assert.ok(Number(row.value) >= leo.heard.length * BYTES, `apuntado ${row.value}`);
  // El del mes vale para todas las salas, también después de reiniciar.
  const again = new Voices(io, () => room, { limit: Number(row.value), every: 1e6 });
  await again.open(db);
  assert.equal((again as any).relay({ bytes: 0 }), false);
  room.changed();
  await soon();
  assert.equal(leo.order.at(-1), 'estado');
});

test('nadie puede inundar la sala', async () => {
  const { list: [ana, leo] } = await table('VOZE', ['Ana', 'Leo']);
  await ana.hello(true); await leo.hello(false);
  for (let i = 0; i < 600; i++) ana.s.emit('voz:a', { to: leo.id, tab: leo.tab, d: 'x' });
  for (let i = 0; i < 300; i++) ana.s.emit('voz:habla', { on: i % 2 === 0 });
  await soon(200);
  assert.ok(leo.notes.length <= 400, `${leo.notes.length} recados`);
  assert.ok(leo.talk.length <= 80, `${leo.talk.length} avisos`);
});

/** Alguien del público: no está en la sala, solo mira. */
async function watcher(code: string, from = '80.1.1.1') {
  const p = await phone(from), w = { ...p, air: null as Aire | null, got: [] as [string, number][], ears: (on: boolean) => p.s.timeout(2000).emitWithAck('voz:oigo', { on }) as Promise<{ ok: boolean }> };
  p.s.on('voz:publico', (x: Aire) => { w.air = x; });
  p.s.on('voz:tanda', (id: string, b: Uint8Array) => w.got.push([id, b.length / BYTES]));
  p.peer.data = { mira: code };
  p.peer.join(`mira:${code}`);
  return w;
}
const end = (n = 0) => { const b = piece(n); b[3] |= 1; return b; };
const say = (p: Phone, n: number, last = false) => { for (let i = 0; i < n; i++) p.s.emit('voz:trozo', last && i === n - 1 ? end(i) : piece(i)); };

test('quien mira oye solo a quien lo permite, y según quién pueda mirar', async () => {
  const { room, list: [ana, leo] } = await table('VOZF', ['Ana', 'Leo']);
  room.door = 'publica'; room.changed();
  const eva = await watcher('VOZF'), sol = await watcher('VOZF', '80.1.1.2');
  assert.equal((await eva.ears(true)).ok, true);
  await ana.hello(true); await leo.hello(true);
  ana.s.emit('voz:habla', { on: true });
  await soon();
  assert.deepEqual([eva.air, eva.talk, ana.needed], [{ open: [], near: false }, [], false], 'sin permiso no se sabe ni que habla');
  say(ana, 10);
  await soon();
  assert.equal(eva.got.length, 0);
  // Lo permite a mitad de una frase: desde ahí le oyen, y su foto se enciende.
  ana.s.emit('voz:aire', { al: 'publica' });
  await soon();
  assert.deepEqual([eva.air!.open, eva.talk, ana.needed, leo.needed], [[ana.id], [`${ana.id}:true`], true, false]);
  say(ana, BUNCH * 2); say(leo, BUNCH);
  await soon();
  assert.deepEqual(eva.got, [[ana.id, BUNCH], [ana.id, BUNCH]], 'llega en tandas, y de Leo nada');
  assert.equal(sol.got.length, 0, 'solo a quien quiere oír');
  assert.equal(leo.heard.length, 0, 'entre quienes juegan no cambia nada');
  say(ana, 2, true);
  await soon();
  assert.deepEqual(eva.got.at(-1), [ana.id, 2], 'el final de la frase no espera');
  ana.s.emit('voz:habla', { on: false });
  await soon();
  assert.equal(eva.talk.at(-1), `${ana.id}:false`);

  // Leo solo deja que le oigan las amistades: con la partida abierta a cualquiera, no.
  leo.s.emit('voz:aire', { al: 'amistades' });
  await soon();
  assert.deepEqual(eva.air!.open, [ana.id]);
  room.door = 'amistades'; room.changed();
  await soon();
  assert.deepEqual([...eva.air!.open].sort(), [ana.id, leo.id].sort(), 'quien lo permite para todos también lo permite para menos');
  assert.equal(leo.needed, true);
  // Se arrepiente, cierra el micrófono o se cierra la partida.
  ana.s.emit('voz:aire', { al: 'privada' });
  await leo.hello(false);
  await soon();
  assert.deepEqual([eva.air!.open, ana.needed, leo.needed], [[], false, false]);
  await ana.s.timeout(2000).emitWithAck('voz:hola', { tab: ana.tab, mic: true, al: 'publica' });
  await soon();
  assert.deepEqual(eva.air!.open, [ana.id], 'al volver de un corte sigue valiendo lo que dijo');
  room.door = 'privada'; room.changed();
  await soon();
  assert.deepEqual([eva.air!.open, ana.needed], [[], false]);
});

test('el público no habla, ni se conecta con nadie, ni sigue gastando cuando se va', async () => {
  const { room, list: [ana, leo] } = await table('VOZG', ['Ana', 'Leo'], ['200.55.9.1', '80.1.2.3']);
  room.door = 'publica'; room.changed();
  await ana.s.timeout(2000).emitWithAck('voz:hola', { tab: ana.tab, mic: true, al: 'publica' }); await leo.hello(false);
  const eva = await watcher('VOZG', '80.1.2.3'), sol = await watcher('VOZG', '80.7.7.7');
  await eva.ears(true); await sol.ears(true);
  assert.deepEqual([eva.air!.near, sol.air!.near], [true, false], 'entra desde la casa de Leo: ya se oyen');
  assert.equal((await eva.hello(true)).ok, false);
  eva.s.emit('voz:trozo', piece()); eva.s.emit('voz:pide', { ids: [ana.id] }); eva.s.emit('voz:aire', { al: 'publica' }); eva.s.emit('voz:habla', { on: true });
  eva.s.emit('voz:a', { to: ana.id, tab: ana.tab, d: 'hola' });
  await soon();
  assert.deepEqual([ana.notes, leo.heard, leo.talk, eva.crew], [[], [], [], null], 'nadie de la partida se entera de su dirección');
  // Quien llega en mitad de una frase ve la luz encendida.
  ana.s.emit('voz:habla', { on: true });
  await soon();
  const ivo = await watcher('VOZG', '80.8.8.8');
  await ivo.ears(true);
  assert.deepEqual(ivo.talk, [`${ana.id}:true`]);
  for (const w of [eva, sol, ivo]) { w.peer.leave('mira:VOZG'); w.peer.data = {}; }
  say(ana, BUNCH);
  await soon();
  assert.deepEqual([eva.got, ana.needed], [[], false], 'sin nadie oyendo, su voz deja de pasar');
});

test('tope del público: se corta para quien mira y a quienes juegan les sigue quedando', async () => {
  const small = new Voices(io, (c) => rooms.get(c), { limit: 40_000, perRoom: 1e6, every: 1e6 }), { room, list: [ana, leo] } = await table('VOZH', ['Ana', 'Leo']);
  room.door = 'publica';
  const eva = await watcher('VOZH');
  // El de siempre no toca esta sala: habla con ella uno más pequeño.
  for (const p of [ana, leo, eva]) { p.peer.removeAllListeners(); small.attach(p.peer, (event, fn) => p.peer.on(event, (d: unknown, reply: unknown) => fn(d && typeof d === 'object' ? d : {}, typeof reply === 'function' ? (reply as any) : () => {}))); }
  await ana.s.timeout(2000).emitWithAck('voz:hola', { tab: ana.tab, mic: true, al: 'publica' }); await leo.hello(false); await eva.ears(true);
  for (let i = 0; i < 20; i++) { say(ana, BUNCH); await soon(6); }
  await soon();
  assert.ok(eva.got.length > 8 && eva.got.length < 14, `${eva.got.length} tandas`);
  assert.deepEqual([eva.air!.open, ana.needed], [[], false], 'al gastarse lo suyo, el público se entera');
  leo.s.emit('voz:pide', { ids: [ana.id] });
  await soon();
  assert.equal(ana.needed, true, 'Leo no logra conectarse, y a él sí le llega');
  say(ana, 5);
  await soon();
  assert.equal(leo.heard.length, 5);
});
