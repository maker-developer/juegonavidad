import { strict as assert } from 'node:assert';
import { test } from 'node:test';
import { CALL_MAX, type CallEvent, type ChatRow } from '../shared/types.ts';
import { BYTES, clock, type Crew } from '../shared/voz.ts';
import { soon, world, type User } from './ayuda.ts';

// La voz en vivo de los chats: quién está, el contador, lo que queda escrito y a quién se avisa.
const w = await world({ hush: 60, grace: 300, every: 40 });
const calls = (w.accounts as any).chat.calls;
let n = 0;
/** Alguien con su teléfono: lo que le cuentan de las charlas y de la voz. */
function ear(u: User) {
  const p = { ...u, tab: `t${++n}`, seen: [] as CallEvent[], crew: null as Crew | null, talk: [] as string[], heard: [] as string[], needed: false,
    enter: (chat: string, more: object = {}) => u.ask('charla:entrar', { chat, tab: p.tab, mic: true, ...more }),
    leave: (chat: string) => u.ask('charla:salir', { chat }),
    last: () => p.seen.at(-1)!,
    row: async (chat: string) => ((await u.ask('chats')).chats as ChatRow[]).find((c) => c.id === chat)!,
  };
  u.s.on('charla', (e) => p.seen.push(e));
  u.s.on('voz:gente', (c) => { p.crew = c; });
  u.s.on('voz:habla', (x) => p.talk.push(`${x.id}:${x.on}`));
  u.s.on('voz:trozo', (id) => p.heard.push(id));
  u.s.on('voz:hace-falta', (x) => { p.needed = x.on; });
  return p;
}
const enter = async (name: string) => ear(await w.login(name));
const chatOf = async (a: User, b: User) => (await a.ask('chat:con', { id: b.me.id })).chat as string;
async function group(name: string, owner: User, ...rest: User[]) { const r = await owner.ask('chat:grupo', { name, people: rest.map((u) => u.me.id) }); assert.equal(r.ok, true, r.error); return r.chat as string; }

test('entre dos: uno toca y ya está dentro, el otro entra, corre el contador y al colgar queda escrito', async () => {
  const [ana, leo, eva] = [await enter('Ana'), await enter('Leo'), await enter('Eva')];
  await w.befriend(ana, leo);
  const chat = await chatOf(ana, leo);
  assert.deepEqual([(await eva.enter(chat)).ok, (await eva.enter(chat)).over], [false, true], 'quien no es de la conversación no entra');
  assert.equal((await ana.enter('no existe')).ok, false);

  assert.equal((await ana.enter(chat)).ok, true);
  await soon(150);
  assert.deepEqual(leo.last(), { chat, ms: 0, live: { ms: 0, runs: false, people: [ana.me.id], away: [] } }, 'a solas el contador no corre');
  assert.deepEqual((await leo.row(chat)).live?.people, [ana.me.id]);
  const [card] = leo.messages();
  assert.deepEqual([card.kind, card.body, card.call], ['charla', 'Quiere hablar', { ms: 0, who: [ana.me.id], live: true }]);
  assert.equal((await leo.row(chat)).unread, 1);
  assert.equal(ana.messages().length, 1, 'también lo ve quien llamó');

  await leo.enter(chat, { mic: false });
  await soon(130);
  assert.deepEqual([ana.last().live!.people, ana.last().live!.runs], [[ana.me.id, leo.me.id], true]);
  assert.deepEqual([ana.crew!.at, ana.crew!.near, ana.crew!.ask], [chat, [], false], 'aunque estén en la misma casa, por un chat no se supone que se oyen');
  assert.deepEqual(ana.crew!.people.map((x) => [x.id, x.tab, x.mic]), [[ana.me.id, ana.tab, true], [leo.me.id, leo.tab, false]]);
  assert.equal((await leo.row(chat)).unread, 0, 'entrar es haberse enterado');
  // Silenciarse y hablar: lo ve quien está dentro, y nadie más.
  ana.s.emit('voz:habla', { on: true });
  leo.s.emit('voz:habla', { on: true });
  await soon();
  assert.deepEqual([leo.talk, eva.talk], [[`${ana.me.id}:true`], []], 'con el micrófono cerrado no se habla');
  ana.s.emit('voz:micro', { on: false });
  await soon();
  assert.deepEqual([leo.talk.at(-1), leo.crew!.people[0].mic], [`${ana.me.id}:false`, false]);
  // Si directo no se logra, la voz pasa por el servidor igual que en una sala.
  leo.s.emit('voz:micro', { on: true });
  ana.s.emit('voz:pide', { ids: [leo.me.id] });
  await soon();
  assert.equal(leo.needed, true);
  leo.s.emit('voz:trozo', Buffer.alloc(BYTES)); eva.s.emit('voz:trozo', Buffer.alloc(BYTES));
  ana.s.emit('voz:a', { to: leo.me.id, tab: leo.tab, d: 'hola' });
  await soon();
  assert.deepEqual([ana.heard, eva.heard], [[leo.me.id], []]);

  const both = Date.now();
  await leo.leave(chat);
  await soon();
  for (const p of [ana, leo]) assert.deepEqual([p.last().live, p.last().why], [null, 'fin'], 'entre dos, si uno cuelga se acabó');
  assert.ok(ana.last().ms > 200 && ana.last().ms < both, `${ana.last().ms}`);
  const done = ana.events.flatMap((e) => (e.kind === 'cambio' ? [e.message] : [])).at(-1)!;
  assert.deepEqual([done.id, done.body, done.call!.live, done.call!.who], [card.id, 'Hablaron 0:00', false, [ana.me.id, leo.me.id]]);
  assert.equal((await leo.row(chat)).live, null);
  assert.equal((await ana.ask('chat:borrar', { id: card.id })).ok, false, 'el registro no se borra');
  assert.equal((await leo.ask('chat:reaccion', { id: card.id, emoji: '❤️' })).ok, false);
});

test('nadie entra: avisa al teléfono, queda como pendiente y se cierra sola', async () => {
  const [mia, noa] = [await enter('Mia'), await enter('Noa')];
  await w.befriend(mia, noa);
  const chat = await chatOf(mia, noa);
  await w.db.query('insert into pushes values ($1, $2, $3)', ['https://fcm.googleapis.com/noa', noa.me.id, '{}']);
  noa.s.emit('visible', false);
  w.pushed.length = 0;
  // Quien toca sin querer y cuelga al momento no molesta a nadie.
  await mia.enter(chat);
  await mia.leave(chat);
  await soon(150);
  assert.equal(w.pushed.length + noa.messages().length, 0);
  assert.equal(noa.last().live, null);

  calls.t.alone = 300;
  await mia.enter(chat);
  await soon(150);
  const note = JSON.parse(w.pushed[0].body);
  assert.deepEqual([w.pushed.length, note.title, note.body, note.go, note.url, note.tag], [1, 'Mia', 'Quiere hablar', 'Entrar', `/?chat=${encodeURIComponent(chat)}`, `chat-${chat}`]);
  await soon(350);
  calls.t.alone = 300_000;
  assert.deepEqual([mia.last().live, mia.last().why], [null, 'solo']);
  const row = await noa.row(chat);
  assert.deepEqual([row.last!.body, row.last!.call, row.unread], ['Quiso hablar', { ms: 0, who: [mia.me.id], live: false }, 1]);
  assert.equal((await noa.ask('cuenta')).unread, 1);
  // Con la conversación silenciada no suena.
  await noa.ask('chat:silenciar', { chat, on: true });
  w.pushed.length = 0;
  await mia.enter(chat);
  await soon(150);
  assert.equal(w.pushed.length, 0);
  // Y sin amistad no hay charla: se corta en el momento.
  await noa.enter(chat);
  await mia.ask('amigos:cambiar', { op: 'quitar', id: noa.me.id });
  await soon();
  assert.equal(noa.last().live, null);
  assert.equal((await noa.enter(chat)).ok, false);
});

test('en un grupo se entra y se sale; a solas el contador espera', async () => {
  const [a, b, c, d] = [await enter('Abel'), await enter('Beto'), await enter('Cira'), await enter('Dora')];
  for (const x of [b, c, d]) await w.befriend(a, x);
  const chat = await group('Familia', a, b, c, d);
  // Dos tocan a la vez: es la misma charla y queda escrita una vez.
  await Promise.all([a.enter(chat), b.enter(chat)]);
  await c.enter(chat);
  await soon(160);
  assert.equal(d.last().live!.people.length, 3);
  assert.equal(d.messages().filter((m) => m.kind === 'charla').length, 1);
  await c.leave(chat); await b.leave(chat);
  await soon();
  const { ms, runs, people } = d.last().live!;
  assert.deepEqual([runs, people], [false, [a.me.id]]);
  await soon(200);
  await d.enter(chat);
  await soon();
  assert.ok(d.last().live!.runs && d.last().live!.ms < ms + 150, 'el rato a solas no cuenta');
  assert.equal(c.last().live!.people.length, 2, 'quien salió sigue viendo que hablan');

  // A quien sacan del grupo se le corta, y quien se va también.
  await c.enter(chat);
  await a.ask('chat:editar', { chat, remove: d.me.id });
  await soon();
  assert.deepEqual([a.last().live!.people, d.last().live!.people.includes(d.me.id)], [[a.me.id, c.me.id], false]);
  assert.equal((w.voices as any).halls.get(chat).seats.size, 2);
  assert.equal((await d.enter(chat)).ok, false);
  await c.ask('chat:salir', { chat });
  await soon();
  assert.deepEqual(a.last().live!.people, [a.me.id]);
  // No cabe más gente de la que aguanta un teléfono.
  const live = calls.live.get(chat);
  for (let i = 1; i < CALL_MAX; i++) live.seats.set(`x${i}`, { s: null, gone: 0 });
  assert.match((await b.enter(chat)).error, /12 personas/);
  assert.equal((await a.enter(chat)).ok, true, 'quien ya está sigue pudiendo volver');
  for (let i = 1; i < CALL_MAX; i++) live.seats.delete(`x${i}`);
  await a.leave(chat);
  await soon();
  const [last] = (await b.ask('chat:abrir', { chat })).messages.filter((m: any) => m.kind === 'charla');
  assert.deepEqual([last.call.who, last.call.live], [[a.me.id, b.me.id, c.me.id, d.me.id], false]);
  assert.match(last.body, /^Hablaron 0:0\d$/);
});

test('un corte de señal guarda el sitio, y un reinicio del servidor no pierde el contador', async () => {
  const [ana, leo] = [await enter('Rita'), await enter('Saul')];
  await w.befriend(ana, leo);
  const chat = await chatOf(ana, leo);
  await ana.enter(chat); await leo.enter(chat);
  await soon(150);
  leo.s.close();
  await soon();
  assert.deepEqual([ana.last().live!.people.length, ana.last().live!.away, ana.last().live!.runs], [2, [leo.me.id], true]);
  // Vuelve con otra conexión y todo sigue.
  const back = ear(await w.phone(leo.cookie));
  assert.equal((await back.enter(chat, { back: true })).ok, true);
  await soon(400);
  assert.deepEqual(ana.last().live!.away, []);
  // Se cae el servidor: quien vuelve primero encuentra la charla donde iba, con el sitio del otro guardado.
  const { ms } = calls.of(chat);
  calls.live.clear(); (w.voices as any).halls.clear();
  const r = await ana.enter(chat, { back: true });
  assert.deepEqual([r.live.people.length, r.live.away, r.live.runs], [2, [leo.me.id], true]);
  assert.ok(r.live.ms >= ms, `${r.live.ms} ${ms}`);
  assert.equal((await back.enter(chat, { back: true })).live.away.length, 0);
  // Quien no vuelve a tiempo se da por ido, y entre dos eso la termina. El contador no cuenta la espera.
  const before = calls.of(chat).ms;
  back.s.close();
  await soon(480);
  assert.deepEqual([ana.last().live, ana.last().why], [null, 'corte']);
  assert.ok(ana.last().ms < before + 120, `${ana.last().ms} ${before}`);
  const late = ear(await w.phone(leo.cookie));
  assert.deepEqual(await late.enter(chat, { back: true }), { ok: false, over: true }, 'volver tarde no abre otra');
  assert.equal(calls.of(chat), null);
  // Lejos del arranque no se recupera nada: lo que no está en marcha es que terminó.
  await ana.enter(chat); await late.enter(chat);
  await soon(120);
  calls.live.clear(); calls.born = 0;
  assert.equal((await ana.enter(chat, { back: true })).over, true);
  calls.born = Date.now();
  // Quien colgó sin señal lo dice al volver, desde su conexión nueva: a la otra persona no se la deja esperando.
  await ana.enter(chat); await late.enter(chat);
  late.s.close();
  await soon();
  const third = ear(await w.phone(leo.cookie));
  await third.leave(chat);
  await soon();
  assert.deepEqual([ana.last().live, ana.last().why], [null, 'fin']);
});

test('se habla en un solo sitio: otra charla, otro teléfono o la mesa de una sala', async () => {
  const [ana, leo, eva] = [await enter('Tina'), await enter('Ugo'), await enter('Vera')];
  await w.befriend(ana, leo); await w.befriend(ana, eva);
  const [one, all] = [await chatOf(ana, leo), await group('Trío', ana, leo, eva)];
  await ana.enter(one); await leo.enter(one);
  await ana.enter(all);
  await soon();
  assert.equal(leo.seen.filter((e) => e.chat === one).at(-1)!.live, null, 'al entrar en el grupo cuelga la otra');
  // Desde otro teléfono: la voz se va con el último, y el de antes no puede colgarla.
  const other = ear(await w.phone(ana.cookie));
  await other.enter(all);
  await leo.enter(all);
  await soon();
  assert.equal(ana.crew!.people.find((x) => x.id === ana.me.id)!.tab, other.tab, 'el de antes se entera');
  await ana.leave(all);
  ana.s.close();
  await soon();
  assert.deepEqual([leo.last().live!.people, leo.last().live!.away], [[ana.me.id, leo.me.id], []]);
  // Quien se pone a hablar en la mesa de una sala deja la charla.
  const { room, seats } = await w.game('CHRL', [[leo, 100], [eva, 50]]);
  const peer = leo.peer;
  peer.data = { code: 'CHRL', playerId: seats[0].id }; peer.join('CHRL');
  assert.equal((await leo.ask('voz:hola', { tab: leo.tab, mic: true })).ok, true);
  await soon();
  assert.deepEqual(other.last().live!.people, [ana.me.id]);
  assert.equal(leo.crew!.at, 'CHRL');
  // Y al revés: de la mesa a la charla.
  await leo.enter(all);
  await soon();
  assert.equal(leo.crew!.at, all);
  assert.equal((w.voices as any).halls.has('CHRL'), false);
  room.destroy();
  await other.leave(all); await leo.leave(all);
});

test('si nadie dice nada en mucho rato se cierra; mientras alguien habla, no', async () => {
  const [ana, leo] = [await enter('Yara'), await enter('Zoe')];
  await w.befriend(ana, leo);
  const chat = await chatOf(ana, leo);
  await ana.enter(chat); await leo.enter(chat);
  ana.s.emit('voz:habla', { on: true });
  await soon();
  calls.t.silence = 250;
  await soon(400);
  assert.ok(calls.of(chat), 'sigue hablando');
  ana.s.emit('voz:habla', { on: false });
  await soon(400);
  calls.t.silence = 1_800_000;
  assert.deepEqual([ana.last().live, ana.last().why], [null, 'silencio']);
  // Abrir y cerrar sin parar no llena de avisos a nadie.
  let r;
  for (let i = 0; i < 7; i++) { r = await ana.enter(chat); await ana.leave(chat); }
  assert.match(r.error, /Espera/);
});

test('el contador se lee como en una llamada', () => {
  assert.deepEqual([0, 7_900, 754_000, 3_723_000, -5].map(clock), ['0:00', '0:07', '12:34', '1:02:03', '0:00']);
});
