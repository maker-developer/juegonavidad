process.env.TIME_SCALE = '0.002';
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { bounds, camera, chain, landing, room as space, scale } from '../client/src/cadena.ts';
import { ends, lay, SET, sides, sum, team, type Laid, type Side } from '../shared/domino.ts';

const { Room } = await import('../server/game.ts');
const { moves, think } = await import('../server/domino/robot.ts');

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

test('los robots cubren los puestos vacíos, y llega gente a ocuparlos en el siguiente reparto', () => {
  const room = start(1, {}, dice(5));
  assert.equal(room.players.length, 4);
  assert.equal(room.players.filter((p) => p.bot).length, 3);
  const late = room.join('Tarde', null);
  assert.deepEqual(view(room).bench, [late.id]);
  room.act(room.players[0], { type: 'annul' });
  assert.ok(view(room).seats.includes(late.id));
  assert.equal(room.players.length, 4);
  assert.equal(room.players.filter((p) => p.bot).length, 2);
  // Quien se va deja sus fichas a un robot.
  fire(room);
  const at = view(room).seats.indexOf(late.id), hand = [...raw(room).hands[at]];
  room.act(room.players[0], { type: 'kick', id: late.id });
  assert.equal(room.players.length, 4);
  assert.ok(seat(room, at).bot);
  assert.deepEqual(raw(room).hands[at], hand);
});

test('en la sala se escoge pareja, y quien pierde se levanta si hay gente esperando', () => {
  const room: R = new Room('TEST', () => {});
  freeze(room);
  const [a, b, c, d, e, f] = 'abcdef'.split('').map((x) => room.join(x, null));
  room.act(a, { type: 'setup', game: 'domino' });
  assert.deepEqual(view(room).seats, [a, b, c, d].map((p) => p.id));
  assert.deepEqual(view(room).bench, [e.id, f.id]);
  room.act(a, { type: 'seat', id: b.id, at: 2 });
  assert.deepEqual(view(room).seats, [a, c, b, d].map((p) => p.id));
  room.act(b, { type: 'seat', id: b.id, at: 0 });
  assert.deepEqual(view(room).seats, [a, c, b, d].map((p) => p.id), 'nadie le quita el puesto a otra persona');
  room.act(a, { type: 'seat', id: e.id, at: 3 });
  assert.deepEqual(view(room).seats, [a, c, b, e].map((p) => p.id));
  assert.deepEqual(view(room).bench, [d.id, f.id]);
  room.act(a, { type: 'start' });
  (room.domino as any).marks = [30, 104];
  room.act(a, { type: 'finish' });
  assert.equal(phase(room), 'podium');
  (room.domino as any).marks = [30, 104];
  room.act(a, { type: 'again' });
  assert.equal(phase(room), 'lobby');
  assert.deepEqual(view(room).seats, [d, c, f, e].map((p) => p.id));
  assert.deepEqual(view(room).bench, [a.id, b.id]);
});

test('cambiar parejas pasa por las tres posibles, y solo lo hace quien manda', () => {
  const room: R = new Room('TEST', () => {});
  freeze(room);
  const [a, b, c, d] = 'abcd'.split('').map((x) => room.join(x, null));
  room.act(a, { type: 'setup', game: 'domino' });
  const mate = () => { const s = view(room).seats, i = s.indexOf(a.id); return room.get(s[(i + 2) % 4])!.name; };
  assert.equal(mate(), 'c');
  room.act(b, { type: 'pairs' });
  assert.equal(mate(), 'c', 'quien no manda no cambia nada');
  const seen = [1, 2, 3].map(() => { room.act(a, { type: 'pairs' }); assert.equal(new Set(view(room).seats).size, 4); return mate(); });
  assert.deepEqual([...seen].sort(), ['b', 'c', 'd']);
  assert.equal(seen[2], 'c', 'a la tercera se vuelve al principio');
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

test('los robots juegan bien: ganan a quien pone lo primero que casa', () => {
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

test('una partida con robots y relojes de verdad llega sola al podio', async () => {
  const room: R = new Room('TEST', () => {});
  room.join('Sola', null);
  room.act(room.players[0], { type: 'start', game: 'domino' });
  const until = Date.now() + 25000;
  while (room.phase !== 'podium' && Date.now() < until) await new Promise((ok) => setTimeout(ok, 20));
  assert.equal(room.phase, 'podium');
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
        const cam = camera(line, w, h, w > 1000 ? 74 : 40), spots = chain(line, cam.R), size = (s: { up: boolean }) => (s.up ? [1, 2] : [2, 1]);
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
        // Una ficha puesta no se mueve: la siguiente cae donde se dijo.
        if (moves(left, line).length) { const x = moves(left, line)[0], at = landing(line, x.tile, x.side, cam.R), b = space(line, cam.R); assert.ok(at.x > b.x0 && at.x < b.x1 && at.y > b.y0 && at.y < b.y1); }
        least = Math.min(least, cam.u / Math.min(1, w / 361));
      }
    }
    assert.ok(scale(bounds([]), 300, 300) > 0);
  }
  assert.ok(least >= 16.5, `media ficha mide al menos ${least.toFixed(1)} px`);
});
