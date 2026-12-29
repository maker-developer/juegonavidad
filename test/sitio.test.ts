import assert from 'node:assert/strict';
import { mkdtemp, readFile, writeFile } from 'node:fs/promises';
import { createServer, request } from 'node:http';
import type { AddressInfo } from 'node:net';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { after, before, test } from 'node:test';
import vm from 'node:vm';
import express, { type Request, type Response } from 'express';
import { Server } from 'socket.io';
import { io as connect } from 'socket.io-client';
const { buildOf, doors, evict, ipOf, SHORT, stayAwake } = await import('../server/sitio.ts');
const { Accounts } = await import('../server/cuentas.ts');
const { openDb } = await import('../server/db.ts');

const HOME = 'juego.test', OLD = 'vieja.test';
const page = await readFile('client/index.html', 'utf8'), bye = await readFile('client/mudanza.html', 'utf8'), sw = await readFile('client/public/sw.js', 'utf8');
const dist = await mkdtemp(path.join(tmpdir(), 'sitio-'));
await writeFile(path.join(dist, 'index.html'), page);
await writeFile(path.join(dist, 'mudanza.html'), bye.replaceAll('/src/horno/', '/assets/').replaceAll('/src/', '/assets/'));
await writeFile(path.join(dist, 'privacidad.html'), 'privacidad');
await writeFile(path.join(dist, 'sw.js'), sw);

const db = (await openDb('memoria'))!;
const mails = new Map<string, string>();
// `http`: la mudanza se dice. `closed`: aún no, que es como sale. `plain`: sin dominio propio.
const app = express(), shut = express(), bare = express();
const http = createServer(app), closed = createServer(shut), plain = createServer(bare), io = new Server(closed);
const accounts = new Accounts(db, io, { photo: () => null, room: () => undefined, rooms: () => [], mail: { send: async (to, code) => { mails.set(to, code); } }, google: null, base: `https://${HOME}` });
const game = (code: string) => (code === 'KMPT' ? 'El impostor' : undefined);
const moved: Record<string, (host?: string) => boolean> = {};
before(async () => {
  await accounts.start();
  const o = { dist, old: `https://${OLD}`, pass: (q: Request) => accounts.pass(q), arrive: (q: Request, r: Response, p: string) => accounts.arrive(q, r, p), game };
  for (const [name, a, more] of [['open', app, { home: `https://${HOME}`, open: true }], ['closed', shut, { home: `https://${HOME}` }], ['plain', bare, {}]] as const) {
    a.set('trust proxy', 1);
    moved[name] = doors(a, { ...o, ...more }).moved;
    accounts.routes(a);
    a.use((_req, res) => { res.send('otra cosa'); });
  }
  io.on('connection', (s) => { if (moved.closed(s.handshake.headers.host)) evict(s); });
  await Promise.all([http, closed, plain].map((h) => new Promise<void>((ok) => h.listen(0, ok))));
});
after(() => { io.close(); http.close(); plain.close(); setTimeout(() => process.exit(), 200).unref(); });
/** La página del juego, con la dirección ya puesta. */
const isGame = (r: { body: string }, at = `https://${HOME}`) => r.body.includes('id="root"') && r.body.includes(`og:url" content="${at}/"`) && !r.body.includes('casa.invalid');

interface Got { status: number; to?: string; body: string; headers: Record<string, any> }
/** `fetch` no deja elegir la dirección por la que se llama; esto sí. */
const ask = (host: string, url: string, o: { cookie?: string; ip?: string; ua?: string; method?: string; json?: object; server?: typeof http } = {}) => new Promise<Got>((ok, no) => {
  const q = request({
    port: ((o.server ?? http).address() as AddressInfo).port, path: url, method: o.method ?? 'GET',
    headers: { host, 'x-forwarded-for': o.ip ?? '81.2.3.4', 'user-agent': o.ua ?? 'móvil', ...(o.cookie ? { cookie: o.cookie } : {}), ...(o.json ? { 'content-type': 'application/json' } : {}) },
  }, (r) => { let body = ''; r.on('data', (d) => { body += d; }); r.on('end', () => ok({ status: r.statusCode!, to: r.headers.location, body, headers: r.headers })); });
  q.on('error', no); q.end(o.json && JSON.stringify(o.json));
});
const cookieOf = (r: Got) => (r.headers['set-cookie'] as string[] | undefined)?.find((c) => c.startsWith('sesion='))?.split(';')[0] ?? '';

test('cada dirección lleva a su sitio', async () => {
  for (const server of [http, closed]) {
    const r = await ask(HOME, '/', { server });
    assert.ok(isGame(r));
    assert.equal(r.headers['strict-transport-security'], 'max-age=31536000');
    assert.ok(r.headers['x-sabichoso'], 'sin la marca, el teléfono que lo tiene guardado no la aceptaría');
    const www = await ask(`www.${HOME}`, '/KMPT?x=1', { server });
    assert.deepEqual([www.status, www.to], [301, `https://${HOME}/KMPT?x=1`]);
    for (const [url, to] of [['/', '/tv'], ['/kmpt', '/tv/kmpt'], ['/KMPT/', '/tv/KMPT'], ['/loquesea/raro', '/tv']]) {
      const tv = await ask(`tv.${HOME}`, url, { server });
      assert.deepEqual([tv.status, tv.to], [302, `https://${HOME}${to}`], url);
    }
    // Una dirección que no se conoce (la del wifi, una de prueba) juega como siempre.
    assert.ok(isGame(await ask('192.168.1.5:3000', '/', { server })));
  }
});

const PAGES = ['/', '/index.html', '/?sala=KMPT', '/KMPT', '/@ana49', '/tv', '/tv/KMPT', '/?chat=7'];
test('la dirección vieja ya no abre el juego, y no dice adónde se fue', async () => {
  const server = closed;
  for (const url of PAGES) {
    const r = await ask(OLD, url, { server });
    assert.equal(r.status, 200, url);
    assert.match(r.body, /Sabichoso ya no está disponible en esta dirección/, url);
    assert.match(r.body, /Muy pronto te decimos dónde/, url);
    assert.ok(r.headers['x-sabichoso']);
    assert.ok(!/id="root"|<!--\/?(abierta|cerrada)|<a |localStorage|mudanza\?/.test(r.body), url);
  }
  // Ni rastro de la nueva, por ninguna puerta.
  for (const url of [...PAGES, '/mudanza?a=%2F', '/mudanza.html', '/llegada?a=%2F', '/entrar/google', '/privacidad', '/privacidad.html', '/piezas', '/sw.js', '/api/x', '/loquesea']) {
    const r = await ask(OLD, url, { server });
    assert.ok(!JSON.stringify([r.body, r.headers]).includes(HOME), url);
  }
  assert.deepEqual([moved.closed(OLD), moved.open(OLD.toUpperCase()), moved.closed(HOME), moved.closed(undefined), moved.plain(OLD)], [true, true, false, false, false]);
  // Tampoco sale en los buscadores hasta que se diga.
  assert.equal((await ask(HOME, '/', { server })).headers['x-robots-tag'], 'noindex');
  assert.equal((await ask(HOME, '/')).headers['x-robots-tag'], undefined);
});

test('en la vieja no se juega: a quien lo tenía abierto se le cambia la pantalla', async () => {
  const port = (closed.address() as AddressInfo).port;
  const heard = async (host: string) => {
    const s = connect(`http://127.0.0.1:${port}`, { transports: ['websocket'], extraHeaders: { host }, forceNew: true, reconnection: false }), got: [string, unknown?][] = [];
    s.onAny((name: string, d: unknown) => got.push([name, d]));
    await new Promise<void>((ok, no) => { s.on('connect', () => setTimeout(ok, 80)); s.on('connect_error', no); });
    s.close();
    return got;
  };
  assert.deepEqual(await heard(HOME), []);
  // El segundo es para el juego publicado antes, que no conoce el primero.
  assert.deepEqual(await heard(OLD), [['mudanza', undefined], ['estado', { phase: 'lobby' }]]);
  for (const server of [http, closed]) for (const url of ['/api/entrar', '/api/codigo', '/api/fallo', '/']) assert.equal((await ask(OLD, url, { method: 'POST', server })).status, 410, url);
});

test('en la vieja, el teléfono se queda solo con las piezas de esa pantalla', async () => {
  for (const server of [http, closed]) {
    const [shown, list] = [(await ask(OLD, '/', { server })).body, JSON.parse((await ask(OLD, '/piezas', { server })).body) as string[]];
    assert.ok(list.length >= 3 && list.every((u) => u.startsWith('/assets/')), list.join());
    // La misma cuenta que hace sw.js antes de guardarla: si faltara una, no la guardaría.
    assert.deepEqual([...new Set(shown.match(/\/assets\/[\w.-]+/g))], list);
    for (const url of ['/assets/x.js', '/icono-180.png', '/manifest.webmanifest']) assert.equal((await ask(OLD, url, { server })).body, 'otra cosa', url);
    // El que abre sin señal es el mismo, avisado de que ahí ya no hay juego.
    const worker = await ask(OLD, '/sw.js', { server });
    assert.match(worker.headers['content-type'], /javascript/);
    assert.equal(worker.body, sw.replace('const MOVED = false;', 'const MOVED = true;'));
    assert.notEqual(worker.body, sw);
  }
});

test('cuando se diga, la vieja enseña la nueva', async () => {
  for (const url of PAGES) {
    const r = await ask(OLD, url);
    assert.match(r.body, /<b class="placa" id="nueva">juego\.test<\/b>/, url);
    assert.match(r.body, /<a class="boton" id="ir" href="https:\/\/juego\.test\/">Entrar<\/a>/, url);
    assert.ok(!/Muy pronto|casa\.invalid|<!--\/?(abierta|cerrada)/.test(r.body), url);
  }
  assert.equal((await ask(OLD, '/entrar/google')).to, `https://${HOME}/entrar/google`);
});

test('con una hora puesta, la vieja enseña la nueva hasta entonces y después no enseña nada', async () => {
  const real = Date.now, until = real() + 3_600_000, site = express(), server = createServer(site);
  const { gone } = doors(site, { dist, home: `https://${HOME}`, old: `https://${OLD}`, open: true, until, pass: async () => 'pase', arrive: async () => {}, game });
  site.use((_req, res) => { res.send('otra cosa'); });
  await new Promise<void>((ok) => server.listen(0, ok));
  assert.equal(gone(), false);
  for (const url of PAGES) {
    const { body } = await ask(OLD, url, { server });
    assert.match(body, /<b class="placa" id="nueva">juego\.test<\/b>/, url);
    assert.ok(body.includes(`<p id="hasta" data-fin="${until}">Este enlace deja de funcionar`), url);
    assert.ok(!/ya no está disponible|Muy pronto te|<!--\/?(abierta|cerrada|hasta|siempre)/.test(body), url);
  }
  Date.now = () => until;
  try {
    assert.equal(gone(), true);
    for (const url of PAGES) {
      const r = await ask(OLD, url, { server });
      // Sin error y con la marca: si no, el teléfono que la tenía guardada sacaría su copia.
      assert.deepEqual([r.status, r.headers['x-sabichoso'], r.headers['cache-control']], [200, '1', 'no-store'], url);
      assert.equal(r.body.replace(/<[^>]*>/g, ''), '', url);
    }
    for (const [url, method] of [['/mudanza?a=%2F'], ['/entrar/google'], ['/privacidad'], ['/assets/x.js'], ['/manifest.webmanifest'], ['/api/codigo', 'POST'], ['/', 'POST']]) assert.equal((await ask(OLD, url, { server, method })).status, 410, url);
    for (const url of [...PAGES, '/mudanza?a=%2F', '/entrar/google', '/piezas', '/sw.js', '/loquesea']) { const r = await ask(OLD, url, { server }); assert.ok(!JSON.stringify([r.body, r.headers]).includes(HOME), url); }
    assert.equal((await ask(OLD, '/piezas', { server })).body, '[]');
    // La nueva sigue igual, y se encuentra buscándola.
    const now = await ask(HOME, '/', { server });
    assert.ok(isGame(now));
    assert.equal(now.headers['x-robots-tag'], undefined);

    // Lo que el teléfono guardó para abrir sin señal se borra, y quien lo borra se va también.
    const on: Record<string, (e: { waitUntil(p: Promise<unknown>): void }) => void> = {}, did: string[] = [], wait: Promise<unknown>[] = [];
    vm.runInNewContext((await ask(OLD, '/sw.js', { server })).body, {
      caches: { keys: async () => ['sabichoso-2', 'mudanza'], delete: async (k: string) => did.push(`borra ${k}`) },
      self: {
        addEventListener: (name: string, f: () => void) => { on[name] = f; }, skipWaiting: () => did.push('entra ya'), registration: { unregister: async () => did.push('se va') },
        clients: { claim: async () => did.push('toma las ventanas'), matchAll: async () => [{ url: '/KMPT', navigate: async (u: string) => did.push(`recarga ${u}`) }, { url: '/sin-navigate' }] },
      },
    });
    for (const name of ['install', 'activate']) on[name]({ waitUntil: (p) => { wait.push(p); } });
    await Promise.all(wait);
    assert.deepEqual(did, ['entra ya', 'borra sabichoso-2', 'borra mudanza', 'toma las ventanas', 'recarga /KMPT', 'se va']);
  } finally { Date.now = real; server.close(); }
});

test('la hora del apagado se dice con el reloj de cada quien, y pasada esa hora la copia guardada tampoco enseña nada', () => {
  const script = /<!--hasta--><script>([\s\S]+?)<\/script>/.exec(bye)![1], zone = process.env.TZ;
  const says = (at: string, now: string, tz: string) => {
    process.env.TZ = tz;
    class Clock extends Date { constructor(...a: [number]) { super(...(a.length ? a : [Date.parse(now)] as [number])); } }
    const p = { innerHTML: '', getAttribute: () => String(Date.parse(at)) }, body = { innerHTML: 'la casa', style: {} }, checks: (() => void)[] = [];
    vm.runInNewContext(script, { Date: Clock, setInterval: (f: () => void) => checks.push(f), document: { title: 'Sabichoso', body, documentElement: { style: {} }, getElementById: () => p, querySelector: () => ({}), addEventListener: (_n: string, f: () => void) => checks.push(f) } });
    assert.equal(checks.length, 2);
    return body.innerHTML && p.innerHTML.replace(/^Este enlace deja de funcionar <b>(.+)<\/b>\.$/, '$1');
  };
  const at = '2027-03-10T00:00-05:00';
  try {
    for (const [now, tz, text] of [
      ['2027-03-09T02:30-05:00', 'America/Bogota', 'hoy a las 12 de la noche'], ['2027-03-09T23:59-05:00', 'America/Bogota', 'hoy a las 12 de la noche'],
      ['2027-03-08T20:00-05:00', 'America/Bogota', 'mañana a las 12 de la noche'], ['2027-03-05T20:00-05:00', 'America/Bogota', 'el martes a las 12 de la noche'],
      ['2027-03-09T08:00-06:00', 'America/Mexico_City', 'hoy a las 11 de la noche'], ['2027-03-09T08:00-04:00', 'America/Caracas', 'mañana a la 1 de la madrugada'],
      ['2027-03-09T08:30+01:00', 'Europe/Madrid', 'mañana a las 6 de la mañana'], ['2027-03-10T05:59+01:00', 'Europe/Madrid', 'hoy a las 6 de la mañana'],
      ['2027-03-10T00:00-05:00', 'America/Bogota', ''], ['2027-05-01T10:00-05:00', 'America/Bogota', ''],
    ]) assert.equal(says(at, now, tz), text, `${now} ${tz}`);
    for (const [hour, text] of [['12:00', 'hoy a las 12 del mediodía'], ['13:05', 'hoy a la 1:05 de la tarde'], ['20:30', 'hoy a las 8:30 de la noche']]) assert.equal(says(`2027-03-10T${hour}-05:00`, '2027-03-10T07:00-05:00', 'America/Bogota'), text);
  } finally { if (zone === undefined) delete process.env.TZ; else process.env.TZ = zone; }
});

test('sin dominio propio no hay mudanza', async () => {
  const server = plain;
  assert.ok(isGame(await ask(OLD, '/', { server }), `http://${OLD}`));
  assert.match((await ask(OLD, '/KMPT', { server })).body, /og:title" content="El impostor en la sala KMPT"/);
  assert.equal((await ask(OLD, '/mudanza?a=/x', { server })).to, '/');
  assert.equal((await ask(OLD, '/', { server })).headers['strict-transport-security'], undefined);
});

test('se llega a la nueva con la cuenta abierta, una sola vez y solo en ese aparato', async () => {
  const email = 'ana@prueba.test';
  await ask(HOME, '/api/codigo', { method: 'POST', json: { email } });
  const cookie = cookieOf(await ask(HOME, '/api/entrar', { method: 'POST', json: { email, code: mails.get(email), name: 'Ana' } }));
  assert.ok(cookie);
  const leave = async () => { const r = await ask(OLD, '/mudanza?a=%2F%3Fchat%3D7', { cookie }); assert.match(r.to!, new RegExp(`^https://${HOME}/llegada\\?p=[\\w-]{43}&a=`)); assert.equal(r.headers['cache-control'], 'no-store'); return new URL(r.to!); };
  const go = (u: URL, o = {}) => ask(HOME, u.pathname + u.search, o);

  const first = await leave();
  const r = await go(first);
  assert.deepEqual([r.status, r.to], [302, '/?chat=7']);
  const mine = cookieOf(r);
  assert.ok(mine && mine !== cookie, 'cada dirección tiene su sesión');
  assert.match(r.headers['set-cookie'][0], /Secure; SameSite=Lax/);
  assert.equal(cookieOf(await go(first)), '', 'el mismo pase no vale dos veces');
  assert.equal(cookieOf(await go(await leave(), { ip: '9.9.9.9' })), '', 'en otra casa no vale');
  assert.equal(cookieOf(await go(await leave(), { ua: 'otro' })), '', 'en otro teléfono no vale');
  assert.equal(cookieOf(await go(await leave(), { cookie: mine })), '', 'quien ya entró se queda como está');
  assert.equal(cookieOf(await ask(HOME, '/llegada?a=/')), '');
  const real = Date.now;
  const late = await leave();
  Date.now = () => real() + 61_000;
  try { assert.equal(cookieOf(await go(late)), '', 'caduca al minuto'); } finally { Date.now = real; }

  // Sin cuenta se llega igual, sin pase.
  assert.equal((await ask(OLD, '/mudanza?a=%2FKMPT')).to, `https://${HOME}/KMPT`);
  // Nadie puede usarlo para mandar a otro sitio.
  for (const bad of ['//malo.test', '/\\malo.test', 'https://malo.test', '/a\nb', 'x']) {
    assert.equal((await ask(OLD, `/mudanza?a=${encodeURIComponent(bad)}`)).to, `https://${HOME}/`, bad);
    assert.equal((await ask(HOME, `/llegada?a=${encodeURIComponent(bad)}`)).to, '/', bad);
  }
});

/** Alguien toca «Entrar con Google» en la nueva. `asked`: adónde se le dijo a Google que volviera. `url`: con lo que vuelve. */
async function google(back?: string) {
  const uris: string[] = [], who = { aud: 'cliente', iss: 'https://accounts.google.com', exp: Date.now() / 1000 + 60, sub: '77', email: 'eva@prueba.test', email_verified: true, given_name: 'Eva' };
  const site = express(), server = createServer(site);
  const more = new Accounts(db, io, { photo: () => null, room: () => undefined, rooms: () => [], base: `https://${HOME}`, back, google: { id: 'cliente', secret: 'clave', exchange: async (_code, uri) => { uris.push(uri); return who; } } });
  site.set('trust proxy', 1);
  const { page } = doors(site, { dist, home: `https://${HOME}`, old: `https://${OLD}`, pass: async () => '', arrive: async () => {}, game });
  more.routes(site);
  site.use(page);
  await new Promise<void>((ok) => server.listen(0, ok));
  const go = await ask(HOME, '/entrar/google', { server }), to = new URL(go.to!), state = to.searchParams.get('state')!;
  return { server, uris, state, asked: to.searchParams.get('redirect_uri'), cookie: (go.headers['set-cookie'] as string[])[0].split(';')[0], url: `/entrar/google/vuelta?${new URLSearchParams({ state, code: 'x' })}` };
}

test('entrar con Google en la nueva cuando Google todavía devuelve a la vieja', async () => {
  const back = `https://${OLD}`, { server, uris, state, asked, cookie, url } = await google(back);
  assert.equal(asked, `${back}/entrar/google/vuelta`);
  const via = await ask(OLD, url, { server });
  assert.equal(via.to, `https://${HOME}${url}`);
  const done = await ask(HOME, url, { server, cookie });
  assert.equal(done.to, '/?cuenta=si');
  assert.ok(cookieOf(done));
  assert.deepEqual(uris, [`${back}/entrar/google/vuelta`], 'Google exige la misma que se le dijo al pedirlo');
  // Con un estado inventado no se averigua cuál es la nueva, y sin la cookie no se entra.
  for (const bad of ['', 'x', `x.${'a'.repeat(43)}`, `${state}a`, `x.${'ñ'.repeat(43)}`]) {
    const r = await ask(OLD, `/entrar/google/vuelta?${new URLSearchParams({ state: bad, code: 'x' })}`, { server });
    assert.equal(r.to, '/?cuenta=no', bad);
    assert.ok(!JSON.stringify([r.body, r.headers]).includes(HOME), bad);
  }
  assert.equal((await ask(HOME, url, { server })).to, '/?cuenta=no');
  server.close();
});

test('entrar con Google cuando ya devuelve a la nueva', async () => {
  // Al terminar, esa variable se vacía o se iguala a la oficial: en Render no siempre se puede borrar.
  for (const back of [undefined, '', `https://${HOME}`, `https://${HOME}/`]) {
    const { server, uris, asked, cookie, url } = await google(back);
    assert.equal(asked, `https://${HOME}/entrar/google/vuelta`, String(back));
    const done = await ask(HOME, url, { server, cookie });
    assert.equal(done.to, '/?cuenta=si', String(back));
    assert.ok(cookieOf(done));
    assert.deepEqual(uris, [asked]);
    server.close();
  }
});

test('el servidor se visita a sí mismo para no dormirse, aunque una visita falle', async () => {
  const seen: string[] = [];
  const server = createServer((req, res) => { seen.push(req.url!); if (seen.length === 1) req.socket.destroy(); else res.end('ok'); });
  await new Promise<void>((ok) => server.listen(0, ok));
  stayAwake(`http://localhost:${(server.address() as AddressInfo).port}`, 20);
  for (let i = 0; i < 100 && seen.length < 3; i++) await new Promise((ok) => setTimeout(ok, 20));
  assert.ok(seen.length >= 3, 'sigue intentándolo');
  assert.deepEqual([...new Set(seen)], ['/salud']);
  server.close();
});

test('los avisos llegan también a los teléfonos de la vieja mientras enseña la nueva; cuando se apaga, solo a los de la nueva', async () => {
  const sent: string[] = [];
  let only: string | null = null;
  const more = new Accounts(db, io, { photo: () => null, room: () => undefined, rooms: () => [], google: null, base: `https://${HOME}`, only: () => only, push: (async (sub: { endpoint: string }) => { sent.push(sub.endpoint.split('/').pop()!); }) as any });
  await more.start();
  const [{ id }] = await db.query('select id from users limit 1');
  // La tercera se activó antes de que se apuntara desde dónde.
  for (const [name, site] of [['nueva', HOME], ['vieja', OLD], ['antigua', null]]) await db.query('insert into pushes (endpoint, user_id, keys, site) values ($1, $2, $3, $4)', [`https://fcm.googleapis.com/${name}`, id, { p256dh: 'x', auth: 'y' }, site]);
  const send = async () => { sent.length = 0; await (more as any).push(id, { title: 'Hola' }, 60); return sent.sort(); };
  assert.deepEqual(await send(), ['antigua', 'nueva', 'vieja']);
  only = HOME;
  assert.deepEqual(await send(), ['nueva']);
  await db.query('delete from pushes');
});

test('se sabe qué versión hay publicada y de dónde llega cada quien', async () => {
  assert.equal(await buildOf(dist), '', 'sin construir no hay versión, y nadie recarga nada');
  assert.equal(await buildOf(path.join(dist, 'no-existe')), '');
  const other = await mkdtemp(path.join(tmpdir(), 'version-'));
  await writeFile(path.join(other, 'index.html'), '<script type="module" crossorigin src="/assets/index-Ab_9-Zk2.js"></script>');
  assert.equal(await buildOf(other), 'index-Ab_9-Zk2');
  // La página lee la suya de su propio archivo: si las dos cuentas no dieran lo mismo, se recargaría sin parar.
  assert.equal((/index-[\w-]+/.exec(`https://${HOME}/assets/index-Ab_9-Zk2.js`) ?? [])[0], 'index-Ab_9-Zk2');
  assert.match(await readFile('client/src/fallos.ts', 'utf8'), /build = \(\/index-\[\\w-\]\+\/\.exec/);

  // La última parada es la misma para todos: vale la primera.
  assert.equal(ipOf({ headers: { 'x-forwarded-for': '81.2.3.4, 104.16.0.9, 10.2.0.1' }, ip: '10.2.0.1' }), '81.2.3.4');
  assert.equal(ipOf({ headers: { 'cf-connecting-ip': '81.2.3.4', 'x-forwarded-for': '6.6.6.6, 81.2.3.4' } }), '81.2.3.4', 'lo que escriba quien llama no cuenta');
  assert.equal(ipOf({ headers: {}, ip: '192.168.1.7' }), '192.168.1.7');
  assert.equal(ipOf({ headers: {}, address: '::1' }), '::1');
});

test('los enlaces cortos', async () => {
  const room = await ask(HOME, '/kmpt');
  assert.match(room.body, /og:title" content="El impostor en la sala KMPT"/);
  assert.match(room.body, /og:image" content="https:\/\/juego\.test\/tarjeta\.jpg"/);
  assert.equal(room.headers['x-robots-tag'], 'noindex');
  assert.match((await ask(HOME, '/BCDF')).body, /og:title" content="Sabichoso"/, 'una sala que ya no está no dice nada');
  assert.match((await ask(HOME, '/@ana_49')).body, /og:title" content="@ana_49 en Sabichoso"/);
  assert.equal((await ask(HOME, '/tv')).headers['x-robots-tag'], undefined);
  assert.equal((await ask(HOME, '/privacidad')).body, 'privacidad');

  // La misma cuenta está escrita en tres sitios: el servidor, la página y el que abre sin señal.
  const [inPage, inSw] = [page, sw].map((t) => { const m = /\/(\^\\\/\(\?:\(tv\).+?\$)\/i/.exec(t); assert.ok(m); return new RegExp(m[1], 'i'); });
  const yes = ['/KMPT', '/kmpt/', '/@ana', '/@ana_49', '/tv', '/tv/', '/tv/KMPT', '/TV/kmpt/', '/vivo/x7k2mq9b', '/vivo/x7k2mq9b/'], no = ['/vivo', '/vivo/x7k2', '/vivo/x7k2mq9b2', '/vivo/x7k2-q9b', '/', '/casa', '/KMP', '/KMPTS', '/@an', '/@ana-x', '/tv/casa', '/tvx', '/sw.js', '/assets/KMPT', '/piezas', '/salud'];
  for (const re of [SHORT, inPage, inSw]) { for (const p of yes) assert.ok(re.test(p), p); for (const p of no) assert.ok(!re.test(p), p); }
});

test('la página traduce el enlace corto y guarda lo que trae quien viene de la vieja', () => {
  const script = /<script>([\s\S]+?)<\/script>/.exec(page)![1];
  const open = (url: string, already: Record<string, string> = {}) => {
    const u = new URL(url, `https://${HOME}`), kept = { ...already };
    let shown: string | null = null;
    vm.runInNewContext(script, {
      location: { pathname: u.pathname, search: u.search, hash: u.hash }, history: { state: null, replaceState: (_s: unknown, _t: string, to: string) => { shown = to; } }, decodeURIComponent, JSON,
      localStorage: { getItem: (k: string) => kept[k] ?? null, setItem: (k: string, v: string) => { kept[k] = v; } },
    });
    return { shown, kept };
  };
  for (const [url, to] of [['/KMPT', '/?sala=KMPT'], ['/@ana49', '/?amigo=ana49'], ['/tv', '/?tv'], ['/tv/kmpt/', '/?tv&sala=kmpt'], ['/KMPT?ya', '/?sala=KMPT&ya'], ['/vivo/x7k2mq9b', '/?vivo=x7k2mq9b'], ['/', null], ['/?sala=KMPT', null], ['/?chat=7#m=minutos=30', '/?chat=7']]) assert.equal(open(url!).shown, to, url!);

  // De una punta a otra: lo que empaqueta la dirección vieja es lo que abre la nueva.
  const had = { usadas: JSON.stringify(['Kf9k29FRUv', '_gg2z7pHCJ', 'Qdom4YK-uO']), sonido: 'no', minutos: '30', perfil: '{"name":"Ana"}', sala: '{"code":"KMPT","token":"secreto"}' } as Record<string, string>;
  const link = { href: '', focus() {} }, plate = { textContent: HOME };
  vm.runInNewContext(/<script>([\s\S]+?)<\/script>/.exec(bye)![1], {
    location: { pathname: '/', search: '' }, encodeURIComponent, JSON, navigator: { userAgent: '' }, window: {},
    document: { documentElement: { className: '' }, getElementById: (id: string) => (id === 'ir' ? link : plate), addEventListener() {} }, localStorage: { getItem: (k: string) => had[k] ?? null },
  });
  assert.match(link.href, /^\/mudanza\?a=%2F#m=/);
  assert.ok(!/secreto|Ana/.test(link.href), 'ni el puesto ni el nombre viajan en el enlace');
  const { kept } = open(`/${link.href.slice(link.href.indexOf('#'))}`, { minutos: '60' });
  assert.deepEqual(kept, { usadas: had.usadas, sonido: 'no', minutos: '60' }, 'lo que ya había en la nueva no se toca');
  assert.deepEqual(open('/#m=sala=x&cuenta=y&perfil=z').kept, {}, 'nada fuera de la lista');
});
