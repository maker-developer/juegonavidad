process.env.TIME_SCALE = '0.002';
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { BOARD, PACKS, SAFE, type MiniKind, type Pack } from '../shared/types.ts';

const { Room } = await import('../server/game.ts');
const { CARDS, dilemmas, guesses, own, prompts } = await import('../server/party.ts');

/** Partida con el reloj parado en la fase de tirar; se avanza a mano con fire(). */
function game(n: number, pack: Pack = 'cuba') {
  const room = new Room('TEST', () => {}) as any;
  for (let i = 0; i < n; i++) room.join(`J${i}`, null);
  room.act(room.players[0], { type: 'start', minutes: 30, pack });
  for (let i = 0; i < 50 && room.phase !== 'roll'; i++) room.fire();
  assert.equal(room.phase, 'roll');
  const p = room.get(room.turn.targetId);
  const rest = room.players.filter((x: unknown) => x !== p);
  // Sin sorteos: ni salta un minijuego solo ni hay dobles pendientes.
  room.calm = 0;
  return { room, p, rest };
}
const at = (sq: string) => BOARD.indexOf(sq as never);
const mini = (kind: MiniKind, n: number) => {
  const g = game(n);
  g.room.miniQueue = [kind];
  g.room.startMini();
  assert.equal(g.room.mini.kind, kind);
  g.room.fire();
  return { ...g, all: g.room.players };
};
const right = (room: any): number => room.mini.question.answer;

test('el tablero tiene todas las casillas y las esquinas del móvil son seguras', () => {
  assert.equal(BOARD.length, 32);
  assert.equal(new Set(BOARD).size, 14);
  for (const i of [0, 8, 16, 24]) assert.ok(SAFE(i));
});

test('cohete: avanza 4 más y la casilla a la que llega también cuenta', () => {
  const { room, p } = game(3);
  Object.assign(p, { score: 0, pos: 29 });
  room.land(p, false);
  room.fire();
  assert.equal(room.phase, 'moving');
  assert.deepEqual([room.move.from, room.move.to, room.move.steps, p.pos], [29, 1, 4, 1]);
  room.fire();
  assert.equal(room.phase, 'landed');
  assert.ok(p.score >= 250, 'dio la vuelta (+200) y cayó en un regalo');
  room.destroy();
});

test('cárcel: si falla no tira, si acierta sale, y el escudo la evita', () => {
  const { room, p } = game(3);
  p.pos = at('carcel');
  room.land(p, false);
  assert.equal(room.view(null).players.find((x: any) => x.id === p.id).jail, true);
  room.turn.right = false;
  room.openRoll(0);
  assert.deepEqual([room.phase, p.jail, p.pos], ['landed', false, at('carcel')]);
  p.jail = true;
  room.turn.right = true;
  room.openRoll(0);
  assert.deepEqual([room.phase, p.jail], ['roll', false]);
  p.shield = true;
  room.land(p, false);
  assert.deepEqual([p.jail, p.shield], [false, false]);
  room.destroy();
});

test('bote: junta lo que se pierde y se lo lleva quien completa la vuelta', () => {
  const { room, p } = game(3);
  Object.assign(p, { score: 0, pos: at('carbon') });
  room.land(p, false);
  assert.deepEqual([p.score, room.view(null).pot], [-50, 50]);
  room.pot = 180;
  Object.assign(p, { score: 0, pos: 2 });
  room.land(p, true);
  assert.deepEqual([p.score, room.view(null).pot], [380, 0]);
  room.pot = 70;
  room.save();
  const back = Room.restore(JSON.parse(JSON.stringify(room.saved)), () => {}) as any;
  assert.equal(back.pot, 70);
  back.destroy();
  room.destroy();
});

test('cartas sorpresa: cada una hace lo que dice', () => {
  const draw = (id: string, prep?: (g: ReturnType<typeof game>) => void) => {
    const g = game(4);
    g.room.players.forEach((x: any, i: number) => Object.assign(x, { score: 1000 - i * 100, pos: 10 + i, shield: false }));
    prep?.(g);
    g.room.deck = CARDS.filter((c) => c.id === id);
    const before = g.room.players.map((x: any) => x.score);
    g.room.openCard(g.p);
    assert.equal(g.room.view(null).move.card.id, id);
    return { ...g, diff: g.room.players.map((x: any, i: number) => x.score - before[i]), mine: g.room.players.indexOf(g.p) };
  };
  const sum = (list: number[]) => list.reduce((a, b) => a + b, 0);
  let g = draw('lluvia');
  assert.deepEqual(g.diff, [50, 50, 50, 50]);
  g = draw('robin');
  assert.deepEqual(g.diff, [-100, 0, 0, 100]);
  g = draw('terremoto');
  assert.deepEqual(g.room.players.map((x: any) => x.pos).sort(), [10, 11, 12, 13]);
  g = draw('marea', ({ rest }) => { rest[0].pos = 1; });
  assert.deepEqual([g.rest[0].pos, g.p.pos], [0, 10 + g.mine]);
  g = draw('taxi');
  g.room.fire();
  assert.deepEqual([g.room.phase, g.p.pos], ['moving', 16]);
  g = draw('escudos');
  assert.ok(g.room.players.every((x: any) => x.shield));
  g = draw('cumple');
  assert.deepEqual([g.diff[g.mine], sum(g.diff)], [60, 0]);
  g = draw('invita');
  assert.deepEqual([g.diff[g.mine], sum(g.diff)], [-60, 0]);
  g = draw('bote', ({ room }) => { room.pot = 130; });
  assert.deepEqual([g.diff[g.mine], g.room.pot], [130, 0]);
  g = draw('fiesta');
  g.room.fire();
  assert.equal(g.room.phase, 'miniIntro');
  g.room.destroy();
  // Con el bote vacío, esa carta se queda en el mazo.
  const h = game(3);
  h.room.deck = CARDS.filter((c) => c.id === 'bote' || c.id === 'lluvia');
  h.room.openCard(h.p);
  assert.equal(h.room.move.card.id, 'lluvia');
  assert.equal(h.room.deck.length, 1);
  h.room.destroy();
});

test('duelo: los demás apoyan, gana la primera correcta y nadie más puede contestar', () => {
  const { room, p, rest } = game(4);
  const [rival, a, b] = rest;
  room.players.forEach((x: any) => { x.score = 500; });
  p.pos = at('duelo');
  room.land(p, false);
  room.fire();
  assert.equal(room.view(null).move.pick, 'duelo');
  room.act(p, { type: 'pick', id: rival.id });
  room.fire();
  assert.equal(room.phase, 'miniShow');
  assert.equal(room.view(a.id).mini.question, null, 'la pregunta no se ve mientras apoyan');
  room.act(p, { type: 'mini', value: p.id });
  assert.equal(room.mini.backs.size, 0, 'quien se bate no apuesta');
  room.act(a, { type: 'mini', value: p.id });
  assert.equal(room.view(b.id).mini.backs, null, 'no se ve a quién apoyan hasta que cierran');
  room.act(b, { type: 'mini', value: rival.id });
  assert.equal(room.phase, 'miniAsk');
  room.act(a, { type: 'mini', value: right(room) });
  assert.equal(room.phase, 'miniAsk');
  // Fallan los dos: sale otra.
  room.act(p, { type: 'mini', value: (right(room) + 1) % 4 });
  room.act(rival, { type: 'mini', value: (right(room) + 1) % 4 });
  assert.deepEqual([room.phase, room.mini.winners.length], ['miniResult', 0]);
  room.fire();
  room.act(rival, { type: 'mini', value: right(room) });
  assert.equal(room.phase, 'miniResult');
  assert.deepEqual([p.score, rival.score, a.score, b.score], [400, 600, 500, 520]);
  room.fire();
  assert.notEqual(room.phase, 'miniAsk', 'con ganador se acaba');
  room.destroy();
});

test('duelo con dos personas, y si alguien se va gana quien queda o se cierra', () => {
  const two = game(2);
  two.room.startDuel(two.p, two.rest[0]);
  two.room.fire();
  assert.equal(two.room.phase, 'miniAsk', 'sin público no hay a quién esperar');
  two.room.act(two.p, { type: 'mini', value: (right(two.room) + 1) % 4 });
  // Entre dos no se puede seguir a solas: se le espera, y si vuelve sigue donde estaba.
  two.room.setConnected(two.rest[0], false);
  assert.deepEqual([two.room.phase, two.room.view(null).wait.ids], ['miniAsk', [two.rest[0].id]]);
  two.room.setConnected(two.rest[0], true);
  assert.deepEqual([two.room.phase, two.room.view(null).paused], ['miniAsk', null]);
  two.room.quit(two.rest[0].id);
  assert.deepEqual([two.room.phase, two.room.view(null).forfeit], ['podium', true], 'si se va, gana quien queda');
  two.room.destroy();
  // Con más gente, el duelo se cierra y la partida sigue.
  const three = game(3);
  three.room.startDuel(three.p, three.rest[0]); three.room.fire(); three.room.fire();
  assert.equal(three.room.phase, 'miniAsk');
  three.room.act(three.p, { type: 'mini', value: (right(three.room) + 1) % 4 });
  three.room.setConnected(three.rest[0], false);
  assert.equal(three.room.phase, 'miniResult');
  three.room.destroy();
  const g = game(4);
  g.room.players[0] === g.rest[0] && g.rest.reverse();
  g.room.startDuel(g.p, g.rest[0]);
  g.room.act(g.room.players[0], { type: 'kick', id: g.rest[0].id });
  assert.equal(g.room.mini, null);
  g.room.destroy();
});

test('reflejos: quien se adelanta pierde 20 y los tres más rápidos ganan', async () => {
  const { room, all } = mini('reflejos', 5);
  all.forEach((x: any) => { x.score = 0; });
  assert.equal(room.phase, 'miniShow');
  assert.deepEqual([room.view(null).endsAt, room.view(null).total], [0, 0], 'el momento del ¡ya! no se filtra');
  room.act(all[0], { type: 'mini', value: 100 });
  room.fire();
  assert.equal(room.phase, 'miniAsk');
  room.mini.startedAt -= 1000;
  room.act(all[0], { type: 'mini', value: 10 });
  [400, 250, 300, 900].forEach((ms, i) => room.act(all[i + 1], { type: 'mini', value: ms }));
  assert.equal(room.phase, 'miniResult');
  assert.deepEqual(all.map((x: any) => x.score), [-20, 15, 50, 30, 0]);
  room.fire();
  all.forEach((x: any) => room.act(x, { type: 'mini', value: 0 }));
  assert.equal(room.phase, 'miniResult', 'si todos se adelantan no se queda esperando');
  room.destroy();
});

test('a ojo: gana quien más se acerca, con extra si es exacto, y no acepta números fuera de rango', () => {
  const { room, all } = mini('ojimetro', 5);
  all.forEach((x: any) => { x.score = 0; });
  room.mini.guess = ['¿?', 100, 10, 200, 1, ''];
  assert.equal(room.view(null).mini.range.answer, null);
  room.act(all[0], { type: 'mini', value: 9 });
  room.act(all[0], { type: 'mini', value: 201 });
  assert.equal(room.mini.votes.size, 0);
  [100, 95, 105, 120, 150].forEach((v, i) => room.act(all[i], { type: 'mini', value: v }));
  assert.equal(room.view(null).mini.range.answer, 100);
  assert.deepEqual(all.map((x: any) => x.score), [100, 30, 30, 15, 0]);
  assert.deepEqual(room.mini.winners, [all[0].id]);
  room.destroy();
});

test('bomba: solo contesta quien la tiene, pasa al acertar y la mecha no se ve', () => {
  const { room, all } = mini('bomba', 4);
  all.forEach((x: any) => { x.score = 0; });
  assert.equal(room.phase, 'miniAsk');
  assert.deepEqual([room.view(null).endsAt, room.view(null).total], [0, 0]);
  const first = room.get(room.mini.holder);
  const other = all.find((x: any) => x !== first);
  room.act(other, { type: 'mini', value: right(room) });
  assert.equal(room.mini.holder, first.id);
  room.act(first, { type: 'mini', value: (right(room) + 1) % 4 });
  assert.equal(room.mini.holder, first.id, 'al fallar se la queda');
  const ends = room.endsAt;
  room.act(first, { type: 'mini', value: right(room) });
  assert.notEqual(room.mini.holder, first.id);
  assert.ok(Math.abs(room.endsAt - ends) <= 3, 'la mecha sigue por donde iba');
  const gone = room.get(room.mini.holder);
  room.setConnected(gone, false);
  assert.notEqual(room.mini.holder, gone.id, 'si se va, la coge otra persona');
  const loser = room.get(room.mini.holder);
  const pot = room.pot;
  room.fire();
  assert.equal(room.phase, 'miniResult');
  assert.equal(loser.score, -80);
  assert.ok(all.filter((x: any) => x !== loser && x !== gone).every((x: any) => x.score === 20));
  assert.equal(room.pot, pot + 80);
  room.destroy();
});

test('las cuentas de la bomba y las de ojo vivo siempre tienen una sola respuesta buena', () => {
  const { room } = mini('bomba', 3);
  for (let i = 0; i < 400; i++) {
    room.passBomb(room.players[0].id, 1e6);
    const { text, options, answer } = room.mini.question;
    const [, a, op, b] = text.match(/^(\d+) (.) (\d+)$/)!;
    const value = op === '+' ? +a + +b : op === '−' ? +a - +b : +a * +b;
    assert.equal(options[answer], String(value));
    assert.equal(new Set(options).size, 4);
    assert.ok(value >= 0);
  }
  for (let i = 0; i < 400; i++) {
    for (const round of [1, 2]) {
      room.mini.round = round;
      room.memory(room.mini);
      const { grid, question: q } = room.mini;
      const count = (s: string) => grid.filter((x: string) => x === s).length;
      assert.equal(grid.length, 12);
      assert.equal(new Set(q.options).size, 4);
      if (round === 1) assert.equal(Number(q.options[q.answer]), count(q.text.match(/salió (.+)\?/)![1]));
      else assert.deepEqual(q.options.map((o: string) => count(o) === 0), [0, 1, 2, 3].map((k) => k === q.answer));
    }
  }
  room.destroy();
});

test('ojo vivo: lo que hay que mirar desaparece al salir la pregunta', () => {
  const { room, all } = mini('memoria', 3);
  let v = room.view(all[0].id).mini;
  assert.deepEqual([room.phase, v.grid.length, v.question], ['miniShow', 12, null]);
  room.fire();
  v = room.view(all[0].id).mini;
  assert.deepEqual([room.phase, v.grid, v.question.correct], ['miniAsk', null, null]);
  room.destroy();
});

test('minoría: ganan los menos, y con empate o unanimidad nadie', () => {
  const { room, all } = mini('minoria', 5);
  const play = (sides: number[]) => {
    all.forEach((x: any) => { x.score = 0; });
    all.forEach((x: any, i: number) => room.act(x, { type: 'mini', value: sides[i] }));
    assert.equal(room.phase, 'miniResult');
    assert.equal(room.view(null).mini.question.correct, null);
    const out = all.map((x: any) => x.score);
    room.fire();
    return out;
  };
  room.act(all[0], { type: 'mini', value: 2 });
  assert.equal(room.mini.votes.size, 0, 'solo hay dos opciones');
  assert.deepEqual(play([0, 1, 1, 0, 1]), [40, 0, 0, 40, 0]);
  assert.deepEqual(play([1, 1, 1, 1, 1]), [0, 0, 0, 0, 0]);
  room.destroy();
});

test('de repente: tras varios turnos tranquilos salta solo un minijuego', () => {
  const { room } = game(4);
  for (let turns = 0; turns < 5 && room.phase !== 'miniIntro'; turns++) room.afterLanding();
  assert.equal(room.phase, 'miniIntro');
  assert.equal(room.view(null).mini.sudden, true);
  assert.equal(room.calm, 0);
  room.destroy();
});

test('los minijuegos salen todos antes de repetir, y con dos personas solo los que tienen sentido', () => {
  const { room } = game(4);
  const seen = Array.from({ length: 7 }, () => { room.startMini(); return room.mini.kind; });
  assert.equal(new Set(seen).size, 7);
  room.destroy();
  const two = game(2);
  for (let i = 0; i < 30; i++) {
    two.room.startMini();
    assert.ok(!['probable', 'minoria', 'bomba'].includes(two.room.mini.kind));
  }
  two.room.destroy();
});

test('contenido: rangos con la respuesta dentro, textos cortos y nada de Cuba fuera de su paquete', () => {
  for (const pack of Object.keys(PACKS) as Pack[]) {
    assert.ok(guesses(pack).length >= 24 && dilemmas(pack).length >= 24 && prompts(pack).length >= 30, pack);
    for (const [text, answer, min, max, step] of guesses(pack)) {
      // Se empieza en el centro: quien no toque nada no puede ganar por eso.
      assert.ok(Math.abs((min + max) / 2 - answer) > (max - min) * 0.12, `la respuesta está en el centro: ${text}`);
      assert.ok(answer > min && answer < max && step > 0 && text.length <= 80, text);
    }
    for (const pair of dilemmas(pack)) assert.ok(pair.every((x) => x.length <= 30) && pair[0] !== pair[1]);
  }
  for (const pack of ['mundo', 'cine', 'series', 'deportes', 'musica'] as Pack[]) {
    assert.ok(guesses(pack).every(([t]) => !/Cuba|Habana|Martí|Turquino|Celia/.test(t)), pack);
    assert.ok(dilemmas(pack).every((x) => !/Yuca|Congrí|Timba|guayaba/.test(x.join())), pack);
  }
  // Los demás no entenderían estas frases: ni siquiera en Mezcla.
  for (const pack of Object.keys(PACKS) as Pack[]) assert.equal(prompts(pack).some((t) => /guagua|chicharrón|bobo|matas/.test(t)), pack === 'cuba', pack);
});

test('en una partida de cine, la primera ronda de cada minijuego de texto habla de cine y no se repite', () => {
  const { room } = game(5, 'cine');
  const text = (g: any) => (g.kind === 'minoria' ? g.question.options.join() : g.prompt);
  const mine = { probable: own('prompts', 'cine'), minoria: own('dilemmas', 'cine').map((x) => x.join()), ojimetro: own('guesses', 'cine').map((x) => x[0]) } as Record<string, string[]>;
  const out: string[] = [];
  for (let i = 0; i < 21; i++) {
    room.startMini();
    const kind = room.mini.kind as string;
    if (!mine[kind]) continue;
    while (!room.mini.round) room.fire();
    assert.ok(mine[kind].includes(text(room.mini)), `${kind}: ${text(room.mini)}`);
    out.push(text(room.mini));
  }
  assert.ok(out.length >= 6 && new Set(out).size === out.length);
  room.destroy();
});
