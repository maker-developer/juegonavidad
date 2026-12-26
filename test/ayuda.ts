import { strict as assert } from 'node:assert';
import { createServer } from 'node:http';
import type { AddressInfo } from 'node:net';
import { after, before } from 'node:test';
import express from 'express';
import { Server, type Socket as Peer } from 'socket.io';
import { io as connect, type Socket } from 'socket.io-client';
import type { Account, ChatEvent, ChatMessage, Session, Trophy } from '../shared/types.ts';

/** Un servidor de cuentas de verdad con la base en memoria. Con TEST_DATABASE, contra un Postgres vacío. */
export async function world() {
  const { Accounts } = await import('../server/cuentas.ts');
  const { openDb } = await import('../server/db.ts');
  const { Room } = await import('../server/game.ts');
  const db = (await openDb(process.env.TEST_DATABASE ?? 'memoria'))!;
  const app = express();
  const http = createServer(app);
  const io = new Server(http, { maxHttpBufferSize: 1_200_000 });
  const rooms = new Map<string, any>();
  const mails = new Map<string, string>();
  const pushed: { endpoint: string; body: string }[] = [];
  const accounts = new Accounts(db, io, {
    photo: () => null, room: (c) => rooms.get(c), rooms: () => rooms.values(), mail: { send: async (to, code) => { mails.set(to, code); } }, google: null,
    push: (async (sub: any, body: string) => { pushed.push({ endpoint: sub.endpoint, body }); }) as any,
  });
  const peers: Peer[] = [];
  const open: Socket[] = [];
  const w = { db, app, accounts, rooms, pushed, url: '', login, befriend, game };
  before(async () => {
    await accounts.start();
    accounts.routes(app);
    io.on('connection', (s) => { peers.push(s); accounts.attach(s); });
    await new Promise<void>((ok) => http.listen(0, ok));
    w.url = `http://localhost:${(http.address() as AddressInfo).port}`;
  });
  after(() => { open.forEach((s) => s.close()); io.close(); setTimeout(() => process.exit(), 200).unref(); });

  async function login(name: string): Promise<User> {
    const email = `${name.toLowerCase()}@prueba.test`;
    const post = (path: string, body: object) => fetch(w.url + path, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
    await post('/api/codigo', { email });
    const r = await post('/api/entrar', { email, code: mails.get(email), name });
    assert.equal(r.status, 200);
    const cookie = r.headers.getSetCookie().find((c) => c.startsWith('sesion='))!.split(';')[0];
    const s = connect(w.url, { extraHeaders: { cookie }, transports: ['websocket'], forceNew: true });
    open.push(s);
    await new Promise<void>((ok) => s.on('connect', ok));
    const ask = (event: string, data: object = {}): Promise<any> => s.timeout(4000).emitWithAck(event, data);
    const events: ChatEvent[] = [];
    const earned: Trophy[] = [];
    s.on('chat', (e) => events.push(e));
    s.on('insignias', (t: Trophy[]) => earned.push(...t));
    const me = ((await ask('cuenta')) as Session).me as Account;
    const messages = () => events.flatMap((e) => (e.kind === 'mensaje' ? [e.message] : [])) as ChatMessage[];
    return { s, ask, events, earned, messages, me, cookie, peer: peers.find((p) => p.id === s.id)! };
  }
  async function befriend(a: User, b: User) {
    await a.ask('amigos:cambiar', { op: 'pedir', id: b.me.id });
    assert.equal((await b.ask('amigos:cambiar', { op: 'aceptar', id: a.me.id })).ok, true);
  }
  /** Una partida terminada, en el orden y con los puntos que se digan. */
  async function game(code: string, who: [User, number, Record<string, any>?][]) {
    const room = new Room(code, (r) => accounts.record(r)) as any;
    rooms.set(code, room);
    const seats = who.map(([u]) => { const p = room.join(u.me.name, null); room.link(p, u.me); return p; });
    room.act(seats[0], { type: 'start', minutes: 15, pack: 'mundo' });
    clearTimeout(room.timer);
    who.forEach(([, score, more = {}], i) => {
      const { log, ...stats } = more;
      Object.assign(seats[i], { score }); Object.assign(seats[i].stats, { asked: 3, right: 1 }, stats); Object.assign(seats[i].log, log ?? {});
    });
    room.phase = 'podium';
    accounts.record(room);
    await soon(180);
    clearTimeout(room.timer);
    return { room, seats };
  }
  return w;
}
export interface User {
  s: Socket; ask(event: string, data?: object): Promise<any>; events: ChatEvent[]; earned: Trophy[]; messages(): ChatMessage[]; me: Account; cookie: string;
  /** El otro lado de la conexión, para sentarle en una sala. */
  peer: Peer;
}
export const soon = (ms = 60) => new Promise((ok) => setTimeout(ok, ms));
