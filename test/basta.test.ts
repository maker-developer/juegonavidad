process.env.TIME_SCALE = '0.002';
import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { Action } from '../shared/types.ts';

const { Room } = await import('../server/game.ts');
const { ALPHABET, FIXED, LISTS, SURPRISES, example, known, read, same, slips, sound, usual } = await import('../server/basta/palabras.ts');
const { groupTable, tell } = await import('../server/tabla.ts');
const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));

type R = InstanceType<typeof Room>;
/** Una sala con los relojes parados: cada prueba decide cuándo se acaba el tiempo. */
function sala(n: number, letters = 3, rnd?: () => number) {
  const room: R = new Room('TEST', () => {}, rnd);
  for (let i = 0; i < n; i++) room.join(`J${i}`, null);
  room.setup({ game: 'basta', letters });
  (room as any).arm = function (ms: number) { this.stop(); this.endsAt = Date.now() + ms; this.timer = setTimeout(() => {}, 1e8); this.timer.unref(); };
  return room;
}
const fire = (room: R) => (room as any).fire();
const raw = (room: R) => room.basta as any;
function until(room: R, phase: string) {
  for (let i = 0; i < 60 && room.phase !== phase; i++) fire(room);
  assert.equal(room.phase, phase);
}
function start(n: number, letters = 3, rnd?: () => number) {
  const room = sala(n, letters, rnd);
  room.act(room.players[0], { type: 'start' });
  return room;
}
/** Seis palabras de la lista para la letra que haya salido. `k`: otra distinta para cada quien. */
const good = (room: R, k = 0) => raw(room).r.cats.map((c: any) => { const l = known(c, raw(room).r.letter); return l[k % l.length]; }) as string[];
const draft = (room: R, i: number, words: string[]) => room.draft(room.players[i], { key: raw(room).r.key, words });
/** Todas las casillas con una sola categoría, para que las cuentas salgan claras. */
const only = (room: R, id: string) => { raw(room).r.cats = Array.from({ length: 6 }, () => LISTS.get(id)!); };
const scores = (room: R) => room.players.map((p) => p.score);
const phase = (room: R): string => room.phase;

test('el diccionario: toda categoría tiene palabras con cada letra, bien puestas y sin repetir', () => {
  assert.equal(FIXED.length, 5);
  assert.ok(SURPRISES.length >= 20);
  let total = 0;
  for (const c of [...FIXED, ...SURPRISES]) {
    assert.ok(c.name.length <= 17, `${c.name} no cabe en la casilla`);
    for (const l of ALPHABET) {
      const list = known(c, l);
      total += list.length;
      if (!c.skip.includes(l)) assert.ok(usual(c, l).length > 0 && example(c, l, 7), `${c.id} no tiene ninguna conocida con la ${l}`);
      for (const w of list) {
        assert.ok(w.length <= 30, `${w} es muy larga`);
        assert.deepEqual([read(c, l, w)?.known, read(c, l, w)?.wrong], [true, false], `${c.id} ${l}: ${w}`);
      }
    }
  }
  for (const c of FIXED) for (const l of ALPHABET) assert.ok(usual(c, l).length >= 5 && known(c, l).length >= 20, `${c.id} con la ${l}: pocas`);
  assert.ok(total > 29000, `solo hay ${total}`);
});

test('leer lo que escribió la gente: tildes, artículos, plurales, género y dedazos', () => {
  const r = (id: string, l: string, w: string) => { const x = read(LISTS.get(id)!, l, w); return x && [x.text, x.known, x.wrong]; };
  assert.deepEqual(r('lugar', 'P', 'panama'), ['Panamá', true, false]);
  assert.deepEqual(r('lugar', 'H', 'la habana'), ['La Habana', true, false]);
  assert.deepEqual(r('lugar', 'L', 'La Habana'), ['La Habana', true, false], 'el artículo es parte del nombre');
  assert.deepEqual(r('cosa', 'M', 'la mesa'), ['Mesa', true, false]);
  assert.deepEqual(r('cosa', 'M', 'MESAS'), ['Mesa', true, false]);
  assert.equal(r('cosa', 'L', 'la mesa')![2], true, 'aquí el artículo no cuenta');
  assert.deepEqual(r('animal', 'E', 'elefnate'), ['Elefante', true, false]);
  assert.equal(r('nombre', 'M', 'Marioo')![1], false, 'en los nombres no se perdona una letra');
  assert.equal(r('animal', 'N', 'ñandú')![2], true, 'la Ñ no es una N');
  assert.equal(r('animal', 'P', 'gato')![2], true);
  assert.deepEqual([r('cosa', 'A', 'aaaa'), r('cosa', 'A', ' a '), r('cosa', 'A', '😂'), r('cosa', 'A', '')], [null, null, null, null]);
  assert.deepEqual(r('cocina', 'P', 'el pollo'), ['Pollo', true, false], 'en la cocina vale lo que se come');
  // Lo íntimo vale si alguien lo escribe, pero el juego no lo pone de ejemplo.
  const body = LISTS.get('cuerpo')!;
  assert.equal(r('cuerpo', 'P', 'pene')![1], true);
  assert.ok(Array.from({ length: 60 }, (_, k) => example(body, 'P', k)).every((w) => w && !['Pene', 'Pezón'].includes(w)));
  const pro = LISTS.get('profesion')!;
  assert.equal(read(pro, 'C', 'cocinera')!.key, read(pro, 'C', 'cocinero')!.key, 'es la misma profesión');
  assert.deepEqual([slips('casa', 'caso', 2), slips('perro', 'prero', 2), slips('sol', 'sala', 2), slips('sol', 'elefante', 2)], [1, 1, 2, 3]);
});

test('cada quien escribe a su manera: juntas, por el oído, compuestas y en frases, sin confundir una palabra con otra', () => {
  const r = (id: string, l: string, w: string) => { const x = read(LISTS.get(id)!, l, w)!; return x.known ? x.text : null; };
  const key = (id: string, l: string, w: string) => read(LISTS.get(id)!, l, w)!.key;
  // Junto o separado, y como suena.
  assert.equal(key('animal', 'P', 'pit bull'), key('animal', 'P', 'pitbull'));
  assert.deepEqual([r('cosa', 'C', 'cepillo dedientes'), r('animal', 'O', 'obeja'), r('animal', 'C', 'cabayo'), r('comida', 'R', 'ropa bieja'), r('comida', 'A', 'arros con poyo'), r('lugar', 'B', 'Brazil'), r('lugar', 'C', 'caracaz')],
    ['Cepillo de dientes', 'Oveja', 'Caballo', 'Ropa vieja', 'Arroz con pollo', 'Brasil', 'Caracas']);
  assert.deepEqual([sound('huevo'), sound('zapato'), sound('chocolate'), sound('guitarra'), sound('gelatina')], ['uebo', 'sapato', '#okolate', 'gitara', 'jelatina']);
  // Una palabra de verdad no es otra mal escrita: la decide el grupo.
  assert.deepEqual([r('cosa', 'C', 'casona'), r('cosa', 'C', 'caza'), r('comida', 'J', 'jugo de leña')], [null, null, null]);
  // El femenino es la misma, acabe como acabe.
  assert.deepEqual([key('animal', 'L', 'leona'), key('profesion', 'P', 'presidenta'), key('defecto', 'L', 'llorona'), key('animal', 'G', 'gata')], ['leon', 'presidente', 'lloron', 'gato']);
  // Lo que se prepara, con cosas que se comen; también con letras que no salen en el dado.
  assert.deepEqual([r('comida', 'J', 'jugo de pera'), r('comida', 'S', 'sopa de pollo con fideos'), r('comida', 'T', 'té de yerbabuena'), r('cocina', 'H', 'helado de uvas'), r('comida', 'P', 'pan con casa')],
    ['Jugo de pera', 'Sopa de pollo con fideos', 'Té de yerbabuena', 'Helado de uvas', null]);
  assert.equal(read(LISTS.get('comida')!, 'L', 'el jugo de pera')!.wrong, true);
  // Nombres compuestos y pueblos: solo bien escritos.
  assert.deepEqual([r('nombre', 'J', 'juan ignacio'), r('nombre', 'M', 'maria de los angeles'), r('nombre', 'J', 'juan mesa'), r('nombre', 'J', 'jose de')], ['Juan Ignacio', 'María de los Ángeles', null, null]);
  assert.deepEqual([r('lugar', 'M', 'morella'), r('lugar', 'M', 'morelia'), r('lugar', 'S', 'sagua la grande')], ['Morella', 'Morelia', 'Sagua la Grande']);
  // Dos personas con la misma palabra desconocida, cada una con su ortografía.
  const c = LISTS.get('cosa')!, two = (a: string, b: string) => same(c, read(c, 'J', a)!, read(c, 'J', b)!);
  assert.deepEqual([two('jorvaxo', 'jorbaxo'), two('jorxal', 'jorxales'), two('jorxal', 'jumbel')], [true, true, false]);
});

test('hasta que cae el dado nadie sabe la letra, y mientras escriben solo se cuenta cuántas lleva cada quien', () => {
  const sent: [string, any][] = [];
  const room = start(3);
  (room as any).onWhisper = (_: unknown, e: string, d: unknown) => sent.push([e, d]);
  assert.equal(room.phase, 'toss');
  const v = room.view(null).basta!;
  assert.deepEqual([v.letter, v.round, v.total, v.cats.length], [null, 1, 3, 6]);
  assert.ok(!JSON.stringify(room.view(room.players[0].id)).includes(`"letter":"${raw(room).r.letter}"`));
  const thrower = v.thrower;
  room.act(room.players.find((p) => p.id !== thrower)!, { type: 'toss' });
  assert.equal(room.phase, 'toss', 'solo lo lanza quien tiene el turno');
  room.act(room.get(thrower)!, { type: 'toss' });
  assert.deepEqual([room.phase, room.view(null).basta!.letter], ['letter', raw(room).r.letter]);
  until(room, 'write');
  const mine = good(room);
  draft(room, 1, [mine[0], '', mine[2], '', '', '']);
  const other = JSON.stringify([room.view(null), room.view(room.players[0].id)]);
  assert.ok(!other.includes(mine[0]) && !other.includes(mine[2]), 'lo escrito es secreto');
  assert.deepEqual(room.view(room.players[1].id).basta!.mine, [mine[0], '', mine[2], '', '', ''], 'al recargar vuelve lo suyo');
  assert.deepEqual(room.view(null).basta!.filled, { [room.players[1].id]: 2 });
  room.draft(room.players[1], { key: 999, words: good(room) });
  assert.equal(room.view(null).basta!.filled[room.players[1].id], 2, 'lo escrito para otra letra no entra');
  room.destroy();
});

test('la primera persona que llega cierra la letra para todos, y hay que tenerlo todo', () => {
  const room = start(3);
  until(room, 'write');
  const [a, b, c] = room.players;
  const five = good(room); five[3] = '';
  room.act(a, { type: 'basta', words: five });
  assert.equal(room.phase, 'write', 'con una vacía no vale');
  room.act(a, { type: 'basta', words: good(room).map((w, i) => (i === 2 ? '7up' : w)) });
  assert.equal(room.phase, 'write', 'con otra letra tampoco');
  draft(room, 2, ['', '', '', '', good(room, 1)[4], '']);
  room.act(b, { type: 'basta', words: good(room) });
  assert.deepEqual([room.phase, room.view(null).basta!.caller], ['stop', b.id]);
  room.act(a, { type: 'basta', words: good(room) });
  assert.deepEqual([room.view(null).basta!.caller, a.stats.calls, b.stats.calls], [b.id, 0, 1], 'quien llega después ya no cuenta');
  // Lo último que se estaba escribiendo entra; quien gritó no puede cambiar nada.
  draft(room, 2, ['', '', '', '', good(room, 1)[4], good(room, 1)[5]]);
  draft(room, 1, ['', '', '', '', '', '']);
  raw(room).r.stoppedAt -= 5000;
  draft(room, 0, good(room, 2));
  assert.deepEqual([raw(room).r.filled.get(c.id), raw(room).r.filled.get(b.id), raw(room).r.filled.get(a.id)], [2, 6, 5]);
  room.destroy();
});

test('puntos: única 100, repetida 50, sola 200, y el grito se paga o se cobra', () => {
  const room = start(3);
  until(room, 'write');
  only(room, 'animal');
  const w = known(LISTS.get('animal')!, raw(room).r.letter);
  const L = raw(room).r.letter;
  // Casillas: todos distintas · dos iguales · solo una persona · iguales en plural · inventada que nadie discute · otra letra.
  draft(room, 0, [w[0], w[1], '', w[2], '', '']);
  draft(room, 1, [w[1], w[1].toUpperCase(), '', `${w[2]}s`, '', '7 gatos']);
  room.act(room.players[2], { type: 'basta', words: [w[2], w[3], w[0], w[0], `${L}xxyyzz`, w[4]] });
  assert.equal(room.phase, 'stop');
  const seen: string[] = [];
  const gains: number[][] = [];
  for (let i = 0; i < 40 && phase(room) !== 'round'; i++) {
    fire(room);
    if (phase(room) === 'marks') { const v = room.view(null).basta!; seen.push(v.words!.map((x) => x.points).join()); gains.push(scores(room)); }
  }
  assert.deepEqual(gains, [[100, 100, 100], [150, 150, 200], [150, 150, 400], [200, 200, 500], [200, 200, 700], [200, 200, 900]]);
  assert.deepEqual(room.view(null).basta!.gains![room.players[2].id], { words: 900, shout: 50 });
  assert.deepEqual(scores(room), [200, 200, 950]);
  assert.deepEqual([room.players[2].stats.alone, room.players[2].stats.unique, room.players[0].stats.shared, room.players[2].stats.peak], [3, 6, 2, 950]);
  assert.equal(seen.length, 6);
  room.destroy();
});

test('el grupo decide lo que no está en la lista: ni lo conocido ni lo propio se discute', () => {
  const room = start(4);
  until(room, 'write');
  only(room, 'cosa');
  const L = raw(room).r.letter;
  const w = known(LISTS.get('cosa')!, L);
  draft(room, 0, [`${L}xxyyzz`, `${L}orxqwz`, '', '', '', '']);
  draft(room, 1, [w[0], `${L}orxqwz`, '', '', '', '']);
  draft(room, 2, ['', '', '', '', '', '']);
  fire(room); fire(room);
  const [a, b, c, d] = room.players;
  assert.equal(room.phase, 'check');
  const words = room.view(null).basta!.words!;
  const [odd, sure] = [words.findIndex((x) => !x.known), words.findIndex((x) => x.known)];
  assert.deepEqual([words[odd].ok, words[sure].ok, room.view(null).basta!.blank], [null, true, [c.id, d.id]]);
  const no = (p: typeof a, value: number, on = true) => room.act(p, { type: 'object', value, on });
  no(b, sure); no(a, odd);
  assert.deepEqual(room.view(null).basta!.words!.map((x) => x.against.length), [0, 0]);
  no(b, odd); no(c, odd); no(c, odd, false); no(c, odd);
  assert.deepEqual(room.view(null).basta!.words![odd].against, [b.id, c.id]);
  for (const p of [b, c]) room.act(p, { type: 'agree' });
  assert.equal(room.phase, 'check', 'falta una persona por decidir');
  room.act(d, { type: 'agree' });
  assert.equal(room.phase, 'marks', 'a quien la escribió no se le espera');
  assert.deepEqual([room.view(null).basta!.words![odd].ok, a.score, b.score, a.stats.fallen], [false, 0, 200, 1]);
  fire(room);
  // La pusieron dos: hacen falta dos votos de los otros dos.
  assert.equal(room.phase, 'check');
  no(c, 0); fire(room);
  assert.deepEqual([room.view(null).basta!.words![0].ok, a.score, b.score], [true, 50, 250]);
  assert.deepEqual(raw(room).fallen, [{ id: a.id, text: `${L}xxyyzz`, cat: 'Cosa' }]);
  room.destroy();
});

test('un grito que llega tarde no pisa la letra siguiente, y el voto de quien se cae sigue contando', () => {
  const room = start(4);
  until(room, 'write');
  const [a, b, c, d] = room.players;
  const old = raw(room).r.key, words = good(room);
  until(room, 'round'); until(room, 'write');
  assert.notEqual(raw(room).r.key, old);
  const now = good(room); now[5] = '';
  draft(room, 0, now);
  room.act(a, { type: 'basta', words, key: old });
  assert.deepEqual([room.phase, raw(room).r.filled.get(a.id), raw(room).r.sheets.get(a.id)], ['write', 5, now]);
  draft(room, 0, [`${raw(room).r.letter}xxyyzz`, '', '', '', '', '']);
  for (const i of [1, 2, 3]) draft(room, i, ['', '', '', '', '', '']);
  until(room, 'check');
  room.act(b, { type: 'object', value: 0, on: true });
  // Se van dos: uno había votado que no. Un voto de tres no es más de la mitad.
  b.connected = c.connected = false;
  room.act(d, { type: 'agree' });
  assert.equal(room.phase, 'marks');
  assert.equal(room.view(null).basta!.words![0].ok, true);
  room.destroy();
});

test('partida entera: letras sin repetir, la última vale el doble y el podio reparte premios', () => {
  const room = start(3, 5);
  const letters: string[] = [];
  const throwers: string[] = [];
  for (let n = 1; n <= 5; n++) {
    until(room, 'write');
    const v = room.view(null).basta!;
    letters.push(v.letter!); throwers.push(v.thrower);
    assert.deepEqual([v.round, v.double], [n, n === 5]);
    const before = room.players[0].score;
    draft(room, 1, good(room, 1));
    room.act(room.players[0], { type: 'basta', words: good(room) });
    until(room, 'round');
    if (n === 5) assert.ok(room.players[0].score - before >= 700, 'doble');
  }
  assert.equal(new Set(letters).size, 5);
  assert.equal(new Set(throwers.slice(0, 3)).size, 3, 'todos lanzan');
  fire(room);
  assert.equal(room.phase, 'podium');
  const v = room.view(null);
  assert.deepEqual([room.standings()[0].p.id, v.basta!.round], [room.players[0].id, 5]);
  assert.ok(v.awards!.some((a) => a.icon === 'dedo' && a.id === room.players[0].id));
  const story = tell(room)!;
  assert.ok(story.lines.length >= 3 && story.lines.some((l) => l.text.includes('¡Basta!')));
  room.act(room.players[0], { type: 'again' });
  assert.deepEqual([room.phase, room.view(null).basta, room.game], ['lobby', null, 'basta']);
  // La bolsa sigue: en la siguiente salen antes las letras que faltan.
  room.act(room.players[0], { type: 'start', letters: 8 });
  assert.deepEqual(scores(room), [0, 0, 0]);
  const next = [...raw(room).bag, raw(room).r.letter];
  assert.ok(letters.every((l) => !next.includes(l)));
  room.destroy();
});

test('sin límite: se juega hasta que quien manda diga cuál es la última, y esa vale el doble', () => {
  const room = start(3, 0), [host, other] = room.players;
  const now = () => room.view(null).basta!;
  const play = () => { until(room, 'write'); draft(room, 1, good(room, 1)); until(room, 'round'); };
  const letters: string[] = [];
  // Una letra más que el abecedario: no se acaba, y al dar la vuelta vuelven a valer todas.
  for (let n = 1; n <= ALPHABET.length + 1; n++) {
    play();
    assert.deepEqual([now().round, now().total, now().double], [n, 0, false]);
    letters.push(now().letter!);
  }
  assert.equal(new Set(letters.slice(0, -1)).size, ALPHABET.length);
  assert.deepEqual(now().used, letters.slice(-1));
  room.act(other, { type: 'last' });
  assert.equal(now().total, 0, 'solo lo dice quien manda');
  room.act(host, { type: 'last' });
  assert.equal(now().total, ALPHABET.length + 2);
  room.act(host, { type: 'last' });
  assert.equal(now().total, ALPHABET.length + 2, 'y una sola vez');
  play();
  assert.equal(now().double, true);
  fire(room);
  assert.equal(room.phase, 'podium');
  // La siguiente partida vuelve a ser sin límite.
  room.act(host, { type: 'again' });
  room.act(host, { type: 'start' });
  assert.equal(now().total, 0);
  until(room, 'write');
  room.act(host, { type: 'last' });
  assert.equal(now().total, 0, 'a media letra, no');
  room.destroy();
});

test('sin límite y sin nadie jugando, se acaba sola; con un número de letras, no', () => {
  const alone = start(3, 0);
  until(alone, 'round'); fire(alone);
  assert.equal(alone.phase, 'toss', 'una letra en blanco le pasa a cualquiera');
  until(alone, 'write'); draft(alone, 1, good(alone, 1)); until(alone, 'round'); fire(alone);
  until(alone, 'round'); fire(alone);
  assert.equal(alone.phase, 'toss', 'no fueron seguidas');
  until(alone, 'round'); fire(alone);
  assert.equal(alone.phase, 'podium');
  alone.destroy();
  const five = start(3, 5);
  for (let n = 0; n < 3; n++) { until(five, 'round'); fire(five); }
  assert.equal(five.phase, 'toss');
  five.destroy();
});

test('empate: muerte súbita, y gana la primera palabra que el juego conoce', () => {
  const room = start(3);
  const tie = () => { for (const [i, p] of room.players.entries()) p.score = i === 2 ? 100 : 500; };
  until(room, 'round'); raw(room).n = 3; tie(); fire(room);
  assert.equal(room.phase, 'suddenIntro');
  assert.deepEqual(room.view(null).basta!.sudden!.ids, [room.players[0].id, room.players[1].id]);
  fire(room);
  const { cat, letter } = raw(room).sudden;
  const w = known(cat, letter)[0];
  const say = (i: number, value: string) => room.act(room.players[i], { type: 'word', value });
  say(2, w); assert.equal(room.phase, 'sudden', 'quien no empató no juega');
  say(0, `${letter}xxyyzz`); assert.deepEqual([room.phase, room.view(room.players[0].id).basta!.sudden!.tries], ['sudden', 1]);
  say(1, w); assert.deepEqual([room.phase, room.view(null).basta!.sudden!.winner, room.view(null).basta!.sudden!.word], ['suddenEnd', room.players[1].id, w]);
  say(0, w); assert.equal(room.view(null).basta!.sudden!.winner, room.players[1].id);
  fire(room);
  assert.deepEqual([room.phase, (room as any).champion], ['podium', { id: room.players[1].id, why: 'muerte súbita' }]);
  room.destroy();

  // Si nadie acierta, tres rondas y decide lo que hicieron en la partida.
  const other = start(3);
  until(other, 'round'); (other.basta as any).n = 3;
  for (const p of other.players) p.score = 500;
  other.players[1].stats.unique = 4;
  const letters = new Set<string>();
  fire(other);
  for (let i = 0; i < 3; i++) { fire(other); assert.equal(other.phase, 'sudden'); letters.add(other.view(null).basta!.letter!); fire(other); assert.equal(other.phase, 'suddenEnd'); }
  fire(other);
  assert.equal(letters.size, 3);
  const [first] = other.standings();
  assert.deepEqual([other.phase, first.p.id, first.edge], ['podium', other.players[1].id, 'más palabras únicas']);
  other.destroy();
});

test('anular, terminar y sacar a alguien no dejan puntos a medias', () => {
  const room = start(4, 5);
  until(room, 'write');
  draft(room, 0, good(room)); until(room, 'round'); const after = scores(room);
  fire(room); until(room, 'write');
  const [thrower, letter] = [raw(room).r.thrower, raw(room).r.letter];
  draft(room, 1, good(room)); until(room, 'marks'); fire(room); fire(room);
  assert.notDeepEqual(scores(room), after);
  room.act(room.players[0], { type: 'annul' });
  assert.deepEqual([room.phase, scores(room), room.view(null).basta!.round, raw(room).r.thrower], ['toss', after, 2, thrower]);
  assert.notEqual(raw(room).r.letter, letter, 'sale otra letra');
  room.act(room.players[0], { type: 'kick', id: thrower === room.players[0].id ? room.players[1].id : thrower });
  assert.equal(room.players.length, 3);
  assert.ok(room.get(raw(room).r.thrower), 'lanza alguien que sigue en la sala');
  until(room, 'write');
  const gone = room.players[1];
  draft(room, 1, good(room)); draft(room, 2, good(room, 1)); until(room, 'marks');
  room.act(room.players[0], { type: 'kick', id: gone.id });
  assert.ok(!raw(room).r.gains.has(gone.id) && !raw(room).r.sheets.has(gone.id), 'su hoja ya no puntúa');
  assert.deepEqual(room.view(null).gone.map((p) => [p.id === gone.id, p.why]), [[false, 'sacado'], [true, 'sacado']]);
  room.act(room.players[0], { type: 'finish' });
  assert.equal(room.phase, 'podium');
  assert.deepEqual(scores(room), after.slice(0, 1).concat(after.slice(3)).slice(0, room.players.length));
  room.destroy();
});

test('se va alguien, sea cual sea el momento y aunque le tocara tirar o gritara: la partida sigue y todo lo que se ve tiene dueño', () => {
  for (const phase of ['toss', 'letter', 'write', 'stop', 'check', 'marks', 'round']) for (const role of ['tira', 'grita']) for (const how of ['sale', 'sacado']) {
    const room = start(4, 5);
    until(room, phase === 'toss' || phase === 'letter' ? 'toss' : 'write');
    const who = room.players.find((p) => p.id === (role === 'tira' ? raw(room).r.thrower : room.players[2].id))!, where = `${role} en ${phase} (${how})`;
    if (!['toss', 'letter', 'write'].includes(phase)) {
      // Una palabra que nadie conoce, para que haya votación.
      const odd = room.players.findIndex((p) => p !== who);
      room.players.forEach((_, i) => draft(room, i, good(room, i).map((w, k) => (k === 0 && i === odd ? `${raw(room).r.letter}xxyyzz` : w))));
      room.act(who, { type: 'basta', words: good(room, 3) });
    }
    until(room, phase);
    if (how === 'sale') room.quit(who.id); else room.act(room.players[0], { type: 'kick', id: who.id });
    // Quien manda no se saca a sí mismo.
    if (room.players.length === 4) { room.destroy(); continue; }
    const seen = () => { const v = room.view(room.players[0].id), known = [...v.players, ...v.gone].map((p) => p.id); for (const id of JSON.stringify(v.basta).match(/"[0-9a-f]{8}"/g) ?? []) assert.ok(known.includes(id.slice(1, -1)), `${where}: ${id} no tiene nombre`); return v; };
    seen();
    if (phase === 'toss') assert.ok(room.get(raw(room).r.thrower), 'tira alguien que está');
    // En la letra siguiente ya no queda nada suyo.
    until(room, 'round'); fire(room);
    assert.ok(!JSON.stringify(seen().basta).includes(who.id), where);
    until(room, 'podium');
    assert.deepEqual([room.view(null).forfeit, room.standings().map((x) => x.place).includes(1)], [false, true]);
    room.destroy();
  }
});

test('si el servidor se cae, la letra empieza otra vez con los puntos que había', () => {
  const room = start(3, 5);
  until(room, 'write'); draft(room, 0, good(room)); until(room, 'round'); fire(room);
  const before = scores(room);
  until(room, 'write'); draft(room, 1, good(room, 1)); until(room, 'marks'); fire(room);
  const copy = JSON.parse(JSON.stringify((room as any).saved));
  room.destroy();
  const back: R = Room.restore(copy, () => {});
  assert.deepEqual([back.game, back.phase, back.letters, scores(back)], ['basta', 'toss', 5, before]);
  assert.equal(back.view(null).basta!.thrower, '', 'unos segundos para que vuelvan');
  for (const p of back.players) back.setConnected(p, true);
  fire(back);
  assert.deepEqual([back.phase, back.view(null).basta!.round, back.view(null).basta!.used.length], ['toss', 2, 1]);
  back.destroy();
});

test('entre dos: si a una se le va la señal, la letra se para y nadie pierde su hoja; si no vuelve, gana la otra', async () => {
  const room: R = new Room('TEST', () => {});
  const [a, b] = ['A', 'B'].map((x) => room.join(x, null));
  room.act(a, { type: 'start', game: 'basta', letters: 3 } as Action);
  assert.deepEqual([room.phase, room.players.length, a.score], ['toss', 2, 0]);
  room.setConnected(b, false);
  assert.deepEqual([room.view(null).paused !== null, room.view(null).wait?.ids], [true, [b.id]]);
  room.setConnected(b, true);
  assert.deepEqual([room.view(null).paused, room.view(null).wait], [null, null]);
  room.setConnected(b, false);
  // Un minuto, que aquí son 120 milésimas.
  await wait(200);
  assert.deepEqual([room.phase, room.view(null).forfeit, room.standings().map((x) => [x.p.id, x.place])], ['podium', true, [[a.id, 1]]]);
  assert.deepEqual(room.view(null).gone.map((p) => [p.id, p.why]), [[b.id, 'tiempo']]);
  room.destroy();
});

test('20 partidas al azar con 12 personas: terminan, y los puntos cuadran', async () => {
  const wrong: string[] = [];
  await Promise.all(Array.from({ length: 20 }, async (_, k) => {
    const total = new Map<string, number>();
    let last = 0, rounds = 0;
    // Se mira cada cambio de la sala: preguntando cada tanto, con la máquina cargada se pasaría una ronda entera sin verla.
    const room: R = new Room('TEST', () => {
      const r = raw(room)?.r;
      if (room.phase !== 'round' || !r || last === r.key) return;
      last = r.key; rounds++;
      for (const [id, g] of r.gains) total.set(id, (total.get(id) ?? 0) + g.words + g.shout);
      for (const x of room.players) if (x.score !== (total.get(x.id) ?? 0)) wrong.push(`${x.name}: ${x.score} y sus palabras valen ${total.get(x.id) ?? 0}`);
    });
    for (let i = 0; i < 12; i++) room.join(`J${i}`, null);
    room.act(room.players[0], { type: 'start', game: 'basta', letters: 5 } as Action);
    const limit = Date.now() + 25000;
    for (let i = 0; Date.now() < limit && room.phase !== 'podium'; i++) {
      const b = raw(room);
      const p = room.players[Math.floor(Math.random() * room.players.length)];
      if (b.r && ['write', 'stop'].includes(room.phase)) {
        const words = good(room, Math.floor(Math.random() * 6)).map((w) => (Math.random() < 0.2 ? '' : Math.random() < 0.2 ? `${b.r.letter}zzxx${i % 3}` : w));
        if (Math.random() < 0.02) room.act(p, { type: 'basta', words: good(room, 3) }); else room.draft(p, { key: b.r.key, words });
      }
      const moves: Action[] = [{ type: 'toss' }, { type: 'object', value: i % 4, on: Math.random() < 0.8 }, { type: 'agree' }, { type: 'word', value: 'Alaska' }, { type: 'word', value: '' }];
      moves.forEach((m) => room.act(p, m));
      if (k < 4 && i === 300) room.act(room.players[0], { type: 'kick', id: room.players[5].id });
      if (i % 3 === 0) await wait(1);
    }
    assert.equal(room.phase, 'podium');
    assert.equal(rounds, 5, 'se miraron las cinco rondas');
    assert.equal(new Set(raw(room).used).size, raw(room).used.length);
    assert.equal(room.standings()[0].place, 1);
    room.destroy();
  }));
  assert.deepEqual(wrong, [], 'los puntos salen de las palabras');
});

test('en la tabla del grupo, los puntos de ¡Basta! no se comparan con los de las preguntas', () => {
  const row = (game_id: string, user_id: string, place: number, score: number, pack: string) => ({
    game_id, user_id, place, score, pack, asked: 0, right_: 0, steals: 0, bets_won: 0, fast: null, reflex: null, victims: {}, ended_at: '2026-12-26T00:00:00Z',
  });
  const people = [{ id: 'a', name: 'Ana' }, { id: 'b', name: 'Leo' }];
  const mix = groupTable(people, [row('2', 'a', 1, 4200, 'basta'), row('2', 'b', 2, 100, 'basta'), row('1', 'b', 1, 640, 'mundo'), row('1', 'a', 2, 300, 'mundo')]);
  assert.deepEqual(mix.records.find((r) => r.kind === 'puntos'), { game: 'preguntas', kind: 'puntos', id: 'b', value: 640 });
  assert.deepEqual([mix.games, mix.rows.map((r) => [r.id, r.wins, r.best])], [2, [['a', 1, 300], ['b', 1, 640]]], 'una victoria cada quien y una a una: van por el nombre');
  const alone = groupTable(people, [row('2', 'a', 1, 4200, 'basta'), row('2', 'b', 2, 100, 'basta')]);
  assert.equal(alone.records.find((r) => r.kind === 'puntos')!.value, 4200);
});
