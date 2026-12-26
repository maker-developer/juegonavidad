import assert from 'node:assert/strict';
import { spawn, type ChildProcess } from 'node:child_process';
import { test } from 'node:test';
import { io, type Socket } from 'socket.io-client';
import type { TreeView } from '../shared/types.ts';

const URL = 'http://localhost:3978';
const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));
const PHOTO = `data:image/jpeg;base64,${Buffer.from('una foto').toString('base64')}`;
let server: ChildProcess;
async function start() {
  server = spawn(process.execPath, ['--import', 'tsx', 'server/index.ts'], { env: { ...process.env, PORT: '3978' }, stdio: 'ignore' });
  for (let i = 0; i < 100; i++) {
    if (await fetch(`${URL}/salud`).then((r) => r.ok, () => false)) return;
    await wait(100);
  }
  throw new Error('no arrancó');
}
const open = async () => {
  const s = io(URL, { forceNew: true, reconnectionDelay: 100, reconnectionDelayMax: 300 });
  await new Promise<void>((ok) => { s.once('connect', () => ok()); });
  return s;
};
const ask = (s: Socket, event: string, data: object) => s.timeout(5000).emitWithAck(event, data);
const people = [{ id: 'a1', name: 'Yusimí', v: 5, key: 0.9 }, { id: 'b2', name: 'Papo', v: 0, key: 0.1 }];

test('árbol: el móvil manda, la TV lo ve, y sigue igual tras reiniciar el servidor', async () => {
  await start();
  const all: Socket[] = [];
  try {
    const phone = await open(); all.push(phone);
    const made = await ask(phone, 'arbol:poner', { state: { title: 'Hola', people, lit: ['zz'], now: 'a1', scene: 'presenta', run: 7 } });
    assert.match(made.code, /^[A-Z]{4}$/);
    assert.deepEqual(made.missing, ['a1']);
    const tv = await open(); all.push(tv);
    let view: TreeView | null = null;
    tv.on('arbol', (v) => { view = v; });
    assert.equal((await ask(tv, 'arbol:ver', { code: 'ZZZZ' })).ok, false);
    assert.ok((await ask(tv, 'arbol:ver', { code: made.code })).ok);
    assert.deepEqual([view!.now, view!.lit, view!.people.map((p) => p.v)], ['a1', [], [0, 0]], 'lo desconocido se ignora');
    assert.deepEqual([view!.scene, view!.run], ['presenta', 7]);
    assert.equal((await ask(tv, 'tv', { code: made.code })).tree, true, 'la entrada normal de la TV también lo encuentra');

    // Otra persona con el código no puede cambiarlo.
    assert.equal((await ask(tv, 'arbol:foto', { code: made.code, token: 'x', id: 'a1', v: 5, photo: PHOTO })).ok, false);
    assert.notEqual((await ask(tv, 'arbol:poner', { code: made.code, token: 'x', state: { people: [] } })).code, made.code);

    const mine = { code: made.code, token: made.token };
    assert.ok((await ask(phone, 'arbol:foto', { ...mine, id: 'a1', v: 5, photo: PHOTO })).ok);
    await wait(50);
    assert.equal(view!.people[0].v, 5);
    assert.equal(await (await fetch(`${URL}/arbol/${made.code}/a1?v=5`)).text(), 'una foto');
    const fx: string[] = [];
    tv.on('arbol:efecto', (k) => fx.push(k));
    phone.emit('arbol:efecto', { ...mine, kind: 'fuegos' });
    phone.emit('arbol:efecto', { ...mine, kind: 'otra' });

    const lit = { ...mine, state: { title: 'Hola', people, lit: ['a1'], now: null } };
    assert.deepEqual((await ask(phone, 'arbol:poner', lit)).missing, []);
    await wait(50);
    assert.deepEqual([view!.lit, fx], [['a1'], ['fuegos']]);

    server.kill('SIGKILL');
    await wait(200);
    await start();
    for (let i = 0; i < 60 && !(phone.connected && tv.connected); i++) await wait(100);
    const back = await ask(phone, 'arbol:poner', lit);
    assert.deepEqual([back.code, back.missing], [made.code, ['a1']], 'mismo código, y pide otra vez las fotos');
    assert.ok((await ask(tv, 'arbol:ver', { code: made.code })).ok);
    await wait(50);
    assert.deepEqual(view!.lit, ['a1']);
  } finally {
    all.forEach((s) => s.disconnect());
    server.kill('SIGKILL');
  }
});
