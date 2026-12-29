process.env.TIME_SCALE = '0.002';
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { THEME_ICONS } from '../shared/impostor.ts';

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
/** Quien tiene la palabra ya dijo su pista en voz alta. */
const say = (room: R) => room.act(who(room, view(room, null).speaker!), { type: 'clue' });
function toVote(room: R) {
  for (const id of [...raw(room).order]) room.act(who(room, id), { type: 'seen' });
  while (phase(room) === 'clue') say(room);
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
/** Quien cayó dice su palabra, y el grupo contesta si era esa. */
function guess(room: R, id: string, ok: boolean) {
  assert.equal(phase(room), 'guess');
  room.act(who(room, id), { type: 'guess' });
  assert.equal(phase(room), 'verdict');
  for (const x of view(room, null).judges) if (phase(room) === 'verdict') room.act(who(room, x), { type: 'judge', value: ok });
  assert.equal(phase(room), 'close');
}

test('las palabras: dieciocho categorías con su dibujo, y sin repetir', () => {
  assert.equal(THEMES.length, 18);
  assert.equal(new Set(THEMES.map((x) => x.icon)).size, 18);
  assert.ok(THEMES.every((x) => (THEME_ICONS as readonly string[]).includes(x.icon)));
  const ids = THEMES.flatMap((x) => x.words.map((w) => w.id));
  assert.equal(new Set(ids).size, ids.length);
  assert.ok(ids.length >= 350);
  for (const theme of THEMES) {
    assert.ok(theme.words.length >= 14, `${theme.name}: pocas`);
    for (const w of theme.words) assert.ok(w.names[0].length <= 24, w.names[0]);
  }
});

test('la palabra no se le escapa a nadie: ni al impostor, ni a la TV, ni a quien llega tarde', () => {
  const room = start(6);
  const r = raw(room);
  const [bad] = r.impostors, crew = r.order.filter((x: string) => x !== bad);
  const late = room.join('Tarde', null);
  const clean = (id: string | null) => {
    const v = room.view(id);
    assert.equal(v.impostor!.word, null);
    // El dibujo de la categoría es el mismo para todas sus palabras: que haya una «pizza» en Comida no delata nada.
    assert.ok(!JSON.stringify({ ...v, impostor: { ...v.impostor!, theme: null } }).includes(JSON.stringify(r.secret.names[0])), `${phase(room)}: se ve la palabra`);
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
  // Ya la dijo: ahora sí se enseña, para que el grupo diga si era esa.
  room.act(who(room, bad), { type: 'guess' });
  assert.equal(phase(room), 'verdict');
  assert.equal(view(room, null).word, r.secret.names[0]);
  assert.ok(!room.onTheSpot(crew[0]));
  assert.deepEqual(view(room, bad).judges, crew, 'deciden quienes sabían la palabra');
  room.destroy();
});

test('nadie cambia de sitio: cada ronda abre una persona distinta y el turno corre hacia el mismo lado', () => {
  const room = start(6, 0);
  const seats = room.players.map((p) => p.id), first = new Set<string>();
  for (let i = 0; i < 12; i++) {
    const { order } = raw(room);
    const at = seats.indexOf(order[0]);
    assert.deepEqual(order, [...seats.slice(at), ...seats.slice(0, at)]);
    first.add(order[0]);
    room.act(room.players[0], { type: 'seen' });
    while (phase(room) !== 'close') fire(room);
    fire(room);
  }
  assert.ok(first.size >= 3, 'no abre siempre la misma persona');
  room.destroy();
});

test('las pistas se dicen por turnos, y solo pasa el turno quien lo tiene', () => {
  const room = start(4);
  const r = raw(room);
  for (const id of r.order.slice()) room.act(who(room, id), { type: 'seen' });
  assert.equal(phase(room), 'clue');
  const order = r.order.slice();
  room.act(who(room, order[1]), { type: 'clue' });
  assert.equal(r.clues.length, 0);
  // Lo que mande un teléfono con la página de antes no se enseña: aquí no se escribe.
  room.act(who(room, order[0]), { type: 'clue', value: 'escrita' } as any);
  assert.deepEqual(r.clues, [{ id: order[0], lap: 1, said: true }]);
  assert.equal(view(room, null).speaker, order[1]);
  room.act(who(room, order[0]), { type: 'clue' });
  assert.equal(r.clues.length, 1, 'tocar dos veces no se come el turno de nadie');
  // Si se le acaba el tiempo, la ronda sigue.
  fire(room);
  assert.deepEqual([r.clues[1].id, r.clues[1].said], [order[1], false]);
  // A quien se fue no se le espera.
  const gone = who(room, order[3]);
  room.setConnected(gone, false);
  while (phase(room) === 'clue') { assert.notEqual(view(room, null).speaker, gone.id); say(room); }
  assert.equal(phase(room), 'vote');
  assert.deepEqual(r.clues.map((c: any) => c.id), [...order, ...order]);
  room.destroy();
});

test('a quien se le va la señal cuando le toca se le espera un poco, y si vuelve no pierde su turno', (t) => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const pass = (ms: number) => t.mock.timers.tick(Math.ceil(ms * Number(process.env.TIME_SCALE)));
  const room = start(5);
  const r = raw(room);
  for (const id of r.order.slice()) room.act(who(room, id), { type: 'seen' });
  const [a, b] = r.order.map((id: string) => who(room, id));
  room.setConnected(a, false);
  pass(3000);
  assert.equal(view(room, null).speaker, a.id, 'se le espera');
  room.setConnected(a, true);
  pass(10_000);
  assert.equal(view(room, null).speaker, a.id, 'volvió: sigue siendo su turno');
  room.act(a, { type: 'clue' });
  room.setConnected(b, false);
  pass(6500);
  assert.notEqual(view(room, null).speaker, b.id, 'no vuelve: habla la siguiente persona');
  assert.equal(r.clues.at(-1).said, false);
  room.setConnected(b, true);
  while (phase(room) === 'clue') say(room);
  accuse(room, r.impostors);
  fire(room);
  const bad = who(room, r.impostors[0]);
  assert.equal(phase(room), 'guess');
  room.setConnected(bad, false);
  assert.equal(phase(room), 'guess', 'un parpadeo no le quita su última oportunidad');
  pass(6500);
  assert.equal(phase(room), 'close');
  room.destroy();
});

test('los puntos: descubierto, escondido y quien dice la palabra se lleva la ronda', () => {
  const room = start(5, 5);
  const score = () => Object.fromEntries(room.players.map((p) => [p.id, p.score]));
  // Lo descubren y no dice la palabra: cien para quien votó bien.
  let r = raw(room), bad = r.impostors[0];
  toVote(room); accuse(room, [bad]); fire(room);
  guess(room, bad, false);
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
  // Lo descubren pero la dice: doscientos para él y nada para los demás.
  fire(room); r = raw(room); [bad] = r.impostors;
  toVote(room); accuse(room, [bad]); fire(room);
  guess(room, bad, true);
  assert.deepEqual(view(room, null).guesses, { [bad]: true });
  for (const id of r.order) assert.equal(score()[id] - was[id], id === bad ? 200 : 0);
  assert.deepEqual(room.impostor!.best, { id: bad, word: r.secret.names[0] });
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
  // La última ronda vale el doble. Se quedó sin tiempo y nadie contesta: no la dijo.
  fire(room); r = raw(room); [bad] = r.impostors;
  assert.ok(view(room, null).double);
  toVote(room); accuse(room, [bad]); fire(room); fire(room);
  assert.equal(phase(room), 'verdict', 'aunque no tocara el botón, se pregunta al grupo');
  fire(room);
  for (const id of r.order) assert.equal(score()[id] - was[id], id === bad ? 0 : 200);
  fire(room);
  assert.equal(phase(room), 'podium');
  assert.ok(room.view(null).awards!.length >= 3);
  assert.ok(tell(room)!.lines.length >= 3);
  room.destroy();
});

test('el veredicto: decide la mayoría de quienes sabían la palabra, y en la duda gana quien adivina', () => {
  const room = start(5);
  const r = raw(room), [bad] = r.impostors, [a, b, c, d] = r.order.filter((x: string) => x !== bad);
  toVote(room); accuse(room, [bad]); fire(room);
  room.act(who(room, a), { type: 'guess' });
  assert.equal(phase(room), 'guess', 'solo la dice quien cayó');
  room.act(who(room, bad), { type: 'guess' });
  const judge = (id: string, value: unknown) => room.act(who(room, id), { type: 'judge', value } as any);
  judge(bad, true);
  judge(a, 'sí');
  assert.deepEqual(view(room, null).verdict, {}, 'quien adivina no se juzga');
  judge(a, false); judge(a, true); judge(b, false); judge(c, true);
  assert.deepEqual(view(room, bad).verdict, { [a]: true, [b]: false, [c]: true }, 'se puede cambiar de idea, y se ve lo que dice cada quien');
  assert.equal(phase(room), 'verdict', 'dos de cuatro todavía no son mayoría');
  // Se va quien faltaba: con lo dicho basta.
  room.setConnected(who(room, d), false);
  assert.equal(phase(room), 'close');
  assert.equal(who(room, bad).score, 200);
  room.destroy();

  const even = start(5), q = raw(even), [x] = q.impostors, crew = q.order.filter((id: string) => id !== x);
  toVote(even); accuse(even, [x]); fire(even);
  even.act(who(even, x), { type: 'guess' });
  for (const [i, id] of crew.entries()) even.act(who(even, id), { type: 'judge', value: i < 2 });
  assert.equal(phase(even), 'close');
  assert.equal(who(even, x).score, 200, 'dos y dos: la dijo');
  even.destroy();
});

test('desde ocho personas hay dos impostores, se conocen, cada quien señala a dos y adivinan a la vez', () => {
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
  // Se ponen de acuerdo y basta con que toque una.
  guess(room, y, true);
  assert.deepEqual([who(room, x).score, who(room, y).score, who(room, b).score], [200, 200, 0]);
  room.destroy();
});

test('irse, anular y quedarse sin gente', () => {
  const room = start(6);
  for (const id of raw(room).order.slice()) room.act(who(room, id), { type: 'seen' });
  // Sacan a quien habla: sigue la persona de detrás, y nadie pierde su turno.
  const host = room.players[0].id;
  say(room);
  let r = raw(room);
  const at = r.order.findIndex((x: string, i: number) => i >= r.turn && x !== host && !r.impostors.includes(x));
  while (r.turn < at) say(room);
  const [out, next] = [r.order[at], r.order[(at + 1) % 6]];
  room.act(room.players[0], { type: 'kick', id: out });
  assert.equal(view(room, null).speaker, next);
  while (phase(room) === 'clue') say(room);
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
  // A quien cayó se le va la señal: no se le espera.
  r = raw(room);
  const [bad] = r.impostors;
  toVote(room); accuse(room, [bad]); fire(room);
  assert.equal(phase(room), 'guess');
  room.setConnected(who(room, bad), false);
  fire(room);
  assert.equal(phase(room), 'close', 'si no vuelve, no se le pregunta a nadie');
  room.setConnected(who(room, bad), true);
  while (room.players.length > 2) room.act(room.players[0], { type: 'kick', id: room.players[room.players.length - 1].id });
  assert.equal(phase(room), 'lobby', 'con dos personas no se puede jugar, y vaciar la mesa no hace ganar a quien manda');
  assert.deepEqual([room.view(null).gone, room.view(null).forfeit], [[], false]);
  room.destroy();
});

test('un corte del servidor repite la ronda con otra palabra y sin perder puntos', () => {
  const room = start(5, 3);
  const [bad] = raw(room).impostors;
  toVote(room); accuse(room, [bad]); fire(room); guess(room, bad, false); fire(room);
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
  const room = start(5, 0);
  const times: Record<string, number> = {}, themes: string[] = [], words = new Set<string>();
  for (let i = 0; i < 12; i++) {
    const r = raw(room);
    times[r.impostors[0]] = (times[r.impostors[0]] ?? 0) + 1;
    themes.push(r.theme.name); words.add(r.secret.id);
    room.act(room.players[0], { type: 'seen' });
    while (phase(room) !== 'close') fire(room);
    if (i === 10) room.act(room.players[0], { type: 'last' });
    fire(room);
  }
  assert.equal(phase(room), 'podium');
  assert.equal(new Set(themes).size, 12, 'ninguna categoría se repite');
  assert.equal(words.size, 12);
  assert.ok(Math.max(...Object.values(times)) <= 5 && Object.keys(times).length >= 4, JSON.stringify(times));
  room.destroy();
});

test('se empieza entre cuatro y se puede seguir entre tres; con dos ya no hay a quién acusar', () => {
  const room = start(4, 5);
  for (const id of raw(room).order.slice()) room.act(who(room, id), { type: 'seen' });
  const { impostors, order } = raw(room), out = order.find((x: string) => !impostors.includes(x))!;
  room.quit(out);
  assert.deepEqual([phase(room), view(room, null).round, view(room, null).order.length], ['clue', 1, 3], 'quedan tres: la ronda sigue');
  while (phase(room) === 'clue') say(room);
  const [bad] = impostors;
  accuse(room, [bad]); fire(room); guess(room, bad, false);
  assert.deepEqual(raw(room).order.map((x: string) => who(room, x).score), raw(room).order.map((x: string) => (x === bad ? 0 : 100)));
  fire(room);
  assert.deepEqual([phase(room), view(room, null).order.length], ['secret', 3], 'la siguiente se reparte entre tres');
  // Se va otra persona a media ronda: esa no cuenta, y gana quien iba delante.
  const points = room.players.map((p) => p.score);
  toVote(room);
  const last = room.players.find((p) => p.id !== bad)!;
  room.quit(last.id);
  assert.deepEqual([phase(room), room.view(null).forfeit], ['podium', false]);
  assert.deepEqual(room.view(null).players.map((p) => [p.score, p.place]).sort(), [[0, 2], [100, 1]].sort());
  assert.ok(points.length === 3);
  assert.deepEqual(room.view(null).gone.map((p) => p.id), [out, last.id]);
  room.destroy();
});

test('quien llega con la partida empezada mira, y entra con la palabra siguiente', () => {
  const room = start(4, 5);
  const late = room.join('Tarde', null);
  assert.deepEqual([late.in, room.view(late.id).stake, view(room, late.id).order.includes(late.id)], [false, false, false]);
  // Se va sin haber jugado: no abandona nada.
  room.quit(late.id);
  assert.deepEqual([room.view(null).gone, room.players.length], [[], 4]);
  const other = room.join('Otra', null);
  while (phase(room) !== 'close') fire(room);
  fire(room);
  assert.deepEqual([other.in, room.view(other.id).stake, view(room, other.id).order.length], [true, true, 5]);
  room.destroy();
});

test('descubren a quien se escondía y se va sin intentar adivinar: la ronda se cobra igual', () => {
  for (const n of [4, 5]) {
    const room = start(n, 5), [bad] = raw(room).impostors, crew = raw(room).order.filter((x: string) => x !== bad);
    toVote(room); accuse(room, [bad]); fire(room);
    assert.equal(phase(room), 'guess');
    room.quit(bad);
    assert.equal(phase(room), 'close');
    assert.deepEqual(crew.map((x: string) => who(room, x).score), crew.map(() => 100));
    assert.deepEqual(view(room, null).impostors, [bad], 'se ve quién era');
    fire(room);
    assert.deepEqual([phase(room), view(room, null).order.length], ['secret', n - 1]);
    room.destroy();
  }
});

test('sin límite: ronda tras ronda hasta que quien manda diga cuál es la última; sin nadie jugando, se acaba sola', () => {
  const room = start(4, 0), [host, other] = room.players;
  const play = () => { toVote(room); accuse(room, raw(room).impostors); while (phase(room) !== 'close') fire(room); };
  const now = () => view(room, null);
  for (let n = 1; n <= 12; n++) {
    play();
    assert.deepEqual([now().round, now().total, now().double], [n, 0, false]);
    if (n < 12) fire(room);
  }
  room.act(other, { type: 'last' });
  assert.equal(now().total, 0, 'solo lo dice quien manda');
  room.act(host, { type: 'last' });
  assert.deepEqual([now().round, now().total, now().double], [12, 13, false]);
  fire(room);
  assert.equal(now().double, true, 'la última vale el doble');
  room.act(host, { type: 'last' });
  assert.equal(now().total, 13);
  play(); fire(room);
  assert.equal(phase(room), 'podium');
  room.act(host, { type: 'again' });
  room.act(host, { type: 'start' });
  const idle = () => { do fire(room); while (phase(room) !== 'close'); };
  idle(); fire(room);
  assert.equal(phase(room), 'secret', 'una ronda en blanco le pasa a cualquiera');
  play(); fire(room);
  idle(); fire(room);
  assert.equal(phase(room), 'secret', 'no fueron seguidas');
  idle(); fire(room);
  assert.equal(phase(room), 'podium');
  room.destroy();
  const five = start(4, 5);
  for (let n = 0; n < 3; n++) { do fire(five); while (phase(five) !== 'close'); fire(five); }
  assert.equal(phase(five), 'secret', 'con un número de rondas no se corta');
  five.destroy();
});
