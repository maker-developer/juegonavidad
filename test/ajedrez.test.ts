import assert from 'node:assert/strict';
import { test } from 'node:test';
import { canMate, claim, ending, fromFen, inCheck, moves, nameOf, play, sameKey, START, type Chess } from '../shared/ajedrez.ts';

const perft = (p: Chess, depth: number): number => { const all = moves(p); return depth === 1 ? all.length : all.reduce((n, m) => n + perft(play(p, m), depth - 1), 0); };
const sq = (name: string) => 'abcdefgh'.indexOf(name[0]) + (+name[1] - 1) * 8;
/** Juega una lista de jugadas, «e2e4» o «e7e8q», y falla si alguna no vale. */
function run(p: Chess, list: string) {
  for (const x of list.split(' ')) {
    const m = moves(p).find((y) => nameOf(y.from) + nameOf(y.to) + (y.promo ?? '').toLowerCase() === x);
    assert.ok(m, `${x} no vale`);
    p = play(p, m);
  }
  return p;
}
const can = (p: Chess, x: string) => moves(p).some((m) => nameOf(m.from) + nameOf(m.to) + (m.promo ?? '').toLowerCase() === x);

test('salen exactamente las jugadas que hay, en los tableros con que se prueban los programas de ajedrez', () => {
  for (const [fen, want] of [
    ['rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1', [20, 400, 8902]],
    ['r3k2r/p1ppqpb1/bn2pnp1/3PN3/1p2P3/2N2Q1p/PPPBBPPP/R3K2R w KQkq - 0 1', [48, 2039]],
    ['8/2p5/3p4/KP5r/1R3p1k/8/4P1P1/8 w - - 0 1', [14, 191, 2812]],
    ['r3k2r/Pppp1ppp/1b3nbN/nP6/BBP1P3/q4N2/Pp1P2PP/R2Q1RK1 w kq - 0 1', [6, 264, 9467]],
    ['rnbq1k1r/pp1Pbppp/2p5/8/2B5/8/PPP1NnPP/RNBQK2R w KQ - 1 8', [44, 1486]],
    ['r4rk1/1pp1qppp/p1np1n2/2b1p1B1/2B1P1b1/P1NP1N2/1PP1QPPP/R4RK1 w - - 0 10', [46, 2079]],
  ] as [string, number[]][]) assert.deepEqual(want.map((_, i) => perft(fromFen(fen), i + 1)), want, fen);
});

test('el enroque: se pierde al mover el rey o la torre, y no se hace en jaque ni pasando por una casilla atacada', () => {
  const p = fromFen('r3k2r/8/8/8/8/8/8/R3K2R w KQkq - 0 1');
  assert.ok(can(p, 'e1g1') && can(p, 'e1c1'));
  assert.equal(run(p, 'e1g1').board.slice(0, 8), 'R....RK.');
  assert.equal(run(p, 'e1c1').board.slice(0, 8), '..KR...R');
  assert.equal(run(p, 'h1h2').castle, 'Qkq');
  assert.equal(run(p, 'e1e2').castle, 'kq');
  // Comer la torre de la otra parte también le quita ese enroque.
  assert.equal(run(p, 'h1h8').castle, 'Qq');
  assert.ok(!can(fromFen('4k3/8/8/8/4r3/8/8/R3K2R w KQ - 0 1'), 'e1g1'), 'en jaque');
  assert.ok(!can(fromFen('4k3/8/8/8/5r2/8/8/R3K2R w KQ - 0 1'), 'e1g1'), 'pasando por una atacada');
  // A la torre la pueden atacar, y a la casilla de b1 también.
  assert.ok(can(fromFen('4k3/8/8/8/1r6/8/8/R3K2R w KQ - 0 1'), 'e1c1'));
});

test('comer al paso: solo justo después, y nunca si deja al rey en jaque', () => {
  const p = run(START, 'e2e4 a7a6 e4e5 d7d5');
  assert.ok(can(p, 'e5d6'));
  const q = run(p, 'e5d6');
  assert.equal(q.board[sq('d5')], '.');
  assert.ok(!can(run(p, 'h2h3 h7h6'), 'e5d6'));
  // Los dos peones se quitan de la fila y el rey queda ante la torre.
  assert.ok(!can(fromFen('8/8/8/K2pP2r/8/8/8/4k3 w - d6 0 1'), 'e5d6'));
});

test('coronar: en lo que se escoja, y en nada más', () => {
  const p = fromFen('3n4/4P2k/8/8/8/8/8/K7 w - - 0 1');
  assert.deepEqual(moves(p, sq('e7')).map((m) => nameOf(m.to) + m.promo).sort(), ['d8B', 'd8N', 'd8Q', 'd8R', 'e8B', 'e8N', 'e8Q', 'e8R']);
  assert.equal(run(p, 'e7e8n').board[sq('e8')], 'N');
});

test('cómo acaba: mate, ahogado, sin piezas, repetida cinco veces y setenta y cinco jugadas', () => {
  const mate = run(START, 'f2f3 e7e5 g2g4 d8h4');
  assert.deepEqual([ending(mate), inCheck(mate)], ['mate', true]);
  assert.equal(ending(fromFen('7k/5Q2/6K1/8/8/8/8/8 b - - 0 1')), 'ahogado');
  assert.equal(ending(START), null);
  assert.equal(ending(START, 4), null);
  assert.equal(ending(START, 5), 'repetida');
  assert.equal(ending({ ...START, half: 149 }), null);
  assert.equal(ending({ ...START, half: 150 }), 'jugadas');
  // Si la última jugada es mate, es mate: no importa cuántas van.
  assert.equal(ending({ ...mate, half: 150 }, 5), 'mate');
  // Desde la tercera vez, o desde las cincuenta, se pueden reclamar.
  assert.deepEqual([claim(START, 2), claim(START, 3), claim({ ...START, half: 99 }), claim({ ...START, half: 100 })], [null, 'repetida', null, 'jugadas']);
  for (const [fen, dead] of [
    ['8/8/4k3/8/8/3K4/8/8 w - - 0 1', true], ['8/8/4k3/8/5N2/3K4/8/8 w - - 0 1', true], ['8/8/4k3/8/5B2/3K4/8/8 w - - 0 1', true], ['8/8/4kb2/8/5B2/3K4/8/8 w - - 0 1', true],
    ['8/8/4k1b1/8/5B2/3K4/8/8 w - - 0 1', false], ['8/8/4kn2/8/5N2/3K4/8/8 w - - 0 1', false], ['8/8/4k3/8/4NN2/3K4/8/8 w - - 0 1', false], ['8/8/4k3/8/4P3/3K4/8/8 w - - 0 1', false],
  ] as [string, boolean][]) assert.equal(ending(fromFen(fen)) === 'material', dead, fen);
});

test('al caer la bandera solo pierde si a la otra parte le alcanza para dar mate', () => {
  // Comprobado mirando todos los tableros posibles con esas piezas.
  for (const [mine, theirs, want] of [
    ['', 'QRP', false], ['P', '', true], ['R', 'Q', true], ['N', '', false], ['N', 'Q', false], ['N', 'R', true], ['N', 'B', true], ['N', 'N', true], ['N', 'P', true], ['NN', '', true], ['BN', '', true],
    ['B', '', false], ['B', 'Q', false], ['B', 'R', false], ['B', 'N', true], ['B', 'P', true],
  ] as [string, string, boolean][]) {
    const b = [...'.'.repeat(64)];
    b[0] = 'K'; b[63] = 'k'; [...mine].forEach((p, i) => { b[10 + i] = p; }); [...theirs].forEach((p, i) => { b[40 + i] = p.toLowerCase(); });
    assert.equal(canMate(b.join(''), 0), want, `${mine || 'nada'} contra ${theirs || 'nada'}`);
  }
  const bishops = (a: string, b: string) => { const x = [...'.'.repeat(64)]; x[0] = 'K'; x[63] = 'k'; x[sq(a)] = 'B'; x[sq(b)] = 'b'; return canMate(x.join(''), 0); };
  assert.deepEqual([bishops('c1', 'f8'), bishops('c1', 'c8')], [false, true]);
});

test('la misma posición es la misma solo si se puede jugar lo mismo', () => {
  // Con el peón recién llegado se podría comer al paso, si hubiera quien lo comiera.
  const near = run(START, 'e2e4 a7a6 e4e5 d7d5'), later = run(near, 'g1f3 g8f6 f3g1 f6g8');
  assert.equal(near.board, later.board);
  assert.notEqual(sameKey(near), sameKey(later));
  assert.equal(sameKey(run(START, 'e2e4')), sameKey({ ...run(START, 'e2e4'), ep: -1 }), 'sin peón que coma, da igual');
  // Perder el enroque cambia la posición aunque todo vuelva a su sitio.
  const q = fromFen('r3k2r/8/8/8/8/8/8/R3K2R w KQkq - 0 1');
  assert.notEqual(sameKey(q), sameKey(run(q, 'h1h2 h8h7 h2h1 h7h8')));
});
