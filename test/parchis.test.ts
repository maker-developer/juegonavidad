process.env.TIME_SCALE = '0.002';
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { ARRIVE, cell, crowd, drop, EAT, exit, FIVE, GATE, GOAL, HOME, mates, options, play, SAFE, spent, square, walk, walls, type Board, type Hand } from '../shared/parchis.ts';
import type { Action } from '../shared/types.ts';

const { Room } = await import('../server/game.ts');
const { finals, only, think } = await import('../server/parchis/jugada.ts');

type R = InstanceType<typeof Room>;
/** Un azar que siempre da lo mismo, para poder repetir una partida que falle. */
const dice = (seed: number) => () => (seed = (seed * 16807) % 2147483647) / 2147483647;
/** Los relojes parados: cada prueba decide cuándo se acaba el tiempo. */
function freeze(room: R) { (room as any).arm = function (ms: number) { this.stop(); this.endsAt = Date.now() + ms; this.timer = setTimeout(() => {}, 1e8); this.timer.unref(); }; }
function start(n: number, extra: object = {}, rnd?: () => number) {
  const room: R = new Room('TEST', () => {}, rnd);
  freeze(room);
  for (let i = 0; i < n; i++) room.join(`J${i}`, null);
  room.act(room.players[0], { type: 'start', game: 'parchis', ...extra });
  return room;
}
const fire = (room: R) => (room as any).fire();
const raw = (room: R) => (room.parchis as any).m;
const phase = (room: R): string => room.phase;
const view = (room: R, id: string | null = null) => room.view(id).parchis!;
const at = (room: R, c: number) => room.get(view(room).seats[c])!;
const by = (room: R, name: string) => room.players.find((p) => p.name === name)!;
/** Un tablero con las fichas donde se diga, en el orden en que llegaron. */
const board = (rows: number[][], pairs = false): Board => ({ at: rows, since: rows.map((row, c) => row.map((_, i) => 1 + c * 10 + i)), pairs });
const hand = (...left: number[]): Hand => ({ left, bonus: [], wall: false });
/** El paso en que un color pisa una casilla. */
const step = (c: number, sq: number) => { for (let s = 1; s <= GATE; s++) if (square(c, s) === sq) return s; throw new Error(`el color ${c} no pasa por la ${sq}`); };
/** Pone la mesa como haga falta y los dados que van a salir. */
function set(room: R, rows: number[][], turn: number, rolls: number[] = []) {
  const m = raw(room), b = board(rows, m.board.pairs);
  Object.assign(m, { board: b, turn, n: 100, hand: { left: [], bonus: [], wall: false }, roll: null, streak: 0, again: false, tries: 0, mover: null, both: false, last: null, stage: 'tira' });
  (room.parchis as any).base = structuredClone(b);
  (room.parchis as any).die = () => rolls.shift() ?? 1;
  (room.parchis as any).throw();
}
const roll = (room: R) => room.act(at(room, view(room).turn!), { type: 'roll' });
const hop = (room: R, i: number, count: number, both = false) => { const v = view(room); room.act(at(room, v.turn!), { type: 'hop', i, count, n: v.n, both }); };
/** Deja correr lo que se ve solo, hasta que alguien tenga que hacer algo. */
const settle = (room: R, stop: string[] = ['throw', 'move', 'podium']) => { for (let i = 0; !stop.includes(phase(room)); i++) { assert.ok(i < 60, `se queda en ${phase(room)}`); fire(room); } };

test('el tablero: salidas, seguros, pasillos y meta donde van', () => {
  assert.deepEqual([0, 1, 2, 3].map((c) => square(c, 1)), [5, 22, 39, 56]);
  assert.deepEqual([0, 1, 2, 3].map((c) => square(c, GATE)), [68, 17, 34, 51]);
  assert.equal(SAFE.size, 12);
  for (let c = 0; c < 4; c++) {
    const path = Array.from({ length: GOAL + 1 }, (_, s) => cell(c, s));
    assert.deepEqual([path[HOME], path[GOAL]], [0, 0]);
    assert.equal(new Set(path.slice(1, GOAL)).size, 71, 'no se pisa dos veces la misma casilla');
    // Cada pasillo es solo de su color, y de un paso al siguiente se avanza una casilla.
    for (let s = 1; s < GATE; s++) assert.equal(path[s + 1], (path[s] % 68) + 1);
    assert.ok(path.slice(GATE + 1, GOAL).every((x) => x > 100 * (c + 1) && x < 100 * (c + 1) + 8));
  }
});

test('andar: la barrera no se salta, caben dos y a la meta se llega justo', () => {
  const s = (sq: number) => step(0, sq);
  // Barrera azul en la 20: el amarillo no pasa ni cae encima.
  const wall = board([[s(15), HOME], [step(1, 30), step(1, 30)], [], []]);
  assert.equal(walk(wall, 0, 0, 14)?.to, s(29));
  assert.equal(walk(wall, 0, 0, 15), null);
  assert.equal(walk(wall, 0, 0, 16), null);
  // La propia tampoco.
  const own = board([[s(15), s(18), s(18)], [], [], []]);
  assert.equal(walk(own, 0, 0, 2)?.to, s(17));
  assert.deepEqual([walk(own, 0, 0, 3), walk(own, 0, 0, 5)], [null, null]);
  // Dos de distinto color en un seguro no son barrera, pero ahí ya no cabe nadie.
  const mixed = board([[s(26)], [step(1, 29)], [step(2, 29)], []]);
  assert.equal(walk(mixed, 0, 0, 3), null);
  assert.equal(walk(mixed, 0, 0, 4)?.to, s(30));
  // A la meta, ni un paso de más. Y en el pasillo nadie más estorba.
  const end = board([[GOAL - 4, GATE], [GOAL - 4, GOAL - 4], [], []]);
  assert.deepEqual([walk(end, 0, 0, 4)?.to, walk(end, 0, 0, 5)], [GOAL, null]);
  assert.equal(walk(end, 0, 1, 8)?.to, GOAL);
  assert.equal(walk(end, 0, 1, 9), null);
  // Dos propias en el pasillo también cierran el paso.
  assert.equal(walk(board([[GATE, 67, 67], [], [], []]), 0, 0, 4), null);
  assert.equal(walk(board([[HOME], [], [], []]), 0, 0, 3), null, 'desde casa solo se sale con un cinco');
});

test('comer: solo fuera de los seguros, nunca a tu pareja, y se cuentan veinte', () => {
  const b = (pairs: boolean) => board([[step(0, 10)], [], [step(2, 13)], []], pairs);
  assert.deepEqual(walk(b(false), 0, 0, 3)?.eats, [2, 0]);
  assert.equal(walk(b(true), 0, 0, 3)?.eats, null);
  assert.equal(walk(board([[step(0, 10)], [step(1, 12)], [], []]), 0, 0, 2)?.eats, null, 'en un seguro no se come');
  const go = options(b(false), 0, hand(3, 6)).find((o) => o.go.n === 3)!, next = play(b(false), hand(3, 6), go, 99);
  assert.deepEqual([next.board.at[0], next.board.at[2], next.hand], [[step(0, 13)], [HOME], { left: [6], bonus: [EAT], wall: false }]);
  // El premio va antes que el otro dado, y lo cuenta cualquiera de las suyas.
  assert.deepEqual(options(next.board, 0, next.hand).map((o) => [o.go.n, o.uses.length]), [[EAT, 0]]);
  // Si no hay quien lo cuente, se pierde.
  const stuck = board([[GOAL - 3], [], [], []]);
  assert.deepEqual(options(stuck, 0, { left: [2], bonus: [EAT], wall: false }), []);
  assert.deepEqual(drop({ left: [2], bonus: [EAT], wall: false }), { left: [2], bonus: [], wall: false });
});

test('llegar cuenta diez con otra ficha', () => {
  const b = board([[GOAL - 2, 20], [], [], []]), o = options(b, 0, hand(2)).find((x) => x.go.to === GOAL)!, next = play(b, hand(2), o, 9);
  assert.deepEqual(next.hand.bonus, [ARRIVE]);
  assert.deepEqual(options(next.board, 0, next.hand).map((x) => [x.go.i, x.go.to]), [[1, 30]]);
});

test('con un cinco se sale, también si lo suman los dos dados', () => {
  const b = board([[HOME, 30], [], [], []]);
  assert.deepEqual(options(b, 0, hand(5, 2)).map((o) => [o.go.from, o.go.to, o.uses]), [[HOME, 1, [0]]]);
  assert.deepEqual(options(b, 0, hand(2, 5)).map((o) => o.uses), [[1]]);
  assert.deepEqual(options(b, 0, hand(1, 4)).map((o) => [o.go.to, o.uses]), [[1, [0, 1]]]);
  assert.ok(options(b, 0, hand(3, 4)).every((o) => o.go.i === 1));
  // Con las dos propias en la salida no se puede, y el cinco se cuenta con otra.
  assert.equal(exit(board([[HOME, 1, 1], [], [], []]), 0), null);
  assert.deepEqual(options(board([[HOME, 1, 1, 9], [], [], []]), 0, hand(5)).map((o) => o.go.from), [1, 9]);
});

test('al salir con la salida llena se come a la última de otro bando que llegó', () => {
  const s1 = step(1, 5), s2 = step(2, 5), full = (rows: number[][], since: number[][], pairs = false): Board => ({ at: rows, since, pairs });
  assert.deepEqual(exit(full([[HOME], [s1], [s2], []], [[0], [7], [4], []]), 0)?.eats, [1, 0]);
  assert.deepEqual(exit(full([[HOME], [s1], [s2], []], [[0], [3], [4], []]), 0)?.eats, [2, 0]);
  assert.deepEqual(exit(full([[HOME, 1], [s1], [], []], [[0, 9], [3], [], []]), 0)?.eats, [1, 0], 'con una propia, la otra');
  assert.equal(exit(full([[HOME], [s1], [], []], [[0], [3], [], []]), 0)?.eats, null, 'si cabe, no se come');
  assert.deepEqual(exit(full([[HOME], [s1, s1], [], []], [[0], [3, 8], [], []]), 0)?.eats, [1, 1], 'una barrera ajena en tu salida se rompe');
  // En parejas, a la de enfrente se la respeta.
  assert.deepEqual(exit(full([[HOME], [s1], [s2], []], [[0], [3], [8], []], true), 0)?.eats, [1, 0]);
  assert.equal(exit(full([[HOME, 1], [], [s2], []], [[0, 2], [], [8], []], true), 0), null);
});

test('si toca repetir hay que abrir la barrera, siempre que se pueda', () => {
  const b = board([[10, 10, 30], [], [], []]), wall = { ...hand(4, 4), wall: true };
  assert.deepEqual(walls(b, 0), [10]);
  assert.deepEqual(options(b, 0, wall).map((o) => o.go.from), [10]);
  const next = play(b, wall, options(b, 0, wall)[0], 5);
  assert.deepEqual([next.hand.wall, options(next.board, 0, next.hand).length], [false, 3], 'abierta, el otro dado es libre');
  // Si otra barrera la tapa, no hay más remedio que mover otra.
  const shut = board([[10, 10, 30], [step(1, square(0, 12)), step(1, square(0, 12))], [], []]);
  assert.deepEqual(options(shut, 0, wall).map((o) => o.go.from), [30]);
});

test('lo que no tiene elección se sabe antes de preguntar', () => {
  // Una sola ficha: tres y cuatro acaban igual en cualquier orden.
  assert.ok(only(board([[10], [], [], []]), 0, hand(3, 4)));
  assert.equal(only(board([[10, 20], [], [], []]), 0, hand(3, 4)), null);
  // Con dos fichas iguales no hay nada que pensar si solo se cuenta un dado.
  assert.ok(only(board([[HOME, HOME, 10, 10], [], [], []]), 0, hand(4)));
  // El orden importa si por el camino se come.
  const eat = board([[11], [], [step(2, square(0, 14))], []]);
  assert.equal(only(eat, 0, hand(3, 4)), null);
  assert.equal(think(eat, 0, hand(3, 4)).go.n, 3, 'y el juego come');
  for (const e of finals(eat, 0, hand(3, 4))) assert.ok(e.first.go.to > 11);
});

test('partidas enteras: nadie pisa donde no puede y siempre gana alguien', () => {
  let eats = 0, burns = 0, exits = 0, forced = 0;
  const won = new Set<number>();
  for (let g = 1; g <= 60; g++) {
    const people = 2 + (g % 3), one = g % 4 === 0, duos = people === 4 && g % 2 > 0, rnd = dice(g * 131), room = start(people, { dice: one ? 1 : 2, tokens: g % 5 === 0 ? 4 : 2, duos }, rnd);
    const pairs = view(room).pairs;
    assert.equal(pairs, duos);
    for (let k = 0; phase(room) !== 'podium'; k++) {
      assert.ok(k < 12000, `la partida ${g} no se acaba`);
      const v = view(room), m = raw(room), b: Board = m.board;
      const seen = new Map<number, number[]>();
      b.at.forEach((row, c) => row.forEach((s) => { assert.ok(s >= HOME && s <= GOAL); const x = cell(c, s); if (x) seen.set(x, [...(seen.get(x) ?? []), c]); }));
      for (const [x, list] of seen) {
        assert.ok(list.length <= 2, `tres en la ${x}`);
        if (list.length === 2 && x < 100 && !SAFE.has(x)) assert.ok(mates(pairs, list[0], list[1]), `rivales juntos en la ${x}`);
      }
      const before = b.at.map((row) => [...row]);
      if (phase(room) === 'throw') { roll(room); assert.equal(phase(room), 'tumble'); assert.equal(view(room).roll!.length, one ? 1 : 2); continue; }
      if (phase(room) === 'move') {
        const c = pairs && b.at[v.turn!].every((s) => s === GOAL) ? (v.turn! + 2) % 4 : v.turn!, all = options(b, c, m.hand), o = all[Math.floor(rnd() * all.length)];
        assert.ok(all.length > 0 && !spent(m.hand));
        hop(room, o.go.i, o.go.n);
        assert.equal(phase(room), 'walk');
      } else fire(room);
      const { last } = view(room);
      if (phase(room) === 'walk' && last && last.n === view(room).n) {
        const now = raw(room).board.at;
        assert.equal(before[last.c][last.i], last.from);
        assert.equal(now[last.c][last.i], last.to);
        assert.ok(last.from === HOME ? last.to === 1 : last.to - last.from === last.count);
        if (last.from === HOME) exits++;
        if (last.auto) forced++;
        if (last.eats) { eats++; assert.equal(now[last.eats.c][last.eats.i], HOME); assert.ok(!mates(pairs, last.eats.c, last.c)); }
      }
      if (phase(room) === 'burn') burns++;
    }
    const end = room.view(null).players.filter((p) => p.place === 1), v = view(room);
    assert.equal(end.length, pairs ? 2 : 1);
    for (const p of end) assert.ok(raw(room).board.at[v.seats.indexOf(p.id)].every((s: number) => s === GOAL));
    for (const p of end) won.add(v.seats.indexOf(p.id));
    room.destroy();
  }
  assert.ok(eats > 40 && burns > 3 && exits > 200 && forced > 500, JSON.stringify({ eats, burns, exits, forced }));
  assert.equal(won.size, 4, 'ganan todos los colores');
});

test('quién sale: cada quien tira, y empieza el más alto', () => {
  for (let g = 1; g <= 30; g++) {
    const room = start(2 + (g % 3), {}, dice(g * 97)), v = view(room), top = Math.max(...v.first!);
    assert.equal(phase(room), 'first');
    assert.deepEqual(v.first!.map((x) => x > 0), v.seats.map(Boolean));
    assert.deepEqual([v.first!.filter((x) => x === top).length, v.first!.indexOf(top)], [1, v.turn]);
    fire(room);
    assert.deepEqual([phase(room), view(room).turn, view(room).first], ['throw', v.turn, null]);
    room.destroy();
  }
});

test('el turno: tirar, mover y pasar a quien sigue', () => {
  const room = start(4);
  set(room, [[10, 30], [HOME, HOME], [HOME, HOME], [HOME, HOME]], 0, [2, 3 + 1]);
  const other = at(room, 1), me = at(room, 0);
  room.act(other, { type: 'roll' });
  assert.equal(phase(room), 'throw', 'solo tira quien tiene el turno');
  room.act(me, { type: 'roll' });
  assert.deepEqual([phase(room), view(room).roll], ['tumble', [2, 4]]);
  fire(room);
  assert.equal(phase(room), 'move');
  const n = view(room).n;
  for (const a of [{ i: 0, count: 3, n }, { i: 5, count: 2, n }, { i: 0, count: 2, n: n - 1 }, { i: NaN, count: 2, n }, { i: 'x', count: 2, n }] as any[]) { room.act(me, { type: 'hop', ...a }); assert.equal(phase(room), 'move'); }
  room.act(other, { type: 'hop', i: 0, count: 2, n } as Action);
  assert.equal(phase(room), 'move');
  hop(room, 0, 4);
  assert.deepEqual([phase(room), view(room).last?.to, view(room).left, view(room).last?.auto], ['walk', 14, [2], false]);
  room.act(me, { type: 'hop', i: 1, count: 2, n } as Action);
  assert.deepEqual(view(room).at[0], [14, 30], 'un toque de más no mueve nada');
  fire(room);
  assert.equal(phase(room), 'move');
  hop(room, 1, 2);
  fire(room);
  assert.deepEqual([phase(room), view(room).turn, view(room).at[0]], ['throw', 1, [14, 32]]);
  room.destroy();
});

test('los dos dados con la misma ficha, de un toque; si come por el camino, antes se cuentan los veinte', () => {
  const room = start(2);
  set(room, [[10, 30], [], [HOME, HOME], []], 0, [2, 4]);
  roll(room); fire(room);
  hop(room, 0, 2, true);
  assert.deepEqual(view(room).at[0], [12, 30]);
  fire(room);
  assert.deepEqual([phase(room), view(room).at[0], view(room).last?.auto], ['walk', [16, 30], false]);
  settle(room);
  assert.equal(view(room).turn, 2);
  set(room, [[10, 30], [], [step(2, square(0, 12)), HOME], []], 0, [2, 4]);
  roll(room); fire(room);
  hop(room, 0, 2, true);
  fire(room);
  assert.deepEqual([phase(room), view(room).bonus, view(room).left], ['move', EAT, [4]], 'primero el premio, y se escoge con cuál');
  hop(room, 1, EAT);
  fire(room);
  assert.deepEqual([phase(room), view(room).bonus, view(room).at[0], view(room).at[2]], ['move', null, [12, 50], [HOME, HOME]]);
  assert.deepEqual([at(room, 0).stats.bites, at(room, 2).stats.bitten], [1, 1]);
  room.destroy();
});

test('dobles: se repite, y a la tercera la última que se movió vuelve a casa', () => {
  const room = start(2);
  set(room, [[10, 30], [], [HOME, HOME], []], 0, [3, 3, 4, 4, 2, 2, 6, 6]);
  for (const x of [3, 4]) {
    roll(room); fire(room);
    hop(room, 0, x); fire(room);
    hop(room, 1, x); fire(room);
    assert.deepEqual([phase(room), view(room).turn], ['throw', 0]);
  }
  assert.equal(view(room).streak, 2);
  roll(room); fire(room);
  assert.deepEqual([phase(room), view(room).at[0], view(room).last?.to], ['burn', [17, HOME], HOME]);
  fire(room);
  assert.deepEqual([phase(room), view(room).turn], ['throw', 2]);
  // Si ya iba por su pasillo, se queda donde está; el turno se pierde igual.
  set(room, [[GATE + 2, 30], [], [HOME, HOME], []], 0, [1, 1, 1, 1, 6, 6]);
  for (let k = 0; k < 2; k++) { roll(room); fire(room); hop(room, 1, 1); fire(room); hop(room, 0, 1); fire(room); }
  roll(room); fire(room);
  assert.deepEqual([phase(room), view(room).at[0], view(room).last], ['burn', [GATE + 4, 32], null]);
  room.destroy();
});

test('con un dado: tres intentos para salir, el seis repite y vale siete sin fichas en casa', () => {
  const room = start(2, { dice: 1 });
  assert.equal(view(room).dice, 1);
  set(room, [[HOME, HOME], [], [HOME, HOME], []], 0, [1, 2, 3, 4, 5, 6, 6, 3]);
  for (let k = 0; k < 3; k++) { assert.deepEqual([phase(room), view(room).turn], ['throw', 0], `intento ${k + 1}`); roll(room); settle(room); }
  assert.equal(view(room).turn, 2);
  roll(room); settle(room);
  assert.deepEqual([phase(room), view(room).turn], ['throw', 2]);
  roll(room); settle(room);
  assert.deepEqual([view(room).at[2], view(room).turn], [[1, HOME], 0], 'sale con el cinco y pasa el turno');
  // Todas fuera: el seis cuenta siete y repite.
  set(room, [[10, 30], [], [HOME, HOME], []], 0, [6, 6, 6]);
  roll(room); fire(room);
  assert.deepEqual([view(room).roll, view(room).left], [[6], [7]]);
  hop(room, 0, 7); fire(room);
  assert.deepEqual([phase(room), view(room).turn, view(room).at[0]], ['throw', 0, [17, 30]]);
  // Con una en casa cuenta seis.
  set(room, [[10, HOME], [], [HOME, HOME], []], 0, [6]);
  roll(room); fire(room);
  assert.equal(view(room).last?.to, 16);
  room.destroy();
});

test('parejas: no se comen, quien acaba tira por la otra persona y ganan juntas', () => {
  const room = start(4, { duos: true });
  assert.ok(view(room).pairs);
  assert.equal(new Set(view(room).seats).size, 4);
  set(room, [[GOAL, GOAL], [HOME, HOME], [GOAL - 9, 20], [HOME, HOME]], 0, [3, 4]);
  roll(room); fire(room);
  assert.equal(phase(room), 'move', 'el amarillo ya acabó: mueve el rojo');
  hop(room, 0, 3); fire(room);
  assert.deepEqual([view(room).last?.c, view(room).at[2]], [2, [GOAL - 6, 20]]);
  hop(room, 1, 4); settle(room);
  assert.equal(view(room).turn, 1);
  // Con las cuatro de la pareja dentro se acaba, tire quien tire.
  set(room, [[GOAL, GOAL], [30, HOME], [GOAL - 3, GOAL], [HOME, HOME]], 0, [3, 4]);
  roll(room); fire(room);
  assert.deepEqual([phase(room), view(room).at[2]], ['walk', [GOAL, GOAL]]);
  fire(room);
  assert.deepEqual([phase(room), view(room).won], ['crown', 0]);
  fire(room);
  const v = room.view(null);
  assert.equal(v.phase, 'podium');
  assert.deepEqual(v.parchis!.seats.map((id) => v.players.find((p) => p.id === id)!.place), [1, 2, 1, 2]);
  room.destroy();
});

test('quien se va recoge sus fichas; en parejas las lleva su pareja', () => {
  const room = start(4);
  set(room, [[10, 30], [12, HOME], [14, HOME], [16, HOME]], 1, [1, 2]);
  const blue = at(room, 1);
  room.quit(blue.id);
  assert.deepEqual([phase(room), view(room).turn, view(room).at[1], view(room).seats[1]], ['throw', 2, [], null], 'le tocaba: sigue el rojo');
  room.quit(at(room, 0).id);
  assert.deepEqual([view(room).turn, view(room).at[0]], [2, []]);
  room.quit(at(room, 3).id);
  assert.deepEqual([phase(room), room.view(null).forfeit], ['podium', true]);
  room.destroy();

  const duo = start(4, { duos: true });
  set(duo, [[10, 30], [12, HOME], [14, HOME], [16, HOME]], 2, [1, 2]);
  const red = at(duo, 2), yellow = at(duo, 0);
  duo.quit(red.id);
  assert.deepEqual([phase(duo), view(duo).turn, view(duo).at[2], view(duo).seats[2]], ['throw', 2, [14, HOME], yellow.id]);
  duo.act(yellow, { type: 'roll' });
  assert.equal(phase(duo), 'tumble', 'su pareja tira también por ese color');
  assert.deepEqual(duo.view(null).players.map((p) => p.place).sort(), [1, 2, 2]);
  duo.quit(yellow.id);
  assert.deepEqual([phase(duo), duo.view(null).forfeit, duo.view(null).players.map((p) => p.place)], ['podium', true, [1, 1]]);
  duo.destroy();
});

test('si se acaba el tiempo tira y mueve el juego, y a quien no está se le espera menos', () => {
  const room = start(3);
  set(room, [[10, 30], [HOME, HOME], [], [HOME, HOME]].map((r, c) => (view(room).seats[c] ? (r.length ? r : [HOME, HOME]) : [])), 0, [2, 4]);
  const full = (room as any).total;
  fire(room);
  assert.equal(phase(room), 'tumble');
  fire(room);
  assert.equal(phase(room), 'move');
  fire(room);
  assert.deepEqual([phase(room), view(room).last?.auto], ['walk', true]);
  settle(room);
  const next = view(room).turn!;
  if (phase(room) === 'move') settle(room, ['throw']);
  room.setConnected(at(room, view(room).turn!), false);
  assert.ok((room as any).total < full, `${(room as any).total} y ${full}`);
  room.setConnected(room.get(view(room).seats[view(room).turn!])!, true);
  assert.equal((room as any).total, full);
  assert.ok(next >= 0);
  room.destroy();
});

test('una caída del servidor en cualquier momento: se sigue por donde iba', () => {
  for (let g = 1; g <= 12; g++) {
    const rnd = dice(g * 613);
    let room = start(4, { duos: g % 2 > 0, tokens: 2, dice: g % 3 ? 2 : 1 }, rnd);
    for (let k = 0; phase(room) !== 'podium'; k++) {
      assert.ok(k < 9000);
      if (k % 7 === 3) {
        const old = view(room), back: R = Room.restore(JSON.parse(JSON.stringify(room.saved)), () => {});
        // El reloj, parado otra vez; y vuelven todos.
        freeze(back);
        for (const p of back.players) back.setConnected(p, true);
        const v = view(back);
        assert.deepEqual([v.seats, v.key, v.pairs, v.tokens, v.dice], [old.seats, old.key, old.pairs, old.tokens, old.dice]);
        // La copia guarda lo mismo que se ve; lo que no tenía elección puede haberse movido ya.
        if (phase(room) !== 'burn') assert.deepEqual((room.saved!.engine as any).m.board.at, old.at, `${phase(room)} ${g} ${k}`);
        room.destroy();
        room = back;
      }
      if (phase(room) === 'throw') roll(room);
      else if (phase(room) === 'move') { const m = raw(room), c = (room.parchis as any).who(m.turn), o = think(m.board, c, m.hand); hop(room, o.go.i, o.go.n); }
      else fire(room);
    }
    assert.ok(room.view(null).players.some((p) => p.place === 1));
    room.destroy();
  }
});

test('los puestos: de dos, enfrente; cambiar de color; y quien espera entra por quien pierde', () => {
  const room: R = new Room('TEST', () => {});
  freeze(room);
  for (let i = 0; i < 2; i++) room.join(`J${i}`, null);
  room.act(room.players[0], { type: 'setup', game: 'parchis' });
  const names = () => view(room).seats.map((id) => (id ? room.get(id)!.name : '-')).join(' ');
  assert.equal(names(), 'J0 - J1 -');
  const [a, b] = room.players;
  room.act(b, { type: 'seat', id: b.id, at: 1 });
  assert.equal(names(), '- J1 - J0', 'al moverse, la otra persona queda enfrente');
  room.act(b, { type: 'seat', id: a.id, at: 0 });
  assert.equal(names(), '- J1 - J0', 'nadie mueve a otra persona');
  room.act(a, { type: 'seat', id: a.id, at: 1 });
  assert.equal(names(), '- J0 - J1', 'quien manda sí se cambia con quien esté');
  for (let i = 2; i < 6; i++) room.join(`J${i}`, null);
  assert.equal(names(), 'J2 J0 J3 J1');
  assert.deepEqual(view(room).bench.map((id) => room.get(id)!.name), ['J4', 'J5']);
  assert.equal(view(room).pairs, false);
  room.act(a, { type: 'setup', duos: true, tokens: 2, dice: 1 });
  assert.deepEqual([view(room).pairs, view(room).tokens, view(room).dice], [true, 2, 1]);
  room.act(a, { type: 'setup', duos: 'x', tokens: 3, dice: 7 } as any);
  assert.deepEqual([view(room).pairs, view(room).tokens, view(room).dice], [true, 2, 1]);
  const before = names();
  for (let i = 0; i < 3; i++) room.act(a, { type: 'pairs' });
  assert.equal(names(), before, 'tres vueltas y están como al principio');
  room.act(a, { type: 'setup', duos: false });
  room.act(a, { type: 'start', game: 'parchis' });
  assert.deepEqual([by(room, 'J4').in, by(room, 'J0').in, view(room).pairs], [false, true, false]);
  const rows = view(room).seats.map((id) => (id === by(room, 'J3').id ? [GOAL, GOAL] : id === by(room, 'J0').id ? [40, 40] : [HOME, 3]));
  set(room, rows, 0);
  (room as any).toPodium();
  assert.deepEqual([room.view(null).players.find((p) => p.name === 'J3')!.place, room.view(null).players.find((p) => p.name === 'J4')!.place], [1, 0]);
  room.act(room.get(room.hostId)!, { type: 'again' });
  assert.deepEqual(names().split(' ').sort(), ['J0', 'J3', 'J4', 'J5'], 'se quedan quien ganó y quien iba más cerca');
  room.destroy();
});

test('quien mira y quien juega reciben lo mismo: aquí no hay nada que esconder', () => {
  const room = start(3, {}, dice(5));
  assert.deepEqual(view(room), view(room, room.players[1].id));
  assert.equal(JSON.stringify(view(room)).includes('token'), JSON.stringify(view(room)).includes('tokens'));
  assert.ok(crowd(raw(room).board, 5).length === 0);
  room.destroy();
});
