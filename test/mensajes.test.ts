process.env.TIME_SCALE = '0.002';
import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { ChatMessage, ChatRow, Rivalry, Session } from '../shared/types.ts';
import { snippet } from '../shared/buscar.ts';
import { mentioned, parts, typingAt, withNames } from '../shared/menciones.ts';
import { soon, world, type User } from './ayuda.ts';

const w = await world();
let n = 0;
const say = async (u: User, chat: string, body: string, more = {}): Promise<ChatMessage> => {
  const r = await u.ask('chat:enviar', { chat, kind: 'texto', body, key: `k${n++}`, ...more });
  assert.equal(r.ok, true, r.error);
  return r.message;
};
const row = async (u: User, chat: string) => ((await u.ask('chats')).chats as ChatRow[]).find((c) => c.id === chat)!;
const group = async (owner: User, name: string, who: User[]) => (await owner.ask('chat:grupo', { name, people: who.map((x) => x.me.id) })).chat as string;

test('menciones: solo gente del chat, sin confundir correos ni alias parecidos', () => {
  const people = [{ id: '1', alias: 'lola', name: 'Mamá Lola' }, { id: '2', alias: 'lola72', name: 'Lola' }];
  assert.deepEqual(mentioned('@lola72 y (@LOLA), oye', people), ['2', '1']);
  assert.deepEqual(mentioned('yo@lola.com @nadie @lola7 @@lola lola', people), []);
  assert.equal(withNames('¡@lola72! ven con @nadie', people), '¡@Lola! ven con @nadie');
  assert.deepEqual(parts('hola', people), ['hola']);
  assert.deepEqual(typingAt('oye @lo', 7), { from: 4, q: 'lo' });
  assert.deepEqual(typingAt('@', 1), { from: 0, q: '' });
  assert.equal(typingAt('yo@lo', 5), null);
  assert.equal(typingAt('@lola ven', 9), null);
});

test('recorte: enseña el sitio donde está lo buscado', () => {
  const s = snippet('El sábado que viene hacemos la cena y después llevo el flan de Mamá', 'flan');
  assert.deepEqual(s, ['…y después llevo el ', 'flan', ' de Mamá']);
  assert.deepEqual(snippet('Mañana', 'manana'), ['', 'Mañana', '']);
  assert.deepEqual(snippet('🎉🎉 qué año', 'ano'), ['🎉🎉 qué ', 'año', '']);
  assert.deepEqual(snippet('Tío Ramón, en la esquina', 'esquina ramon'), ['Tío ', 'Ramón', ', en la ', 'esquina', ''], 'marca cada palabra, en el orden del texto');
  assert.deepEqual(snippet('nada de eso', 'xyz'), ['nada de eso']);
});

test('buscar: sin acentos, cada palabra, y solo lo que esa persona puede ver', async () => {
  const [ana, beto, caro, dina] = [await w.login('Ana'), await w.login('Beto'), await w.login('Caro'), await w.login('Dina')];
  await w.befriend(ana, beto); await w.befriend(ana, caro); await w.befriend(ana, dina);
  const chat = await group(ana, 'Cena', [beto, caro]);
  const dm = (await ana.ask('chat:con', { id: beto.me.id })).chat;
  const old = await say(beto, chat, 'El ÁRBOL de la Señora ya está');
  await say(caro, chat, 'arbol sin señora');
  await say(ana, dm, 'compra el árbol, 100% natural');
  const find = async (u: User, q: string, chat?: string) => ((await u.ask('chat:buscar', { q, chat })).found as ChatMessage[]).map((m) => m.body);
  assert.deepEqual(await find(ana, 'arbol'), ['compra el árbol, 100% natural', 'arbol sin señora', 'El ÁRBOL de la Señora ya está'], 'lo último primero');
  assert.deepEqual(await find(ana, 'senora esta'), ['El ÁRBOL de la Señora ya está'], 'en cualquier orden y con todas las palabras');
  assert.deepEqual(await find(ana, 'árbol', dm), ['compra el árbol, 100% natural']);
  assert.deepEqual(await find(ana, '0% nat'), ['compra el árbol, 100% natural'], 'los comodines son letras');
  assert.deepEqual([await find(ana, '%%'), await find(ana, 'a')], [[], []]);
  assert.deepEqual(await find(caro, 'natural'), [], 'lo privado de otras personas no sale');
  assert.deepEqual(await find(caro, 'natural', dm), []);
  await ana.ask('chat:editar', { chat, add: [dina.me.id] });
  assert.deepEqual(await find(dina, 'arbol'), [], 'quien entra después no encuentra lo de antes');
  await beto.ask('chat:borrar', { id: old.id });
  await ana.ask('amigos:cambiar', { op: 'bloquear', id: caro.me.id });
  assert.deepEqual(await find(ana, 'arbol', chat), [], 'ni lo borrado ni lo de quien bloqueó');
});

test('corregir: solo lo propio, durante una hora, y todos lo ven al momento', async () => {
  const [eli, fer, gus] = [await w.login('Eli'), await w.login('Fer'), await w.login('Gus')];
  await w.befriend(eli, fer); await w.befriend(eli, gus);
  const dm = (await eli.ask('chat:con', { id: fer.me.id })).chat;
  const m = await say(eli, dm, 'nos bemos a las 8');
  await say(fer, dm, 'ok', { reply: m.id });
  const fix = (u: User, body: string, id = m.id) => u.ask('chat:corregir', { id, body });
  const r = await fix(eli, 'nos vemos a las 8');
  assert.deepEqual([r.message.body, r.message.edited, r.message.at], ['nos vemos a las 8', true, m.at]);
  await soon();
  const got = fer.events.at(-1) as any;
  assert.deepEqual([got.kind, got.message.body, got.message.edited], ['cambio', 'nos vemos a las 8', true]);
  assert.equal((await fer.ask('chat:abrir', { chat: dm })).messages[1].reply.body, 'nos vemos a las 8', 'la cita también cambia');
  assert.equal((await fix(fer, 'jaja')).ok, false);
  assert.equal((await fix(eli, '   ')).ok, false);
  const pic = await eli.ask('chat:enviar', { chat: dm, kind: 'sticker', body: 'bola', key: 'st' });
  assert.equal((await fix(eli, 'x', pic.message.id)).ok, false, 'un sticker no se corrige');
  await w.db.query(`update messages set created_at = now() - interval '61 minutes' where id = $1`, [m.id]);
  assert.match((await fix(eli, 'tarde')).error, /una hora/);
  const late = await say(eli, dm, 'otra cosa');
  await fer.ask('amigos:cambiar', { op: 'bloquear', id: eli.me.id });
  assert.equal((await fix(eli, 'te cambio lo que lees', late.id)).ok, false, 'a quien te bloqueó no le llega nada');
});

test('menciones: avisan aunque el grupo esté en silencio, y al corregir se ponen al día', async () => {
  const [hana, ivan, jose] = [await w.login('Hana'), await w.login('Ivan'), await w.login('Jose')];
  await w.befriend(hana, ivan); await w.befriend(hana, jose);
  const chat = await group(hana, 'Banda', [ivan, jose]);
  for (const [u, id] of [[ivan, 'i'], [jose, 'j']] as const) {
    await u.ask('avisos', { endpoint: `https://fcm.googleapis.com/fcm/send/${id}`, keys: { p256dh: 'x', auth: 'y' } });
    await u.ask('chat:silenciar', { chat, on: true });
    u.s.emit('visible', false);
  }
  await soon(); w.pushed.length = 0;
  await say(hana, chat, 'hola a todos'); await soon();
  assert.equal(w.pushed.length, 0);
  assert.equal(((await ivan.ask('cuenta')) as Session).unread, 0);
  const m = await say(hana, chat, `@${ivan.me.alias} ven, y tú @${hana.me.alias} también`); await soon();
  assert.deepEqual(m.to, [ivan.me.id], 'nombrarse no cuenta');
  assert.deepEqual(w.pushed.map((p) => [p.endpoint.at(-1), JSON.parse(p.body).title, JSON.parse(p.body).body]), [['i', 'Hana te mencionó en Banda', '@Ivan ven, y tú @Hana también']]);
  assert.deepEqual([(await row(ivan, chat)).mention, (await row(jose, chat)).mention], [true, false]);
  assert.equal(((await ivan.ask('cuenta')) as Session).unread, 1, 'suma en el número aunque esté en silencio');
  await ivan.ask('chat:leido', { chat, id: m.id });
  assert.equal((await row(ivan, chat)).mention, false);
  const r = await hana.ask('chat:corregir', { id: m.id, body: `mejor @${jose.me.alias}` });
  assert.deepEqual(r.message.to, [jose.me.id]);
});

/** Hay un límite de cuentas nuevas por hora: las últimas pruebas comparten personas. */
let known: User[] = [];
test('fijar: van arriba, hasta cinco, y cada quien los suyos', async () => {
  const [kai, lia] = [await w.login('Kai'), await w.login('Lia')];
  known = [kai, lia];
  await w.befriend(kai, lia);
  const all: string[] = [];
  for (let i = 0; i < 6; i++) all.push(await group(kai, `G${i}`, [lia]));
  const pin = (chat: string, on = true) => kai.ask('chat:fijar', { chat, on });
  for (const c of all.slice(0, 5)) assert.equal((await pin(c)).ok, true);
  assert.equal((await pin(all[5])).ok, false);
  assert.equal((await pin(all[0])).ok, true, 'el que ya estaba no cuenta dos veces');
  const order = ((await kai.ask('chats')).chats as ChatRow[]).map((c) => c.name);
  assert.deepEqual(order, ['G4', 'G3', 'G2', 'G1', 'G0', 'G5']);
  assert.equal((await row(lia, all[0])).pinned, false);
  assert.equal((await pin(all[4], false)).ok, true);
  assert.equal((await pin(all[5])).ok, true);
});

test('llegar a un mensaje viejo trae todo lo que hay en medio, de una vez', async () => {
  const [mar, nil] = [await w.login('Mar'), await w.login('Nil')];
  known.push(mar);
  await w.befriend(mar, nil);
  const chat = (await mar.ask('chat:con', { id: nil.me.id })).chat;
  await w.db.query(`insert into messages (chat_id, user_id, kind, body) select $1, $2, 'texto', 'm' || i from generate_series(1, 300) i order by i`, [chat, mar.me.id]);
  const first = await nil.ask('chat:abrir', { chat });
  assert.deepEqual([first.messages.length, first.more], [40, true]);
  const [target] = await w.db.query(`select id from messages where chat_id = $1 and body = 'm20'`, [chat]);
  const back = await nil.ask('chat:abrir', { chat, before: first.messages[0].id, to: target.id });
  assert.deepEqual([back.messages[0].body, back.messages.at(-1).body, back.messages.length, back.more], ['m20', 'm260', 241, true]);
  const [top] = await w.db.query(`select min(id) id from messages where chat_id = $1`, [chat]);
  assert.equal((await nil.ask('chat:abrir', { chat, before: target.id, to: top.id })).more, false);
});

test('historia entre amistades: resultados, racha y solo si lo son', async () => {
  const [oto, pia, rui] = known;
  const see = async (a: User, b: User) => (await a.ask('amigos:historia', { id: b.me.id })).rivalry as Rivalry;
  assert.deepEqual(await see(oto, pia), { games: 0, streak: 0, last: [] });
  await w.game('H1', [[oto, 500], [pia, 100]]);
  await w.game('H2', [[pia, 700], [oto, 200]]);
  await w.game('H3', [[pia, 300], [rui, 250], [oto, 50]]);
  const r = await see(oto, pia);
  assert.deepEqual([r.games, r.streak, r.last.map((x) => [x.score, x.theirScore, x.players])], [3, -2, [[50, 300, 3], [200, 700, 2], [500, 100, 2]]]);
  assert.equal((await see(pia, oto)).streak, 2);
  assert.equal((await oto.ask('amigos:historia', { id: rui.me.id })).ok, false);
});
