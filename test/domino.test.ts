process.env.TIME_SCALE = '0.002';
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { bounds, camera, chain, landing, room as space, scale } from '../client/src/cadena.ts';
import { ends, lay, SET, sides, sum, team, type Laid, type Side } from '../shared/domino.ts';

const { Room } = await import('../server/game.ts');
const { moves, think } = await import('../server/domino/jugada.ts');

type R = InstanceType<typeof Room>;
/** Un azar que siempre da lo mismo, para poder repetir una partida que falle. */
const dice = (seed: number) => () => (seed = (seed * 16807) % 2147483647) / 2147483647;
/** Una sala con los relojes parados: cada prueba decide cuándo se acaba el tiempo. */
function start(n: number, extra: object = {}, rnd?: () => number) {
  const room: R = new Room('TEST', () => {}, rnd);
  freeze(room);
  for (let i = 0; i < n; i++) room.join(`J${i}`, null);
  room.act(room.players[0], { type: 'start', game: 'domino', ...extra });
  return room;
}
function freeze(room: R) { (room as any).arm = function (ms: number) { this.stop(); this.endsAt = Date.now() + ms; this.timer = setTimeout(() => {}, 1e8); this.timer.unref(); }; }
const fire = (room: R) => (room as any).fire();
const raw = (room: R) => (room.domino as any).h;
const phase = (room: R): string => room.phase;
const view = (room: R, id: string | null = null) => room.view(id).domino!;
const seat = (room: R, i: number) => room.get(view(room).seats[i])!;
/** Pone las cuatro manos y la mesa que hagan falta, con el turno donde se diga. */
function set(room: R, hands: number[][], line: Laid[], turn: number, extra: object = {}) {
  Object.assign(raw(room), { hands, line, turn, plays: line.length, must: null, still: 0, last: null, ...extra });
  (room as any).phase = 'tile';
}
const place = (room: R, tile: number, side: Side = 1) => { const v = view(room); room.act(seat(room, v.turn!), { type: 'tile', tile, side, n: v.n }); };
const check = (line: Laid[]) => { for (let i = 1; i < line.length; i++) assert.equal(line[i - 1][1], line[i][0]); };

test('las fichas: 28, sin repetir, y casan por donde deben', () => {
  assert.equal(new Set(SET).size, 28);
  assert.equal(sum(SET), 168);
  assert.deepEqual(sides(65, []), [1]);
  const line = [lay(66, 1, [], 0, 0)];
  assert.deepEqual(sides(65, line), [0, 1]);
  assert.deepEqual(sides(54, line), []);
  line.push(lay(65, 1, line, 1, 1));
  line.unshift(lay(60, 0, line, 2, 2));
  assert.deepEqual(line.map(([a, b]) => [a, b]), [[0, 6], [6, 6], [6, 5]]);
  assert.deepEqual(ends(line), [0, 5]);
  assert.deepEqual(sides(50, line), [0, 1]);
});

test('partidas enteras: turno a la derecha, nada se pierde y la cuenta cuadra', () => {
  let blocked = 0, passes = 0, hands = 0;
  for (let g = 1; g <= 40; g++) {
    const rnd = dice(g * 77), room = start(4, { goal: g % 2 ? 100 : 200, prizes: g % 3 === 0 }, rnd);
    let lead = -1, before = [0, 0], last = -1, opened = false;
    for (let step = 0; phase(room) !== 'podium'; step++) {
      assert.ok(step < 4000, 'la partida se acaba');
      const v = view(room), h = raw(room);
      switch (phase(room)) {
        case 'deal':
          assert.equal(new Set(h.hands.flat()).size, 28);
          assert.ok(h.hands.every((x: number[]) => x.length === 7));
          if (hands === 0 || v.hand === 1) assert.ok(h.hands[v.lead].includes(66), 'abre quien tiene el doble seis'); else assert.equal(v.lead, lead);
          before = [...v.marks]; last = -1; opened = false; hands++;
          break;
        case 'tile': {
          const me = seat(room, v.turn!), mine = view(room, me.id).mine!;
          if (last >= 0) assert.equal(v.turn, (last + 1) % 4, 'el turno va a la derecha'); else assert.equal(v.turn, v.lead);
          assert.equal(new Set([...h.hands.flat(), ...v.line.map(([a, b]) => Math.max(a, b) * 10 + Math.min(a, b))]).size, 28);
          const can = v.must !== null ? [{ tile: v.must, side: 1 as Side }] : moves(mine, v.line);
          assert.ok(can.length);
          if (!opened && v.hand === 1) assert.equal(can[0].tile, 66);
          opened = true;
          const x = can[Math.floor(rnd() * can.length)];
          last = v.turn!;
          place(room, x.tile, x.side);
          check(view(room).line);
          assert.equal(view(room).n, v.n + 1);
          continue;
        }
        case 'pass':
          assert.equal(moves(h.hands[v.passed!], v.line).length, 0, 'solo pasa quien no lleva');
          last = v.passed!; passes++;
          break;
        case 'count': {
          const e = v.end!, left = v.hands!.map(sum);
          assert.deepEqual(e.count, left);
          const pair = [left[0] + left[2], left[1] + left[3]];
          if (e.kind === 'domino') { assert.equal(v.left[e.seat], 0); assert.equal(e.team, team(e.seat)); assert.equal(e.next, e.seat); }
          else {
            blocked++;
            assert.ok(h.hands.every((x: number[]) => !moves(x, v.line).length));
            assert.equal(e.team, pair[0] === pair[1] ? null : pair[0] < pair[1] ? 0 : 1);
          }
          const extra = [0, 1].map((t) => v.won.filter((p) => team(p.seat) === t).reduce((n, p) => n + p.points, 0));
          for (const t of [0, 1]) assert.equal(v.marks[t] - before[t] - extra[t], t === e.team ? pair[0] + pair[1] : 0);
          // La libreta lleva una línea por mano, y suma lo mismo que el marcador.
          assert.equal(v.sheet.length, v.hand);
          assert.deepEqual([0, 1].map((t) => v.sheet.reduce((n, x) => n + x[t], 0)), v.marks);
          lead = e.next;
        }
      }
      fire(room);
    }
    const v = view(room), list = room.view(null).players;
    assert.ok(Math.max(...v.marks) >= v.goal && v.marks[0] !== v.marks[1]);
    const win = v.marks[0] > v.marks[1] ? 0 : 1;
    v.seats.forEach((id, i) => { const p = list.find((x) => x.id === id)!; assert.equal(p.score, v.marks[team(i)]); assert.equal(p.place, team(i) === win ? 1 : 2); });
    assert.ok(room.view(null).awards!.length > 0);
  }
  assert.ok(blocked > 3 && passes > 100, `${blocked} tranques, ${passes} pases`);
});

test('nadie ve las fichas de otro, y quien mira no ve ninguna', () => {
  const room = start(5);
  fire(room);
  const v = view(room), out = v.bench[0];
  assert.equal(v.bench.length, 1);
  assert.equal(view(room, out).mine, null);
  assert.equal(v.mine, null);
  assert.equal(v.hands, null);
  for (let i = 0; i < 4; i++) {
    const id = v.seats[i]!, text = JSON.stringify(room.view(id));
    assert.deepEqual([...view(room, id).mine!].sort(), [...raw(room).hands[i]].sort());
    for (let j = 0; j < 4; j++) if (j !== i) assert.ok(!text.includes(JSON.stringify(raw(room).hands[j])));
  }
  assert.equal(room.view(null).players.find((p) => p.id === out)!.place, 0);
});

test('solo juega quien tiene el turno, con una ficha suya que case y pensada para esta mesa', () => {
  const room = start(4);
  fire(room);
  set(room, [[65, 10], [64, 21], [63, 20], [62, 30]], [lay(66, 1, [], 3, 0)], 0);
  const [a, b] = [seat(room, 0), seat(room, 1)];
  room.act(b, { type: 'tile', tile: 64, side: 1, n: 1 });
  room.act(a, { type: 'tile', tile: 10, side: 1, n: 1 });
  room.act(a, { type: 'tile', tile: 64, side: 1, n: 1 });
  room.act(a, { type: 'tile', tile: 65, side: 1, n: 0 });
  room.act(a, { type: 'tile', tile: Number.NaN, side: 1, n: 1 });
  room.act(a, { type: 'tile', tile: '65' as never, side: 1, n: 1 });
  assert.equal(view(room).n, 1);
  room.act(a, { type: 'tile', tile: 65, side: 7 as Side, n: 1 });
  assert.equal(view(room).n, 2);
  assert.equal(view(room).turn, 1);
  room.act(a, { type: 'tile', tile: 10, side: 1, n: 2 });
  assert.equal(view(room).n, 2);
});

test('el tranque: gana la pareja con menos puntos y sale quien menos tenía; igualados, nadie anota', () => {
  /** Quien abre cierra la mesa a blancos con el uno-blanco. */
  const block = (hands: number[][], lead = 0) => {
    const room = start(4);
    fire(room);
    set(room, hands, [[1, 1, 3, 0], [1, 0, 3, 1]], 0, { lead });
    place(room, 10, 0);
    return room;
  };
  const end = (room: R) => { assert.equal(phase(room), 'count'); const v = view(room); assert.equal(v.end!.kind, 'tranque'); return [v.end!.count, v.end!.team, v.end!.points, v.end!.next, v.marks]; };
  assert.deepEqual(end(block([[10, 22], [33, 44], [32], [55, 42]])), [[4, 14, 5, 16], 0, 39, 0, [39, 0]]);
  // Se tranca y pierde: anota la otra pareja, y sale de ellos quien menos tenía.
  assert.deepEqual(end(block([[10, 66], [33], [65], [21]])), [[12, 6, 11, 3], 1, 32, 3, [0, 32]]);
  assert.deepEqual(end(block([[10, 32], [33], [52], [42]], 2)), [[5, 6, 7, 6], null, 0, 3, [0, 0]]);
  // Mientras a alguien le quede un blanco, se sigue.
  const room = block([[10, 22], [33, 44], [30], [55, 42]]);
  assert.equal(phase(room), 'pass');
  fire(room);
  assert.equal(phase(room), 'tile');
  assert.equal(view(room).turn, 2);
});

test('los premios: capicúa, pase de salida y paso corrido, solo si se eligieron', () => {
  for (const prizes of [true, false]) {
    let room = start(4, { prizes });
    fire(room);
    // Capicúa: el cinco-tres entra por los dos lados.
    set(room, [[53], [64], [60], [61]], [[5, 6, 3, 0], [6, 3, 3, 1]], 0);
    place(room, 53, 1);
    assert.equal(view(room).end!.kind, 'domino');
    assert.deepEqual(view(room).won.map((x) => x.kind), prizes ? ['capicua'] : []);
    assert.deepEqual(view(room).marks, [10 + 6 + 7 + (prizes ? 25 : 0), 0]);
    // Con un doble no hay capicúa.
    room = start(4, { prizes });
    fire(room);
    set(room, [[55], [64], [60], [61]], [[5, 6, 3, 0], [6, 5, 3, 1]], 0);
    place(room, 55, 1);
    assert.deepEqual(view(room).won, []);
    // Pase de salida y paso corrido: abre el doble seis y nadie más lleva un seis.
    room = start(4, { prizes });
    fire(room);
    set(room, [[11, 22], [66, 65, 64], [33, 44], [55, 21]], [], 1, { lead: 1, must: 66 });
    place(room, 66);
    assert.equal(phase(room), 'pass');
    assert.deepEqual(view(room).marks, prizes ? [0, 25] : [0, 0]);
    fire(room); fire(room);
    assert.deepEqual(view(room).won.map((x) => x.kind), prizes ? ['salida', 'corrido'] : []);
    assert.deepEqual(view(room).marks, prizes ? [0, 50] : [0, 0]);
    fire(room);
    assert.equal(phase(room), 'tile');
    assert.equal(view(room).turn, 1);
    // Si la mano se anula, tampoco vale lo que ya había sumado.
    room.act(room.players[0], { type: 'annul' });
    assert.equal(phase(room), 'deal');
    assert.deepEqual(view(room).marks, [0, 0]);
  }
});

test('quien no juega a tiempo no para la partida, y a quien se queda sin señal se le espera poco', () => {
  const room = start(4);
  fire(room);
  const wait = () => (room as any).total as number;
  for (let i = 0; i < 6 && phase(room) !== 'count'; i++) {
    const v = view(room);
    if (phase(room) === 'tile') { assert.equal(wait(), 25000); fire(room); assert.equal(view(room).n, v.n + 1); assert.equal(view(room).last!.auto, true); } else fire(room);
  }
  while (phase(room) === 'pass') fire(room);
  if (phase(room) !== 'tile') return;
  const p = seat(room, view(room).turn!);
  room.setConnected(p, false);
  (room as any).checkDone();
  assert.equal(phase(room), 'tile');
  assert.equal(wait(), 7000);
});

const names = (room: R) => view(room).seats.map((id) => (id ? room.face(id)!.name : null));
const leave = (room: R, name: string) => room.quit(room.players.find((p) => p.name === name)!.id);
/** Juega sola hasta la cuenta. */
const count = (room: R) => { for (let i = 0; i < 400 && phase(room) !== 'count'; i++) { if (phase(room) === 'tile') (room.domino as any).auto(); else fire(room); } assert.equal(phase(room), 'count'); };

test('se va alguien en plena mano: sus fichas las sigue jugando el juego, y en el siguiente reparto entra quien esperaba', () => {
  const room = start(4, {}, dice(5));
  const late = room.join('Tarde', null);
  assert.deepEqual([view(room).bench, late.in, room.view(late.id).stake], [[late.id], false, false], 'mira, y si se va no pierde nada');
  fire(room);
  const at = 2, hand = [...raw(room).hands[at]], [mate] = [view(room).seats[0]!];
  room.domino!.marks = [40, 10];
  leave(room, names(room)[at]!);
  assert.deepEqual([phase(room), raw(room).hands[at], view(room).seats.length], ['tile', hand, 4]);
  assert.deepEqual(room.view(null).gone.map((p) => p.why), ['sale']);
  // Le toca a la silla vacía: juega enseguida, sin esperar 25 segundos.
  for (let i = 0; i < 60 && view(room).turn !== at; i++) if (phase(room) === 'tile') (room.domino as any).auto(); else fire(room);
  while (phase(room) !== 'tile' && phase(room) !== 'count') fire(room);
  if (view(room).turn === at) assert.equal((room as any).total, 1500);
  count(room);
  const before = view(room).marks;
  fire(room);
  assert.deepEqual([view(room).seats[at], view(room).seats[0], view(room).pairs, view(room).marks, view(room).bench], [late.id, mate, true, before, []], 'hereda el puesto y los puntos de esa pareja');
  assert.deepEqual([late.in, late.score], [true, before[0]]);
  room.destroy();
});

test('de cuatro se va alguien y nadie espera: cada quien sigue por su cuenta, con los puntos de su pareja', () => {
  const room = start(4, { goal: 200 }, dice(8));
  room.domino!.marks = [60, 45]; room.domino!.sheet = [[60, 45]];
  fire(room);
  const [a, b, , d] = names(room);
  leave(room, names(room)[2]!);
  assert.equal(phase(room), 'tile', 'quedan los dos lados: sigue');
  count(room);
  const [x, y] = view(room).marks, sheet = view(room).sheet;
  fire(room);
  assert.deepEqual([view(room).pairs, names(room), view(room).marks], [false, [a, b, d], [x, y, y]]);
  assert.deepEqual(view(room).sheet, sheet.map(([p, q]) => [p, q, q]));
  assert.equal(view(room).pool, 7, 'entre tres sobra un pozo');
  assert.deepEqual(room.view(null).players.map((p) => p.score).sort(), [x, y, y].sort());
  room.destroy();
});

test('quien se va ya no puede ganar, y si solo queda un lado, gana', () => {
  // La pareja que iba por delante se levanta entera.
  const room = start(4, { goal: 200 }, dice(8));
  fire(room); room.domino!.marks = [190, 5];
  const [a, b, c, d] = names(room);
  leave(room, a!); assert.equal(phase(room), 'tile');
  leave(room, c!);
  assert.deepEqual([phase(room), room.view(null).forfeit], ['podium', true]);
  assert.deepEqual(room.view(null).players.map((p) => [p.name, p.place]).sort(), [[b, 1], [d, 1]].sort());
  assert.deepEqual(room.view(null).gone.map((p) => p.name), [a, c]);
  // Por su cuenta: sale quien se fue, y la mano no es de nadie.
  const three = start(3, { goal: 100 }, dice(4));
  fire(three); three.domino!.marks = [95, 10, 20];
  leave(three, 'J0');
  set(three, [[66], [55, 54], [33, 32]], [lay(65, 1, [], 1, 0)], 0, { pool: [] });
  (three.domino as any).auto();
  assert.deepEqual([phase(three), view(three).end!.team, view(three).marks], ['count', null, [95, 10, 20]]);
  assert.deepEqual(three.view(null).players.map((p) => p.place).sort(), [1, 2], 'los puntos de quien no está no compiten');
  fire(three);
  assert.deepEqual([names(three), view(three).marks], [['J2', 'J1'], [10, 20]]);
  leave(three, 'J2');
  assert.deepEqual([phase(three), three.view(null).forfeit, three.view(null).players.map((p) => [p.name, p.place])], ['podium', true, [['J1', 1]]]);
  room.destroy(); three.destroy();
});

/** Una partida entera con gente que pone cualquier cosa que case. Entre dos o tres, cada quien por su cuenta. */
test('de dos o tres: siete por persona, lo demás al pozo, y roba quien no lleva', () => {
  let drawn = 0, passes = 0, blocked = 0, level = 0;
  for (let g = 1; g <= 40; g++) {
    const n = 2 + (g % 2), rnd = dice(g * 53), room = start(n, { goal: g % 3 ? 100 : 150, prizes: g % 4 === 0 }, rnd), names = [...view(room).seats];
    assert.equal(room.players.length, n, 'juegan quienes son');
    let before = view(room).marks, last = -1, lead = -1;
    const all = (h: any) => new Set([...h.hands.flat(), ...h.pool, ...h.line.map(([a, b]: Laid) => Math.max(a, b) * 10 + Math.min(a, b))]).size;
    for (let step = 0; phase(room) !== 'podium'; step++) {
      assert.ok(step < 6000, 'la partida se acaba');
      const v = view(room), h = raw(room);
      assert.equal(v.pairs, false);
      assert.equal(all(h), 28, 'nada se pierde');
      assert.equal(v.pool, h.pool.length);
      switch (phase(room)) {
        case 'deal':
          assert.deepEqual(v.seats, names);
          assert.ok(h.hands.length === n && h.hands.every((x: number[]) => x.length === 7) && h.pool.length === 28 - 7 * n);
          if (v.hand === 1) { const top = [...h.hands.flat()].sort((a: number, b: number) => Number(b % 11 === 0) - Number(a % 11 === 0) || Math.floor(b / 10) + (b % 10) - Math.floor(a / 10) - (a % 10))[0]; assert.ok(v.must !== null && h.hands[v.lead].includes(v.must)); assert.equal(v.must % 11 === 0, top % 11 === 0); assert.equal(sum([v.must]), sum([top]), 'abre el doble más alto o, sin dobles, la más alta'); }
          else assert.equal(v.lead, lead);
          before = [...v.marks]; last = -1;
          break;
        case 'draw': {
          drawn++;
          assert.equal(v.turn, v.drew!.seat);
          assert.equal(moves(h.hands[v.turn!].slice(0, -1), v.line).length, 0, 'solo roba quien no lleva');
          const who = v.seats[v.drew!.seat]!, tile = h.hands[v.turn!][h.hands[v.turn!].length - 1];
          for (const id of [...names, null]) assert.equal(view(room, id).drew!.tile, id === who ? tile : null, 'solo quien roba ve cuál le salió');
          break;
        }
        case 'pass': passes++; assert.equal(h.pool.length, 0, 'con pozo no se pasa'); last = v.passed!; break;
        case 'tile': {
          if (last >= 0) assert.equal(v.turn, (last + 1) % n, 'el turno va a la derecha'); else assert.equal(v.turn, v.lead);
          const mine = view(room, v.seats[v.turn!]!).mine!, can = v.must !== null ? [{ tile: v.must, side: 1 as Side }] : moves(mine, v.line), x = can[Math.floor(rnd() * can.length)];
          last = v.turn!;
          place(room, x.tile, x.side);
          check(view(room).line);
          continue;
        }
        case 'count': {
          const e = v.end!, left = v.hands!.map(sum), least = Math.min(...left), all = left.reduce((a, b) => a + b, 0);
          assert.deepEqual(e.count, left);
          if (e.kind === 'domino') { assert.equal(e.team, e.seat); assert.equal(e.next, e.seat); }
          else {
            blocked++;
            assert.ok([...h.hands, h.pool].every((x: number[]) => !moves(x, v.line).length), 'trancada de verdad: ni el pozo la abre');
            const tied = left.filter((x) => x === least).length > 1;
            if (tied) level++;
            assert.equal(e.team, tied ? null : left.indexOf(least));
          }
          v.marks.forEach((m, i) => assert.equal(m - before[i] - v.won.filter((p) => p.seat === i).length * 25, i === e.team ? all : 0, 'gana los puntos de las manos, sin contar el pozo'));
          assert.ok(v.won.every((p) => p.kind === 'capicua'), 'sin parejas solo hay capicúa');
          assert.deepEqual(v.marks, v.marks.map((_, i) => v.sheet.reduce((n, x) => n + x[i], 0)));
          lead = e.next;
        }
      }
      fire(room);
    }
    const v = view(room), list = room.view(null).players, top = Math.max(...v.marks);
    assert.ok(top >= v.goal && v.marks.filter((x) => x === top).length === 1);
    v.seats.forEach((id, i) => { const p = list.find((x) => x.id === id)!; assert.equal(p.score, v.marks[i]); assert.equal(p.place, 1 + v.marks.filter((x) => x > v.marks[i]).length); });
  }
  assert.ok(drawn > 300 && passes > 10 && blocked > 3, `${drawn} robadas, ${passes} pases, ${blocked} tranques, ${level} igualados`);
});

test('de dos o tres, la gente entra y sale entre manos y cada quien conserva sus puntos', () => {
  const room = start(3, { goal: 200 }, dice(9)), [a, b, c] = [0, 1, 2].map((i) => seat(room, i));
  assert.equal(room.hostId, a.id);
  count(room);
  const marks = Object.fromEntries(view(room).seats.map((id, i) => [id, view(room).marks[i]]));
  assert.ok(view(room).marks.some((x) => x > 0));
  // Llega alguien: entra en la mano siguiente, a cero, y ya no queda pozo.
  const d = room.join('d', null);
  assert.deepEqual(view(room).bench, [d.id]);
  fire(room);
  assert.deepEqual(view(room).seats, [a, b, c, d].map((p) => p.id));
  assert.deepEqual(view(room).marks, [marks[a.id], marks[b.id], marks[c.id], 0]);
  assert.equal(view(room).pairs, false, 'la partida empezó sin parejas y así sigue');
  assert.equal(view(room).pool, 0);
  // Se va alguien a media mano: sus fichas la terminan y en la siguiente ya no está.
  fire(room);
  room.act(a, { type: 'kick', id: b.id });
  assert.deepEqual([room.players.length, view(room).seats.includes(b.id)], [3, true]);
  count(room);
  const next = view(room).seats[view(room).end!.next], keep = Object.fromEntries(view(room).seats.map((id, i) => [id, view(room).marks[i]]));
  fire(room);
  assert.equal(phase(room), 'deal');
  assert.deepEqual(view(room).seats, [a, c, d].map((p) => p.id));
  assert.deepEqual(view(room).marks, [keep[a.id], keep[c.id], keep[d.id]]);
  assert.ok(view(room).sheet.every((x) => x.length === 3));
  if ([a, c, d].some((p) => p.id === next)) assert.equal(view(room).seats[view(room).lead], next, 'sale quien le tocaba');
  // Quedan dos y siguen; se va una más y se acabó: gana quien queda.
  room.act(a, { type: 'kick', id: c.id });
  room.act(a, { type: 'annul' });
  assert.deepEqual(view(room).seats, [a.id, d.id]);
  room.quit(d.id);
  assert.deepEqual([phase(room), room.view(null).forfeit, view(room).seats.length], ['podium', true, 2]);
  assert.deepEqual(room.view(null).players.map((p) => [p.id, p.place]), [[a.id, 1]]);
  room.act(a, { type: 'again' });
  assert.equal(phase(room), 'lobby');
  assert.deepEqual(view(room).seats, [a.id, null, null, null]);
  assert.deepEqual([view(room).pairs, room.view(a.id).canStart], [false, false]);
});

test('en la sala se ve cómo se va a jugar, y volver a jugar no cambia a nadie de lado', () => {
  for (const n of [1, 2, 3, 4, 5]) {
    const room: R = new Room('TEST', () => {});
    freeze(room);
    for (let i = 0; i < n; i++) room.join(`J${i}`, null);
    const host = room.players[0], id = (i: number) => room.players[i]?.id ?? null;
    room.act(host, { type: 'setup', game: 'domino' });
    assert.equal(view(room).pairs, n > 3);
    assert.equal(view(room).seats.length, 4);
    assert.deepEqual(view(room).seats, [id(0), id(2), id(1), id(3)], 'el segundo se sienta enfrente');
    const was = view(room).seats;
    room.act(host, { type: 'start' });
    if (n === 1) { assert.equal(phase(room), 'lobby', 'a solas no se empieza'); room.destroy(); continue; }
    assert.equal(room.players.length, n);
    if (n === 2 || n === 3) assert.deepEqual(view(room).seats, was.filter(Boolean));
    room.act(host, { type: 'finish' });
    room.act(host, { type: 'again' });
    assert.deepEqual(view(room).seats, was);
    room.destroy();
  }
});

test('si el servidor se cae en pleno robo, se sigue robando donde iba', () => {
  for (let g = 1; g < 60; g++) {
    const room = start(2, {}, dice(g * 17));
    for (let i = 0; i < 300 && !(phase(room) === 'draw' && raw(room).drew.k === 2) && phase(room) !== 'count'; i++) if (phase(room) === 'tile') (room.domino as any).auto(); else fire(room);
    if (phase(room) !== 'draw') continue;
    // Al volver se roba la siguiente del pozo, la misma que iba a salir.
    const was = structuredClone(raw(room));
    was.hands[was.turn].push(was.pool.pop());
    const now = JSON.stringify([was.hands, was.pool, was.line, was.turn, view(room).marks]);
    room.save();
    const back: R = Room.restore(JSON.parse(JSON.stringify(room.saved)), () => {});
    freeze(back);
    const h = raw(back);
    assert.equal(JSON.stringify([h.hands, h.pool, h.line, h.turn, view(back).marks]), now);
    assert.equal(view(back).pairs, false);
    for (let i = 0; i < 40 && !['tile', 'pass', 'count'].includes(phase(back)); i++) fire(back);
    assert.notEqual(phase(back), 'draw', 'termina de robar');
    return;
  }
  assert.fail('no salió ningún robo');
});

test('en la sala se escoge pareja, y quien pierde se levanta si hay gente esperando', () => {
  const room: R = new Room('TEST', () => {});
  freeze(room);
  const [a, b, c, d, e, f] = 'abcdef'.split('').map((x) => room.join(x, null));
  room.act(a, { type: 'setup', game: 'domino' });
  assert.deepEqual(view(room).seats, [a, c, b, d].map((p) => p.id));
  assert.deepEqual(view(room).bench, [e.id, f.id]);
  room.act(a, { type: 'seat', id: b.id, at: 1 });
  assert.deepEqual(view(room).seats, [a, b, c, d].map((p) => p.id));
  room.act(b, { type: 'seat', id: b.id, at: 0 });
  assert.deepEqual(view(room).seats, [a, b, c, d].map((p) => p.id), 'nadie le quita el puesto a otra persona');
  room.act(a, { type: 'seat', id: e.id, at: 3 });
  assert.deepEqual(view(room).seats, [a, b, c, e].map((p) => p.id));
  assert.deepEqual(view(room).bench, [d.id, f.id]);
  room.act(a, { type: 'start' });
  (room.domino as any).marks = [30, 104];
  room.act(a, { type: 'finish' });
  assert.equal(phase(room), 'podium');
  (room.domino as any).marks = [30, 104];
  room.act(a, { type: 'again' });
  assert.equal(phase(room), 'lobby');
  assert.deepEqual(view(room).seats, [d, b, f, e].map((p) => p.id));
  assert.deepEqual(view(room).bench, [a.id, c.id]);
});

test('cambiar parejas pasa por las tres posibles, y solo lo hace quien manda', () => {
  const room: R = new Room('TEST', () => {});
  freeze(room);
  const [a, b, c, d] = 'abcd'.split('').map((x) => room.join(x, null));
  room.act(a, { type: 'setup', game: 'domino' });
  const mate = () => { const s = view(room).seats, i = s.indexOf(a.id); return room.get(s[(i + 2) % 4])!.name; };
  assert.equal(mate(), 'b', 'de entrada, quienes llegaron primero');
  room.act(b, { type: 'pairs' });
  assert.equal(mate(), 'b', 'quien no manda no cambia nada');
  const seen = [1, 2, 3].map(() => { room.act(a, { type: 'pairs' }); assert.equal(new Set(view(room).seats).size, 4); return mate(); });
  assert.deepEqual([...seen].sort(), ['b', 'c', 'd']);
  assert.equal(seen[2], 'b', 'a la tercera se vuelve al principio');
  room.act(a, { type: 'start' });
  const seats = view(room).seats;
  room.act(a, { type: 'pairs' });
  assert.deepEqual(view(room).seats, seats, 'con la partida empezada ya no se cambia');
  assert.ok(d.id);
});

test('si el servidor se cae, la mano sigue con las mismas fichas', () => {
  const room = start(4, { goal: 150, prizes: true }, dice(9));
  fire(room);
  room.domino!.sheet = [[20, 0], [0, 35]];
  for (let i = 0; i < 9 && phase(room) !== 'count'; i++) fire(room);
  const now = JSON.stringify([raw(room).hands, raw(room).line, view(room).marks, raw(room).turn]);
  const back: R = Room.restore(JSON.parse(JSON.stringify(room.saved)), () => {});
  freeze(back);
  const h = raw(back);
  assert.equal(JSON.stringify([h.hands, h.line, view(back).marks, h.turn]), now);
  assert.equal(back.domino!.goal, 150);
  assert.deepEqual(view(back).sheet, [[20, 0], [0, 35]]);
  assert.equal(back.domino!.prizes, true);
  assert.ok(['tile', 'pass', 'count'].includes(back.phase));
  // Si se cae mientras alguien pasa, al volver no pasa dos veces.
  for (const p of back.players) back.setConnected(p, true);
  set(back, [[11, 22], [66, 65, 64], [33, 44], [55, 21]], [], 1, { lead: 1, must: 66, won: [] });
  place(back, 66);
  assert.equal(phase(back), 'pass');
  const marks = [...view(back).marks];
  back.save();
  const again: R = Room.restore(JSON.parse(JSON.stringify(back.saved)), () => {});
  freeze(again);
  assert.equal(raw(again).turn, 3);
  assert.equal(raw(again).still, 2);
  assert.deepEqual(view(again).marks, marks);
  assert.ok(back.view(null).players.length === 4);
});

test('una partida guardada antes de que hubiera pozo sigue en parejas; si llevaba robots, se vuelve a la sala', () => {
  const room = start(4, {}, dice(12));
  for (let i = 0; i < 9 && phase(room) !== 'tile'; i++) fire(room);
  room.save();
  const old = JSON.parse(JSON.stringify(room.saved)), box = Object.values(old).find((x: any) => x?.h?.hands) as any ?? old.domino;
  assert.ok(box?.h, 'la copia lleva la mano');
  delete box.pairs; delete box.h.pool; delete box.h.drew;
  const back: R = Room.restore(structuredClone(old), () => {});
  freeze(back);
  assert.equal(view(back).pairs, true);
  assert.equal(view(back).pool, 0);
  assert.deepEqual(raw(back).hands, raw(room).hands);
  count(back);
  // Las copias de antes traían robots, que ya no existen: la partida no puede seguir igual y se espera en la sala.
  for (const p of old.players.slice(1)) p.bot = true;
  const alone: R = Room.restore(old, () => {});
  assert.deepEqual([phase(alone), alone.players.map((p) => p.name), alone.game], ['lobby', ['J0'], 'domino']);
  assert.deepEqual(view(alone).seats, [alone.players[0].id, null, null, null]);
});

test('lo que el juego pone por quien falta no es cualquier cosa: gana a quien pone lo primero que casa', () => {
  const rnd = dice(3), won = [0, 0];
  for (let g = 0; g < 120; g++) {
    const deck = [...SET].map((t) => ({ t, k: rnd() })).sort((a, b) => a.k - b.k).map((x) => x.t);
    const hands = [0, 1, 2, 3].map((i) => deck.slice(i * 7, i * 7 + 7)), voids: number[][] = [[], [], [], []];
    let line: Laid[] = [], turn = g % 4, still = 0;
    for (;; turn = (turn + 1) % 4) {
      const can = moves(hands[turn], line);
      if (!can.length) {
        voids[turn].push(...ends(line)!);
        if (++still < 4) continue;
        const [x, y] = [sum(hands[0]) + sum(hands[2]), sum(hands[1]) + sum(hands[3])];
        if (x !== y) won[x < y ? 0 : 1]++;
        break;
      }
      still = 0;
      const m = turn % 2 ? can[0] : think({ seat: turn, hand: hands[turn], line, left: hands.map((h) => h.length), voids }, rnd);
      assert.ok(can.some((x) => x.tile === m.tile));
      const l = lay(m.tile, m.side, line, turn, line.length);
      line = m.side ? [...line, l] : [l, ...line];
      hands[turn] = hands[turn].filter((t) => t !== m.tile);
      if (!hands[turn].length) { won[turn % 2]++; break; }
    }
  }
  assert.ok(won[0] > won[1] * 1.3, won.join(' a '));
});

test('partidas con relojes de verdad llegan solas al podio aunque nadie toque nada', async () => {
  await Promise.all([2, 3, 4].map(async (n) => {
    const room: R = new Room('TEST', () => {});
    for (let i = 0; i < n; i++) room.join(`J${i}`, null);
    room.act(room.players[0], { type: 'start', game: 'domino' });
    const until = Date.now() + 25000;
    while (room.phase !== 'podium' && Date.now() < until) await new Promise((ok) => setTimeout(ok, 20));
    assert.equal(room.phase, 'podium', `con ${n}`);
    assert.equal(room.view(null).forfeit, false);
    room.destroy();
  }));
});

test('la cadena cabe en cualquier pantalla, sin montarse y casando por donde se tocan', () => {
  const rnd = dice(21), screens = [[296, 236], [361, 330], [369, 430], [416, 520], [560, 210], [660, 250], [760, 620], [900, 520], [1280, 620], [1500, 700]];
  let least = 99;
  for (let g = 0; g < 160; g++) {
    // Las 28 puestas en un orden que case; en algunas, siempre por el mismo lado.
    let line: Laid[] = [], left = [...SET];
    for (;;) {
      const can = moves(left, line).filter((m) => g % 4 || m.side === 1 || !line.length);
      if (!can.length) break;
      const m = can[Math.floor(rnd() * can.length)], t = lay(m.tile, m.side, line, 0, line.length);
      line = m.side ? [...line, t] : [t, ...line];
      left = left.filter((x) => x !== m.tile);
      if (g % 10 && line.length < 16) continue;
      for (const [w, h] of g % 10 ? [screens[g % screens.length]] : screens) {
        const most = w > 1000 ? 84 : 44, mat = { w: w / most, h: h / most }, cam = camera(line, w, h, most), spots = chain(line, mat), size = (s: { up: boolean }) => (s.up ? [1, 2] : [2, 1]);
        assert.equal(spots.length, line.length);
        for (const s of spots) {
          const [sw, sh] = size(s);
          assert.ok(Math.abs(s.x - cam.x) + sw / 2 <= w / 2 / cam.u + 1e-6 && Math.abs(s.y - cam.y) + sh / 2 <= h / 2 / cam.u + 1e-6, 'cabe');
          for (const o of spots) if (o.n > s.n) {
            const [ow, oh] = size(o);
            assert.ok(Math.abs(s.x - o.x) >= (sw + ow) / 2 - 1e-6 || Math.abs(s.y - o.y) >= (sh + oh) / 2 - 1e-6, 'no se montan');
          }
        }
        // Las mitades que se tocan llevan el mismo número.
        const by = new Map(spots.map((s) => [s.n, s]));
        for (let i = 1; i < line.length; i++) {
          const [p, q] = [by.get(line[i - 1][3])!, by.get(line[i][3])!];
          const cells = (s: typeof p) => (s.up ? [[s.x, s.y - 0.5, s.a], [s.x, s.y + 0.5, s.b]] : [[s.x - 0.5, s.y, s.a], [s.x + 0.5, s.y, s.b]]);
          assert.ok(cells(p).some(([x, y, v]) => cells(q).some(([X, Y, V]) => v === V && v === line[i][0] && Math.abs(x - X) + Math.abs(y - Y) < 1.51)), 'casan');
        }
        // Un doble va siempre cruzado con sus dos vecinas, y las toca por el medio.
        line.forEach((t, i) => {
          if (t[0] !== t[1]) return;
          const me = by.get(t[3])!;
          for (const o of [line[i - 1], line[i + 1]]) if (o) { const s = by.get(o[3])!; assert.notEqual(s.up, me.up, 'el doble va cruzado'); assert.ok(me.up ? s.y === me.y && Math.abs(s.x - me.x) === 1.5 : s.x === me.x && Math.abs(s.y - me.y) === 1.5, 'por el medio'); }
        });
        // Una ficha puesta no se mueve: la siguiente cae donde se dijo.
        if (moves(left, line).length) { const x = moves(left, line)[0], at = landing(line, x.tile, x.side, mat), b = space(line, mat), after = chain(x.side ? [...line, lay(x.tile, x.side, line, 0, line.length)] : [lay(x.tile, x.side, line, 0, line.length), ...line], mat); for (const s of spots) assert.deepEqual(after.find((o) => o.n === s.n), s, 'lo puesto no se mueve'); assert.ok(at.x > b.x0 && at.x < b.x1 && at.y > b.y0 && at.y < b.y1); }
        least = Math.min(least, cam.u / Math.min(1, w / 361));
      }
    }
    assert.ok(scale(bounds([]), 300, 300) > 0);
  }
  assert.ok(least >= 10, `media ficha mide al menos ${least.toFixed(1)} px`);
});
