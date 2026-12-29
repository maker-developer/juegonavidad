import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { after, before, test } from 'node:test';
import { io, type Socket } from 'socket.io-client';
import type { RoomView } from '../shared/types.ts';

// El servidor de verdad, sin base de datos y con el reloj veinte veces más rápido: un minuto son tres segundos, y un parpadeo de señal, 200 milésimas.
const PORT = 3975, URL = `http://localhost:${PORT}`;
const { DATABASE_URL: _, ...env } = process.env;
let log = '';
const server = spawn(process.execPath, ['--import', 'tsx', 'server/index.ts'], { env: { ...env, PORT: String(PORT), TIME_SCALE: '0.05' } });
server.stdout.on('data', (d) => { log += d; });
server.stderr.on('data', (d) => { log += d; });
const open: Socket[] = [];
const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));
async function phone() {
  const s = io(URL, { forceNew: true, reconnection: false, transports: ['websocket'] });
  open.push(s);
  const p = { s, room: null as unknown as RoomView, out: [] as string[], ask: (event: string, data: object = {}): Promise<any> => s.timeout(5000).emitWithAck(event, data) };
  s.on('estado', (r) => { p.room = r; });
  s.on('expulsado', (d) => p.out.push(d?.why));
  await new Promise<void>((ok, no) => { s.on('connect', ok); s.on('connect_error', no); });
  return p;
}
type Phone = Awaited<ReturnType<typeof phone>>;
async function until(what: () => boolean, why: string, ms = 8000) {
  for (const t = Date.now(); !what(); await wait(15)) assert.ok(Date.now() - t < ms, `${why}\n${log.slice(-800)}`);
}
/** Una partida empezada con esa gente. `seats`: lo que guarda el teléfono de cada quien. */
async function party(names: string[], game = 'basta') {
  const phones: Phone[] = [], seats: { code: string; token: string }[] = [];
  for (const name of names) {
    const p = await phone(), r = phones.length ? await p.ask('unirse', { code: seats[0].code, name }) : await p.ask('crear', { name, game });
    assert.ok(r.ok, r.error);
    phones.push(p); seats.push({ code: r.code, token: r.token });
  }
  phones[0].s.emit('accion', { type: 'start', game, letters: 5, minutes: 15 });
  await until(() => phones.every((p) => p.room?.phase !== 'lobby' && p.room?.players.length === names.length), 'no empezó');
  return { phones, seats, code: seats[0].code };
}
before(async () => {
  for (let i = 0; i < 200; i++) {
    if (await fetch(`${URL}/salud`).then((r) => r.ok, () => false)) return;
    await wait(100);
  }
  throw new Error(`no arrancó: ${log}`);
});
after(() => { open.forEach((s) => s.close()); server.kill(); });

test('salir es irse: gana quien queda, y quien salió ya no tiene sitio al que volver', async () => {
  const { phones: [ana, leo], seats } = await party(['Ana', 'Leo']);
  assert.deepEqual([ana.room.stake, leo.room.stake], [true, true]);
  assert.equal((await leo.ask('salir')).ok, true);
  await until(() => ana.room.phase === 'podium', 'no hubo podio');
  assert.deepEqual([ana.room.forfeit, ana.room.players.map((p) => [p.name, p.place]), ana.room.gone.map((p) => [p.name, p.why])], [true, [['Ana', 1]], [['Leo', 'sale']]]);
  assert.deepEqual(leo.out, [], 'quien lo pidió ya lo sabe');
  const again = await phone(), r = await again.ask('volver', seats[1]);
  assert.deepEqual([r.ok, r.gone, r.why], [false, true, 'sale']);
  // Con el código puede entrar otra vez, como cualquiera.
  assert.equal((await again.ask('unirse', { code: seats[0].code, name: 'Leo' })).ok, true);
  // Y con el podio puesto, salir no cambia nada a los demás.
  await ana.ask('salir');
  assert.ok(ana.out.length === 0);
});

test('recargar la página, o abrirla en dos pestañas, no es irse', async () => {
  const { phones: [ana, leo], seats } = await party(['Ana', 'Leo']);
  leo.s.close();
  await wait(60);
  const back = await phone();
  assert.equal((await back.ask('volver', seats[1])).ok, true);
  await wait(400);
  assert.deepEqual([ana.room.players.map((p) => p.connected), ana.room.wait, ana.room.paused], [[true, true], null, null], 'nadie se enteró');
  // Dos pestañas: cerrar una no deja a nadie sin señal.
  const tab = await phone();
  assert.equal((await tab.ask('volver', seats[1])).ok, true);
  back.s.close(); await wait(400);
  assert.ok(ana.room.players.every((p) => p.connected));
  // Y salir desde una cierra también la otra.
  const other = await phone(); await other.ask('volver', seats[1]);
  await tab.ask('salir');
  await until(() => other.out.length > 0, 'la otra pestaña no se enteró');
  assert.deepEqual([other.out, tab.out], [['sale'], []]);
  await until(() => ana.room.phase === 'podium', 'no hubo podio');
});

test('sin señal: se para, se dice hasta cuándo, y pasado el tiempo gana quien queda; a quien vuelve tarde se le explica', async () => {
  const { phones: [ana, leo], seats, code } = await party(['Ana', 'Leo']);
  leo.s.close();
  await until(() => !!ana.room.wait, 'no se paró');
  const id = ana.room.players.find((p) => p.name === 'Leo')!.id, left = ana.room.wait!.until - ana.room.now;
  assert.deepEqual([ana.room.wait!.ids, ana.room.paused !== null], [[id], true]);
  assert.ok(left > 2000 && left <= 3000, `${left}`);
  await until(() => ana.room.phase === 'podium', 'se quedó esperando');
  assert.deepEqual([ana.room.forfeit, ana.room.gone.map((p) => p.why)], [true, ['tiempo']]);
  const late = await phone(), r = await late.ask('volver', seats[1]);
  assert.deepEqual([r.ok, r.why], [false, 'tiempo']);
  assert.equal((await late.ask('unirse', { code, name: 'Leo' })).ok, true, 'puede volver a la sala para la siguiente');
});

test('se fue sin señal y lo dice al recuperarla, y entrar en otra sala es dejar la primera', async () => {
  const one = await party(['Ana', 'Leo']);
  one.phones[1].s.close();
  const back = await phone();
  assert.equal((await back.ask('salir', { code: one.code, token: 'otra' })).ok, true);
  await wait(80);
  assert.equal(one.phones[0].room.phase !== 'podium', true, 'sin su llave no se saca a nadie');
  assert.equal((await back.ask('salir', one.seats[1])).ok, true);
  await until(() => one.phones[0].room.phase === 'podium', 'no hubo podio');
  assert.deepEqual(one.phones[0].room.gone.map((p) => p.why), ['sale']);

  const two = await party(['Eva', 'Teo', 'Paz']), other = await phone();
  const { code } = await other.ask('crear', { name: 'Otra' });
  assert.equal((await two.phones[1].ask('unirse', { code, name: 'Teo' })).ok, true);
  await until(() => two.phones[0].room.players.length === 2, 'sigue en las dos');
  assert.deepEqual([two.phones[0].room.phase !== 'podium', two.phones[0].room.gone.map((p) => [p.name, p.why])], [true, [['Teo', 'sale']]]);
  assert.equal(two.phones[1].room.code, code);
});

test('a quien sacan se le dice, y no vuelve hasta que acabe la partida', async () => {
  const { phones: [ana, leo, eva], seats, code } = await party(['Ana', 'Leo', 'Eva']);
  ana.s.emit('accion', { type: 'kick', id: leo.room.me });
  await until(() => leo.out.length > 0, 'no se enteró');
  assert.deepEqual([leo.out, ana.room.gone.map((p) => p.why)], [['sacado'], ['sacado']]);
  const r = await leo.ask('unirse', { code, name: 'Leo' });
  assert.deepEqual([r.ok, r.error], [false, 'Te sacaron de esta partida. Puedes entrar cuando termine.']);
  assert.equal((await leo.ask('volver', seats[1])).why, 'sacado');
  ana.s.emit('accion', { type: 'finish' });
  await until(() => eva.room.phase === 'podium', 'no acabó');
  assert.equal((await leo.ask('unirse', { code, name: 'Leo' })).ok, true);
});

test('de vuelta a la sala solo van quienes siguen, y quien salió desde el podio no ve la siguiente', async () => {
  const { phones: [ana, leo, eva] } = await party(['Ana', 'Leo', 'Eva']);
  ana.s.emit('accion', { type: 'finish' });
  await until(() => leo.room.phase === 'podium' && eva.room.phase === 'podium', 'no acabó');
  const was = leo.room.players.map((p) => [p.name, p.place]);
  // Se va quien manda: el podio se queda igual y manda la siguiente persona.
  await ana.ask('salir');
  await until(() => leo.room.hostId === leo.room.me, 'no pasó el mando');
  assert.deepEqual([leo.room.players.map((p) => [p.name, p.place]), leo.room.gone, leo.room.forfeit], [was, [], false]);
  const before = ana.room;
  leo.s.emit('accion', { type: 'again' });
  await until(() => eva.room.phase === 'lobby', 'no volvió a la sala');
  assert.deepEqual(eva.room.players.map((p) => p.name), ['Leo', 'Eva']);
  await wait(60);
  assert.equal(ana.room, before, 'quien se fue no recibe nada más');
});
