process.env.TIME_SCALE = '0.002';
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { crew, inPairs, mates, rank, sideOf, SIGNS, square, suit } from '../shared/cuadrado.ts';

const { Room } = await import('../server/game.ts');
const { trade } = await import('../server/cuadrado/cambio.ts');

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
  const sides = (pairs: boolean, n: number) => Array.from({ length: n }, (_, s) => sideOf(pairs, s, n));
  assert.deepEqual(sides(true, 4), [0, 0, 1, 1]);
  assert.deepEqual(sides(false, 3), [0, 1, 2]);
  assert.deepEqual([5, 7].map((n) => sides(true, n)), [[0, 0, 1, 1, 1], [0, 0, 1, 1, 2, 2, 2]], 'con gente impar, los tres últimos van juntos');
  assert.deepEqual([crew(true, 1, 5), crew(true, 0, 5), crew(false, 2, 3)], [[2, 3, 4], [0, 1], [2]]);
  assert.deepEqual([0, 1, 2, 3].map((s) => mates(true, s, 4)), [[1], [0], [3], [2]]);
  assert.deepEqual([1, 3].map((s) => mates(true, s, 5)), [[0], [2, 4]]);
  assert.deepEqual([1, 2, 3, 4].map(inPairs), [false, false, false, true]);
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

test('entre dos o tres: sin señas, y cada quien grita lo suyo', () => {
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

test('con gente impar, la última pareja es un trío: grita cualquiera de los otros dos, y cortan al que las tenga', () => {
  for (const [n, sides] of [[5, 2], [7, 3], [9, 4], [11, 5]]) {
    const room = start(n), v = view(room);
    assert.deepEqual([v.pairs, v.seats.length, v.marks.length, room.players.length, phase(room)], [true, n, sides, n, 'sign']);
    assert.ok(v.seats.every((id) => id && room.get(id)!.in));
    room.destroy();
  }
  const room = open(start(5)), key = () => view(room).key, [a, b, c, d, e] = [0, 1, 2, 3, 4].map((i) => seat(room, i));
  // Las tiene quien va en medio: gritar lo suyo no vale, y le sirve cualquiera de los suyos.
  hold(room, { 3: ACES });
  room.act(d, { type: 'square', key: key() }); assert.equal(phase(room), 'swap');
  room.act(e, { type: 'square', key: key() });
  assert.deepEqual([view(room).end!.kind, view(room).end!.of, view(room).marks], ['cuadrado', 3, [0, 1]]);
  assert.deepEqual([c, d, e].map((p) => p.score), [1, 1, 1]);
  fire(room); open(room); hold(room, { 2: ACES, 3: KINGS });
  // Con dos cuadrados en el trío, quien tiene uno sí puede gritar por el del otro.
  room.act(c, { type: 'square', key: key() }); assert.deepEqual([view(room).end!.kind, view(room).end!.of, view(room).marks], ['cuadrado', 3, [0, 2]]);
  // En falso: nadie lo tenía, y el punto es de los demás.
  fire(room); open(room); hold(room, {});
  room.act(d, { type: 'square', key: key() }); assert.deepEqual([view(room).end!.kind, view(room).marks], ['falso', [1, 2]]);
  // El corte encuentra las cartas en cualquiera de las tres manos.
  for (const [at, i] of [2, 3, 4].entries()) {
    fire(room); open(room); game(room).squares = 9; hold(room, { [i]: ACES });
    room.act([a, b, a][at], { type: 'cut', side: 1, key: key() }); assert.deepEqual([view(room).end!.kind, view(room).end!.of], ['corte', i]);
  }
  assert.deepEqual(view(room).marks, [4, 2]);
  // La seña es de los tres, y si alguien la cambia, los otros dos la miran otra vez.
  fire(room);
  for (const p of [c, d, e]) room.act(p, { type: 'seen' });
  room.act(d, { type: 'sign', value: 5 });
  assert.deepEqual([c, d, e].map((p) => view(room, p.id).sign), [5, 5, 5]);
  assert.ok([c, d, e].every((p) => !room.view(null).players.find((x) => x.id === p.id)!.done));
  room.destroy();
});

test('en la sala: quien manda mueve a cualquiera, los demás solo se sientan donde no hay nadie', () => {
  const room: R = new Room('TEST', () => {}, dice(5)); freeze(room);
  for (let i = 0; i < 5; i++) room.join(`J${i}`, null);
  const [host, , , , last] = room.players;
  room.act(host, { type: 'setup', game: 'cuadrado' });
  const ids = () => view(room).seats.map((id) => (id ? room.get(id)!.name : null));
  assert.deepEqual(ids(), ['J0', 'J1', 'J2', 'J3', 'J4']);
  room.act(last, { type: 'seat', id: last.id, at: 0 }); assert.deepEqual(ids()[0], 'J0');
  room.act(host, { type: 'seat', id: last.id, at: 1 }); assert.deepEqual(ids(), ['J0', 'J4', 'J2', 'J3', 'J1']);
  room.act(last, { type: 'pairs' }); assert.deepEqual(ids()[1], 'J4');
  // Con gente impar da la vuelta toda la mesa: el trío va cambiando, y a los cinco toques está como al principio.
  const before = ids(), trios = new Set<string>();
  for (let i = 0; i < 5; i++) { trios.add(ids().slice(2).sort().join()); room.act(host, { type: 'pairs' }); }
  assert.deepEqual([trios.size, ids()], [5, before]);
  // Llega otra persona: se deshace el trío. Se va una de otra pareja: vuelve a haberlo, y nadie más se mueve.
  room.join('J5', null);
  assert.deepEqual(ids(), ['J0', 'J4', 'J2', 'J3', 'J1', 'J5']);
  const with5 = new Set<string | null>();
  for (let i = 0; i < 5; i++) { with5.add(ids()[1]); room.act(host, { type: 'pairs' }); }
  assert.equal(with5.size, 5, 'cambiando parejas se juega con todos');
  room.act(host, { type: 'kick', id: room.players.find((p) => p.name === 'J2')!.id });
  assert.deepEqual(ids(), ['J0', 'J4', 'J1', 'J5', 'J3']);
  room.act(host, { type: 'start', game: 'cuadrado' });
  assert.deepEqual([ids(), view(room).marks], [['J0', 'J4', 'J1', 'J5', 'J3'], [0, 0]]);
  room.destroy();
});

test('a solas en la sala queda un hueco delante, y quien no está al empezar no juega', () => {
  const room: R = new Room('TEST', () => {}, dice(5)); freeze(room);
  const host = room.join('J0', null);
  room.act(host, { type: 'setup', game: 'cuadrado' });
  assert.deepEqual(view(room).seats, [host.id, null]);
  assert.equal(room.view(host.id).canStart, false);
  for (let i = 1; i < 6; i++) room.join(`J${i}`, null);
  const [, , out] = room.players;
  assert.equal(view(room).seats.length, 6);
  room.setConnected(out, false);
  room.act(host, { type: 'start', game: 'cuadrado' });
  assert.deepEqual([view(room).seats.length, view(room).seats.includes(out.id), out.in], [5, false, false]);
  // La pareja de quien falta no se queda a medias: forma el trío con la última.
  assert.deepEqual(view(room).seats.map((id) => room.get(id)!.name), ['J0', 'J1', 'J4', 'J5', 'J3']);
  room.destroy();
});

const names = (room: R) => view(room).seats.map((id) => room.face(id!)!.name);
const leave = (room: R, name: string) => room.quit(room.players.find((p) => p.name === name)!.id);
/** Una ronda sin dueño, y la siguiente. */
const next = (room: R) => { hold(room, {}); while (phase(room) !== 'show') fire(room); game(room).blank = 0; fire(room); };

test('quien llega con la partida empezada entra en la ronda siguiente: completa, forma pareja nueva o hace trío', () => {
  const room = open(start(4)); game(room).squares = 9; game(room).marks = [2, 1];
  const late = room.join('Tarde', null);
  assert.deepEqual([view(room, late.id).mine, late.in, room.view(late.id).stake], [null, false, false], 'mira, y si se va no pierde nada');
  next(room);
  assert.deepEqual([names(room), view(room).marks], [['J0', 'J1', 'J2', 'J3', 'Tarde'], [2, 1]], 'con quienes llevan menos puntos');
  assert.deepEqual([late.in, late.score], [true, 1]);
  // Llega otra: se lleva de pareja a la tercera del trío, que no pierde lo que llevaba.
  room.join('Sexta', null); open(room); next(room);
  assert.deepEqual([names(room), view(room).marks], [['J0', 'J1', 'J2', 'J3', 'Tarde', 'Sexta'], [2, 1, 1]]);
  // Llegan dos a la vez: son pareja, y empiezan de cero.
  room.join('Siete', null); room.join('Ocho', null); open(room); next(room);
  assert.deepEqual([names(room).slice(6), view(room).marks], [['Siete', 'Ocho'], [2, 1, 1, 0]]);
  room.destroy();
});

test('se va alguien en plena ronda: su mano sigue, y en la siguiente se rehacen las parejas sin perder puntos', () => {
  const room = open(start(5)); game(room).squares = 9; game(room).marks = [3, 1];
  leave(room, 'J1');
  assert.deepEqual([phase(room), names(room)[1], view(room).seats.length], ['swap', 'J1', 5], 'su puesto se queda hasta el final de la ronda');
  assert.deepEqual(room.view(null).gone.map((p) => [p.name, p.why]), [['J1', 'sale']]);
  hold(room, { 1: ACES });
  // La mano de quien se fue junta cuatro: su pareja puede gritarlo.
  room.act(seat(room, 0), { type: 'square', key: view(room).key }); assert.deepEqual([view(room).end!.kind, view(room).marks], ['cuadrado', [4, 1]]);
  fire(room);
  assert.deepEqual([names(room), view(room).marks, view(room).pairs], [['J0', 'J4', 'J2', 'J3'], [4, 1], true], 'la tercera del trío se va con quien se quedó a solas');
  // Quedan tres: ya no salen dos parejas y cada quien sigue por su cuenta con los puntos que llevaba.
  open(room); leave(room, 'J2'); next(room);
  assert.deepEqual([names(room), view(room).marks, view(room).pairs, phase(room)], [['J0', 'J4', 'J3'], [4, 4, 1], false, 'swap']);
  assert.deepEqual(room.players.map((p) => p.score).sort(), [1, 4, 4]);
  room.destroy();
});

test('dos parejas se quedan a medias: quienes quedan se juntan', () => {
  const room = open(start(6)); game(room).squares = 9; game(room).marks = [2, 3, 1];
  leave(room, 'J0'); leave(room, 'J3'); next(room);
  assert.deepEqual([names(room), view(room).marks], [['J1', 'J2', 'J4', 'J5'], [3, 1]]);
  // Y sin trío que deshacer, quien se queda a solas va con quienes llevan los puntos más parecidos.
  const other = open(start(6)); game(other).squares = 9; game(other).marks = [2, 5, 1];
  leave(other, 'J0'); next(other);
  assert.deepEqual([names(other), view(other).marks], [['J2', 'J3', 'J4', 'J5', 'J1'], [5, 1]]);
  room.destroy(); other.destroy();
});

test('los puntos de una pareja que se fue ya no compiten, y si solo queda un lado, gana', () => {
  const room = open(start(6)); game(room).marks = [3, 1, 0];
  leave(room, 'J0'); leave(room, 'J1');
  assert.equal(phase(room), 'swap');
  hold(room, {}); room.act(seat(room, 2), { type: 'square', key: view(room).key });
  assert.deepEqual([view(room).end!.kind, view(room).end!.gain], ['falso', [2]], 'a quien no está no se le regala nada');
  assert.deepEqual(room.view(null).players.map((p) => p.place), [1, 1, 1, 1]);
  leave(room, 'J2'); assert.equal(phase(room), 'show');
  leave(room, 'J3');
  assert.deepEqual([phase(room), room.view(null).forfeit], ['podium', true]);
  assert.deepEqual(room.view(null).players.map((p) => [p.name, p.place]), [['J4', 1], ['J5', 1]], 'gana la pareja entera');
  room.destroy();
});

test('entre tres se va alguien y siguen dos; se va otra persona y gana quien queda', () => {
  const room = start(3);
  const [a, b, c] = [0, 1, 2].map((i) => seat(room, i));
  game(room).marks = [0, 1, 2];
  room.quit(b.id); assert.equal(phase(room), 'swap');
  room.act(a, { type: 'square', key: view(room).key }); fire(room);
  assert.deepEqual(view(room).seats, [a.id, c.id]); assert.deepEqual(view(room).marks, [0, 3]);
  room.quit(c.id);
  assert.deepEqual([phase(room), room.view(null).forfeit, room.view(null).players.map((p) => [p.id, p.place])], ['podium', true, [[a.id, 1]]]);
});

/** El pulso de la mesa, a mano: aquí los relojes están parados. */
const beat = (room: R, n: number, done: () => boolean) => { for (let i = 0; i < n && !done(); i++) game(room).pulse(); assert.ok(done(), 'no pasó'); };
test('la mano de quien no está ayuda a su pareja: cambia cartas, hace la seña y grita por ella, y no corta ni hace teatro', () => {
  const room = open(start(4)), [a, b, c] = [0, 1, 2].map((i) => seat(room, i));
  room.quit(b.id); told.length = 0;
  hold(room, { 1: [0, 13, 26, 5] }, [39, 2, 3, 4]);
  beat(room, 40, () => square(raw(room).hands[1]));
  beat(room, 40, () => told.some((x) => x.event === 'gesto'));
  assert.ok(told.every((x) => x.data.id === b.id && x.data.sign === game(room).signs[0]), 'solo la seña de verdad, y solo la suya');
  room.act(a, { type: 'square', key: view(room).key }); assert.deepEqual([view(room).end!.kind, view(room).marks], ['cuadrado', [1, 0]]);
  fire(room);
  // Sin señal se le aguanta un rato quieta; luego hace lo mismo, hasta que vuelve.
  const other = open(start(4)), [x, y] = [0, 1].map((i) => seat(other, i));
  hold(other, { 0: ACES }); other.setConnected(y, false);
  const show = () => { game(other).quiet.clear(); other.act(x, { type: 'gesture', value: game(other).signs[0] }); };
  for (let i = 0; i < 20; i++) { show(); game(other).pulse(); }
  assert.equal(phase(other), 'swap', 'todavía puede volver');
  for (let i = 0; i < 10; i++) game(other).pulse();
  other.act(x, { type: 'gesture', value: (game(other).signs[0] + 1) % 6 });
  for (let i = 0; i < 30; i++) game(other).pulse();
  assert.equal(phase(other), 'swap', 'un gesto cualquiera no lo confunde');
  show(); beat(other, 40, () => phase(other) === 'show');
  assert.deepEqual([view(other).end!.kind, view(other).end!.by, view(other).marks], ['cuadrado', 1, [1, 0]]);
  assert.ok(c); room.destroy(); other.destroy();
});

test('por su cuenta, la mano de quien no está se queda quieta', () => {
  const room = start(3), b = seat(room, 1);
  hold(room, { 1: [0, 13, 26, 5] }, [39, 2, 3, 4]);
  room.quit(b.id);
  for (let i = 0; i < 60; i++) game(room).pulse();
  assert.deepEqual(raw(room).hands[1], [0, 13, 26, 5]);
  room.destroy();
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
    x.setConnected(x.get(me)!, true);
    assert.deepEqual([phase(x), view(x, me).key, x.view(me).wait?.ids.length], ['sign', 0, 3], 'a solas no se reparte');
    // Con alguien de la otra pareja ya se puede seguir.
    x.setConnected(seat(x, 0), true); fire(x);
    assert.equal(phase(x), 'sign'); assert.ok(view(x, me).key > 0); assert.equal(view(x, me).sign, game(room).signs[1]);
    x.destroy();
  }
  // Y si se van todos con la ronda ya cobrada, tampoco se enseña la vieja.
  const y = open(start(4)); hold(y, { 0: ACES }); y.act(seat(y, 1), { type: 'square', key: view(y).key });
  const one = seat(y, 0); for (const p of y.players) p.connected = false;
  fire(y); assert.equal(y.view(null).wait, null, 'sin nadie delante no hay cuenta atrás'); assert.equal(phase(y), 'sign'); assert.ok(view(y, one.id).key === 0 && view(y, one.id).hands === null && view(y, one.id).sign !== null);
});

test('la mano que se juega sola junta el número que más tiene y no rompe lo que lleva', () => {
  const rnd = dice(3);
  assert.deepEqual(trade([0, 13, 5, 7], [26, 3, 4, 8], rnd)!.take, 26);
  assert.ok([5, 7].includes(trade([0, 13, 5, 7], [26, 3, 4, 8], rnd)!.give));
  assert.equal(trade(ACES, [1, 2, 3, 4], rnd), null);
  assert.equal(trade([0, 13, 5, 7], [1, 2, 3, 4], rnd), null);
  assert.deepEqual(trade([0, 13, 26, 7], [39, 2, 3, 4], rnd), { take: 39, give: 7 });
});

test('partidas enteras con relojes de verdad: parejas, tríos y cada quien por su cuenta', async () => {
  await Promise.all([2, 3, 4, 5, 7, 8, 11, 12].map(async (n) => {
    // Quien ve la seña de los suyos la grita.
    const room: R = new Room('TEST', () => {}, Math.random, (r, event, data: any) => {
      if (event !== 'gesto') return;
      const v = view(r, data.id), at = v.seats.indexOf(data.id);
      const [mate] = mates(true, at, v.seats.length).filter((s) => r.get(v.seats[s])?.connected);
      if (mate !== undefined && data.sign === v.sign && square(raw(r).hands[at])) setTimeout(() => r.act(r.get(v.seats[mate])!, { type: 'square', key: v.key }), 2);
    });
    for (let i = 0; i < n; i++) room.join(`J${i}`, null);
    room.act(room.players[0], { type: 'start', game: 'cuadrado' });
    assert.equal(view(room).pairs, n > 3);
    for (let t = 0; room.phase !== 'podium' && t < 600; t++) {
      await new Promise((r) => setTimeout(r, 12));
      if (room.phase !== 'swap') continue;
      for (const p of [...room.players]) {
        const v = view(room, p.id);
        if (!v.mine) break;
        const x = trade(v.mine, v.table!, Math.random);
        if (x) room.act(p, { type: 'swap', ...x }); else if (square(v.mine)) room.act(p, v.pairs ? { type: 'gesture', value: v.sign! } : { type: 'square', key: v.key });
      }
    }
    assert.equal(room.phase, 'podium', `con ${n}`);
    const v = room.view(null);
    assert.ok(v.awards!.length > 0); assert.ok(Math.max(...view(room).marks) >= 4);
    assert.ok(v.players.some((p) => p.place === 1) && v.players.every((p) => p.place > 0));
    room.destroy();
  }));
});

test('hay gestos de sobra para acordar uno y despistar con los demás', () => { assert.ok(SIGNS.length >= 6 && new Set(SIGNS.map((s) => s.k)).size === SIGNS.length); });
