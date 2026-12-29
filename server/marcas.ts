/** Las cuentas de cada persona: lo que se guarda de cada partida, y los números, las marcas y los trofeos que salen de ahí. */
import { gameOf, gather, marksOf, type Mark, type Marks } from '../shared/marcas.ts';
import { GAMES, LEFT, type DueloEnd, type Game, type GameStats, type Stats, type Trophy } from '../shared/types.ts';
import type { Db } from './db.ts';
import type { Player, Room, Stats as Tally } from './game.ts';

/** De dónde sale cada marca. Los puntos y todo lo de preguntas tienen sus propias columnas; en las damas y el ajedrez las lleva el tablero. */
const FROM: Partial<Record<Game, (s: Tally) => Marks>> = {
  basta: (s) => ({ letra: s.peak, unicas: s.unique, gritos: s.calls }),
  impostor: (s) => ({ descubiertos: s.found, libre: s.hidden, adivinadas: s.stolen }),
  domino: (s) => ({ manos: s.outs, capicuas: s.caps, pasar: s.forced }),
  cuadrado: (s) => ({ cuadrados: s.squares, gritos: s.yells, cortes: s.cuts }),
  parchis: (s) => ({ comidas: s.bites, perdidas: s.bitten, barreras: s.walls, dobles: s.doubles }),
};
/** Los finales en que alguien ganó jugando, y no porque la otra persona lo dejara o se quedara sin tiempo. */
const OUTRIGHT: DueloEnd[] = ['mate', 'vacio', 'bloqueo'];
function fromBoard(room: Room, id: string): Marks {
  const x = room.duelo?.outcome, side = x ? x.seats.indexOf(id) : -1;
  if (!x || side < 0) return {};
  const { eaten, chain, crowned, checks } = x.deeds[side], won = x.won === side;
  return {
    comidas: eaten, ...(room.game === 'damas' ? { cadena: chain > 1 ? chain : 0, coronadas: crowned } : { jaques: checks, mates: +(won && x.end === 'mate') }),
    tablas: +(!!x.end && x.won === null), corta: won && OUTRIGHT.includes(x.end!) ? x.moves : 0,
  };
}

/** Además de las marcas: `con`, la letra de la mejor de ¡Basta!; `lado`, el mismo número para quienes juegan juntos; `meta`, las fichas que llegaron en el parchís; `fin`, cómo acabó un tablero. */
export type Detail = Marks & { con?: string; lado?: number; meta?: number; fin?: DueloEnd };
/** El número de su lado, si juega en pareja o en trío. Quien va por su cuenta no tiene, y quien no está en ningún puesto tampoco. */
export function sideIn(room: Room, p: Player): number | null {
  const camps = (...who: Player[]) => room.engine?.camps?.(who) ?? who.length;
  const us = camps(p) === 1 ? room.cast.filter((q) => q === p || (camps(q) === 1 && camps(p, q) === 1)) : [];
  return us.length > 1 ? room.cast.indexOf(us[0]) : null;
}
/** Lo que se guarda de una persona en una partida, aparte de sus puntos y de lo de preguntas. */
export function detail(room: Room, p: Player): Detail | null {
  if (!room.engine) return null;
  const marks = Object.fromEntries(Object.entries(room.duelo ? fromBoard(room, p.id) : FROM[room.game]!(p.stats)).filter(([, n]) => n)) as Marks, side = sideIn(room, p), end = room.duelo?.outcome?.end;
  return { ...marks, ...(marks.letra ? { con: p.stats.peakAt } : {}), ...(side !== null ? { lado: side } : {}), ...(room.parchis ? { meta: room.parchis.arrived(p.id) } : {}), ...(end ? { fin: end } : {}) };
}

/** Una partida de alguien, como está en la base. */
export interface PlayedRow {
  game_id: string; user_id: string; place: number; score: number; asked: number; right_: number; steals: number; bets_won: number;
  fast: number | null; reflex: number | null; victims: Record<string, number>; ended_at: Date | string; pack: string; data?: Detail | null;
}
/** Las marcas de una sola partida. Quien la abandona no hace récord de puntos. */
export const marksIn = (r: PlayedRow): Marks => ({
  ...r.data, ...(r.place < LEFT ? { puntos: r.score } : {}),
  ...(gameOf(r.pack) === 'preguntas' ? { robos: r.steals, apuestas: r.bets_won, ...(r.fast !== null ? { rapida: r.fast } : {}), ...(r.reflex !== null ? { reflejos: r.reflex } : {}) } : {}),
});
export const percent = (right: number, asked: number) => Math.round((right / asked) * 100);
/** Los juegos de alguien, del que más ha jugado al que menos. */
export const inOrder = (all: Iterable<GameStats>) => { const order = Object.keys(GAMES); return [...all].sort((a, b) => b.games - a.games || b.wins - a.wins || order.indexOf(a.game) - order.indexOf(b.game)); };

/** Lo que hace falta para saber qué trofeos tiene. */
async function numbers(db: Db, id: string) {
  const [packs, deeds, [social]] = await Promise.all([
    db.query(`select g.pack, count(*)::int games, count(*) filter (where place < ${LEFT})::int finished, count(*) filter (where place = 1)::int wins, count(*) filter (where place <= 3)::int podiums,
        sum(asked)::int asked, sum(right_)::int "right", sum(steals)::int steals, sum(bets_won)::int "betsWon", min(fast) fast, min(reflex) reflex, max(score) filter (where place < ${LEFT}) best,
        bool_or(asked >= 4 and right_ = asked and place < ${LEFT}) perfect, (array_agg(r.data->>'con' order by (r.data->>'letra')::int desc) filter (where r.data ? 'con'))[1] letter
      from results r join games g on g.id = r.game_id where user_id = $1 group by g.pack`, [id]),
    db.query(`select g.pack, d.key, sum(d.value::int)::int suma, max(d.value::int) mayor, min(d.value::int) menor
      from results r join games g on g.id = r.game_id, jsonb_each(r.data) d where user_id = $1 and jsonb_typeof(d.value) = 'number' group by g.pack, d.key`, [id]),
    db.query(`select count(*)::int n from friends where (a = $1 or b = $1) and state = 'amigos'`, [id]),
  ]);
  const by = new Map<Game, GameStats>();
  const sum = (k: string) => packs.reduce((n, r) => n + r[k], 0) as number, least = (k: string) => packs.reduce((n, r) => (r[k] === null || (n !== null && n < r[k]) ? n : r[k]), null) as number | null;
  for (const r of packs) {
    const game = gameOf(r.pack), x = by.get(game) ?? { game, games: 0, wins: 0, marks: {} };
    x.games += r.games; x.wins += r.wins;
    if (r.letter) x.letter = r.letter;
    gather(game, x.marks, { puntos: r.best, rapida: r.fast, reflejos: r.reflex, robos: r.steals, apuestas: r.betsWon });
    by.set(game, x);
  }
  for (const r of deeds) { const game = gameOf(r.pack), how = marksOf(game).find(([k]) => k === r.key)?.[1]; if (how) gather(game, by.get(game)!.marks, { [r.key]: r[how] }); }
  const [asked, right] = [sum('asked'), sum('right')], trivia = by.get('preguntas');
  if (trivia && asked) trivia.marks.aciertos = percent(right, asked);
  return {
    by, games: sum('games'), wins: sum('wins'), podiums: sum('podiums'), asked, right, steals: sum('steals'), betsWon: sum('betsWon'), fast: least('fast'), reflex: least('reflex'),
    // Una partida abandonada cuenta como jugada y perdida, pero no como terminada.
    finished: sum('finished'), perfect: packs.some((r) => r.perfect), friends: social.n as number,
  };
}
type Numbers = Awaited<ReturnType<typeof numbers>>;

function trophies(t: Numbers): Trophy[] {
  const trophy = (id: string, name: string, how: string, won: boolean): Trophy => ({ id, name, how, won });
  const reach = (id: string, name: string, how: string, have: number, need: number): Trophy => ({ ...trophy(id, name, how, have >= need), count: [Math.min(have, need), need] });
  const did = (game: Game, k: Mark) => t.by.get(game)?.marks[k] ?? 0;
  return [
    trophy('estreno', 'Estreno', 'Termina tu primera partida', t.finished >= 1),
    trophy('corona', 'Corona', 'Gana una partida', t.wins >= 1),
    reach('fijo', 'De la casa', 'Termina 10 partidas', t.finished, 10),
    reach('leyenda', 'Leyenda', 'Gana 10 partidas', t.wins, 10),
    trophy('perfecto', 'Sin fallar', 'Acierta todas tus preguntas en una partida, con 4 o más', t.perfect),
    reach('sabio', 'Sabichoso', 'Acierta 100 preguntas', t.right, 100),
    reach('mano', 'Mano ligera', 'Roba 10 preguntas', t.steals, 10),
    reach('adivino', 'Adivino', 'Gana 50 apuestas', t.betsWon, 50),
    trophy('rayo', 'Rayo', 'Acierta en menos de 2 segundos', t.fast !== null && t.fast < 2000),
    trophy('gato', 'Gato', 'Reacciona en menos de 0,30 s en Reflejos', t.reflex !== null && t.reflex < 300),
    reach('diccionario', 'Diccionario', 'Escribe 200 palabras únicas en ¡Basta!', did('basta', 'unicas'), 200),
    reach('angel', 'Cara de ángel', 'Engaña a la mesa 5 veces en El impostor', did('impostor', 'libre'), 5),
    reach('capicua', 'Capicúa', 'Haz 5 capicúas en el dominó', did('domino', 'capicuas'), 5),
    reach('cuarteto', 'Cuatro iguales', 'Junta cuatro cartas iguales 25 veces en el cuadrado', did('cuadrado', 'cuadrados'), 25),
    reach('diente', 'Buen diente', 'Come 30 fichas en el parchís', did('parchis', 'comidas'), 30),
    trophy('cadena', 'De una sola vez', 'Come 3 fichas en una jugada de las damas', did('damas', 'cadena') >= 3),
    reach('mate', 'Jaque mate', 'Gana 5 partidas de ajedrez con jaque mate', did('ajedrez', 'mates'), 5),
    reach('pandilla', 'Pandilla', 'Ten 5 amistades', t.friends, 5),
  ];
}
/** Los trofeos que ya tiene. */
export const wonBy = async (db: Db, id: string) => trophies(await numbers(db, id)).filter((t) => t.won);

export async function statsOf(db: Db, id: string): Promise<Stats> {
  const [all, [topic], [victim], [run], pairs] = await Promise.all([
    numbers(db, id),
    db.query(`select key as name, sum((value->>0)::int)::int "right", sum((value->>1)::int)::int asked from results, jsonb_each(topics)
      where user_id = $1 group by key having sum((value->>1)::int) >= 3 order by sum((value->>0)::int)::float / sum((value->>1)::int) desc, asked desc, key limit 1`, [id]),
    db.query(`select key as name, sum(value::int)::int times from results, jsonb_each_text(victims) where user_id = $1 group by key order by times desc, key limit 1`, [id]),
    // Las que ganó seguidas: entre dos victorias sin nada en medio, el puesto en la lista de todas y en la de ganadas crece igual.
    db.query(`select coalesce(max(n), 0)::int best from (select count(*) n from (
        select place = 1 won, row_number() over w - row_number() over (partition by place = 1 order by g.ended_at, g.id) spot from results r join games g on g.id = r.game_id where user_id = $1 window w as (order by g.ended_at, g.id)
      ) x where won group by spot) y`, [id]),
    db.query(`select g.pack, u.name, count(*)::int times from results a join results b on b.game_id = a.game_id and b.user_id <> a.user_id and b.data->'lado' = a.data->'lado'
      join games g on g.id = a.game_id join users u on u.id = b.user_id where a.user_id = $1 and a.place = 1 and b.place = 1 group by g.pack, u.id, u.name order by times desc, u.name`, [id]),
  ]);
  for (const { pack, name, times } of pairs) { const x = all.by.get(gameOf(pack)); if (x && !x.pair) x.pair = { name, times }; }
  const { by, finished, perfect, friends, ...rest } = all;
  return { ...rest, streak: run.best, by: inOrder(by.values()), topic: topic ?? null, victim: victim ?? null, trophies: trophies(all) };
}
