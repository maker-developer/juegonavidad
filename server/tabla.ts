import { countOf, gameOf, gather, isBoard, marksOf } from '../shared/marcas.ts';
import { listed } from '../shared/texto.ts';
import { LEFT, type DueloEnd, type Game, type GameStats, type GroupTable, type Story, type StoryLine, type TableRow } from '../shared/types.ts';
import type { Basta } from './basta/index.ts';
import type { Cuadrado } from './cuadrado/index.ts';
import type { Domino } from './domino/index.ts';
import type { Duelo } from './duelo/index.ts';
import type { Parchis } from './parchis/index.ts';
import type { Impostor } from './impostor/index.ts';
import type { Player, Room } from './game.ts';
import { inOrder, marksIn, percent, sideIn, type PlayedRow } from './marcas.ts';

interface Person { id: string; name: string }

/**
 * La tabla de un grupo, con las partidas en que coincidieron al menos dos de sus personas.
 * `rows` viene de la más nueva a la más vieja.
 */
export function groupTable(people: Person[], rows: PlayedRow[]): GroupTable {
  const name = new Map(people.map((p) => [p.id, p.name]));
  const games = new Map<string, PlayedRow[]>();
  for (const r of rows) if (name.has(r.user_id)) games.set(r.game_id, [...(games.get(r.game_id) ?? []), r]);
  for (const [id, list] of games) if (list.length < 2) games.delete(id);

  const table = new Map<string, TableRow>();
  const duels = new Map<string, { a: string; b: string; won: number; lost: number }>();
  const victims = new Map<string, Record<string, number>>();
  /** Quién ha ganado las últimas partidas seguidas; se cierra con la primera que no ganó. */
  const open = new Set<string>();
  const each = new Map<string, Map<Game, GameStats>>();
  /** A cuántas personas del grupo dejó detrás en total, menos las que quedaron por delante. */
  const net = new Map<string, number>();
  const records: GroupTable['records'] = [];
  for (const list of games.values()) {
    for (const r of list) {
      let t = table.get(r.user_id);
      if (!t) {
        table.set(r.user_id, (t = { id: r.user_id, games: 0, wins: 0, podiums: 0, asked: 0, right: 0, steals: 0, bets: 0, best: 0, streak: 0, victim: null, by: [] }));
        each.set(r.user_id, new Map());
        open.add(r.user_id);
      }
      const game = gameOf(r.pack), own = each.get(r.user_id)!, one = marksIn(r), was = own.get(game) ?? { game, games: 0, wins: 0, marks: {} };
      was.games++;
      if (r.place === 1) was.wins++;
      if (one.letra && one.letra > (was.marks.letra ?? 0)) was.letter = r.data!.con;
      gather(game, was.marks, one);
      own.set(game, was);
      for (const [kind, how] of marksOf(game)) {
        // Unas tablas no son un récord de nadie, no haber hecho algo tampoco, y mate no se da más que uno.
        const value = one[kind], old = records.find((x) => x.game === game && x.kind === kind);
        if (!value || kind === 'tablas' || kind === 'mates' || kind === 'apuestas' || (old && (how === 'menor' ? value >= old.value : value <= old.value))) continue;
        if (old) records.splice(records.indexOf(old), 1);
        records.push({ game, kind, id: r.user_id, value, ...(kind === 'letra' ? { letter: r.data!.con } : {}) });
      }
      t.games++;
      if (r.place === 1) t.wins++;
      if (r.place <= 3) t.podiums++;
      if (r.place === 1 && open.has(r.user_id)) t.streak++; else open.delete(r.user_id);
      t.asked += r.asked; t.right += r.right_; t.steals += r.steals; t.bets += r.bets_won;
      if (r.place < LEFT && game === 'preguntas') t.best = Math.max(t.best, r.score);
      const v = victims.get(r.user_id) ?? {};
      for (const [who, n] of Object.entries(r.victims ?? {})) v[who] = (v[who] ?? 0) + Number(n);
      victims.set(r.user_id, v);
    }
    for (const x of list) for (const y of list) {
      if (x.user_id >= y.user_id || x.place === y.place) continue;
      const [ahead, behind] = x.place < y.place ? [x, y] : [y, x];
      net.set(ahead.user_id, (net.get(ahead.user_id) ?? 0) + 1);
      net.set(behind.user_id, (net.get(behind.user_id) ?? 0) - 1);
      const key = `${x.user_id}|${y.user_id}`;
      const d = duels.get(key) ?? { a: x.user_id, b: y.user_id, won: 0, lost: 0 };
      if (x.place < y.place) d.won++; else d.lost++;
      duels.set(key, d);
    }
  }
  for (const [id, v] of victims) {
    const [top] = Object.entries(v).sort((x, y) => y[1] - x[1] || x[0].localeCompare(y[0], 'es'));
    if (top) table.get(id)!.victim = { name: top[0], times: top[1] };
  }
  for (const t of table.values()) {
    const own = each.get(t.id)!, trivia = own.get('preguntas');
    if (trivia && t.asked) trivia.marks.aciertos = percent(t.right, t.asked);
    t.by = inOrder(own.values());
  }
  // Los de preguntas van primero: es lo único que mira una página abierta desde antes de que hubiera otros juegos.
  const order = (x: { game: Game; kind: string }) => +(x.game !== 'preguntas') * 100 + marksOf(x.game).findIndex(([k]) => k === x.kind);
  return {
    games: games.size,
    // Con las mismas victorias va delante quien haya dejado a más gente detrás. Vale para todos los juegos: los puntos de uno no dicen nada en otro.
    rows: [...table.values()].sort((x, y) => y.wins - x.wins || (net.get(y.id) ?? 0) - (net.get(x.id) ?? 0) || name.get(x.id)!.localeCompare(name.get(y.id)!, 'es')),
    // Delante va siempre quien gana.
    duels: [...duels.values()].map((d) => (d.lost > d.won ? { a: d.b, b: d.a, won: d.lost, lost: d.won } : d)),
    records: records.sort((x, y) => order(x) - order(y)),
    // Una que dejaron todos los del grupo no tuvo quien la ganara aquí.
    last: [...games.values()].filter((list) => list.some((r) => r.place < LEFT)).slice(0, 5).map((list) => {
      const [top, ...rest] = [...list].sort((x, y) => x.place - y.place), game = gameOf(top.pack), level = rest.filter((r) => r.place === top.place).map((r) => r.user_id);
      return {
        at: +new Date(top.ended_at), id: top.user_id, place: top.place, score: top.score, people: list.length, game, with: level,
        count: countOf(game, top.score, top.data?.meta), end: top.data?.fin ?? null, even: isBoard(game) && top.place > 1 && level.length > 0,
      };
    }),
  };
}

/** Siempre la misma frase para la misma partida, aunque se escriba dos veces. */
const pick = <T>(list: T[], seed: string) => list[[...seed].reduce((n, c) => (n * 31 + c.charCodeAt(0)) >>> 0, 7) % list.length];
const times = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;
const secs = (ms: number) => `${(ms / 1000).toFixed(2).replace('.', ',')} s`;
const points = (n: number) => `${String(n).replace('-', '−')} ${Math.abs(n) === 1 ? 'punto' : 'puntos'}`;
const both = (list: { name: string }[]) => listed(list.map((p) => p.name));
/** Cómo acabó cada quien. Quien se fue va detrás. */
type Result = { p: Player; place: number };
const results = (room: Room): Result[] => [
  ...room.standings().filter((x) => x.place > 0),
  ...room.cast.filter((p) => !room.get(p.id)).map((p) => ({ p, place: LEFT })),
];

/** Quién ganó y por cuánto, si se juega por lados: lo del lado que se fue no cuenta. Sin perdedores, hubo empate. */
function sides(all: Result[]) {
  const up = all.filter((x) => x.place === 1).map((x) => x.p), down = all.filter((x) => x.place > 1 && x.place < LEFT).map((x) => x.p);
  const won = up[0]?.score ?? 0, lost = down.length ? Math.max(...down.map((p) => p.score)) : won;
  return { up, down, won, lost, tied: !down.length, plural: up.length > 1 };
}

/** Lo que la cotorra cuenta en el grupo al terminar una partida. */
export function tell(room: Room): Story | null {
  const all = results(room);
  const story = room.basta ? tellBasta(room, room.basta, all) : room.impostor ? tellImpostor(room, room.impostor, all)
    : room.domino ? tellDomino(room, room.domino, all) : room.cuadrado ? tellCuadrado(room, room.cuadrado, all) : room.parchis ? tellParchis(room, room.parchis, all)
    : room.duelo ? tellDuelo(room, room.duelo, all) : tellTrivia(room, all);
  if (!story) return null;
  // Quien se va hace el ridículo, sin discusión.
  const won = all.filter((x) => x.place === 1).map((x) => x.p), left = all.filter((x) => x.place === LEFT).map((x) => x.p), many = left.length > 1;
  const rest = story.lines.filter((x) => x.icon !== 'ridiculo');
  if (room.forfeit) {
    story.forfeit = true;
    story.title = won.length > 1 ? '¡Se quedaron sin rivales!' : '¡Se quedó sin rivales!';
    story.lines = [
      { icon: 'corona', text: `${both(won)} se ${won.length > 1 ? 'quedaron' : 'quedó'} hasta el final. Aguantar también es ganar.` },
      { icon: 'ridiculo', text: `${both(left)} se ${many ? 'fueron' : 'fue'} a media partida. Quien se va, pierde.` },
      ...rest.filter((x) => x.icon !== 'corona'),
    ];
  } else if (left.length) story.lines = [...rest, { icon: 'ridiculo', text: `${both(left)} se ${many ? 'fueron' : 'fue'} a media partida. Quien se va, pierde.` }];
  story.top = podium(room, all.filter((x) => x.place < LEFT));
  story.people = all.length;
  story.game = room.game;
  return story;
}
/** Los tres primeros escalones. Quienes juegan en el mismo lado comparten el suyo. */
function podium(room: Room, all: Result[]): Story['top'] {
  const steps: string[] = [], even = !!room.engine?.even;
  return all.flatMap(({ p, place }) => {
    const side = sideIn(room, p), step = side === null ? p.id : `lado ${side}`;
    if (!steps.includes(step)) steps.push(step);
    if (steps.indexOf(step) > 2) return [];
    // En un tablero, uno y cero, o medio para cada quien, que es como se apunta; en el parchís, las fichas que llegaron.
    const n = room.duelo ? (even ? '½' : place === 1 ? '1' : '0') : room.parchis ? String(room.parchis.arrived(p.id)) : undefined;
    return [{ id: p.user?.id ?? null, name: p.name, place: even ? 2 : place, score: p.score, ...(n ? { n } : {}), ...(side !== null ? { side } : {}) }];
  });
}
const AT: Partial<Record<Game, string>> = { parchis: 'al parchís', damas: 'a las damas', ajedrez: 'al ajedrez' };
/** La partida en una línea: lo que se lee en la lista de chats y en el aviso. */
export function headline(s: Story): string {
  const won = s.top.filter((x) => x.place === 1);
  if (!won.length) return `${both(s.top)} hicieron tablas`;
  const count = s.game === 'cuadrado' ? times(won[0].score, 'lado', 'lados') : points(won[0].score), who = `${won.length > 1 ? 'Ganaron' : 'Ganó'} ${both(won)}`;
  if (s.forfeit) return `${who}: ${s.people - won.length > 1 ? 'los demás se fueron' : 'su rival se fue'}`;
  if (new Set(won.map((x, i) => x.side ?? -1 - i)).size > 1) return `Empate entre ${both(won)}`;
  return `${who} ${AT[s.game!] ?? `con ${count}`}`;
}

function tellTrivia(room: Room, all: Result[]): Story | null {
  const asked = all.reduce((n, x) => n + x.p.stats.asked, 0);
  if (!room.gameId || all.length < 2 || asked < 3) return null;
  const seed = room.gameId;
  const [first, second] = all;
  const last = all[all.length - 1];
  const gap = first.p.score - second.p.score;
  const lines: StoryLine[] = [];
  lines.push({ icon: 'corona', text: gap === 0
    ? `${both([first.p, second.p])} empataron a puntos y hubo que desempatar.`
    : gap <= 60 ? `Por ${times(gap, 'punto', 'puntos')} no ganó ${second.p.name}. Esa duele.`
      : gap >= 500 ? `Le sacó ${gap} puntos a ${second.p.name}. Eso fue un abuso.`
        : `${second.p.name} se quedó a ${gap} puntos.` });

  // El mejor robo: a quién le robó más veces quien más robó.
  const thief = [...all].sort((x, y) => y.p.stats.steals - x.p.stats.steals)[0].p;
  const victim = Object.entries(thief.log.victims).sort((x, y) => y[1] - x[1])[0];
  if (thief.stats.steals > 0) {
    lines.push({ icon: 'robo', text: victim && victim[1] > 1 ? `${thief.name} le robó ${victim[1]} veces a ${victim[0]}. Ya es algo personal.`
      : thief.stats.steals > 1 ? `${thief.name} robó ${thief.stats.steals} preguntas. Escondan la cartera.`
        : victim ? `${thief.name} le robó la pregunta a ${victim[0]} en su cara.` : `${thief.name} se robó una pregunta.` });
  }

  // Quién hizo el ridículo: siempre una sola cosa, la más graciosa que haya.
  const blank = all.find(({ p }) => p.stats.asked >= 2 && p.stats.right === 0)?.p;
  const eaten = [...all].sort((x, y) => y.p.stats.eaten - x.p.stats.eaten)[0].p;
  const seer = all.find(({ p }) => p.stats.bets >= 4 && p.stats.betsWon * 4 <= p.stats.bets)?.p;
  const jokes = [
    ...(blank ? [pick([
      `${blank.name} no acertó ni una de ${blank.stats.asked}. La silla respondió mejor.`,
      `A ${blank.name} le tocaron ${blank.stats.asked} y falló las ${blank.stats.asked}. Eso también tiene mérito.`,
    ], seed)] : []),
    ...(last.p.score < 0 ? [`${last.p.name} terminó en ${points(last.p.score)}. Todavía le debe al juego.`] : []),
    ...(eaten.stats.eaten >= 2 ? [`A ${eaten.name} le comieron la ficha ${eaten.stats.eaten} veces. Vive en la salida.`] : []),
    ...(seer ? [`${seer.name} ganó ${seer.stats.betsWon} de ${seer.stats.bets} apuestas. Mejor no le pidan los números.`] : []),
  ];
  lines.push({ icon: 'ridiculo', text: jokes.length ? pick(jokes, seed + 'r') : pick([
    `${last.p.name} cerró la fila, pero con mucha dignidad.`, `${last.p.name} quedó al final. Dice que estaba calentando.`,
  ], seed) });

  const quick = room.best.answer && room.face(room.best.answer.id);
  if (quick) lines.push({ icon: 'rayo', text: `${quick.name} acertó en ${secs(room.best.answer!.ms)}. Ni leyó la pregunta.` });

  return {
    title: pick(['¡Se acabó lo que se daba!', '¡Esto fue lo que pasó!', '¡Se formó!', '¡Qué clase de partida!'], seed),
    top: [], people: 0, lines,
  };
}

/** Con lo que escribieron de verdad: nada da más risa que eso. */
function tellBasta(room: Room, basta: Basta, all: Result[]): Story | null {
  if (!room.gameId || all.length < 2 || all.reduce((n, x) => n + x.p.stats.valid, 0) < 3) return null;
  const seed = room.gameId;
  const [first, second] = all;
  const most = (value: (x: (typeof all)[number]['p']) => number) => [...all].sort((x, y) => value(y.p) - value(x.p))[0].p;
  const lines: StoryLine[] = [];
  const gap = first.p.score - second.p.score;
  lines.push({ icon: 'corona', text: gap === 0
    ? `${both([first.p, second.p])} empataron a puntos y hubo que desempatar.`
    : gap <= 100 ? `Por ${times(gap, 'punto', 'puntos')} no ganó ${second.p.name}. Una palabra y era otra historia.`
      : gap >= 1000 ? `Le sacó ${gap} puntos a ${second.p.name}. Eso fue un abuso.`
        : `${second.p.name} se quedó a ${gap} puntos.` });

  const loud = most((p) => p.stats.calls);
  if (loud.stats.calls > 0) lines.push({ icon: 'rayo', text: loud.stats.calls === 1
    ? `${loud.name} gritó ¡Basta! y dejó a la gente a media palabra.`
    : `${loud.name} gritó ¡Basta! ${loud.stats.calls} veces. Nadie terminaba de escribir.` });

  // Lo más gracioso: una palabra que el grupo no se creyó.
  const fallen = basta.fallen.filter((x) => room.face(x.id) && x.text.length > 3);
  if (fallen.length) {
    const x = pick(fallen, seed + 'f');
    lines.push({ icon: 'ridiculo', text: pick([
      `${room.face(x.id)!.name} puso «${x.text}» en ${x.cat}. El grupo no se lo creyó.`,
      `En ${x.cat}, ${room.face(x.id)!.name} escribió «${x.text}» con toda confianza. No coló.`,
    ], seed + 'r') });
  } else {
    const twin = most((p) => p.stats.shared);
    lines.push({ icon: 'ridiculo', text: twin.stats.shared > 2
      ? `${twin.name} repitió ${twin.stats.shared} palabras. Siempre piensa lo mismo que los demás.`
      : `${all[all.length - 1].p.name} cerró la fila, pero con mucha dignidad.` });
  }
  const rare = most((p) => p.stats.alone);
  if (rare.stats.alone > 1) lines.push({ icon: 'robo', text: `${times(rare.stats.alone, 'vez', 'veces')} fue ${rare.name} la única persona con algo escrito.` });

  return {
    title: pick(['¡Basta para todos!', '¡Se acabaron las letras!', '¡Esto fue lo que pasó!'], seed),
    top: [], people: 0, lines,
  };
}

function tellImpostor(room: Room, impostor: Impostor, all: Result[]): Story | null {
  if (!room.gameId || all.length < 3 || all.reduce((n, x) => n + x.p.stats.found + x.p.stats.hidden + x.p.stats.stolen, 0) < 2) return null;
  const seed = room.gameId;
  const [first, second] = all;
  const most = (value: (x: (typeof all)[number]['p']) => number) => [...all].sort((x, y) => value(y.p) - value(x.p))[0].p;
  const lines: StoryLine[] = [];
  const gap = first.p.score - second.p.score;
  lines.push({ icon: 'corona', text: gap === 0
    ? second.place === 1 ? `${both([first.p, second.p])} empataron a ${points(first.p.score)}. Esto pide revancha.` : `${both([first.p, second.p])} empataron a puntos y hubo que desempatar.`
    : gap <= 100 ? `Por ${times(gap, 'punto', 'puntos')} no ganó ${second.p.name}. Un voto y era otra historia.`
      : `${second.p.name} se quedó a ${gap} puntos.` });
  const thief = impostor.best && room.face(impostor.best.id);
  if (thief) lines.push({ icon: 'robo', text: `Pillaron a ${thief.name}, y aun así adivinó «${impostor.best!.word}» y se llevó la ronda.` });
  const sly = most((p) => p.stats.hidden);
  if (sly.stats.hidden > 0) lines.push({ icon: 'rayo', text: sly.stats.hidden === 1
    ? `${sly.name} mintió en la cara de todo el mundo y nadie se enteró.`
    : `${sly.name} fue impostor ${sly.stats.hidden} veces y nadie se enteró. No es de fiar.` });
  const poor = most((p) => p.stats.accused);
  lines.push({ icon: 'ridiculo', text: poor.stats.accused > 2
    ? pick([`${poor.name} se llevó ${poor.stats.accused} votos sin ser culpable. Tiene cara de sospecha.`, `A ${poor.name} le cayeron ${poor.stats.accused} votos injustos. Algo hará.`], seed + 'r')
    : `${all[all.length - 1].p.name} cerró la fila, pero con mucha dignidad.` });
  return {
    title: pick(['¡Nadie es de fiar!', '¡Había un impostor!', '¡Se cayeron las caretas!'], seed),
    top: [], people: 0, lines,
  };
}

function tellDomino(room: Room, domino: Domino, all: Result[]): Story | null {
  const hands = domino.sheet.length;
  if (!room.gameId || all.length < 2 || !hands) return null;
  const seed = room.gameId;
  const { up, down, won, lost, tied, plural } = sides(all), zero = down.filter((p) => !p.score);
  const most = (value: (x: (typeof all)[number]['p']) => number) => [...all].sort((x, y) => value(y.p) - value(x.p))[0].p;
  const lines: StoryLine[] = [];
  lines.push({ icon: 'corona', text: tied ? `Empate a ${points(won)}. Esto pide revancha.` : won && zero.length
    ? `${both(up)} ${plural ? 'dejaron' : 'dejó'} en cero a ${both(zero)}. Eso no se perdona.`
    : won - lost <= 15 ? `${both(up)} ${plural ? 'ganaron' : 'ganó'} ${won} a ${lost}, por la mínima.` : `${both(up)} ${plural ? 'ganaron' : 'ganó'} ${won} a ${lost} en ${times(hands, 'mano', 'manos')}.` });
  const out = most((p) => p.stats.outs);
  if (out.stats.caps > 0) lines.push({ icon: 'rayo', text: `${out.name} cerró por las dos puntas: capicúa.` });
  else if (out.stats.outs > 1) lines.push({ icon: 'rayo', text: `${out.name} se pegó ${out.stats.outs} veces. Las cuenta todas.` });
  const deaf = most((p) => p.stats.knocks);
  if (deaf.stats.knocks > 1) lines.push({ icon: 'ridiculo', text: pick([`${deaf.name} pasó ${deaf.stats.knocks} veces. La mesa ya se sabe sus nudillos.`, `${deaf.name} tocó la mesa ${deaf.stats.knocks} veces: no llevaba nada.`], seed + 'r') });
  return {
    title: pick(['¡Ficha y a la mesa!', '¡Se trancó la noche!', '¡Dominó!'], seed),
    top: [], people: 0, lines,
  };
}

/** Cómo se cuenta cada final: si alguien gana, y si nadie. */
const TITLES: Partial<Record<DueloEnd, string>> = { mate: '¡Jaque mate!', rendido: '¡Se rindió!', tiempo: '¡Se acabó el tiempo!', vacio: '¡Sin una sola ficha!', bloqueo: '¡Sin salida!' };
const DRAWS: Partial<Record<DueloEnd, string>> = {
  acuerdo: 'se dieron la mano', ahogado: 'el rey se quedó sin jugadas', material: 'no quedaban piezas para dar mate', repetida: 'volvían siempre a la misma posición',
  jugadas: 'nadie avanzaba', final: 'con tan pocas fichas nadie podía ganar', tiempo: 'se acabó el tiempo y no quedaban piezas para dar mate', corte: 'la dejaron a medias',
};
function tellDuelo(room: Room, game: Duelo<any>, all: Result[]): Story | null {
  const x = game.outcome;
  if (!room.gameId || all.length < 2 || !x?.end) return null;
  const seed = room.gameId, chess = game.label === 'ajedrez', who = [0, 1].map((i) => all.find((r) => r.p.id === x.seats[i])?.p);
  if (!who[0] || !who[1]) return null;
  const lines: StoryLine[] = [], moves = `${x.moves} ${x.moves === 1 ? 'jugada' : 'jugadas'}`, piece = (n: number) => `${n} ${chess ? (n === 1 ? 'pieza' : 'piezas') : n === 1 ? 'ficha' : 'fichas'}`;
  if (x.won === null) lines.push({ icon: 'corona', text: `${both([who[0], who[1]])} hicieron tablas en ${moves}: ${DRAWS[x.end] ?? 'nadie ganó'}.` });
  else {
    const w = who[x.won]!.name, l = who[1 - x.won]!.name;
    lines.push({ icon: 'corona', text: x.end === 'mate' ? `${w} le dio jaque mate a ${l} en ${moves}.` : x.end === 'tiempo' ? `${w} le ganó a ${l} por tiempo. El reloj también juega.` : x.end === 'rendido' ? `${l} se rindió ante ${w} después de ${moves}.`
      : x.end === 'bloqueo' ? `${w} dejó a ${l} sin una sola jugada.` : `${w} se comió todas las fichas de ${l} en ${moves}.` });
  }
  const top = (k: 'eaten' | 'chain' | 'checks' | 'blows') => { const i = x.deeds[1][k] > x.deeds[0][k] ? 1 : 0; return { name: who[i]!.name, n: x.deeds[i][k] }; };
  const ate = top('eaten'), chain = top('chain'), checks = top('checks'), blows = top('blows');
  if (!chess && chain.n > 2) lines.push({ icon: 'rayo', text: `${chain.name} se comió ${piece(chain.n)} de una sola vez.` });
  else if (ate.n > 1) lines.push({ icon: 'robo', text: `${ate.name} se comió ${piece(ate.n)}.` });
  if (blows.n) lines.push({ icon: 'ridiculo', text: `${blows.name} sopló ${piece(blows.n)}: a la otra parte se le pasó comer.` });
  else if (chess && checks.n > 2) lines.push({ icon: 'rayo', text: `${checks.name} dio jaque ${checks.n} veces.` });
  return { title: x.won === null ? pick(['¡Tablas!', '¡Nadie cedió!'], seed) : TITLES[x.end] ?? '¡Tenemos ganador!', top: [], people: 0, lines };
}

function tellParchis(room: Room, game: Parchis, all: Result[]): Story | null {
  if (!room.gameId || all.length < 2) return null;
  const seed = room.gameId;
  const { up, down, tied, plural } = sides(all);
  const most = (value: (x: (typeof all)[number]['p']) => number) => [...all].sort((x, y) => value(y.p) - value(x.p))[0].p;
  const lines: StoryLine[] = [];
  // A quien iba detrás le quedaban estas por llegar.
  const short = down.length ? Math.min(...down.map((p) => game.missing(p.id))) : 0;
  lines.push({ icon: 'corona', text: tied ? 'Iban igualados. Esto pide revancha.' : short === 1
    ? `${both(up)} ${plural ? 'llegaron' : 'llegó'} a la meta cuando a los demás les faltaba una sola ficha.`
    : `${both(up)} ${plural ? 'metieron' : 'metió'} todas sus fichas en la meta.` });
  const hungry = most((p) => p.stats.bites), sad = most((p) => p.stats.bitten), lucky = most((p) => p.stats.doubles);
  if (hungry.stats.bites > 0) lines.push({ icon: 'robo', text: hungry.stats.bites > 1 ? `${hungry.name} se comió ${hungry.stats.bites} fichas y contó veinte por cada una.` : `${hungry.name} se comió una ficha y contó veinte.` });
  if (sad.stats.bitten > 1) lines.push({ icon: 'ridiculo', text: pick([`${sad.name} volvió a casa ${sad.stats.bitten} veces. Ya se sabe el camino.`, `A ${sad.name} le comieron ${sad.stats.bitten} fichas. Buen provecho a los demás.`], seed + 'r') });
  else if (lucky.stats.doubles > 3) lines.push({ icon: 'rayo', text: `A ${lucky.name} los dados le dejaron repetir ${lucky.stats.doubles} veces.` });
  return {
    title: pick(['¡Todas en la meta!', '¡Come y cuenta veinte!', '¡No pasa nadie!'], seed),
    top: [], people: 0, lines,
  };
}

function tellCuadrado(room: Room, game: Cuadrado, all: Result[]): Story | null {
  if (!room.gameId || all.length < 2 || !game.n) return null;
  const seed = room.gameId;
  const { up, won, lost, tied, plural } = sides(all);
  const most = (value: (x: (typeof all)[number]['p']) => number) => [...all].sort((x, y) => value(y.p) - value(x.p))[0].p;
  const lines: StoryLine[] = [];
  lines.push({ icon: 'corona', text: tied ? `Empate a ${times(won, 'lado', 'lados')}. Esto pide revancha.` : !lost && won
    ? `${both(up)} ${plural ? 'cerraron' : 'cerró'} el cuadrado y los demás se quedaron en cero.`
    : won - lost <= 1 ? `${both(up)} ${plural ? 'ganaron' : 'ganó'} ${won} a ${lost}, por la mínima.` : `${both(up)} ${plural ? 'ganaron' : 'ganó'} ${won} a ${lost} en ${times(game.n, 'ronda', 'rondas')}.` });
  const spy = most((p) => p.stats.cuts), quick = most((p) => p.stats.squares);
  if (spy.stats.cuts > 0) lines.push({ icon: 'robo', text: spy.stats.cuts > 1 ? `${spy.name} cortó ${spy.stats.cuts} veces. Con esa mirada no hay seña que valga.` : `${spy.name} descubrió una seña y la cortó.` });
  if (quick.stats.squares > 1) lines.push({ icon: 'rayo', text: `${quick.name} juntó cuatro iguales ${quick.stats.squares} veces.` });
  const loud = most((p) => p.stats.blunders);
  if (loud.stats.blunders > 0) lines.push({ icon: 'ridiculo', text: loud.stats.blunders > 1 ? `${loud.name} gritó en falso ${loud.stats.blunders} veces. Pura emoción.` : pick([`${loud.name} gritó y no había nada.`, `${loud.name} vio una seña donde no la había.`], seed + 'r') });
  return {
    title: pick(['¡Cuadrado!', '¡Corto cuadrado!', '¡Se les vio la seña!'], seed),
    top: [], people: 0, lines,
  };
}
