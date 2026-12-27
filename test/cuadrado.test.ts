process.env.TIME_SCALE = '0.002';
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { inPairs, mate, rank, seatsFor, sideOf, SIGNS, square, suit } from '../shared/cuadrado.ts';

const { Room } = await import('../server/game.ts');
const { trade } = await import('../server/cuadrado/robot.ts');

type R = InstanceType<typeof Room>;
const dice = (seed: number) => () => (seed = (seed * 16807) % 2147483647) / 2147483647;
const told: { event: string; data: any }[] = [];
/** Una sala con los relojes parados: cada prueba decide cuándo se acaba el tiempo. */
function start(n: number, extra: object = {}, rnd: () => number = dice(11)) {
  const room: R = new Room('TEST', () => {}, rnd, (_r, event, data) => told.push({ event, data }));
  freeze(room);
  for (let i = 0; i < n; i++) room.join(`J${i}`, null);
  room.act(room.players[0], { type: 'start', game: 'cuadrado', ...extra });
  return room;
}
function freeze(room: R) { (room as any).arm = function (ms: number) { this.stop(); this.endsAt = Date.now() + ms; this.timer = setTimeout(() => {}, 1e8); this.timer.unref(); }; (room as any).later = () => {}; }
const fire = (room: R) => (room as any).fire();
const game = (room: R) => room.cuadrado as any;
const raw = (room: R) => game(room).h;
const phase = (room: R): string => room.phase;
const view = (room: R, id: string | null = null) => room.view(id).cuadrado!;
const seat = (room: R, i: number) => room.get(view(room).seats[i])!;
/** Hasta que se destapa la primera mesa. */
const open = (room: R) => { if (phase(room) === 'sign') fire(room); assert.equal(phase(room), 'swap'); return room; };
const ACES = [0, 13, 26, 39], KINGS = [12, 25, 38, 51];
/** Reparte lo que haga falta: las manos que se digan, y el resto con cartas que no casan. */
function hold(room: R, hands: Record<number, number[]>, table?: number[]) {
  const h = raw(room), used = new Set([...Object.values(hands).flat(), ...(table ?? [])]);
  const spare = Array.from({ length: 52 }, (_, i) => i).filter((c) => !used.has(c)).sort((a, b) => (a % 13) - (b % 13));
  const odd = () => { const out: number[] = []; for (const c of spare) if (out.length < 4 && !out.some((x) => rank(x) === rank(c))) out.push(c); for (const c of out) spare.splice(spare.indexOf(c), 1); return out; };
  h.hands = h.hands.map((_: number[], i: number) => hands[i] ?? odd());
  h.table = table ?? odd();
  h.deck = spare; h.pile = [];
}
const all = (room: R) => { const h = raw(room); return [...h.hands.flat(), ...h.table, ...h.deck, ...h.pile].sort((a: number, b: number) => a - b); };

test('las cartas y los puestos', () => {
  assert.equal(suit(0), 'picas'); assert.equal(suit(51), 'diamantes'); assert.equal(rank(52), 0);
  assert.ok(square(ACES)); assert.ok(!square([0, 13, 26, 1])); assert.ok(!square([0, 13, 26]));
  assert.deepEqual([0, 1, 2, 3].map((s) => sideOf(true, s)), [0, 0, 1, 1]);
  assert.deepEqual([0, 1, 2].map((s) => sideOf(false, s)), [0, 1, 2]);
  assert.deepEqual([0, 1, 2, 3].map(mate), [1, 0, 3, 2]);
  assert.deepEqual([1, 2, 3, 4, 5, 6, 12].map((n) => seatsFor(n, false)), [4, 2, 3, 4, 6, 6, 12]);
  assert.deepEqual([1, 2, 3, 4, 5].map((n) => seatsFor(n, true)), [4, 4, 4, 4, 6]);
  assert.deepEqual([1, 2, 3, 4].map((n) => inPairs(n, false)), [true, false, false, true]);
});

test('nadie ve las cartas de otro ni la seña de otra pareja, y la TV no ve ninguna', () => {
  const room = start(4), four = [0, 1, 2, 3].map((i) => seat(room, i));
  assert.equal(phase(room), 'sign');
  assert.ok(four.every((p) => view(room, p.id).mine === null), 'antes de destapar la mesa no hay cartas que mirar');
  room.act(four[0], { type: 'sign', value: 3 });
  assert.equal(view(room, four[1].id).sign, 3);
  assert.equal(game(room).signs[1] === 3 || view(room, four[2].id).sign !== 3, true);
  open(room);
  const cards = four.map((p) => view(room, p.id).mine!);
  assert.equal(new Set([...cards.flat(), ...view(room).table!]).size, 20);
  assert.ok(cards.every((c) => c.length === 4 && !square(c)));
  for (const [i, p] of four.entries()) {
    const v = view(room, p.id), text = JSON.stringify({ ...v, table: null, mine: null });
    assert.equal(v.hands, null);
    assert.ok(!text.includes('"signs"') && !text.includes(JSON.stringify(cards[(i + 1) % 4])));
  }
  const tv = view(room);
  assert.equal(tv.mine, null); assert.equal(tv.sign, null); assert.equal(tv.hands, null);
  assert.equal(tv.table!.length, 4);
});

test('la seña: la escoge cualquiera de los dos, y cambiarla obliga a mirarla otra vez', () => {
  const room = start(4), [a, b, c, d] = [0, 1, 2, 3].map((i) => seat(room, i));
  room.act(a, { type: 'sign', value: 2 }); room.act(a, { type: 'seen' });
  room.act(b, { type: 'sign', value: 5 });
  assert.equal(view(room, a.id).sign, 5);
  assert.equal(room.view(null).players.find((p) => p.id === a.id)!.done, false);
  room.act(b, { type: 'sign', value: 99 }); assert.equal(view(room, b.id).sign, 5);
  for (const p of [a, b, c]) room.act(p, { type: 'seen' });
  assert.equal(phase(room), 'sign');
  room.act(d, { type: 'seen' });
  assert.equal(phase(room), 'swap');
});

test('quien toca primero se la lleva, y no se pierde ni una carta', () => {
  const room = open(start(4)), [a, b] = [seat(room, 0), seat(room, 1)];
  const deck = all(room);
  assert.equal(new Set(deck).size, 52);
  const v = view(room, a.id), take = v.table![2], give = v.mine![1], mine = view(room, b.id).mine!;
  room.act(a, { type: 'swap', take, give });
  room.act(b, { type: 'swap', take, give: mine[0] });
  assert.equal(view(room, a.id).mine![1], take);
  assert.equal(view(room).table![2], give);
  assert.deepEqual(view(room, b.id).mine, mine);
  assert.deepEqual(view(room).last, { seat: 0, at: 2, took: take, left: give, n: 1 });
  // Ni con una carta que no es suya, ni con una que no está en la mesa.
  room.act(b, { type: 'swap', take: give, give: take });
  room.act(b, { type: 'swap', take: 999, give: mine[0] });
  assert.equal(view(room).n, 1);
  assert.deepEqual(all(room), deck);
  // La mesa cambia sola, y al acabarse el mazo se baraja lo que se dejó.
  for (let i = 0; i < 20; i++) { fire(room); assert.equal(phase(room), 'swap'); assert.deepEqual(all(room), deck); assert.equal(view(room).table!.length, 4); }
});

test('con las cuatro no se suelta ninguna, y quien las tiene no puede gritar: grita su pareja', () => {
  const room = open(start(4)); hold(room, { 0: ACES });
  const [a, b] = [seat(room, 0), seat(room, 1)], key = view(room).key;
  room.act(a, { type: 'swap', take: view(room).table![0], give: 0 });
  assert.deepEqual(view(room, a.id).mine, ACES);
  room.act(a, { type: 'square', key });
  assert.equal(phase(room), 'swap');
  room.act(b, { type: 'square', key: key - 1 });
  assert.equal(phase(room), 'swap', 'un grito de la ronda anterior no cuenta');
  room.act(b, { type: 'square', key });
  assert.equal(phase(room), 'show');
  const v = view(room);
  assert.deepEqual(v.end, { kind: 'cuadrado', by: 1, of: 0, gain: [0], marks: [0, 0], sign: null });
  assert.deepEqual(v.marks, [1, 0]);
  assert.equal(v.hands!.length, 4);
  assert.deepEqual([a.score, b.score, seat(room, 2).score], [1, 1, 0]);
});

test('gritar sin que esté da el punto a cada pareja rival', () => {
  const room = open(start(6)), key = view(room).key;
  room.act(seat(room, 2), { type: 'square', key });
  assert.equal(view(room).end!.kind, 'falso');
  assert.deepEqual(view(room).marks, [1, 0, 1]);
  assert.equal(seat(room, 2).stats.blunders, 1);
});

test('cortar: acierta quien ve la seña, y si no había nada el punto es de la pareja acusada', () => {
  const room = open(start(4)); hold(room, { 1: KINGS });
  game(room).signs[0] = 4;
  room.act(seat(room, 0), { type: 'cut', side: 0, key: view(room).key });
  assert.equal(phase(room), 'swap', 'a la pareja propia no se la corta');
  room.act(seat(room, 3), { type: 'cut', side: 9, key: view(room).key });
  assert.equal(phase(room), 'swap');
  room.act(seat(room, 3), { type: 'cut', side: 0, key: view(room).key });
  assert.deepEqual(view(room).end, { kind: 'corte', by: 3, of: 1, gain: [1], marks: [0, 0], sign: 4 });
  assert.deepEqual(view(room).marks, [0, 1]);
  for (const p of room.players) room.act(p, { type: 'seen' });
  assert.equal(phase(room), 'sign'); assert.equal(view(room).round, 2);
  open(room); hold(room, {});
  room.act(seat(room, 0), { type: 'cut', side: 1, key: view(room).key });
  assert.deepEqual(view(room).end, { kind: 'fallo', by: 0, of: 2, gain: [1], marks: [0, 1], sign: null });
});

test('los gestos los ve toda la mesa, con un respiro entre uno y otro', () => {
  const room = open(start(4)), a = seat(room, 0);
  told.length = 0;
  room.act(a, { type: 'gesture', value: 1 }); room.act(a, { type: 'gesture', value: 2 }); room.act(a, { type: 'gesture', value: 77 });
  assert.deepEqual(told.filter((x) => x.event === 'gesto').map((x) => [x.data.id, x.data.sign]), [[a.id, 1]]);
  for (let i = 0; i < 4; i++) game(room).pulse();
  room.act(a, { type: 'gesture', value: 2 });
  assert.equal(told.filter((x) => x.event === 'gesto').length, 2);
});

test('gana quien cierra el cuadrado; con empate arriba se sigue', () => {
  for (const [squares, goal] of [[1, 4], [2, 8], [3, 12]]) {
    const room = start(4, { squares });
    assert.equal(view(room).goal, goal);
    game(room).marks = [goal - 1, goal];
    open(room); hold(room, { 0: ACES });
    room.act(seat(room, 1), { type: 'square', key: view(room).key });
    assert.deepEqual(view(room).marks, [goal, goal]);
    fire(room); assert.equal(phase(room), 'sign', 'empatados: otra ronda');
    open(room); hold(room, { 0: ACES });
    room.act(seat(room, 1), { type: 'square', key: view(room).key });
    fire(room); assert.equal(phase(room), 'podium');
    const v = room.view(null);
    assert.deepEqual(view(room).seats.map((id) => v.players.find((p) => p.id === id)!.place), [1, 1, 2, 2]);
  }
});

test('entre dos o tres: sin robots ni señas, y cada quien grita lo suyo', () => {
  for (const n of [2, 3]) {
    const room = start(n);
    assert.equal(phase(room), 'swap');
    assert.equal(room.players.length, n);
    const v = view(room, room.players[0].id);
    assert.equal(v.pairs, false); assert.equal(v.sign, null); assert.equal(v.seats.length, n); assert.equal(v.marks.length, n);
    room.act(seat(room, 0), { type: 'cut', side: 1, key: v.key }); assert.equal(phase(room), 'swap');
    told.length = 0; room.act(seat(room, 0), { type: 'gesture', value: 1 }); assert.equal(told.length, 0);
    hold(room, { 1: KINGS });
    room.act(seat(room, 1), { type: 'square', key: v.key });
    assert.deepEqual(view(room).marks, Array.from({ length: n }, (_, i) => Number(i === 1)));
    fire(room);
    room.act(seat(room, 0), { type: 'square', key: view(room).key });
    assert.deepEqual(view(room).marks, Array.from({ length: n }, (_, i) => (i === 1 ? 2 : Number(i > 0))), 'en falso: un punto para cada rival');
  }
});

test('con robots: a solas siempre, y entre dos o tres si se piden', () => {
  const one = start(1);
  assert.equal(view(one).pairs, true); assert.equal(one.players.filter((p) => p.bot).length, 3);
  for (const [n, bots] of [[2, 2], [3, 1]]) {
    const room = start(n, { bots: true });
    assert.equal(view(room).pairs, true); assert.equal(room.players.filter((p) => p.bot).length, bots); assert.equal(phase(room), 'sign');
  }
  const five = start(5);
  assert.equal(view(five).seats.length, 6); assert.equal(five.players.filter((p) => p.bot).length, 1);
});

test('en la sala: quien manda mueve a cualquiera, los demás solo se sientan donde no hay nadie', () => {
  const room: R = new Room('TEST', () => {}, dice(5)); freeze(room);
  for (let i = 0; i < 5; i++) room.join(`J${i}`, null);
  const [host, , , , last] = room.players;
  room.act(host, { type: 'setup', game: 'cuadrado' });
  const ids = () => view(room).seats.map((id) => (id ? room.get(id)!.name : null));
  assert.deepEqual(ids(), ['J0', 'J1', 'J2', 'J3', 'J4', null]);
  room.act(last, { type: 'seat', id: last.id, at: 0 }); assert.deepEqual(ids()[0], 'J0');
  room.act(last, { type: 'seat', id: last.id, at: 5 }); assert.deepEqual(ids(), ['J0', 'J1', 'J2', 'J3', null, 'J4']);
  room.act(host, { type: 'seat', id: last.id, at: 1 }); assert.deepEqual(ids(), ['J0', 'J4', 'J2', 'J3', null, 'J1']);
  room.act(last, { type: 'pairs' }); assert.deepEqual(ids()[1], 'J4');
  const mates = new Set<string>();
  for (let i = 0; i < 5; i++) { mates.add(ids()[1] ?? 'robot'); room.act(host, { type: 'pairs' }); }
  assert.equal(mates.size, 5, 'cambiando parejas se juega con todos');
  // Se va uno: quedan cuatro, y las parejas que ya estaban siguen juntas.
  const before = ids();
  room.act(room.players[0], { type: 'kick', id: room.players[4].id });
  assert.equal(view(room).seats.length, 4);
  const pairs = (l: (string | null)[]) => l.reduce<string[]>((o, x, i) => (i % 2 ? o : [...o, [x, l[i + 1]].sort().join()]), []);
  assert.ok(pairs(ids()).some((x) => pairs(before).includes(x)));
  room.act(host, { type: 'start', game: 'cuadrado' });
  assert.deepEqual(pairs(ids()).length, 2);
});

test('quien llega ocupa el sitio de un robot en la ronda siguiente, y a quien se va lo cubre uno', () => {
  const room = open(start(5));
  const late = room.join('Tarde', null);
  assert.equal(view(room, late.id).mine, null);
  hold(room, { 0: ACES });
  room.act(seat(room, 1), { type: 'square', key: view(room).key });
  fire(room);
  assert.ok(view(room).seats.includes(late.id)); assert.equal(room.players.filter((p) => p.bot).length, 0);
  open(room);
  const gone = seat(room, 1), at = 1;
  room.act(room.players[0], { type: 'kick', id: gone.id });
  assert.equal(phase(room), 'swap');
  assert.ok(seat(room, at).bot, 'su mano la sigue un robot');
  assert.deepEqual(view(room).marks, [1, 0, 0]);
  // Llegan dos más: uno releva al robot y el otro trae pareja.
  const p = room.join('Sexta', null), q = room.join('Séptima', null);
  hold(room, {}); room.act(seat(room, 0), { type: 'square', key: view(room).key }); fire(room);
  const v = view(room);
  assert.equal(v.seats.length, 8); assert.ok(v.seats.includes(p.id) && v.seats.includes(q.id)); assert.equal(v.marks.length, 4);
  assert.equal(room.players.filter((x) => x.bot).length, 1);
});

test('entre tres se va alguien y siguen dos; se va otro y entra un robot', () => {
  const room = start(3);
  const [a, b, c] = [0, 1, 2].map((i) => seat(room, i));
  game(room).marks = [0, 1, 2];
  room.act(room.players[0], { type: 'kick', id: b.id }); assert.equal(phase(room), 'swap');
  room.act(a, { type: 'square', key: view(room).key }); fire(room);
  assert.deepEqual(view(room).seats, [a.id, c.id]); assert.deepEqual(view(room).marks, [0, 3]);
  room.act(room.players[0], { type: 'kick', id: c.id });
  hold(room, { 0: ACES }); room.act(a, { type: 'square', key: view(room).key }); fire(room);
  assert.equal(view(room).seats.length, 2); assert.ok(view(room).seats.some((id) => room.get(id)?.bot)); assert.deepEqual(view(room).marks, [1, 0]);
});

test('si nadie junta nada tres rondas seguidas, se acaba', () => {
  const room = start(2);
  for (let i = 0; i < 3; i++) {
    assert.equal(phase(room), 'swap');
    for (let k = 0; phase(room) === 'swap'; k++) { assert.ok(k < 40); fire(room); }
    assert.equal(view(room).end!.kind, 'nadie'); assert.deepEqual(view(room).marks, [0, 0]);
    fire(room);
  }
  assert.equal(phase(room), 'podium');
});

test('si el servidor se cae, la ronda se reparte otra vez y los puntos siguen; si ya estaba cobrada, no se cobra dos veces', () => {
  const room = open(start(4, { squares: 2 }));
  hold(room, { 0: ACES }); room.act(seat(room, 1), { type: 'square', key: view(room).key });
  const back = (r: R) => { const copy = JSON.parse(JSON.stringify((r as any).saved)); const x: R = Room.restore(copy, () => {}); for (const p of x.players) p.connected = true; return x; };
  const shown = back(room); freeze(shown);
  (shown as any).engine.resume();
  assert.equal(phase(shown), 'sign'); assert.deepEqual(view(shown).marks, [1, 0]); assert.equal(view(shown).round, 2); assert.equal(view(shown).goal, 8);
  fire(room); open(room);
  const half = back(room); freeze(half);
  (half as any).engine.resume();
  assert.equal(phase(half), 'sign'); assert.deepEqual(view(half).marks, [1, 0]); assert.equal(view(half).round, 2);
  assert.deepEqual(view(half).seats, view(room).seats);
});

test('quien vuelve el primero tras una caída ve su seña mientras se espera a los demás, y nada de la ronda de antes', () => {
  const room = open(start(4));
  hold(room, { 0: ACES }); room.act(seat(room, 1), { type: 'square', key: view(room).key });
  for (const wait of [false, true]) {
    if (wait) { fire(room); open(room); }
    const x: R = Room.restore(JSON.parse(JSON.stringify((room as any).saved)), () => {}); freeze(x);
    const me = view(x).seats[2]!, v = view(x, me);
    assert.equal(phase(x), 'sign'); assert.equal(v.sign, game(room).signs[1]);
    // Con la ronda cobrada no se reparte hasta que haya alguien; a medias, se reparte enseguida.
    assert.equal(v.key > 0, wait); assert.ok(v.end === null && v.hands === null && v.mine === null);
    if (wait) continue;
    x.get(me)!.connected = true; fire(x);
    assert.equal(phase(x), 'sign'); assert.ok(view(x, me).key > 0); assert.equal(view(x, me).sign, game(room).signs[1]);
  }
  // Y si se van todos con la ronda ya cobrada, tampoco se enseña la vieja.
  const y = open(start(4)); hold(y, { 0: ACES }); y.act(seat(y, 1), { type: 'square', key: view(y).key });
  const one = seat(y, 0); for (const p of y.players) p.connected = false;
  fire(y); assert.equal(phase(y), 'sign'); assert.ok(view(y, one.id).key === 0 && view(y, one.id).hands === null && view(y, one.id).sign !== null);
});

test('el robot junta el número que más tiene y no rompe lo que lleva', () => {
  const rnd = dice(3);
  assert.deepEqual(trade([0, 13, 5, 7], [26, 3, 4, 8], rnd)!.take, 26);
  assert.ok([5, 7].includes(trade([0, 13, 5, 7], [26, 3, 4, 8], rnd)!.give));
  assert.equal(trade(ACES, [1, 2, 3, 4], rnd), null);
  assert.equal(trade([0, 13, 5, 7], [1, 2, 3, 4], rnd), null);
  assert.deepEqual(trade([0, 13, 26, 7], [39, 2, 3, 4], rnd), { take: 39, give: 7 });
});

test('partidas con robots y relojes de verdad llegan solas al podio', async () => {
  await Promise.all([1, 2, 3, 5, 8, 12].map(async (n) => {
    const room: R = new Room('TEST', () => {});
    for (let i = 0; i < n; i++) room.join(`J${i}`, null);
    room.act(room.players[0], { type: 'start', game: 'cuadrado', bots: n === 3 });
    // A quien no toca nada lo cubre un robot solo si se le va la señal.
    for (const p of room.players.slice(1)) if (!p.bot) p.connected = false;
    const people = room.players.filter((p) => !p.bot);
    for (let t = 0; room.phase !== 'podium' && t < 400; t++) {
      await new Promise((r) => setTimeout(r, 25));
      const me = people[0], v = view(room, me.id);
      if (room.phase !== 'swap' || !v.mine) continue;
      const x = trade(v.mine, v.table!, Math.random);
      if (x) room.act(me, { type: 'swap', ...x }); else if (square(v.mine)) room.act(me, v.pairs ? { type: 'gesture', value: v.sign! } : { type: 'square', key: v.key });
    }
    assert.equal(room.phase, 'podium', `con ${n}`);
    const v = room.view(null);
    assert.ok(v.awards!.length > 0); assert.ok(Math.max(...view(room).marks) >= 4);
    assert.ok(v.players.some((p) => p.place === 1));
    room.destroy();
  }));
});

test('hay gestos de sobra para acordar uno y despistar con los demás', () => { assert.ok(SIGNS.length >= 6 && new Set(SIGNS.map((s) => s.k)).size === SIGNS.length); });
