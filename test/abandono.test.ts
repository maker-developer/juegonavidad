import assert from 'node:assert/strict';
import { test, type TestContext } from 'node:test';
import { moves as chess, type Chess } from '../shared/ajedrez.ts';
import { moves as draughts, type Draughts } from '../shared/damas.ts';
import { GAMES, type Action, type Game } from '../shared/types.ts';

const { Room } = await import('../server/game.ts');
const { trade } = await import('../server/cuadrado/cambio.ts');

type R = InstanceType<typeof Room>;
const ALL = Object.keys(GAMES) as Game[];
/** En estos juegan dos y los demás esperan su turno. */
const duel = (g: Game) => g === 'damas' || g === 'ajedrez';
const MIN = 60_000;
const dice = (seed: number) => () => (seed = (seed * 16807) % 2147483647) / 2147483647;

/** El reloj es de mentira y va a la velocidad que diga la prueba, con los tiempos de verdad de la partida. */
function clock(t: TestContext) {
  t.mock.timers.enable({ apis: ['setTimeout', 'Date'], now: 1_800_000_000_000 });
  return (ms: number) => t.mock.timers.tick(ms);
}
function start(game: Game, n: number, seed = 7) {
  const room: R = new Room('TEST', () => {}, dice(seed));
  for (let i = 0; i < n; i++) room.join(`J${i}`, null);
  room.act(room.players[0], { type: 'start', game, minutes: 15, rounds: 5, letters: 5 } as Action);
  assert.ok(room.playing, game);
  return room;
}
const by = (room: R, name: string) => room.players.find((p) => p.name === name)!;
const result = (room: R) => { const v = room.view(null); return { phase: v.phase, forfeit: v.forfeit, won: v.players.filter((p) => p.place === 1).map((p) => p.name), gone: v.gone.map((p) => `${p.name} ${p.why}`) }; };

test('entre dos, quien se va pierde y sale de la sala, y gana quien queda', (t) => {
  const pass = clock(t);
  for (const game of ALL.filter((g) => GAMES[g].min === 2)) for (const at of [0, 7000, 40_000]) {
    const room = start(game, 2);
    pass(at);
    // Aunque quien se va fuera ganando por mucho.
    by(room, 'J0').score = 900;
    assert.deepEqual([room.view(by(room, 'J0').id).stake, room.view(null).stake], [true, false]);
    room.quit(by(room, 'J0').id);
    assert.deepEqual(result(room), { phase: 'podium', forfeit: true, won: ['J1'], gone: ['J0 sale'] }, `${game} a los ${at / 1000} s`);
    assert.deepEqual([room.hostId, room.players.length], [by(room, 'J1').id, 1], 'y manda quien queda');
    // Se acabó: nada se mueve solo, y a la sala no vuelve quien se fue.
    pass(10 * MIN);
    assert.equal(room.phase, 'podium');
    room.act(room.players[0], { type: 'again' });
    const v = room.view(room.players[0].id);
    assert.deepEqual([v.phase, v.players.map((p) => p.name), v.gone, v.forfeit, v.canStart], ['lobby', ['J1'], [], false, false]);
    room.destroy();
  }
});

test('con más gente la partida sigue sin quien se fue, y la gana la última persona que queda', (t) => {
  const pass = clock(t);
  for (const game of ALL) {
    const room = start(game, 6);
    for (const [i, name] of ['J0', 'J3', 'J1', 'J5', 'J2'].entries()) {
      pass(4000);
      if (room.playing) { room.quit(by(room, name).id); assert.equal(by(room, name), undefined); }
      if (game === 'impostor' ? i < 3 : i < 4) assert.ok(room.playing || ['cuadrado', 'domino', 'parchis', 'damas', 'ajedrez'].includes(game), `${game}: sigue con ${5 - i}`);
    }
    const { phase, forfeit, won, gone } = result(room);
    assert.equal(phase, 'podium', game);
    assert.ok(won.length > 0 && gone.length >= (duel(game) ? 1 : 2) && gone.every((x) => x.endsWith('sale')), JSON.stringify([game, won, gone]));
    // El impostor no se puede jugar entre dos: ahí acaba, y mandan los puntos.
    assert.equal(forfeit, game !== 'impostor', game);
    room.destroy();
  }
});

test('El impostor se acaba al quedar dos: gana quien lleve más puntos y, si llevan los mismos, empatan sin sorteo', (t) => {
  clock(t);
  for (const ahead of [false, true]) {
    const room = start('impostor', 4);
    // La ronda a medias no cuenta: los puntos son los que había al repartir.
    if (ahead) (room.impostor as unknown as { marks: Map<string, { score: number }> }).marks.get(by(room, 'J3').id)!.score = 100;
    room.quit(by(room, 'J0').id);
    assert.ok(room.playing);
    room.quit(by(room, 'J1').id);
    assert.deepEqual(result(room), { phase: 'podium', forfeit: false, won: ahead ? ['J3'] : ['J2', 'J3'], gone: ['J0 sale', 'J1 sale'] });
    assert.deepEqual(room.standings().map((x) => x.edge), [null, null]);
    room.destroy();
  }
});

test('sin señal: si se puede seguir, tres minutos para volver; si no, la partida se para y se espera uno', (t) => {
  const pass = clock(t);
  for (const game of ALL.filter((g) => GAMES[g].min === 2)) {
    // Entre cuatro: siguen sin esperar.
    const room = start(game, 4), out = by(room, 'J2');
    room.setConnected(out, false);
    assert.deepEqual([room.view(null).paused, room.view(null).wait], [null, null], game);
    pass(3 * MIN - 100);
    assert.ok(room.playing && by(room, 'J2'), `${game}: todavía tiene su sitio`);
    pass(200);
    assert.deepEqual([result(room).gone, by(room, 'J2')], [duel(game) ? [] : ['J2 tiempo'], undefined], game);
    room.destroy();

    // Entre dos: se para, con la hora hasta la que se espera.
    const two = start(game, 2), a = by(two, 'J0'), b = by(two, 'J1');
    pass(1500);
    two.setConnected(b, false);
    const left = two.view(null).paused!;
    assert.ok(left > 0);
    assert.deepEqual(two.view(a.id).wait, { ids: [b.id], until: Date.now() + MIN });
    pass(MIN - 1000);
    assert.deepEqual([two.playing, two.view(null).paused], [true, left], 'el reloj de la partida no corre');
    // Vuelve por los pelos: todo sigue donde estaba.
    two.setConnected(b, true);
    assert.deepEqual([two.view(null).paused, two.view(null).wait, two.playing], [null, null, true]);
    // Otra vez, y ya no vuelve.
    two.setConnected(b, false); pass(MIN + 10);
    assert.deepEqual(result(two), { phase: 'podium', forfeit: true, won: ['J0'], gone: ['J1 tiempo'] }, game);
    two.destroy();
  }
});

test('un apagón no le quita la partida a nadie: sin gente delante no corre el tiempo, y quien vuelve primero espera a los demás', (t) => {
  const pass = clock(t);
  for (const game of ALL) {
    const room = start(game, 4);
    pass(3000);
    for (const p of room.players) room.setConnected(p, false);
    assert.deepEqual([room.view(null).paused !== null, room.view(null).wait], [true, null], game);
    pass(40 * MIN);
    assert.deepEqual([room.playing, room.players.length], [true, 4]);
    // Vuelve una: a los demás se les da más rato, porque se fueron todos a la vez.
    room.setConnected(by(room, 'J1'), true);
    const { wait } = room.view(null);
    assert.ok(wait && wait.until === Date.now() + 3 * MIN, game);
    pass(2.5 * MIN); room.setConnected(by(room, 'J3'), true);
    if (game === 'preguntas' || game === 'basta') assert.equal(room.view(null).wait, null, `${game}: con dos ya se sigue`);
    pass(1000);
    room.setConnected(by(room, 'J0'), true); room.setConnected(by(room, 'J2'), true);
    assert.deepEqual([room.view(null).paused, room.playing, room.players.length], [null, true, 4], game);
    room.destroy();
  }
});

test('la pausa de quien manda no corre contra nadie, y mientras se espera quita la cuenta atrás', (t) => {
  const pass = clock(t);
  const room = start('basta', 3), [host, b, c] = room.players;
  pass(2000);
  room.act(host, { type: 'pause' });
  room.setConnected(b, false); room.setConnected(c, false);
  pass(30 * MIN);
  assert.deepEqual([room.playing, room.players.length, room.view(null).wait], [true, 3, null]);
  // Al seguir, faltan dos: ahora sí se les espera, y empieza a contar aquí.
  room.act(host, { type: 'pause' });
  assert.deepEqual(room.view(null).wait, { ids: [b.id, c.id], until: Date.now() + MIN });
  pass(20_000);
  room.act(host, { type: 'pause' });
  assert.deepEqual([room.view(null).wait, room.view(null).paused !== null], [null, true], '«Esperar más»: sin prisa');
  pass(30 * MIN);
  assert.equal(room.players.length, 3);
  room.setConnected(c, true); room.act(host, { type: 'pause' });
  assert.deepEqual([room.view(null).paused, room.view(null).wait], [null, null]);
  // A quien sigue sin volver se le cuenta desde que la partida anda.
  pass(3 * MIN - 500); assert.ok(room.get(b.id));
  pass(1000); assert.equal(room.get(b.id), undefined);
  assert.ok(room.playing);
  room.destroy();
});

test('quien manda se va, o pierde la señal: manda otra persona, y si vuelve ya no le quita el mando', (t) => {
  const pass = clock(t);
  const room = start('preguntas', 4), [a, b, c] = room.players;
  room.setConnected(a, false); pass(24_000);
  assert.equal(room.hostId, a.id, 'un parpadeo no cambia nada');
  pass(2000); assert.equal(room.hostId, b.id);
  room.setConnected(a, true); assert.equal(room.hostId, b.id);
  room.quit(b.id); assert.equal(room.hostId, a.id, 'si se va, al momento');
  assert.ok(c && room.playing);
  // En la sala pasa igual.
  const lobby: R = new Room('SALA', () => {});
  const x = lobby.join('X', null), y = lobby.join('Y', null);
  lobby.quit(x.id); assert.deepEqual([lobby.hostId, lobby.players.length, lobby.view(null).gone], [y.id, 1, []]);
  lobby.quit(y.id); assert.equal(lobby.players.length, 0);
  const z = lobby.join('Z', null); assert.equal(lobby.hostId, z.id, 'la sala vacía sigue abierta para quien tenga el enlace');
  room.destroy(); lobby.destroy();
});

test('al sacar gente gana quien queda solo si se fueron por su cuenta: vaciar la mesa devuelve a la sala', () => {
  for (const game of ALL) {
    const n = GAMES[game].min, room = start(game, n), host = room.players[0];
    room.act(host, { type: 'kick', id: room.players[1].id });
    if (n > 2) { assert.ok(room.playing); room.act(host, { type: 'kick', id: room.players[1].id }); }
    const v = room.view(host.id);
    assert.deepEqual([v.phase, v.forfeit, v.gone.length, v.players.length], ['lobby', false, 0, n > 2 ? n - 2 : 1], game);
    room.destroy();
  }
});

test('con el podio puesto se sale sin perder nada: el resultado se queda como estaba y la revancha ya no cuenta con esa persona', (t) => {
  const pass = clock(t);
  for (const game of ALL) {
    const room = start(game, 4), [a, b, c, d] = room.players;
    pass(3000);
    if (game === 'preguntas') (room as any).toPodium(); else room.act(a, { type: 'finish' });
    assert.equal(room.phase, 'podium');
    const was = room.view(null).players.map((p) => [p.name, p.place, p.score]);
    assert.equal(room.view(b.id).stake, false, 'ya no hay nada que perder');
    room.quit(a.id); room.quit(c.id);
    const v = room.view(null);
    assert.deepEqual([v.players.map((p) => [p.name, p.place, p.score]), v.gone, v.forfeit], [was, [], false], game);
    assert.equal(room.hostId, b.id);
    // Vuelve una antes de la siguiente: sigue teniendo su sitio.
    room.setConnected(c, true);
    room.act(b, { type: 'again' });
    assert.deepEqual([room.phase, room.players.map((p) => p.name)], ['lobby', ['J1', 'J2', 'J3']]);
    // Y si se van todos, la sala se queda vacía y sin podio.
    if (game === 'basta') {
      room.act(b, { type: 'start', game }); room.act(b, { type: 'finish' });
      for (const p of [b, c, d]) room.quit(p.id);
      assert.deepEqual([room.phase, room.players.length], ['lobby', 0]);
    }
    room.destroy();
  }
});

test('irse y volver a entrar no da ventaja, y en el podio cada quien sale una sola vez', (t) => {
  const pass = clock(t);
  const room = start('preguntas', 3), [a, b, c] = room.players;
  const user = { id: 'u1', alias: 'ana' };
  room.link(b, user);
  pass(1000);
  Object.assign(a, { score: 500 }); Object.assign(b, { score: 40 }); Object.assign(c, { score: 700 });
  room.quit(b.id);
  const back = room.join('J1 otra vez', null); room.link(back, user);
  assert.deepEqual([back.score, back.in], [40, true], 'con los puntos de quien menos tenía, aunque fuera ella');
  assert.deepEqual(room.view(null).gone.map((p) => p.name), ['J1']);
  (room as any).toPodium();
  assert.deepEqual([room.view(null).gone, room.cast.length], [[], 3]);
  room.destroy();
});

test('un corte del servidor en plena espera: se guarda quién se fue y se espera a los demás', (t) => {
  const pass = clock(t);
  for (const game of ALL) {
    const room = start(game, 5);
    pass(3000);
    room.quit(by(room, duel(game) ? 'J3' : 'J1').id);
    const back: R = Room.restore(JSON.parse(JSON.stringify(room.saved)), () => {}, () => {});
    room.destroy();
    assert.deepEqual([result(back).gone, back.view(null).paused !== null, back.view(null).wait], [duel(game) ? [] : ['J1 sale'], true, null], game);
    pass(20 * MIN);
    assert.ok(back.playing && back.players.length === 4);
    for (const p of back.players) back.setConnected(p, true);
    pass(9000);
    assert.ok(back.playing && back.view(null).paused === null, game);
    back.destroy();
  }
});

/**
 * Partidas al azar en todos los juegos, con gente que entra, se va, pierde la señal y vuelve, pausas, expulsiones y caídas del servidor.
 * Después de cada cosa: nada falló por dentro, todo el que sale en pantalla tiene nombre, el reloj anda o se sabe por qué está parado, y al final siempre hay podio.
 */
test('mil cosas a la vez, al azar: ninguna partida se rompe ni se queda parada', (t) => {
  const pass = clock(t);
  const wrong: string[] = [], log = console.error;
  console.error = (...x: unknown[]) => { wrong.push(x.map((y) => (y instanceof Error ? y.stack : String(y))).join(' ')); };
  t.after(() => { console.error = log; });
  const seen = { forfeit: 0, podium: 0, lobby: 0, tiempo: 0, sale: 0, sacado: 0, restored: 0, waits: 0, trios: 0, whole: 0 };
  for (const game of ALL) for (let seed = 1; seed <= 40; seed++) {
    const rnd = dice(seed * 7919 + game.length), pick = <A,>(l: A[]) => l[Math.floor(rnd() * l.length)], where = () => `${game} ${seed}: ${step} ${last}`;
    // En una de cada tres casi nadie se va, para que también lleguen al final jugando.
    const calm = seed % 3 === 0, flee = calm ? 0.0002 : 0.008;
    let step = 0, last = '', born = 0;
    const whisper = () => {};
    let room: R = new Room('TEST', () => {}, rnd, whisper);
    const enter = () => { const p = room.join(`P${born++}`, null); if (rnd() < 0.7) room.link(p, { id: `u${born}`, alias: `u${born}` }); return p; };
    for (let i = GAMES[game].min + Math.floor(rnd() * 5); i > 0; i--) enter();
    const check = () => {
      assert.deepEqual(wrong, [], where());
      const v = room.view(rnd() < 0.3 ? null : pick(room.players)?.id ?? null), ids = v.players.map((p) => p.id), out = v.gone.map((p) => p.id), known = new Set([...ids, ...out]);
      assert.equal(known.size, ids.length + out.length, `${where()}: alguien sale dos veces`);
      for (const [id] of JSON.stringify(v).matchAll(/(?<=")[0-9a-f]{8}(?=")/g)) assert.ok(known.has(id), `${where()}: ${id} no es nadie`);
      if (room.playing) {
        assert.ok((room as any).enough(room.players), `${where()}: sigue sin gente bastante`);
        assert.ok((room as any).timer || v.paused !== null, `${where()}: parada sin motivo`);
        if (v.wait) { seen.waits++; assert.ok(v.paused !== null && v.wait.ids.length && v.wait.until >= Date.now() && v.wait.ids.every((id) => room.get(id) && !room.get(id)!.connected), where()); }
        else if (v.paused === null) assert.ok(room.live().length > 0, `${where()}: juega nadie`);
        if (v.cuadrado?.pairs && v.cuadrado.seats.length % 2) seen.trios++;
      }
      if (room.players.length) assert.ok(room.get(room.hostId), `${where()}: nadie manda`);
      if (v.domino || v.cuadrado) {
        const { seats, marks } = (v.domino ?? v.cuadrado)!;
        assert.equal(new Set(seats.filter(Boolean)).size, seats.filter(Boolean).length, `${where()}: dos sitios para la misma persona`);
        if (room.playing) assert.ok(seats.every(Boolean) && marks.every((x) => Number.isInteger(x) && x >= 0), `${where()}: ${JSON.stringify([seats, marks])}`);
      }
      return v;
    };
    room.act(room.players[0], { type: 'start', game, minutes: 15, rounds: 3, letters: 3, goal: 100, squares: 2, tokens: 2, duos: seed % 2 > 0, dice: 1 + (seed % 3 > 0 ? 1 : 0), clock: [3, 5, 10, 0][seed % 4], size: seed % 2 ? 8 : 10, blow: seed % 3 > 0 } as Action);
    const id = room.gameId;
    // De miles de partidas de dominó, la más larga pasó por poco de 4000 pasos y acabó: con el triple, quien no llega es que se atascó.
    for (; step < 12_000 && room.playing && room.gameId === id; step++) {
      // Pasado el temporal vuelven quienes faltaban, y la partida tiene que llegar sola al final.
      if (step === 700) for (const q of [...room.players]) room.setConnected(q, true);
      const r = step < 700 ? rnd() : 0.112 + rnd() * 0.888, p = pick(room.players), off = room.players.filter((x) => !x.connected);
      const host = () => room.get(room.hostId)!, on = (from: number, wide: number) => r >= from && r < from + wide;
      if (on(0, calm ? 0.004 : 0.03)) { last = `${p.name} sin señal`; room.setConnected(p, false); }
      else if (on(0.03, 0.05)) { if (off.length) { const q = pick(off); last = `${q.name} vuelve`; room.setConnected(q, true); } }
      else if (on(0.08, flee)) { last = `${p.name} se va`; room.quit(p.id); }
      else if (on(0.09, flee / 3)) { last = `sacan a ${p.name}`; room.act(host(), { type: 'kick', id: p.id }); }
      else if (on(0.093, 0.006)) { if (room.players.length < 12) { last = 'llega alguien'; enter(); } }
      else if (on(0.1, 0.006)) { last = 'pausa'; room.act(host(), { type: 'pause' }); }
      else if (on(0.106, 0.003)) { last = 'anular'; room.act(host(), { type: 'annul' }); }
      else if (on(0.109, 0.003)) {
        last = 'cae el servidor'; seen.restored++;
        const back: R = Room.restore(JSON.parse(JSON.stringify(room.saved)), () => {}, whisper);
        room.destroy(); room = back;
        for (const q of room.players) if (rnd() < 0.8) room.setConnected(q, true);
      } else if (r < 0.62) { const ms = Math.floor(rnd() * 5000); last = `pasan ${ms}`; pass(ms); if (rnd() < 0.05) room.watchdog(); }
      else for (const a of moves(room, p.id, rnd)) { last = `${p.name}: ${JSON.stringify(a)}`; room.act(p, a); }
      check();
      // Se quedó en pausa por quien manda y ya nadie la quita: en la vida real alguien toca «Seguir».
      if ((room as any).halt === 'mano' && rnd() < 0.1) room.act(room.get(room.hostId)!, { type: 'pause' });
    }
    assert.ok(!room.playing, `${where()}: no se acaba nunca`);
    const v = check();
    seen[v.phase as 'podium' | 'lobby']++;
    if (v.phase === 'podium') {
      const played = room.players.filter((p) => p.in), place = (p: { id: string }) => v.players.find((x) => x.id === p.id)!.place;
      assert.ok(played.length && played.some((p) => place(p) === 1), `${where()}: nadie gana ${JSON.stringify(v.players.map((p) => [p.name, p.place]))}`);
      if (v.forfeit) { seen.forfeit++; assert.ok(played.every((p) => place(p) === 1), `${where()}: a solas y no gana`); }
      else if (!v.gone.length) seen.whole++;
      for (const g of v.gone) seen[g.why]++;
      pass(5 * MIN); check(); assert.equal(room.phase, 'podium');
    }
    room.destroy();
    pass(10 * MIN);
    assert.deepEqual(wrong, [], where());
  }
  assert.ok(Object.values(seen).every((n) => n > 5), JSON.stringify(seen));
});

/** Algo que esa persona podría tocar ahora mismo, bien o mal. */
function moves(room: R, me: string, rnd: () => number): Action[] {
  const n = Math.floor(rnd() * 4), v = room.view(me), some = v.players[Math.floor(rnd() * v.players.length)].id, yes = rnd() < 0.7;
  if (room.game === 'preguntas') return [
    { type: 'difficulty', value: ((n % 3) + 1) as 1 }, { type: 'bet', value: yes }, { type: 'answer', value: n }, ...(n ? [] : [{ type: 'buzz' } as Action]), { type: 'roll' }, { type: 'pick', id: some },
    { type: 'mini', value: n }, { type: 'mini', value: some }, { type: 'mini', value: v.mini?.range ? v.mini.range.min + n : 300 }, { type: 'finalBet', value: n * 50 }, { type: 'finalAnswer', value: n }, { type: 'tieAnswer', value: n },
  ];
  if (room.game === 'basta') {
    const letter = v.basta?.letter ?? 'A', words = Array.from({ length: 6 }, (_, i) => (rnd() < 0.7 ? `${letter}${'aeiou'[i % 5]}xyz${n}` : ''));
    room.draft(room.get(me)!, { key: (room.basta as any).r?.key, words });
    return [{ type: 'toss' }, { type: 'object', value: n, on: yes }, { type: 'agree' }, { type: 'word', value: 'Alaska' }, ...(rnd() < 0.1 ? [{ type: 'basta', words } as Action] : [])];
  }
  if (room.game === 'impostor') {
    const i = v.impostor!, ids = i.order.filter((x) => x !== me).slice(n).slice(0, i.count);
    return [{ type: 'seen' }, { type: 'clue' }, ...(rnd() < 0.5 ? [{ type: 'accuse', ids } as Action] : []), { type: 'guess' }, { type: 'judge', value: yes }];
  }
  if (room.game === 'domino') {
    const d = v.domino!, tile = d.must ?? d.mine?.[n % (d.mine.length || 1)] ?? 0;
    return [{ type: 'tile', tile, side: (n % 2) as 0 | 1, n: d.n }, { type: 'seen' }];
  }
  if (room.game === 'parchis') {
    const { turn, at, left, bonus, n: now } = v.parchis!;
    return [{ type: 'roll' }, ...(turn === null ? [] : [{ type: 'hop', i: n % (at[turn].length || 1), count: bonus ?? left[n % (left.length || 1)] ?? 0, n: yes ? now : n, both: yes } as Action])];
  }
  if (v.duelo) {
    const { pos, n: now, blow } = v.duelo, all = !pos ? [] : room.game === 'ajedrez' ? chess(pos as Chess).map((m) => ({ path: [m.from, m.to], promo: m.promo })) : draughts(pos as Draughts, blow).map((m) => ({ path: m.path }));
    return [
      { type: 'hand', value: n % 2 }, ...(rnd() < 0.03 ? [{ type: 'draws', no: yes } as Action] : []), ...(rnd() < 0.002 ? [{ type: 'resign' } as Action] : []), ...(rnd() < 0.3 ? [{ type: 'blow', at: Math.floor(rnd() * 64), n: now } as Action] : []),
      ...(all.length ? [{ type: 'piece', ...all[Math.floor(rnd() * all.length)], n: yes ? now : n } as Action] : []),
    ];
  }
  const c = v.cuadrado!, x = c.mine && c.table && trade(c.mine, c.table, rnd);
  return [
    { type: 'sign', value: n }, { type: 'seen' }, ...(x ? [{ type: 'swap', ...x } as Action] : []), { type: 'gesture', value: yes ? c.sign ?? 0 : n },
    ...(rnd() < 0.15 ? [{ type: 'square', key: c.key } as Action] : []), ...(rnd() < 0.1 ? [{ type: 'cut', side: n, key: c.key } as Action] : []),
  ];
}
