process.env.TIME_SCALE = '0.02';
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { gameOf, gather, MARKS, marksOf } from '../shared/marcas.ts';
import { FRAME_RANK, GAMES, LEFT, type Game, type GameStats, type GroupTable, type Rivalry, type Stats, type Story } from '../shared/types.ts';
import { groupTable, headline, tell } from '../server/tabla.ts';
import { soon, world, type User } from './ayuda.ts';

const w = await world();
const { Room } = await import('../server/game.ts');

/** Una partida de verdad ya acabada: `set` pone cómo quedó cada quien. */
async function play(code: string, game: Game, who: User[], set: (room: any, seats: any[]) => void, extra: object = {}) {
  const room = new Room(code, (r) => w.accounts.record(r)) as any;
  room.arm = function (ms: number) { this.stop(); this.endsAt = Date.now() + ms; this.timer = setTimeout(() => {}, 1e8); this.timer.unref(); };
  w.rooms.set(code, room);
  const seats = who.map((u) => { const p = room.join(u.me.name, null); room.link(p, u.me); return p; });
  room.act(seats[0], { type: 'start', game, ...extra });
  assert.notEqual(room.phase, 'lobby', `${game} empieza`);
  set(room, seats);
  if (room.phase !== 'podium') room.toPodium();
  await soon(120);
  return { room, seats };
}
/** Quién juega con quién, y sus puntos: los de la primera persona y los de los demás lados. */
const marks = (engine: any, first: any, mine: number, theirs: number) => { const side = engine.side(engine.seatOf(first.id)); engine.marks = engine.marks.map((_: number, i: number) => (i === side ? mine : theirs)); engine.tally(); };
const mate = (engine: any, seats: any[], p: any) => seats.find((q) => q !== p && engine.camps([p, q]) === 1);
const stats = async (u: User, of = u) => (await u.ask('cuenta:datos', { id: of.me.id })).stats as Stats;
const one = (st: Stats, game: Game) => st.by.find((x) => x.game === game)!;

test('las marcas se juntan como dice cada una, y cada juego tiene las suyas', () => {
  assert.deepEqual(Object.keys(MARKS), Object.keys(GAMES));
  assert.deepEqual([gameOf('mundo'), gameOf('mezcla'), gameOf('damas')], ['preguntas', 'preguntas', 'damas']);
  const all = {};
  gather('damas', all, { comidas: 4, cadena: 2, corta: 30 });
  gather('damas', all, { comidas: 3, cadena: 5, corta: 41, robos: 9 });
  gather('damas', all, {});
  assert.deepEqual(all, { comidas: 7, cadena: 5, corta: 30 }, 'suma, se queda la mayor o la menor, y no coge lo de otro juego');
});

let [ana, beto, caro, dani]: User[] = [];
test('el perfil cuenta los ocho juegos, cada uno con lo suyo', async () => {
  [ana, beto, caro, dani] = [await w.login('Ana'), await w.login('Beto'), await w.login('Caro'), await w.login('Dani')];
  for (const u of [beto, caro, dani]) await w.befriend(ana, u);
  const four = [ana, beto, caro, dani];
  assert.deepEqual((await stats(ana)).by, [], 'sin partidas no hay nada que enseñar');

  await play('PREG', 'preguntas', [ana, beto], (_r, [a, b]) => { Object.assign(a, { score: 900 }); Object.assign(b, { score: 400 }); Object.assign(a.stats, { asked: 4, right: 3, steals: 2, betsWon: 5 }); Object.assign(a.log, { fast: 1500, reflex: 310, topics: { Historia: [3, 4] }, victims: { Beto: 2 } }); });
  await play('PREH', 'preguntas', [ana, beto], (_r, [a, b]) => { Object.assign(a, { score: 100 }); Object.assign(b, { score: 700 }); Object.assign(a.stats, { asked: 4, right: 2 }); a.log.fast = 2100; }, { pack: 'cine' });
  await play('BAST', 'basta', [ana, beto], (_r, [a, b]) => { Object.assign(a, { score: 1200 }); Object.assign(b, { score: 800 }); Object.assign(a.stats, { unique: 21, calls: 3, peak: 700, peakAt: 'M', valid: 25 }); });
  await play('BASU', 'basta', [ana, beto], (_r, [a, b]) => { Object.assign(a, { score: 900 }); Object.assign(b, { score: 100 }); Object.assign(a.stats, { unique: 10, peak: 450, peakAt: 'P' }); });
  await play('IMPO', 'impostor', four, (_r, [a, b]) => { Object.assign(a, { score: 300 }); Object.assign(b, { score: 100 }); Object.assign(a.stats, { found: 2, hidden: 1 }); Object.assign(b.stats, { stolen: 1 }); });
  await play('PARC', 'parchis', [ana, beto], (r, [a, b]) => {
    const c = r.parchis, [x, y] = [c.seatOf(a.id), c.seatOf(b.id)];
    c.m.board.at[x] = c.m.board.at[x].map(() => 71); c.m.board.at[y] = [71, 40, 3, 0];
    while (c.arrived(a.id) < 4) { const [goal] = [Math.max(...c.m.board.at[x]) + 1]; c.m.board.at[x] = c.m.board.at[x].map(() => goal); c.m.board.at[y][0] = goal; }
    c.tally(); Object.assign(a.stats, { bites: 4, bitten: 1, doubles: 6 });
  });
  const st = await stats(beto, ana);
  assert.deepEqual(st.by.map((x) => [x.game, x.games, x.wins]), [['basta', 2, 2], ['preguntas', 2, 1], ['impostor', 1, 1], ['parchis', 1, 1]], 'del que más juega al que menos');
  assert.deepEqual([st.games, st.wins, st.streak], [6, 5, 4], 'la mejor racha');
  assert.deepEqual(one(st, 'preguntas').marks, { aciertos: 63, puntos: 900, rapida: 1500, reflejos: 310, robos: 2, apuestas: 5 });
  assert.deepEqual([one(st, 'basta').marks, one(st, 'basta').letter], [{ puntos: 1200, letra: 700, unicas: 31, gritos: 3 }, 'M']);
  assert.deepEqual(one(st, 'impostor').marks, { puntos: 300, descubiertos: 2, libre: 1 });
  assert.deepEqual(one(st, 'parchis').marks, { comidas: 4, perdidas: 1, dobles: 6 }, 'los pasos andados no son puntos');
  assert.deepEqual([st.asked, st.right, st.steals, st.fast, st.topic?.name, st.victim?.name], [8, 5, 2, 1500, 'Historia', 'Beto'], 'lo de antes sigue igual');
  assert.deepEqual(await stats(caro).then((x) => x.by.map((y) => y.game)), ['impostor']);
});

test('en pareja se gana y se pierde con alguien: no es un empate, y no toca la rivalidad', async () => {
  const four = [ana, beto, caro, dani];
  let pal!: User, foe!: User;
  await play('DOM1', 'domino', four, (r, seats) => { marks(r.domino, seats[0], 100, 45); const q = mate(r.domino, seats, seats[0]); pal = four[seats.indexOf(q)]; foe = four[seats.findIndex((p) => p !== seats[0] && p !== q)]; Object.assign(seats[0].stats, { outs: 3, caps: 1, forced: 7 }); });
  const [duel] = (await ana.ask('amigos')).friends.filter((c: any) => c.id === pal.me.id).map((c: any) => c.duel) as [number, number][];
  await play('CUA1', 'cuadrado', four, (r, seats) => { marks(r.cuadrado, seats[0], 8, 5); Object.assign(seats[0].stats, { squares: 2, cuts: 1 }); });
  const st = await stats(ana);
  assert.deepEqual([one(st, 'domino').marks, one(st, 'domino').pair], [{ manos: 3, capicuas: 1, pasar: 7 }, { name: pal.me.name, times: 1 }]);
  assert.equal(one(st, 'cuadrado').wins, 1);
  const h = (await ana.ask('amigos:historia', { id: pal.me.id })).rivalry as Rivalry, dom = h.last.find((x) => x.game === 'domino')!;
  assert.deepEqual([dom.together, dom.place, dom.theirPlace, dom.count, dom.theirCount], [true, 1, 1, 100, 100]);
  const v = ((await ana.ask('amigos:historia', { id: foe.me.id })).rivalry as Rivalry).last.find((x) => x.game === 'domino')!;
  assert.deepEqual([v.together, v.place, v.theirPlace, v.count, v.theirCount], [false, 1, 2, 100, 45]);
  // Ganarle, jugar en su lado y volver a ganarle son dos seguidas.
  await play('RAC1', 'preguntas', [ana, pal], (_r, [a, b]) => { a.score = 500; b.score = 100; });
  await play('DOM2', 'domino', four, (r, seats) => marks(r.domino, seats[0], 20, 100));
  const again = (await ana.ask('amigos:historia', { id: pal.me.id })).rivalry as Rivalry;
  assert.deepEqual([again.last[0].together, again.last[0].place], [true, 2], 'perdieron las dos personas');
  assert.ok(again.streak >= 1, 'lo que se juega en el mismo lado no corta la racha');
  const now = (await ana.ask('amigos')).friends.find((c: any) => c.id === pal.me.id).duel;
  assert.ok(now[0] + now[1] <= duel[0] + duel[1] + 2, 'ni se apunta como ganada o perdida');
});

test('un tablero acaba de una manera, no con puntos', async () => {
  const end = (won: number | null, how: string) => (r: any, seats: any[]) => {
    const d = r.duelo, side = won === null ? null : d.seats.indexOf(seats[won].id);
    Object.assign(d.m, { won: side, end: how, stage: 'acaba', moves: 47 });
    if (d.seats[0]) Object.assign(d.m.deeds[d.seats.indexOf(seats[0].id)], { eaten: 5, checks: 3, chain: 3, crowned: 1 });
    d.score();
  };
  await play('AJE1', 'ajedrez', [ana, beto], end(0, 'mate'), { clock: 0 });
  const tie = await play('AJE2', 'ajedrez', [ana, beto], end(null, 'ahogado'), { clock: 0 });
  await play('AJE3', 'ajedrez', [ana, beto], end(0, 'rendido'), { clock: 0 });
  await play('DAM1', 'damas', [ana, beto], end(1, 'vacio'), { clock: 0 });
  const st = await stats(ana);
  assert.deepEqual([one(st, 'ajedrez').games, one(st, 'ajedrez').wins], [3, 2]);
  assert.deepEqual(one(st, 'ajedrez').marks, { mates: 1, jaques: 9, comidas: 15, corta: 24, tablas: 1 }, 'que se rinda no es la victoria más corta');
  assert.deepEqual([one(st, 'damas').marks, one(st, 'damas').wins], [{ comidas: 5, cadena: 3, coronadas: 1 }, 0]);
  assert.ok(st.trophies.find((t) => t.id === 'cadena')!.won);
  assert.deepEqual(st.trophies.find((t) => t.id === 'mate')!.count, [1, 5]);
  const last = ((await ana.ask('amigos:historia', { id: beto.me.id })).rivalry as Rivalry).last.slice(0, 4);
  assert.deepEqual(last.map((x) => [x.game, x.end, x.count, x.place, x.theirPlace]), [['damas', 'vacio', null, 2, 1], ['ajedrez', 'rendido', null, 1, 2], ['ajedrez', 'ahogado', null, 2, 2], ['ajedrez', 'mate', null, 1, 2]]);
  // La crónica: ni «con 1 puntos», ni dos coronas por unas tablas.
  const story = tell(tie.room)!;
  assert.deepEqual([story.top.map((x) => [x.place, x.n]), headline(story)], [[[2, '½'], [2, '½']], `${story.top[0].name} y ${story.top[1].name} hicieron tablas`]);
});

test('la tabla del grupo habla de todos los juegos', async () => {
  const chat = (await ana.ask('chat:grupo', { name: 'La casa', people: [beto, caro, dani].map((u) => u.me.id) })).chat as string;
  const t = (await ana.ask('chat:tabla', { chat })).table as GroupTable;
  const row = t.rows.find((r) => r.id === ana.me.id)!;
  assert.deepEqual(new Set(row.by.map((x) => x.game)), new Set(Object.keys(GAMES)));
  assert.equal(row.by.reduce((n, x) => n + x.games, 0), row.games);
  assert.equal(row.by.find((x) => x.game === 'preguntas')!.marks.aciertos, Math.round((row.right / row.asked) * 100));
  const best = (game: Game, kind: string) => { const r = t.records.find((x) => x.game === game && x.kind === kind); return r && [r.id, r.value]; };
  assert.deepEqual(best('preguntas', 'puntos'), [ana.me.id, 900]);
  assert.deepEqual([best('basta', 'letra'), t.records.find((r) => r.kind === 'letra')!.letter], [[ana.me.id, 700], 'M']);
  assert.deepEqual([best('domino', 'pasar'), best('ajedrez', 'corta'), best('ajedrez', 'tablas'), best('parchis', 'puntos')], [[ana.me.id, 7], [ana.me.id, 24], undefined, undefined]);
  assert.equal(t.records[0].game, 'preguntas');
  assert.deepEqual([t.last[0].game, t.last[0].end, t.last[0].count, t.last[0].even], ['damas', 'vacio', null, false]);
  const tie = t.last.find((x) => x.end === 'ahogado')!;
  assert.deepEqual([tie.even, tie.with.length], [true, 1], 'unas tablas son de las dos');
  // Con las mismas victorias va delante quien dejó a más gente detrás, sin mirar los puntos: cada juego lleva los suyos.
  const line = (g: number, u: string, place: number, score: number, pack = 'mundo') => ({ game_id: `g${g}`, user_id: u, place, score, asked: 0, right_: 0, steals: 0, bets_won: 0, fast: null, reflex: null, victims: {}, ended_at: new Date(g * 1000), pack, data: null });
  const people = ['a', 'b', 'c'].map((id) => ({ id, name: id.toUpperCase() }));
  assert.deepEqual(groupTable(people, [line(2, 'a', 1, 9000), line(2, 'b', 2, 10), line(2, 'c', 3, 5), line(1, 'c', 1, 1, 'ajedrez'), line(1, 'b', 2, 0, 'ajedrez')]).rows.map((r) => r.id), ['a', 'c', 'b']);
});

test('las partidas de antes de esto siguen contando, y quien abandona pierde también en su juego', async () => {
  const u = await w.login('Vieja');
  await w.db.query(`insert into games (id, pack, minutes, players) values ('v1', 'domino', 100, 2), ('v2', 'mundo', 15, 2)`);
  await w.db.query(`insert into results (game_id, user_id, place, score, asked, right_, steals, bets_won, fast, reflex, topics, victims) values ('v1', $1, 1, 100, 0, 0, 0, 0, null, null, '{}', '{}'), ('v2', $1, ${LEFT}, 800, 3, 3, 1, 0, 1700, null, '{}', '{}')`, [u.me.id]);
  const st = await stats(u);
  assert.deepEqual(st.by, [{ game: 'domino', games: 1, wins: 1, marks: {} }, { game: 'preguntas', games: 1, wins: 0, marks: { rapida: 1700, robos: 1, apuestas: 0, aciertos: 100 } }] satisfies GameStats[]);
});

test('la crónica dice cómo quedó, con lo que se cuenta en cada juego', async () => {
  const say = (game: Game, top: [string, number, number, number?][], more: Partial<Story> = {}) => headline({ title: '', lines: [], people: top.length, game, top: top.map(([name, place, score, side]) => ({ id: null, name, place, score, side })), ...more });
  assert.equal(say('preguntas', [['Ana', 1, 900], ['Beto', 2, 100]]), 'Ganó Ana con 900 puntos');
  assert.equal(say('impostor', [['Ana', 1, 1], ['Beto', 2, 0]]), 'Ganó Ana con 1 punto');
  assert.equal(say('cuadrado', [['Ana', 1, 8, 0], ['Beto', 1, 8, 0], ['Caro', 2, 5, 1], ['Dani', 2, 5, 1]]), 'Ganaron Ana y Beto con 8 lados');
  assert.equal(say('parchis', [['Ana', 1, 285], ['Beto', 2, 170]]), 'Ganó Ana al parchís');
  assert.equal(say('ajedrez', [['Ana', 1, 1], ['Beto', 2, 0]]), 'Ganó Ana al ajedrez');
  assert.equal(say('damas', [['Ana', 2, 0], ['Beto', 2, 0]]), 'Ana y Beto hicieron tablas');
  assert.equal(say('domino', [['Ana', 1, 50, 0], ['Beto', 1, 50, 0], ['Caro', 1, 50, 1], ['Dani', 1, 50, 1]]), 'Empate entre Ana, Beto, Caro y Dani');
  assert.equal(say('domino', [['Ana', 1, 50]], { forfeit: true, people: 2 }), 'Ganó Ana: su rival se fue');
  // Por parejas, en los escalones sale todo el mundo.
  const { room } = await play('DOM3', 'domino', [ana, beto, caro, dani], (r, seats) => { marks(r.domino, seats[0], 100, 60); r.domino.sheet = [[100, 60]]; });
  const top = tell(room)!.top;
  assert.deepEqual([top.length, new Set(top.map((x) => x.side)).size, top.map((x) => x.place)], [4, 2, [1, 1, 2, 2]]);
});

test('cada trofeo tiene su marco, y el orden para escoger el mejor los nombra a todos', async () => {
  const st = await stats(ana);
  assert.deepEqual(new Set(st.trophies.map((t) => t.id)), new Set(FRAME_RANK));
  const { FRAMES } = await import('../client/src/marcos.ts');
  assert.deepEqual(new Set(Object.keys(FRAMES)), new Set(FRAME_RANK));
  for (const g of Object.keys(GAMES) as Game[]) assert.ok(marksOf(g).length >= 3, g);
});
