process.env.TIME_SCALE = '0.002';
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { CLUE_MAX, clueFault, sameSecret } from '../shared/pistas.ts';

const { Room } = await import('../server/game.ts');
const { THEMES } = await import('../server/impostor/palabras.ts');
const { tell } = await import('../server/tabla.ts');

type R = InstanceType<typeof Room>;
/** Una sala con los relojes parados: cada prueba decide cuándo se acaba el tiempo. */
function start(n: number, rounds = 3, rnd?: () => number) {
  const room: R = new Room('TEST', () => {}, rnd);
  for (let i = 0; i < n; i++) room.join(`J${i}`, null);
  (room as any).arm = function (ms: number) { this.stop(); this.endsAt = Date.now() + ms; this.timer = setTimeout(() => {}, 1e8); this.timer.unref(); };
  room.act(room.players[0], { type: 'start', game: 'impostor', rounds });
  return room;
}
const fire = (room: R) => (room as any).fire();
const raw = (room: R) => (room.impostor as any).r;
const phase = (room: R): string => room.phase;
const who = (room: R, id: string) => room.get(id)!;
const view = (room: R, id: string | null) => room.view(id).impostor!;
const LETTER = 'abcdefghijklmnopqrstuvwxyz';
/** Una palabra inventada que nunca estorba. */
let k = 0;
const word = () => { k++; return `zu${LETTER[k % 26]}${LETTER[Math.floor(k / 26) % 26]}xi`; };
function toVote(room: R) {
  for (const id of [...raw(room).order]) room.act(who(room, id), { type: 'seen' });
  while (phase(room) === 'clue') room.act(who(room, view(room, null).speaker!), { type: 'clue', value: word() });
  assert.equal(phase(room), 'vote');
}
/** Todos señalan a los mismos; esas personas, a quien toque. */
function accuse(room: R, ids: string[]) {
  const r = raw(room);
  for (const id of [...r.order]) {
    const rest = r.order.filter((x: string) => x !== id && !ids.includes(x));
    room.act(who(room, id), { type: 'accuse', ids: [...ids.filter((x) => x !== id), ...rest].slice(0, r.impostors.length) });
  }
  assert.equal(phase(room), 'tally');
  fire(room);
  assert.equal(phase(room), 'unmask');
}

test('las palabras: dieciocho categorías, sin repetir y sin que dos se confundan', () => {
  assert.equal(THEMES.length, 18);
  assert.equal(new Set(THEMES.map((x) => x.icon)).size, 18);
  const ids = THEMES.flatMap((x) => x.words.map((w) => w.id));
  assert.equal(new Set(ids).size, ids.length);
  assert.ok(ids.length >= 350);
  for (const theme of THEMES) {
    assert.ok(theme.words.length >= 14, `${theme.name}: pocas`);
    for (const h of theme.hints) assert.equal(clueFault(h, null, []), null, h);
    for (const w of theme.words) {
      assert.ok(w.names[0].length <= 24, w.names[0]);
      for (const n of w.names) {
        assert.ok(sameSecret(n, w.names), n);
        assert.ok(clueFault(n, w.names, []), `«${n}» no puede ser pista`);
        for (const o of theme.words) if (o !== w) assert.ok(!sameSecret(n, o.names, theme.words.filter((x) => x !== o).flatMap((x) => x.names)), `«${n}» vale por «${o.names[0]}»`);
      }
    }
  }
});

test('qué pista vale y qué palabra se da por buena', () => {
  const cat = ['gato'];
  assert.equal(clueFault('  ', cat, []), 'vacia');
  assert.equal(clueFault('muy listo', cat, []), 'varias');
  for (const w of ['gato', 'Gatos', 'GATA', 'gatito']) assert.equal(clueFault(w, cat, []), 'palabra', w);
  assert.equal(clueFault('bigotes', cat, ['Bigote']), 'repetida');
  assert.equal(clueFault('maúlla', cat, ['bigote']), null);
  assert.equal(clueFault('soldado', ['sol'], []), null);
  assert.equal(clueFault('crédito', ['tarjeta de crédito'], []), 'palabra');
  assert.ok(sameSecret('El Avión', ['avión']) && sameSecret('elefnte', ['elefante']) && sameSecret('celulares', ['teléfono', 'móvil', 'celular']));
  assert.ok(!sameSecret('pato', ['gato']) && !sameSecret('', ['gato']) && !sameSecret('mano', ['mono']));
});

test('la palabra no se le escapa a nadie: ni al impostor, ni a la TV, ni a quien llega tarde', () => {
  const room = start(6);
  const r = raw(room);
  const [bad] = r.impostors, crew = r.order.filter((x: string) => x !== bad);
  const late = room.join('Tarde', null);
  const clean = (id: string | null) => {
    const v = room.view(id);
    assert.equal(v.impostor!.word, null);
    assert.ok(!JSON.stringify(v).includes(JSON.stringify(r.secret.names[0])), `${phase(room)}: se ve la palabra`);
    if (id !== bad) assert.equal(v.impostor!.mine?.guilty ?? false, false);
  };
  const all = () => { clean(null); clean(bad); clean(late.id); };
  all();
  assert.deepEqual(view(room, crew[0]).mine, { guilty: false, names: r.secret.names, mates: [] });
  assert.equal(view(room, late.id).mine, null);
  toVote(room);
  all();
  assert.equal(view(room, crew[0]).impostors, null);
  room.act(late, { type: 'accuse', ids: [bad] });
  assert.equal(r.votes.size, 0, 'quien llegó tarde no vota');
  room.act(who(room, crew[0]), { type: 'accuse', ids: [bad] });
  assert.equal(view(room, crew[1]).votes, null, 'el voto es secreto');
  assert.deepEqual(view(room, crew[1]).sealed, [crew[0]]);
  for (const id of r.order.slice()) room.act(who(room, id), { type: 'accuse', ids: [id === bad ? crew[0] : bad] });
  assert.equal(phase(room), 'tally');
  assert.equal(view(room, null).impostors, null, 'primero los votos, luego quién era');
  all();
  fire(room);
  assert.deepEqual(view(room, null).impostors, [bad]);
  all();
  fire(room);
  assert.equal(phase(room), 'guess');
  assert.ok(room.onTheSpot(crew[0]), 'nadie le sopla');
  all();
  room.act(who(room, bad), { type: 'guess', value: 'ninguna' });
  assert.equal(phase(room), 'close');
  assert.equal(view(room, null).word, r.secret.names[0]);
  room.destroy();
});

test('las pistas van por turnos: una palabra, sin decir la secreta ni repetir', () => {
  const room = start(4);
  const r = raw(room);
  for (const id of r.order.slice()) room.act(who(room, id), { type: 'seen' });
  assert.equal(phase(room), 'clue');
  const order = r.order.slice();
  const good = order.find((x: string) => !r.impostors.includes(x))!;
  while (view(room, null).speaker !== good) room.act(who(room, view(room, null).speaker!), { type: 'clue', value: word() });
  const n = r.clues.length;
  room.act(who(room, good), { type: 'clue', value: r.secret.names[0] });
  room.act(who(room, good), { type: 'clue', value: 'dos palabras' });
  room.act(who(room, order.find((x: string) => x !== good)!), { type: 'clue', value: word() });
  if (n) room.act(who(room, good), { type: 'clue', value: r.clues[0].text });
  assert.equal(r.clues.length, n);
  room.act(who(room, good), { type: 'clue', value: `${word()}${'a'.repeat(40)}` });
  assert.equal(r.clues[n].text.length, CLUE_MAX);
  // Quien se calla pierde su turno y la ronda sigue.
  const quiet = view(room, null).speaker;
  if (phase(room) === 'clue') { fire(room); assert.deepEqual([r.clues[n + 1].id, r.clues[n + 1].text], [quiet, null]); }
  // A quien se fue no se le espera.
  const gone = who(room, order.find((x: string) => x !== view(room, null).speaker)!);
  room.setConnected(gone, false);
  while (phase(room) === 'clue') { assert.notEqual(view(room, null).speaker, gone.id); room.act(who(room, view(room, null).speaker!), { type: 'clue', value: word() }); }
  assert.equal(phase(room), 'vote');
  assert.equal(r.clues.length, 8);
  assert.deepEqual(r.clues.map((c: any) => c.id), [...order, ...order]);
  room.destroy();
});

test('los puntos: descubierto, escondido y el que adivina se lleva la ronda', () => {
  const room = start(5, 5);
  const score = () => Object.fromEntries(room.players.map((p) => [p.id, p.score]));
  // Lo descubren y no adivina: cien para quien votó bien.
  let r = raw(room), bad = r.impostors[0];
  toVote(room); accuse(room, [bad]); fire(room);
  room.act(who(room, bad), { type: 'guess', value: 'nada de eso' });
  for (const id of r.order) assert.equal(score()[id], id === bad ? 0 : 100);
  let was = score();
  // Votan a otra persona: trescientos para él, y a la otra le queda la mala fama.
  fire(room); r = raw(room); [bad] = r.impostors;
  const poor = r.order.find((x: string) => x !== bad)!;
  const accused = who(room, poor).stats.accused;
  toVote(room); accuse(room, [poor]);
  assert.deepEqual(view(room, null).caught, []);
  fire(room);
  assert.equal(phase(room), 'close', 'sin nadie descubierto no hay nada que adivinar');
  assert.equal(score()[bad] - was[bad], 300);
  assert.ok(who(room, poor).stats.accused > accused);
  was = score();
  // Lo descubren pero adivina: doscientos para él y nada para los demás.
  fire(room); r = raw(room); [bad] = r.impostors;
  toVote(room); accuse(room, [bad]); fire(room);
  room.act(who(room, bad), { type: 'guess', value: r.secret.names[r.secret.names.length - 1].toUpperCase() });
  for (const id of r.order) assert.equal(score()[id] - was[id], id === bad ? 200 : 0);
  was = score();
  // Empate a votos: la duda le favorece, pero quien acertó cobra.
  fire(room); r = raw(room); [bad] = r.impostors;
  toVote(room);
  const [a, b, c, d] = r.order.filter((x: string) => x !== bad);
  for (const [x, y] of [[a, bad], [b, bad], [c, d], [d, c], [bad, c]]) room.act(who(room, x), { type: 'accuse', ids: [y] });
  fire(room); fire(room);
  assert.equal(phase(room), 'close');
  assert.deepEqual([a, b, c, d, bad].map((x) => score()[x] - was[x]), [100, 100, 0, 0, 300]);
  was = score();
  // La última ronda vale el doble.
  fire(room); r = raw(room); [bad] = r.impostors;
  assert.ok(view(room, null).double);
  toVote(room); accuse(room, [bad]); fire(room); fire(room);
  for (const id of r.order) assert.equal(score()[id] - was[id], id === bad ? 0 : 200);
  fire(room);
  assert.equal(phase(room), 'podium');
  assert.ok(room.view(null).awards!.length >= 3);
  assert.ok(tell(room)!.lines.length >= 3);
  room.destroy();
});

test('desde ocho personas hay dos impostores, se conocen y cada quien señala a dos', () => {
  const room = start(9);
  const r = raw(room);
  const [x, y] = r.impostors;
  assert.equal(r.impostors.length, 2);
  assert.deepEqual([view(room, x).mine!.mates, view(room, y).mine!.mates], [[y], [x]]);
  toVote(room);
  const [a, b] = r.order.filter((id: string) => !r.impostors.includes(id));
  room.act(who(room, a), { type: 'accuse', ids: [x] });
  room.act(who(room, a), { type: 'accuse', ids: [x, x] });
  room.act(who(room, a), { type: 'accuse', ids: [a, x] });
  assert.equal(r.votes.size, 0, 'hacen falta dos personas distintas, y ninguna es una misma');
  accuse(room, [x, y]);
  assert.deepEqual(view(room, null).caught, [x, y]);
  fire(room);
  room.act(who(room, x), { type: 'guess', value: r.secret.names[0] });
  assert.equal(phase(room), 'guess', 'falta la otra persona');
  assert.deepEqual([Object.keys(view(room, y).guesses), Object.keys(view(room, null).guesses)], [[], []], 'lo que escribió una no se lo chiva a la otra');
  room.act(who(room, y), { type: 'guess', value: 'ni idea' });
  assert.deepEqual([who(room, x).score, who(room, y).score, who(room, b).score], [200, 0, 100]);
  room.destroy();
});

test('irse, anular y quedarse sin gente', () => {
  const room = start(6);
  for (const id of raw(room).order.slice()) room.act(who(room, id), { type: 'seen' });
  // Sacan a quien habla: sigue la persona de detrás, y nadie pierde su turno.
  const host = room.players[0].id;
  room.act(who(room, view(room, null).speaker!), { type: 'clue', value: word() });
  let r = raw(room);
  const at = r.order.findIndex((x: string, i: number) => i >= r.turn && x !== host && !r.impostors.includes(x));
  while (r.turn < at) room.act(who(room, view(room, null).speaker!), { type: 'clue', value: word() });
  const [out, next] = [r.order[at], r.order[(at + 1) % 6]];
  room.act(room.players[0], { type: 'kick', id: out });
  assert.equal(view(room, null).speaker, next);
  while (phase(room) === 'clue') room.act(who(room, view(room, null).speaker!), { type: 'clue', value: word() });
  assert.equal(r.clues.length, 10);
  // Anular reparte otra palabra en la misma ronda.
  const old = r.secret.id;
  room.act(room.players[0], { type: 'annul' });
  assert.equal(phase(room), 'secret');
  assert.equal(view(room, null).round, 1);
  assert.notEqual(raw(room).secret.id, old);
  // Se va el impostor: la ronda se reparte otra vez, sin gastarla.
  if (raw(room).impostors[0] !== host) {
    room.act(room.players[0], { type: 'kick', id: raw(room).impostors[0] });
    assert.deepEqual([phase(room), view(room, null).round], ['secret', 1]);
  }
  while (room.players.length > 2) room.act(room.players[0], { type: 'kick', id: room.players[room.players.length - 1].id });
  assert.equal(phase(room), 'podium', 'con dos personas no se puede jugar');
  room.destroy();
});

test('un corte del servidor repite la ronda con otra palabra y sin perder puntos', () => {
  const room = start(5, 3);
  const [bad] = raw(room).impostors;
  toVote(room); accuse(room, [bad]); fire(room); fire(room); fire(room);
  assert.equal(view(room, null).round, 2);
  const before = raw(room).secret.id;
  const points = room.players.map((p) => p.score);
  toVote(room);
  const copy = Room.restore(JSON.parse(JSON.stringify(room.saved)), () => {});
  (copy as any).arm = (room as any).arm;
  assert.equal(view(copy, null).order.length, 0);
  assert.ok(copy.used.has(before));
  for (const p of copy.players) copy.setConnected(p, true);
  fire(copy);
  assert.deepEqual([phase(copy), view(copy, null).round, copy.players.map((p) => p.score)], ['secret', 2, points]);
  assert.notEqual(raw(copy).secret.id, before);
  room.destroy(); copy.destroy();
});

test('cuatro personas por lo menos, y ser impostor se reparte', () => {
  const few: R = new Room('TEST', () => {});
  for (let i = 0; i < 3; i++) few.join(`J${i}`, null);
  few.act(few.players[0], { type: 'start', game: 'impostor' });
  assert.equal(phase(few), 'lobby');
  assert.equal(few.view(few.players[0].id).canStart, false);
  few.destroy();
  const room = start(5, 12);
  const times: Record<string, number> = {}, themes: string[] = [], words = new Set<string>();
  for (let i = 0; i < 12; i++) {
    const r = raw(room);
    times[r.impostors[0]] = (times[r.impostors[0]] ?? 0) + 1;
    themes.push(r.theme.name); words.add(r.secret.id);
    while (phase(room) !== 'close') fire(room);
    fire(room);
  }
  assert.equal(phase(room), 'podium');
  assert.equal(new Set(themes).size, 12, 'ninguna categoría se repite');
  assert.equal(words.size, 12);
  assert.ok(Math.max(...Object.values(times)) <= 5 && Object.keys(times).length >= 4, JSON.stringify(times));
  room.destroy();
});

test('una partida entera de robots llega al podio', async () => {
  const room: R = new Room('TEST', () => {});
  room.join('Alejandro', null);
  room.act(room.players[0], { type: 'start', game: 'impostor', rounds: 3 });
  assert.ok(room.players.length >= 4);
  for (let i = 0; i < 400 && phase(room) !== 'podium'; i++) await new Promise((r) => setTimeout(r, 10));
  assert.equal(phase(room), 'podium');
  assert.ok(room.players.some((p) => p.score > 0));
  room.destroy();
});
