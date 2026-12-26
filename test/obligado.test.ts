import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { after, before, test } from 'node:test';
import { io, type Socket } from 'socket.io-client';

const PORT = 3978, URL = `http://localhost:${PORT}`;
let log = '';
const server = spawn(process.execPath, ['--import', 'tsx', 'server/index.ts'], {
  env: { ...process.env, PORT: String(PORT), DATABASE_URL: 'memoria', BACKUP_KEY: 'prueba' },
});
server.stdout.on('data', (d) => { log += d; });
server.stderr.on('data', (d) => { log += d; });
const open: Socket[] = [];
const phone = async (cookie = '') => {
  const s = io(URL, { forceNew: true, reconnection: false, extraHeaders: cookie ? { cookie } : {} });
  open.push(s);
  await new Promise<void>((ok, no) => { s.on('connect', ok); s.on('connect_error', no); });
  return s;
};
const ask = (s: Socket, event: string, data: object) => s.timeout(8000).emitWithAck(event, data);
async function login(email: string, name: string) {
  const post = (path: string, body: object) => fetch(URL + path, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
  assert.equal((await post('/api/codigo', { email })).status, 200);
  let code: string | undefined;
  for (let i = 0; i < 40 && !code; i++) {
    code = new RegExp(`código para ${email}: (\\d+)`).exec(log)?.[1];
    await new Promise((r) => setTimeout(r, 50));
  }
  const r = await post('/api/entrar', { email, code, name });
  assert.equal(r.status, 200);
  return r.headers.get('set-cookie')!.split(';')[0];
}

before(async () => {
  for (let i = 0; i < 150; i++) {
    if (await fetch(`${URL}/salud`).then((r) => r.ok, () => false)) return;
    await new Promise((r) => setTimeout(r, 100));
  }
  throw new Error(`no arrancó: ${log}`);
});
after(() => { open.forEach((s) => s.close()); server.kill(); });

test('sin cuenta no se crea ni se entra a una sala, pero la TV sí entra', async () => {
  const guest = await phone();
  const no = await ask(guest, 'crear', { name: 'Ana' });
  assert.deepEqual([no.ok, no.login], [false, true]);

  const ana = await phone(await login('ana@prueba.test', 'Ana'));
  const room = await ask(ana, 'crear', { name: 'Ana' });
  assert.equal(room.ok, true);
  const out = await ask(guest, 'unirse', { code: room.code, name: 'Leo' });
  assert.deepEqual([out.ok, out.login], [false, true]);
  assert.equal((await ask(guest, 'tv', { code: room.code })).ok, true);
});

test('cada puesto es de su cuenta: nadie lo ocupa por el nombre, y se recupera desde otro aparato', async () => {
  const cookie = await login('eva@prueba.test', 'Eva');
  const eva = await phone(cookie);
  const room = await ask(eva, 'crear', { name: 'Eva' });
  const other = await phone(await login('otra@prueba.test', 'Eva'));
  const seated = await ask(eva, 'sincronizar', {});
  assert.equal(seated.ok, true);
  await new Promise((r) => setTimeout(r, 200));
  eva.close();
  await new Promise((r) => setTimeout(r, 200));
  assert.equal((await ask(other, 'unirse', { code: room.code, name: 'Eva' })).ok, false);

  const again = await ask(await phone(cookie), 'unirse', { code: room.code, name: 'Evita' });
  assert.deepEqual([again.ok, again.token], [true, room.token]);
});
