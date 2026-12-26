import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { after, before, test } from 'node:test';
import { io, type Socket } from 'socket.io-client';
import type { RoomMessage, RoomView } from '../shared/types.ts';

// Servidor sin base de datos: así se juega sin cuenta y se prueba solo el chat de la sala.
const PORT = 3977, URL = `http://localhost:${PORT}`;
const { DATABASE_URL: _, ...env } = process.env;
let log = '';
const server = spawn(process.execPath, ['--import', 'tsx', 'server/index.ts'], { env: { ...env, PORT: String(PORT), TIME_SCALE: '0.3' } });
server.stdout.on('data', (d) => { log += d; });
server.stderr.on('data', (d) => { log += d; });
const open: Socket[] = [];
const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));
async function phone() {
  const s = io(URL, { forceNew: true, reconnection: false });
  open.push(s);
  const p = { s, room: null as unknown as RoomView, got: [] as RoomMessage[], past: null as RoomMessage[] | null, ask: (event: string, data: object) => s.timeout(5000).emitWithAck(event, data) };
  s.on('estado', (r) => { p.room = r; });
  s.on('sala:chat', (m) => p.got.push(m));
  s.on('sala:chats', (l) => { p.past = l; });
  await new Promise<void>((ok, no) => { s.on('connect', ok); s.on('connect_error', no); });
  return p;
}
before(async () => {
  for (let i = 0; i < 150; i++) {
    if (await fetch(`${URL}/salud`).then((r) => r.ok, () => false)) return;
    await wait(100);
  }
  throw new Error(`no arrancó: ${log}`);
});
after(() => { open.forEach((s) => s.close()); server.kill(); });

test('chat de la sala: llega a todos menos a quien le toca, que lo recibe después de responder', async () => {
  const ana = await phone(), leo = await phone(), eva = await phone(), tv = await phone();
  const { code } = await ana.ask('crear', { name: 'Ana' });
  await ana.ask('sala:chat', { kind: 'texto', body: ' hola   a todos ' });
  await leo.ask('unirse', { code, name: 'Leo' });
  await eva.ask('unirse', { code, name: 'Eva' });
  await tv.ask('tv', { code });
  await wait(80);
  assert.deepEqual(leo.past!.map((m) => [m.name, m.body]), [['Ana', 'hola a todos']], 'quien entra ve lo que se habló');
  assert.equal((await leo.ask('sala:chat', { kind: 'sticker', body: 'toString' })).ok, false);
  assert.equal((await leo.ask('sala:chat', { kind: 'sticker', body: 'voy' })).ok, true);
  await wait(80);
  assert.equal(eva.got.at(-1)!.body, 'voy');
  assert.equal(tv.got.length, 0, 'la TV no enseña el chat');

  const all = [ana, leo, eva];
  ana.s.emit('accion', { type: 'start', minutes: 15, pack: 'cuba' });
  for (let i = 0; i < 400 && ana.room.phase !== 'bet'; i++) {
    for (const p of all) if (p.room.phase === 'difficulty' && p.room.turn?.targetId === p.room.me) p.s.emit('accion', { type: 'difficulty', value: 1 });
    await wait(20);
  }
  assert.equal(ana.room.phase, 'bet');
  const target = all.find((p) => p.room.turn!.targetId === p.room.me)!;
  const [friend, other] = all.filter((p) => p !== target);
  assert.equal((await friend.ask('sala:chat', { kind: 'texto', body: 'es la B' })).ok, true);
  await wait(80);
  assert.equal(other.got.at(-1)!.body, 'es la B');
  assert.ok(!target.got.some((m) => m.body === 'es la B'), 'no le llega el soplo');
  assert.equal((await target.ask('sala:chat', { kind: 'texto', body: 'ayuda' })).ok, false);
  for (let i = 0; i < 1500 && ['bet', 'answer'].includes(target.room.phase); i++) {
    if (target.got.some((m) => m.body === 'es la B')) {
      // Al terminar, el mensaje sale un instante antes que el estado nuevo: tiene que venir pegado a él.
      await wait(80);
      assert.ok(!['bet', 'answer'].includes(target.room.phase), 'no le llega antes de responder');
      break;
    }
    await wait(20);
  }
  await wait(80);
  assert.ok(target.got.some((m) => m.body === 'es la B'), 'al terminar sí lo recibe');

  let refused = 0;
  for (let i = 0; i < 12; i++) if (!(await other.ask('sala:chat', { kind: 'texto', body: `m${i}` })).ok) refused++;
  assert.ok(refused >= 3, 'hay un límite de velocidad');
});
