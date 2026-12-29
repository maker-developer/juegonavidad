import assert from 'node:assert/strict';
import { test, type TestContext } from 'node:test';
import { fromFen, moves as chess, type Chess } from '../shared/ajedrez.ts';
import { moves as draughts, owed, type Draughts } from '../shared/damas.ts';
import { CLOCKS, type Action } from '../shared/types.ts';

const { Room } = await import('../server/game.ts');

type R = InstanceType<typeof Room>;
type G = 'ajedrez' | 'damas';
const dice = (seed: number) => () => (seed = (seed * 16807) % 2147483647) / 2147483647;
/** Un reloj de mentira, con los tiempos de verdad. */
function clock(t: TestContext) { t.mock.timers.enable({ apis: ['setTimeout', 'Date'], now: 1_800_000_000_000 }); return (ms: number) => t.mock.timers.tick(ms); }
function lobby(game: G, n: number, extra: object = {}, seed = 7) {
  const room: R = new Room('TEST', () => {}, dice(seed));
  for (let i = 0; i < n; i++) room.join(`J${i}`, null);
  room.act(room.players[0], { type: 'setup', game, clock: 5, ...extra } as Action);
  return room;
}
/** Una partida con quién lleva qué ya decidido. */
function begin(game: G, n = 2, extra: object = {}, seed = 7) {
  const room = lobby(game, n, extra, seed);
  room.act(room.players[0], { type: 'start' });
  if (phase(room) === 'fists') room.act(room.get(v(room).picker)!, { type: 'hand', value: 0 });
  room.act(room.players[0], { type: 'skip' });
  assert.equal(phase(room), 'think');
  return room;
}
const phase = (room: R): string => room.phase;
const v = (room: R, id: string | null = null) => room.view(id).duelo!;
const raw = (room: R) => (room.duelo as any).m;
const who = (room: R, side: number) => room.get(v(room).seats[side])!;
const by = (room: R, name: string) => room.players.find((p) => p.name === name)!;
const names = (room: R) => v(room).seats.map((id) => room.get(id)?.name);
/** Mueve quien le toca. En ajedrez, «e2e4»; en damas, las casillas. */
function go(room: R, ...list: (string | number[])[]) {
  for (const x of list) {
    const { turn, n } = v(room), path = typeof x === 'string' ? [x.slice(0, 2), x.slice(2, 4)].map((s) => 'abcdefgh'.indexOf(s[0]) + (+s[1] - 1) * 8) : x;
    room.act(who(room, turn!), { type: 'piece', path, promo: typeof x === 'string' && x[4] ? x[4].toUpperCase() : undefined, n });
    assert.equal(v(room).n, n + 1, `${x} no vale`);
  }
}
/** Pone el tablero como haga falta y le da el turno a quien diga. */
function set(room: R, pos: Chess | Draughts) {
  let id = 0;
  Object.assign(raw(room), { pos, ids: [...pos.board].map((p) => (p === '.' ? -1 : id++)), seen: {}, moves: 20 });
  (room.duelo as any).think();
}
/** El tablero, las piezas y lo comido cuentan lo mismo. */
function whole(room: R) {
  const x = v(room), { board } = x.pos!, on = [...board].filter((p) => p !== '.').length, placed = x.at.filter((s) => s >= 0);
  assert.equal(placed.length, on);
  assert.equal(new Set(placed).size, on);
  assert.ok(placed.every((s) => board[s] !== '.'));
  assert.equal(x.at.length - on, x.eaten.length);
}

test('para ver quién lleva las blancas, una persona esconde y la otra escoge mano', (t) => {
  const pass = clock(t);
  for (const game of ['ajedrez', 'damas'] as const) {
    const room = lobby(game, 2);
    room.act(room.players[0], { type: 'start' });
    let x = v(room);
    assert.deepEqual([phase(room), x.picker, x.hand, x.turn], ['fists', by(room, 'J1').id, null, null]);
    // Solo escoge quien le toca, y una mano que exista.
    room.act(by(room, 'J0'), { type: 'hand', value: 0 });
    for (const value of [2, -1, 0.5, '0', null]) room.act(by(room, 'J1'), { type: 'hand', value } as Action);
    assert.equal(phase(room), 'fists');
    room.act(by(room, 'J1'), { type: 'hand', value: 1 });
    x = v(room);
    assert.deepEqual([phase(room), x.hand, x.picker], ['colors', 1, by(room, 'J1').id]);
    pass(3000);
    assert.deepEqual([phase(room), v(room).turn], ['think', 0]);
    room.destroy();
    // Si no escoge, se abre una sola.
    const slow = lobby(game, 2);
    slow.act(slow.players[0], { type: 'start' });
    pass(10_000);
    assert.deepEqual([phase(slow), v(slow).hand !== null], ['colors', true]);
    slow.destroy();
  }
  // Las dos manos valen lo mismo.
  let white = 0;
  for (let seed = 1; seed <= 400; seed++) { const room = begin('ajedrez', 2, {}, seed * 7919); if (names(room)[0] === 'J1') white++; room.destroy(); }
  assert.ok(white > 160 && white < 240, `quien escoge sale con blancas ${white} de 400`);
});

test('en la revancha se cambia de color; quien gana se queda y quien espera reta', (t) => {
  const pass = clock(t);
  const room = begin('ajedrez', 4), first = names(room);
  room.act(who(room, 1), { type: 'resign' });
  assert.deepEqual([phase(room), v(room).won, v(room).end], ['over', 0, 'rendido']);
  pass(5600);
  assert.equal(phase(room), 'podium');
  const places = () => room.view(null).players.map((p) => [p.name, p.place]);
  assert.deepEqual(places().filter(([, n]) => n === 1), [[first[0], 1]]);
  assert.equal(places().filter(([, n]) => n === 0).length, 2, 'quien espera no compite');
  room.act(room.players[0], { type: 'again' });
  // Sigue quien ganó, entra quien iba primero en la cola y la otra persona se pone al final.
  assert.deepEqual(names(room), [first[0], 'J2']);
  assert.deepEqual(v(room).bench.map((id) => room.get(id)!.name), ['J3', first[1]]);
  room.act(room.players[0], { type: 'start' });
  assert.deepEqual([phase(room), names(room)], ['colors', ['J2', first[0]]], 'y ahora lleva las negras');
  pass(3000);
  room.act(who(room, 0), { type: 'resign' });
  pass(5600);
  assert.deepEqual(v(room).tally, [0, 1]);
  room.destroy();
  // Entre dos, la revancha es con los colores cambiados y se lleva la cuenta.
  const two = begin('damas', 2), was = names(two);
  two.act(who(two, 0), { type: 'resign' });
  pass(5600);
  two.act(two.players[0], { type: 'again' });
  two.act(two.players[0], { type: 'start' });
  assert.deepEqual([phase(two), names(two)], ['colors', [...was].reverse()]);
  pass(3000);
  two.act(who(two, 1), { type: 'resign' });
  assert.deepEqual([names(two), v(two).tally], [[was[1], was[0]], [2, 0]]);
  two.destroy();
});

test('el reloj corre solo para quien piensa, y cada jugada da unos segundos', (t) => {
  const pass = clock(t);
  const room = begin('ajedrez', 2, { clock: 5 });
  assert.deepEqual([v(room).minutes, v(room).left], [5, [300_000, 300_000]]);
  pass(20_000);
  go(room, 'e2e4');
  assert.deepEqual(v(room).left, [283_000, 300_000]);
  pass(5000);
  go(room, 'e7e5');
  assert.deepEqual(v(room).left, [283_000, 298_000]);
  // En pausa no corre.
  pass(3000);
  room.act(room.players[0], { type: 'pause' });
  pass(500_000);
  const { turn, n } = v(room);
  room.act(who(room, turn!), { type: 'piece', path: [6, 21], n });
  assert.equal(v(room).n, n, 'en pausa no se mueve');
  room.act(room.players[0], { type: 'pause' });
  go(room, 'g1f3');
  assert.deepEqual(v(room).left, [283_000, 298_000]);
  // Se le acaba el tiempo a las negras.
  pass(297_999);
  assert.equal(phase(room), 'think');
  pass(1);
  assert.deepEqual([phase(room), v(room).won, v(room).end, v(room).left[1]], ['over', 0, 'tiempo', 0]);
  room.destroy();
  for (const min of Object.keys(CLOCKS).map(Number)) { const x = begin('damas', 2, { clock: min }); assert.deepEqual([v(x).minutes, v(x).left[0]], [min, min * 60_000]); x.destroy(); }
  const odd = lobby('damas', 2, { clock: 5 });
  odd.act(odd.players[0], { type: 'setup', clock: 7 } as Action);
  assert.equal(v(odd).minutes, 5, 'ni otros minutos');
  odd.destroy();
});

test('al caer la bandera son tablas si a la otra parte no le alcanza, y sin reloj se espera mucho', (t) => {
  const pass = clock(t);
  const room = begin('ajedrez', 2, { clock: 3 });
  set(room, fromFen('4k3/8/8/8/8/8/4n3/4K2R w - - 0 1'));
  pass(180_000);
  assert.deepEqual([v(room).won, v(room).end], [1, 'tiempo'], 'con un caballo y una torre delante, el mate existe');
  room.destroy();
  const lone = begin('ajedrez', 2, { clock: 3 });
  set(lone, fromFen('4k3/8/8/8/8/8/8/4K2R w - - 0 1'));
  pass(180_000);
  assert.deepEqual([phase(lone), v(lone).won, v(lone).end], ['over', null, 'tiempo']);
  pass(5600);
  assert.deepEqual(lone.view(null).players.map((p) => p.place), [1, 1]);
  lone.destroy();
  const calm = begin('damas', 2, { clock: 0 });
  pass(590_000);
  assert.equal(phase(calm), 'think');
  go(calm, draughts(raw(calm).pos)[0].path);
  assert.deepEqual(v(calm).left, [0, 0]);
  pass(600_000);
  assert.deepEqual([phase(calm), v(calm).won], ['over', 0]);
  calm.destroy();
});

test('solo se mueve en su turno, lo que vale, y un toque que llega tarde no mueve otra cosa', (t) => {
  clock(t);
  const room = begin('ajedrez'), [w, b] = [who(room, 0), who(room, 1)], still = () => { assert.equal(v(room).n, 0); };
  const send = (p: typeof w, x: object) => room.act(p, { type: 'piece', n: 0, ...x } as Action);
  send(b, { path: [52, 36] }); still();
  send(w, { path: [12, 36] }); still();
  send(w, { path: [12, 28], n: 1 }); still();
  for (const path of [null, undefined, 'e2e4', [], [12], [12, 28, 36], [null, 28], ['12', '28'], [12.5, 28], [-1, 28], [12, 99], [undefined, 28], Array(5000).fill(12), { 0: 12, 1: 28 }]) { send(w, { path }); still(); }
  send(w, { path: [12, 28] });
  assert.equal(v(room).n, 1);
  // El mismo toque otra vez no hace nada.
  room.act(w, { type: 'piece', path: [28, 36], n: 0 });
  assert.equal(v(room).n, 1);
  room.destroy();
  const d = begin('damas'), one = who(d, 0);
  for (const path of [null, [], [17], [17, 24, 33], Array(500).fill(17), ['17', 26], [17, NaN]]) { d.act(one, { type: 'piece', path, n: 0 } as Action); assert.equal(v(d).n, 0); }
  // Soplar no se puede si no se acordó, ni en ajedrez.
  for (const at of [40, 'x', null]) { d.act(one, { type: 'blow', at, n: 0 } as Action); assert.equal(v(d).n, 0); }
  d.destroy();
});

test('las piezas se siguen una a una: comer, enrocar, comer al paso y coronar', (t) => {
  clock(t);
  const room = begin('ajedrez'), at = (s: string) => 'abcdefgh'.indexOf(s[0]) + (+s[1] - 1) * 8, id = (s: string) => v(room).at.indexOf(at(s));
  const [king, rook, pawn] = [id('e1'), id('h1'), id('e2')];
  go(room, 'e2e4', 'a7a6', 'e4e5', 'd7d5', 'e5d6');
  whole(room);
  assert.deepEqual([v(room).at[pawn], v(room).eaten, v(room).last], [at('d6'), 'p', { path: [at('e5'), at('d6')], eats: [{ at: at('d5'), p: 'p' }], crown: false }]);
  go(room, 'a6a5', 'g1f3', 'a5a4', 'f1e2', 'a4a3', 'e1g1');
  whole(room);
  assert.deepEqual([v(room).at[king], v(room).at[rook]], [at('g1'), at('f1')]);
  go(room, 'h7h6', 'd6c7', 'h6h5', 'c7b8n');
  whole(room);
  assert.deepEqual([v(room).at[pawn], raw(room).pos.board[at('b8')], v(room).last!.crown, v(room).eaten], [at('b8'), 'N', true, 'ppn']);
  room.destroy();
});

test('tablas: se ofrecen, se aceptan, se rechazan moviendo y no se insiste', (t) => {
  const pass = clock(t);
  const room = begin('ajedrez'), [w, b] = [who(room, 0), who(room, 1)];
  room.act(w, { type: 'draws' });
  assert.equal(v(room).offer, null, 'antes de empezar no tiene sentido');
  go(room, 'e2e4', 'e7e5');
  room.act(w, { type: 'draws' });
  assert.equal(v(room).offer, 0);
  // Quien la ofrece puede mover, y sigue en pie; la otra parte, al mover, dice que no.
  go(room, 'g1f3');
  assert.equal(v(room).offer, 0);
  go(room, 'b8c6');
  assert.equal(v(room).offer, null);
  room.act(w, { type: 'draws' });
  assert.equal(v(room).offer, null, 'acaba de ofrecerlas');
  room.act(b, { type: 'draws' });
  assert.equal(v(room).offer, 1);
  room.act(b, { type: 'draws' });
  assert.equal(phase(room), 'think', 'nadie acepta lo suyo');
  room.act(w, { type: 'draws', no: true });
  assert.equal(v(room).offer, null);
  go(room, 'f1b5', 'a7a6', 'b5a4', 'g8f6', 'e1g1', 'f8e7', 'f1e1', 'b7b5');
  room.act(w, { type: 'draws' });
  assert.equal(v(room).offer, 0, 'pasado un rato, sí');
  room.act(b, { type: 'draws' });
  assert.deepEqual([phase(room), v(room).won, v(room).end, room.duelo!.even], ['over', null, 'acuerdo', true]);
  pass(5600);
  assert.deepEqual(room.view(null).players.map((p) => [p.place, p.score]), [[1, 0], [1, 0]]);
  room.destroy();
});

test('ajedrez: a la tercera vez de la misma posición se reclaman; a la quinta, son tablas solas', (t) => {
  clock(t);
  const room = begin('ajedrez'), loop = ['g1f3', 'g8f6', 'f3g1', 'f6g8'];
  go(room, ...loop, ...loop.slice(0, 3));
  assert.equal(v(room).claim, false);
  go(room, loop[3]);
  assert.equal(v(room).claim, true);
  room.act(who(room, 1), { type: 'draws' });
  assert.equal(phase(room), 'think', 'reclama quien juega; la otra parte solo ofrece');
  room.act(who(room, 0), { type: 'draws' });
  assert.equal(phase(room), 'over');
  room.destroy();
  const long = begin('ajedrez');
  go(long, ...loop, ...loop, ...loop, ...loop.slice(0, 3));
  assert.equal(phase(long), 'think');
  go(long, loop[3]);
  assert.deepEqual([phase(long), v(long).end], ['over', 'repetida']);
  long.destroy();
});

test('jaque mate, rey ahogado y quedarse sin jugadas acaban la partida', (t) => {
  clock(t);
  const mate = begin('ajedrez');
  go(mate, 'f2f3', 'e7e5', 'g2g4', 'd8h4');
  assert.deepEqual([phase(mate), v(mate).won, v(mate).end], ['over', 1, 'mate']);
  assert.ok(mate.view(null).awards === null || Array.isArray(mate.view(null).awards));
  mate.destroy();
  const stale = begin('ajedrez');
  set(stale, fromFen('7k/8/6K1/8/8/8/8/5Q2 w - - 0 1'));
  go(stale, 'f1f7');
  assert.deepEqual([v(stale).won, v(stale).end], [null, 'ahogado']);
  stale.destroy();
  for (const [board, path, end] of [['b'.padStart(18, '.') + 'n'.padStart(9, '.'), [17, 35], 'vacio'], ['.......b..b..b.......................b.........................', [10, 17], 'bloqueo']] as [string, number[], string][]) {
    const d = begin('damas');
    if (end === 'vacio') { set(d, { board: board.padEnd(64, '.'), turn: 0, quiet: 0, thin: 0 }); go(d, path); }
    else {
      // El peón negro de la esquina no tiene por dónde salir.
      const x = [...'.'.repeat(64)]; x[24] = 'n'; x[17] = 'b'; x[10] = 'b'; x[5] = 'b';
      set(d, { board: x.join(''), turn: 0, quiet: 0, thin: 0 }); go(d, [5, 12]);
    }
    assert.deepEqual([phase(d), v(d).won, v(d).end], ['over', 0, end]);
    d.destroy();
  }
});

test('una jugada se devuelve si la otra persona quiere', (t) => {
  const pass = clock(t);
  for (const game of ['ajedrez', 'damas'] as const) {
    const room = begin(game), list = game === 'ajedrez' ? ['e2e4', 'd7d5', 'e4d5'] : ['b3a4', 'g6h5', 'h3g4'], ask = (side: number, no?: boolean) => room.act(who(room, side), { type: 'undo', no });
    assert.deepEqual(v(room).may.map((x) => x.undo), [false, false], 'al empezar no hay nada que devolver');
    ask(0);
    assert.equal(v(room).plea, null);
    go(room, list[0]);
    assert.deepEqual(v(room).may.map((x) => x.undo), [true, false]);
    const first = v(room);
    ask(0);
    assert.equal(v(room).plea, 0);
    ask(0);
    assert.equal(v(room).n, 1, 'no se la puede dar a sí');
    ask(1, true);
    assert.equal(v(room).plea, null);
    ask(0);
    assert.equal(v(room).plea, null, 'por la misma jugada no se insiste');
    // Con la respuesta ya dada, se devuelven las dos.
    pass(3000);
    go(room, list[1]);
    ask(0);
    ask(1);
    assert.deepEqual([v(room).turn, v(room).last, v(room).plea, v(room).left], [0, null, null, [300000, 300000]]);
    go(room, list[0], list[1]);
    assert.deepEqual([v(room).pos!.board === first.pos!.board, v(room).turn], [false, 0]);
    // Mover es decir que no.
    ask(1);
    assert.equal(v(room).plea, 1);
    go(room, list[2]);
    assert.equal(v(room).plea, null);
    whole(room);
    room.act(who(room, 1), { type: 'resign' });
    assert.deepEqual([v(room).plea, v(room).may.some((x) => x.undo || x.draw)], [null, false]);
    room.destroy();
  }
});

test('quien manda devuelve la última jugada, con el reloj y las piezas como estaban', (t) => {
  const pass = clock(t);
  const room = begin('ajedrez', 3);
  const host = by(room, 'J2');
  go(room, 'e2e4');
  room.act(room.players[0], { type: 'annul' });
  assert.equal(v(room).n, 1, 'quien está jugando no la devuelve por su cuenta');
  room.hostId = host.id;
  room.act(host, { type: 'annul' });
  assert.equal(v(room).at[12], 12);
  room.act(host, { type: 'annul' });
  assert.equal(v(room).n, 2, 'sin jugadas no hay nada que devolver');
  go(room, 'e2e4', 'd7d5');
  const was = v(room);
  pass(7000);
  go(room, 'e4d5');
  room.act(host, { type: 'annul' });
  const now = v(room);
  assert.deepEqual([now.pos, now.at, now.eaten, now.turn, now.last, now.left], [was.pos, was.at, '', 0, was.last, was.left]);
  assert.ok(now.n > was.n + 1, 'y un toque de antes ya no vale');
  for (let i = 0; i < 3; i++) room.act(host, { type: 'annul' });
  assert.equal((v(room).pos as Chess).castle, 'KQkq');
  assert.equal(v(room).turn, 0);
  go(room, 'd2d4');
  whole(room);
  // Saltar no le quita el tiempo a nadie.
  room.act(room.players[0], { type: 'skip' });
  assert.deepEqual([phase(room), v(room).turn], ['think', 1]);
  room.destroy();
});

test('damas: si se acordó soplar, comer no se exige y al rival le toca darse cuenta', (t) => {
  clock(t);
  // Las blancas de e3 pueden comer la de d4; mueven otra.
  const board = [...'.'.repeat(64)]; const at = (s: string) => 'abcdefgh'.indexOf(s[0]) + (+s[1] - 1) * 8;
  board[at('e3')] = 'b'; board[at('a3')] = 'b'; board[at('d4')] = 'n'; board[at('h8')] = 'n'; board[at('g7')] = 'n';
  const pos: Draughts = { board: board.join(''), turn: 0, quiet: 0, thin: 0 };
  const play = () => { const room = begin('damas', 2, { blow: true }); set(room, pos); assert.equal(v(room).chance, false); go(room, [at('a3'), at('b4')]); return room; };
  const room = play(), b = who(room, 1);
  // Se sabe que se puede soplar, pero no si hay algo ni cuál.
  assert.equal(v(room).chance, true);
  assert.ok(!JSON.stringify(room.view(b.id)).includes('"due"'));
  assert.deepEqual(owed(pos, { path: [at('a3'), at('b4')], eats: [] }), [at('e3')]);
  room.act(b, { type: 'blow', at: at('d4'), n: v(room).n });
  room.act(b, { type: 'blow', at: at('c5'), n: v(room).n });
  assert.equal(v(room).chance, true, 'ni la suya ni una casilla vacía');
  room.act(who(room, 0), { type: 'blow', at: at('e3'), n: v(room).n });
  assert.equal(v(room).chance, true);
  room.act(b, { type: 'blow', at: at('e3'), n: v(room).n });
  assert.deepEqual([v(room).puff!.ok, v(room).chance, v(room).turn, raw(room).pos.board[at('e3')], v(room).eaten], [true, false, 1, '.', 'b']);
  assert.equal(v(room).at.filter((s) => s >= 0).length, 4);
  go(room, [at('d4'), at('c3')]);
  assert.equal(v(room).puff, null);
  room.destroy();
  // Si se equivoca, se queda sin soplar y juega igual.
  const miss = play(), c = who(miss, 1);
  miss.act(c, { type: 'blow', at: at('b4'), n: v(miss).n });
  assert.deepEqual([v(miss).puff!.ok, v(miss).chance, raw(miss).pos.board[at('b4')]], [false, false, 'b']);
  miss.act(c, { type: 'blow', at: at('e3'), n: v(miss).n });
  assert.equal(raw(miss).pos.board[at('e3')], 'b');
  miss.destroy();
  // Quien comió lo que debía no se expone.
  const fair = begin('damas', 2, { blow: true });
  set(fair, pos);
  go(fair, [at('e3'), at('c5')]);
  fair.act(who(fair, 1), { type: 'blow', at: at('c5'), n: v(fair).n });
  assert.equal(v(fair).puff!.ok, false);
  fair.destroy();
  // Sin acordarlo, hay que comer.
  const strict = begin('damas', 2, { blow: false });
  set(strict, pos);
  strict.act(who(strict, 0), { type: 'piece', path: [at('a3'), at('b4')], n: v(strict).n });
  assert.equal(raw(strict).pos.turn, 0);
  strict.destroy();
});

test('damas: el tablero grande y lo que se escoge en la sala', (t) => {
  clock(t);
  const room = begin('damas', 2, { size: 10, blow: true });
  assert.deepEqual([v(room).size, v(room).blow, v(room).pos!.board.length, v(room).at.length], [10, true, 100, 40]);
  // A media partida no cambia nada.
  room.act(room.players[0], { type: 'setup', size: 8, blow: false } as Action);
  assert.deepEqual([v(room).size, v(room).blow], [10, true]);
  room.destroy();
  const odd = lobby('damas', 2, { size: 9, blow: 'x', clock: '3' });
  assert.deepEqual([v(odd).size, v(odd).blow, v(odd).minutes], [8, false, 0], 'sin tocar nada, sin reloj');
  odd.destroy();
});

test('quien se va pierde, y a quien se le cae la señal se le espera con el reloj parado', (t) => {
  const pass = clock(t);
  const room = begin('ajedrez'), [w, b] = [who(room, 0), who(room, 1)];
  go(room, 'e2e4');
  room.setConnected(b, false);
  assert.notEqual(room.view(null).paused, null);
  pass(50_000);
  room.setConnected(b, true);
  assert.equal(room.view(null).paused, null);
  go(room, 'e7e5');
  assert.deepEqual(v(room).left, [303_000, 303_000]);
  room.quit(b.id);
  assert.deepEqual([phase(room), v(room).won, v(room).end], ['podium', 0, 'solo']);
  assert.equal(room.view(null).players.find((p) => p.id === w.id)!.place, 1);
  room.destroy();
  // Si se acaba antes de tiempo con las dos personas, son tablas.
  const cut = begin('damas');
  cut.act(cut.players[0], { type: 'finish' });
  assert.deepEqual([phase(cut), v(cut).won, v(cut).end, cut.duelo!.even], ['podium', null, 'corte', true]);
  cut.destroy();
});

test('si el servidor se cae, sigue en la misma jugada, con el reloj y la cola', (t) => {
  const pass = clock(t);
  for (const game of ['ajedrez', 'damas'] as const) {
    const room = begin(game, 3, { clock: 3, blow: true });
    const step = (r: R) => { const p = raw(r).pos; const m = game === 'ajedrez' ? chess(p)[3] : draughts(p, true)[0]; go(r, 'path' in m ? m.path : [m.from, m.to]); };
    for (let i = 0; i < 7; i++) { pass(2000); step(room); }
    const was = v(room), saved = JSON.parse(JSON.stringify(room.saved));
    room.destroy();
    const back = Room.restore(saved, () => {});
    for (const p of back.players) back.setConnected(p, true);
    const now = v(back);
    assert.deepEqual([now.pos, now.at, now.eaten, now.seats, now.bench, now.left, now.n, now.turn], [was.pos, was.at, was.eaten, was.seats, was.bench, was.left, was.n, was.turn], game);
    step(back);
    whole(back);
    // Quien vuelve con el reloj casi a cero tiene unos segundos para situarse.
    raw(back).left[v(back).turn!] = 800;
    (back.duelo as any).think();
    const late = JSON.parse(JSON.stringify(back.saved));
    back.destroy();
    const again = Room.restore(late, () => {});
    for (const p of again.players) again.setConnected(p, true);
    pass(9000);
    assert.equal(phase(again), 'think');
    again.destroy();
  }
  // También mientras se escoge mano, se ven los colores o se ve cómo acabó.
  for (const stop of ['fists', 'colors', 'over']) {
    const room = lobby('ajedrez', 2);
    room.act(room.players[0], { type: 'start' });
    if (stop !== 'fists') room.act(by(room, 'J1'), { type: 'hand', value: 0 });
    if (stop === 'over') { pass(3000); room.act(who(room, 0), { type: 'resign' }); }
    assert.equal(phase(room), stop);
    const saved = JSON.parse(JSON.stringify(room.saved));
    room.destroy();
    const back = Room.restore(saved, () => {});
    for (const p of back.players) back.setConnected(p, true);
    assert.equal(phase(back), stop);
    for (let i = 0; i < 20; i++) pass(1000);
    assert.equal(phase(back), stop === 'over' ? 'podium' : 'think');
    back.destroy();
  }
});

test('partidas enteras al azar: siempre acaban, y el tablero, las piezas y lo comido cuadran', (t) => {
  const pass = clock(t);
  const ends: Record<string, number> = {};
  for (let i = 0; i < 60; i++) {
    const game: G = i % 3 ? 'damas' : 'ajedrez', rnd = dice(i * 131 + 5), room = begin(game, 2 + (i % 2), { size: i % 2 ? 10 : 8, blow: i % 4 === 1, clock: [3, 5, 10, 0][i % 4] }, i + 1);
    for (let k = 0; phase(room) === 'think'; k++) {
      assert.ok(k < 1500, `no acaba: ${game}`);
      const { pos, n, turn, chance } = v(room), p = who(room, turn!);
      if (chance && rnd() < 0.5) {
        const due = (room.damas as any).due as number[], at = due.length && rnd() < 0.7 ? due[0] : [...pos!.board].findIndex((x) => (turn ? 'bB' : 'nN').includes(x));
        room.act(p, { type: 'blow', at, n });
        assert.equal(v(room).puff!.ok, due.includes(at));
        whole(room);
        if (phase(room) !== 'think') break;
      }
      const all = game === 'ajedrez' ? chess(pos as Chess) : draughts(pos as Draughts, v(room).blow);
      // En ajedrez se come casi siempre que se puede, para llegar antes al final.
      const eat = all.filter((m) => ('eats' in m ? m.eats.length : pos!.board[m.to] !== '.')), list = eat.length && rnd() < 0.8 ? eat : all, m = list[Math.floor(rnd() * list.length)];
      if (!m) { assert.fail(`sin jugadas y sin acabar: ${pos!.board}`); }
      pass(Math.floor(rnd() * 900));
      room.act(p, { type: 'piece', path: 'path' in m ? m.path : [m.from, m.to], promo: 'promo' in m ? m.promo : undefined, n: v(room).n });
      whole(room);
      if (rnd() < 0.03 && phase(room) === 'think') {
        const [a, b] = rnd() < 0.5 ? [0, 1] : [1, 0], { n, may } = v(room);
        room.act(who(room, a), { type: 'undo' });
        assert.equal(v(room).plea, may[a].undo ? a : null);
        room.act(who(room, b), { type: 'undo', no: rnd() < 0.3 });
        whole(room);
        if (may[a].undo && v(room).n > n) assert.equal(v(room).turn, a, 'vuelve a tocarle a quien la pidió');
      }
    }
    assert.equal(phase(room), 'over');
    const x = v(room);
    assert.ok(x.end && (x.won !== null) === ['mate', 'vacio', 'bloqueo', 'rendido'].includes(x.end) || x.end === 'tiempo', `${x.end} ${x.won}`);
    ends[`${game} ${x.end}`] = (ends[`${game} ${x.end}`] ?? 0) + 1;
    pass(6000);
    assert.equal(phase(room), 'podium');
    assert.ok(room.view(null).awards!.every((a) => room.get(a.id)));
    assert.ok(JSON.stringify(room.saved).length < 30_000, `la copia pesa ${JSON.stringify(room.saved).length}`);
    room.destroy();
  }
  assert.ok(Object.keys(ends).length > 4, JSON.stringify(ends));
});

test('nadie ve nada que no esté en la mesa', (t) => {
  clock(t);
  const room = begin('damas', 3, { blow: true });
  const seen = room.players.map((p) => JSON.stringify(room.view(p.id).duelo));
  assert.equal(new Set(seen).size, 1, 'los tres ven lo mismo');
  assert.deepEqual(Object.keys(v(room)).filter((k) => ['due', 'seen', 'deeds', 'past'].includes(k)), []);
  room.destroy();
});
