import assert from 'node:assert/strict';
import { test } from 'node:test';
import { alike, captures, drawn, moves, owed, play, sizeOf, start, usable, type Draughts, type DraughtsMove, type Side, type Style } from '../shared/damas.ts';

const unique = (list: DraughtsMove[]) => list.filter((m, i) => list.findIndex((x) => alike(x, m)) === i);
const perft = (p: Draughts, depth: number): number => { const all = unique(moves(p)); return depth === 1 ? all.length : all.reduce((n, m) => n + perft(play(p, m), depth - 1), 0); };
/** Un tablero escrito de arriba abajo, como se ve desde las blancas. */
const table = (rows: string[], turn: Side = 0): Draughts => ({ board: [...rows].reverse().join('').replaceAll(' ', ''), turn, quiet: 0, thin: 0 });
/** Fila y columna contando desde abajo a la izquierda: «a1» es la esquina de las blancas. */
const sq = (n: Style, name: string) => 'abcdefghij'.indexOf(name[0]) + (+name.slice(1) - 1) * n;
const name = (n: Style, s: number) => 'abcdefghij'[s % n] + (Math.floor(s / n) + 1);
const list = (p: Draughts, all = moves(p)) => { const n = sizeOf(p.board); return unique(all).map((m) => `${name(n, m.path[0])}${m.eats.length ? 'x' : '-'}${name(n, m.path.at(-1)!)}${m.eats.length ? `(${m.eats.map((s) => name(n, s)).sort()})` : ''}`).sort(); };

test('el tablero: doce peones o veinte, y la esquina de cada quien donde va', () => {
  for (const [n, many] of [[8, 12], [10, 20]] as const) {
    const { board } = start(n);
    assert.deepEqual([[...board].filter((x) => x === 'b').length, [...board].filter((x) => x === 'n').length, board.length], [many, many, n * n]);
    assert.ok([...board].every((x, s) => x === '.' || usable(n, s)));
    // Visto desde el otro lado es igual.
    assert.equal([...board].reverse().join('').replaceAll('b', 'x').replaceAll('n', 'b').replaceAll('x', 'n'), board);
  }
  assert.deepEqual([usable(8, sq(8, 'h1')), usable(8, sq(8, 'a1')), usable(10, sq(10, 'a1')), usable(10, sq(10, 'j1'))], [true, false, true, false]);
});

test('salen exactamente las jugadas que hay', () => {
  assert.deepEqual([1, 2, 3, 4, 5].map((d) => perft(start(10), d)), [9, 81, 658, 4265, 27117]);
  assert.deepEqual([1, 2, 3, 4, 5].map((d) => perft(start(8), d)), [7, 49, 302, 1469, 7361]);
});

test('en las clásicas el peón come solo hacia delante; en las internacionales, también hacia atrás', () => {
  const small = table(['. . . . . . . .', '. . . . . . . .', '. . . . . . . .', '. . . . . . . .', '. . . b . . . .', '. . n . . . . .', '. . . . . . . .', '. . . . . . . .']);
  assert.deepEqual(list(small), ['d4-c5', 'd4-e5']);
  const big = table(['. . . . . . . . . .', '. . . . . . . . . .', '. . . . . . . . . .', '. . . . . . . . . .', '. . . . . . . . . .', '. . . . . . . . . .', '. . . b . . . . . .', '. . n . . . . . . .', '. . . . . . . . . .', '. . . . . . . . . .']);
  assert.deepEqual(list(big), ['d4xb2(c3)']);
});

test('comer es obligado, y la cadena más larga; en las clásicas, a igualdad, la que se lleva más damas', () => {
  // Por la izquierda come una; por la derecha, dos.
  const long = table(['. . . . . . . .', '. . . . . . . .', '. . . . . n . .', '. . . . . . . .', '. . . n . n . .', '. . . . b . . .', '. . . . . . . .', '. . . . . . . .']);
  assert.deepEqual(list(long), ['e3xe7(f4,f6)']);
  // Las dos se llevan una ficha, pero a la izquierda hay una dama.
  const rank = ['. . . . . . . .', '. . . . . . . .', '. . . . . . . .', '. . . . . . . .', '. . . N . n . .', '. . . . b . . .', '. . . . . . . .', '. . . . . . . .'];
  assert.deepEqual(list(table(rank)), ['e3xc5(d4)']);
  // En las internacionales solo importa cuántas: se escoge.
  const free = table(['. . . . . . . . . .', '. . . . . . . . . .', '. . . . . . . . . .', '. . . . . . . . . .', '. . . . . . . . . .', '. . . . . . . . . .', '. . . N . n . . . .', '. . . . b . . . . .', '. . . . . . . . . .', '. . . . . . . . . .']);
  assert.deepEqual(list(free), ['e3xc5(d4)', 'e3xg5(f4)']);
});

test('la dama corre lo que quiera, come de lejos y para donde haya sitio, y no salta dos seguidas', () => {
  const p = table(['. . . . . . . .', '. . . . . . . .', '. . . . . . . .', '. . . . . . . .', '. . . n . . . .', '. . . . . . . .', '. . . . . . . .', 'B . . . . . . .']);
  assert.deepEqual(list(p), ['a1xe5(d4)', 'a1xf6(d4)', 'a1xg7(d4)', 'a1xh8(d4)']);
  const two = table(['. . . . . . . .', '. . . . . . . .', '. . . . . . . .', '. . . . n . . .', '. . . n . . . .', '. . . . . . . .', '. . . . . . . .', 'B . . . . . . .']);
  assert.deepEqual(list(two), ['a1-b2', 'a1-c3']);
});

test('lo comido se quita al final: estorba mientras tanto y no se salta dos veces', () => {
  // Con las tres fichas puestas, la dama no puede volver a pasar por la que ya comió para llegar a la cuarta.
  const p = table(['. . . . . . . .', '. . . . . . . .', '. . n . . . . .', '. . . . . n . .', '. . . . . . . .', '. . . n . n . .', '. . . . B . . .', '. . . . . . . .']);
  for (const m of moves(p)) assert.equal(new Set(m.eats).size, m.eats.length);
  const after = play(p, moves(p)[0]);
  assert.equal([...after.board].filter((x) => x === 'n').length, 4 - moves(p)[0].eats.length);
});

test('se corona solo quien se queda en la última fila', () => {
  const p = table(['. . . . . . . .', 'b . . . . . . .', '. . . . . . . .', '. . . . . . . .', '. . . . . . . .', '. . . . . . . .', '. . . . . . . .', '. n . . . . . .']);
  assert.equal(play(p, moves(p)[0]).board[sq(8, 'b8')], 'B');
  // En las internacionales pasa por ella comiendo y sigue de peón.
  const q = table(['. . . . . . . . . .', '. . n . n . . . . .', '. b . . . . . . . .', '. . . . . . . . . .', '. . . . . . . . . .', '. . . . . . . . . .', '. . . . . . . . . .', '. . . . . . . . . .', '. . . . . . . . . .', '. . . . . . . . . .']);
  assert.deepEqual(list(q), ['b8xf8(c9,e9)']);
  assert.equal(play(q, moves(q)[0]).board[sq(10, 'f8')], 'b');
});

/** Las capturas escritas de otra forma, cambiando el tablero y dejándolo como estaba: si las dos dicen lo mismo, están bien. */
function again(p: Draughts): string[] {
  const n = sizeOf(p.board), g = Array.from({ length: n }, (_, y) => [...p.board.slice(y * n, y * n + n)]), foe = p.turn ? 'bB' : 'nN', own = p.turn ? 'nN' : 'bB';
  const all: { from: number; to: number; ate: number[]; crowns: number }[] = [], inside = (x: number, y: number) => x >= 0 && y >= 0 && x < n && y < n;
  const dig = (x: number, y: number, king: boolean, from: number, ate: number[]) => {
    if (ate.length) all.push({ from, to: y * n + x, ate: [...ate].sort((a, b) => a - b), crowns: ate.filter((s) => 'BN'.includes(p.board[s])).length });
    for (const sy of [1, -1]) for (const sx of [1, -1]) {
      if (!king && n === 8 && sy !== (p.turn ? -1 : 1)) continue;
      let a = x + sx, b = y + sy;
      if (king) while (inside(a, b) && g[b][a] === '.') { a += sx; b += sy; }
      if (!inside(a, b) || !foe.includes(g[b][a])) continue;
      const taken = g[b][a], land: [number, number][] = [];
      for (let c = a + sx, d = b + sy; inside(c, d) && g[d][c] === '.'; c += sx, d += sy) { land.push([c, d]); if (!king) break; }
      g[b][a] = '#';
      for (const [u, v] of land) dig(u, v, king, from, [...ate, b * n + a]);
      g[b][a] = taken;
    }
  };
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) if (own.includes(g[y][x])) { const was = g[y][x]; g[y][x] = '.'; dig(x, y, was === was.toUpperCase(), y * n + x, []); g[y][x] = was; }
  const most = Math.max(0, ...all.map((m) => m.ate.length)), best = all.filter((m) => m.ate.length === most), rank = n === 8 ? Math.max(0, ...best.map((m) => m.crowns)) : 0;
  return [...new Set(best.filter((m) => m.crowns >= rank).map((m) => `${m.from}-${m.to}x${m.ate}`))].sort();
}
test('en miles de tableros al azar se come lo mismo que con las reglas escritas de otra forma', () => {
  let seed = 11;
  const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647, any = <A>(l: A[]) => l[Math.floor(rnd() * l.length)];
  let ate = 0;
  for (let i = 0; i < 6000; i++) {
    const n: Style = i % 2 ? 8 : 10, few = 0.08 + rnd() * (n === 8 ? 0.5 : 0.3);
    const p: Draughts = { board: Array.from({ length: n * n }, (_, s) => (!usable(n, s) || rnd() > few ? '.' : any(['b', 'n', 'b', 'n', 'B', 'N']))).join(''), turn: rnd() < 0.5 ? 0 : 1, quiet: 0, thin: 0 };
    const mine = [...new Set(captures(p).map((m) => `${m.path[0]}-${m.path.at(-1)}x${[...m.eats].sort((a, b) => a - b)}`))].sort();
    assert.deepEqual(mine, again(p), `${p.board} ${p.turn}`);
    if (mine.length) ate++;
  }
  assert.ok(ate > 2000, `solo se comía en ${ate}`);
});

test('soplar: vale mover otra ficha o parar a medias, y se sabe cuál debía comer y dónde está', () => {
  const p = table(['. . . . . . . .', '. . . . . . . .', '. . . . . n . .', '. . . . . . . .', '. . . n . n . .', 'b . . . b . . .', '. . . . . . . .', '. . . . . . . .']), at = (x: string) => sq(8, x), go = (...path: string[]) => moves(p, true).find((m) => m.path.map((s) => name(8, s)).join() === path.join())!;
  assert.deepEqual(owed(p, go('e3', 'g5', 'e7')), [], 'comió lo que debía');
  assert.deepEqual(owed(p, go('a3', 'b4')), [at('e3')], 'movió otra');
  assert.deepEqual(owed(p, go('e3', 'g5')), [at('g5')], 'paró a medias');
  assert.deepEqual(owed(p, go('e3', 'c5')), [at('c5')], 'comió, pero la corta');
  assert.deepEqual(owed(start(8), moves(start(8))[0]), [], 'no había nada que comer');
});

test('tablas: tres veces la misma, veinticinco jugadas sin avanzar y los finales que no se ganan', () => {
  const p = start(8), end = (rows: string) => ({ board: rows.padEnd(64, '.'), turn: 0 as Side, quiet: 0, thin: 0 });
  assert.deepEqual([drawn(p, 2), drawn(p, 3), drawn({ ...p, quiet: 49 }), drawn({ ...p, quiet: 50 })], [null, 'repetida', null, 'jugadas']);
  // Tres contra una dama sola: dieciséis jugadas de cada quien. Dos o una: cinco.
  assert.deepEqual([31, 32].map((thin) => drawn({ ...end('BBBN'), thin })), [null, 'final']);
  assert.deepEqual([9, 10].map((thin) => drawn({ ...end('BbN'), thin })), [null, 'final']);
  assert.equal(drawn({ ...end('BBBBN'), thin: 40 }), null);
  assert.equal(drawn({ ...end('bbbN'), thin: 40 }), null, 'sin damas enfrente no cuenta');
  // Se cuentan desde que quedan esas fichas, y al comer se empieza otra vez.
  const q: Draughts = { board: 'B'.padEnd(9, '.') + 'B' + 'N'.padStart(50, '.').padEnd(54, '.'), turn: 0, quiet: 0, thin: 3 };
  assert.equal(q.board.length, 64);
  assert.equal(play(q, moves(q).find((m) => !m.eats.length)!).thin, 4);
});
