import assert from 'node:assert/strict';
import { spawn, type ChildProcess } from 'node:child_process';
import { test } from 'node:test';
import { io, type Socket } from 'socket.io-client';
import type { Action, RoomView } from '../shared/types.ts';
import { buildOf } from '../server/sitio.ts';

const PORT = 3977;
const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));
let server: ChildProcess;
let log = '';
async function start(scale = '0.03') {
  server = spawn(process.execPath, ['--import', 'tsx', 'server/index.ts'], {
    env: { ...process.env, PORT: String(PORT), TIME_SCALE: scale, BACKUP_KEY: 'prueba' },
  });
  server.stdout!.on('data', (d) => { log += d; });
  server.stderr!.on('data', (d) => { log += d; });
  for (let i = 0; i < 100; i++) {
    if (await fetch(`http://localhost:${PORT}/salud`).then((r) => r.ok, () => false)) return;
    await wait(100);
  }
  throw new Error(`no arrancó: ${log}`);
}

/** Un móvil (o la TV) que se comporta como el navegador: guarda la copia y vuelve solo. */
class Phone {
  s: Socket; view: RoomView | null = null; backup = ''; code = ''; token?: string; version = '';
  constructor() {
    this.s = io(`http://localhost:${PORT}`, { reconnectionDelay: 100, reconnectionDelayMax: 300, forceNew: true });
    this.s.on('estado', (v: RoomView) => { this.view = v; });
    this.s.on('respaldo', (b: string) => { this.backup = b; });
    this.s.on('version', (v: string) => { this.version = v; });
    this.s.on('connect', async () => {
      if (!this.code) return;
      let r;
      try {
        r = await this.ask(this.token ? 'volver' : 'tv', { code: this.code, token: this.token, backup: this.backup });
      } catch (e) {
        // Se cortó otra vez mientras volvía: lo reintenta la próxima conexión, igual que el navegador.
        if (/disconnected/.test(String(e))) return;
        throw e;
      }
      assert.ok(r.ok, `no pudo volver: ${JSON.stringify(r)}`);
    });
  }
  async ask(event: string, data: object) {
    const r = await this.s.timeout(8000).emitWithAck(event, data);
    if (r.ok) { this.code = r.code; this.token ??= r.token; }
    return r;
  }
  act(a: Action) { this.s.emit('accion', a); }
  play() {
    if (!this.s.connected) return;
    const n = Math.floor(Math.random() * 4);
    const id = this.view!.players[Math.floor(Math.random() * this.view!.players.length)].id;
    const moves: Action[] = [
      { type: 'difficulty', value: 1 }, { type: 'bet', value: n > 1 }, { type: 'answer', value: n }, { type: 'buzz' },
      { type: 'roll' }, { type: 'pick', id }, { type: 'mini', value: n }, { type: 'mini', value: id },
      { type: 'finalBet', value: 100 }, { type: 'finalAnswer', value: n }, { type: 'tieAnswer', value: n },
    ];
    moves.forEach((m) => this.act(m));
  }
}

test('la partida sobrevive a cortes de wifi y a dos caídas del servidor', async () => {
  await start();
  const phones: Phone[] = [];
  const tv = new Phone();
  try {
    for (let i = 0; i < 9; i++) {
      const p = new Phone();
      phones.push(p);
      const r = await p.ask(i ? 'unirse' : 'crear', { name: `J${i}`, code: phones[0].code });
      assert.ok(r.ok);
    }
    await tv.ask('tv', { code: phones[0].code });
    phones[0].act({ type: 'start', minutes: 15 });
    await wait(200);

    const t0 = Date.now();
    let crashes = 0;
    while (Date.now() - t0 < 60000 && tv.view!.phase !== 'podium') {
      phones[Math.floor(Math.random() * 9)].play();
      if (Math.random() < 0.02) {
        const p = phones[Math.floor(Math.random() * 9)];
        p.s.disconnect();
        setTimeout(() => p.s.connect(), 150 + Math.random() * 500);
      }
      if (crashes < 2 && Date.now() - t0 > 6000 * (crashes + 1)) {
        crashes++;
        const before = new Map(tv.view!.players.map((p) => [p.name, p.score]));
        const turn = tv.view!.turn?.n ?? 0;
        server.kill('SIGKILL');
        await wait(300);
        await start();
        for (let i = 0; i < 80 && !(tv.s.connected && tv.view!.players.every((p) => p.connected)); i++) await wait(50);
        const after = tv.view!;
        assert.equal(after.players.length, 9);
        assert.ok(after.players.every((p) => p.connected), 'vuelven los 9');
        // Como mucho se pierde el turno que estaba en juego.
        for (const p of after.players) assert.ok(Math.abs(p.score - before.get(p.name)!) <= 900, `${p.name}: ${before.get(p.name)} → ${p.score}`);
        assert.ok((after.turn?.n ?? turn) >= turn - 1, 'no retrocede más de un turno');
      }
      await wait(15);
    }
    assert.equal(crashes, 2);
    assert.equal(tv.view!.phase, 'podium');
    assert.match(log, /partida recuperada \(juego/);
    assert.doesNotMatch(log, /atascada|error/i);
    // Al volver tras una publicación, cada pantalla sabe si la suya es la de antes.
    assert.equal(tv.version, await buildOf('dist'));

    // Mismo nombre desde otro navegador: recupera el puesto si estaba fuera.
    await wait(700); // que no quede ninguna reconexión pendiente de las de arriba
    phones[3].s.disconnect();
    await wait(200);
    const other = new Phone();
    phones.push(other);
    assert.ok((await other.ask('unirse', { name: 'j3', code: tv.code })).ok);
    assert.equal(other.view!.me, phones[3].view!.me);
    assert.equal((await other.ask('volver', { code: 'ZZZZ', token: 'x', backup: 'basura' })).gone, true);
  } finally {
    [...phones, tv].forEach((p) => p.s.disconnect());
    server.kill('SIGKILL');
  }
});

test('una caída en el primer turno no devuelve a la sala, y manda la copia más nueva aunque llegue después', async () => {
  await start('0.35');
  const phones: Phone[] = [];
  const until = async (ok: () => boolean, what: string) => { for (let i = 0; i < 200 && !ok(); i++) await wait(25); assert.ok(ok(), what); };
  try {
    for (let i = 0; i < 4; i++) {
      phones.push(new Phone());
      assert.ok((await phones[i].ask(i ? 'unirse' : 'crear', { name: `K${i}`, code: phones[0].code })).ok);
    }
    await wait(100);
    const old = phones[1].backup;
    phones[0].act({ type: 'start', minutes: 15 });
    await until(() => phones.every((p) => p.view!.phase !== 'lobby' && p.backup !== old), 'empieza');
    // Quien trae la copia de cuando aún era una sala vuelve antes que nadie.
    phones.forEach((p) => p.s.disconnect());
    server.kill('SIGKILL');
    await wait(200);
    await start('0.35');
    phones[1].backup = old;
    phones[1].view = null;
    phones[1].s.connect();
    await until(() => phones[1].view?.phase === 'lobby', 'con la copia vieja se ve la sala');
    for (const i of [0, 2, 3]) phones[i].s.connect();
    await until(() => phones.every((p) => p.view!.phase === 'landed' && p.view!.players.every((x) => x.connected)), 'la copia nueva recupera la partida para todos');
    await until(() => phones.every((p) => p.view!.phase === 'spin' && p.view!.turn!.n === 1), 'y sigue por el primer turno');
    // Con la partida ya en marcha, una copia no la cambia.
    phones[2].s.disconnect();
    phones[2].s.connect();
    await until(() => phones[2].s.connected && phones[0].view!.players.every((x) => x.connected), 'vuelve');
    assert.notEqual(phones[2].view!.phase, 'lobby');
    assert.equal(log.match(/partida recuperada/g)!.length >= 2, true);
  } finally {
    phones.forEach((p) => p.s.disconnect());
    server.kill('SIGKILL');
  }
});
