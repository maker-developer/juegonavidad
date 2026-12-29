import { readFile } from 'node:fs/promises';
import path from 'node:path';
import type { IncomingHttpHeaders } from 'node:http';
import type { Express, NextFunction, Request, Response } from 'express';
import type { Socket } from 'socket.io';
import { listed } from '../shared/texto.ts';

/*
 * Por dónde se entra. El juego tiene una dirección oficial, `PUBLIC_URL`, y las demás dependen de ella. Si fuera ejemplo.com:
 *
 *   ejemplo.com          el juego.
 *   ejemplo.com/KMPT     una sala.
 *   ejemplo.com/@ana49   una persona, para agregarla.
 *   ejemplo.com/vivo/x7k2mq9b   una partida en vivo, para mirarla.
 *   ejemplo.com/tv       la pantalla de la TV. Con /tv/KMPT, ya en esa sala.
 *   tv.ejemplo.com       lo mismo, fácil de escribir con el mando.
 *   www.ejemplo.com      el juego.
 *   la del alojamiento   ya no abre el juego: dice que se mudó (`client/mudanza.html`).
 *
 * En la vieja, quien entra ve esa pantalla y quien tenía el juego abierto pasa a ella solo (`evict`).
 * No dice adónde: ni en la pantalla, ni en su código, ni mandando a nadie. Con `MUDANZA=abierta` enseña la nueva y un
 * botón que lleva a ella con la cuenta abierta y lo que ese aparato recordaba.
 * Con una fecha, `MUDANZA=2027-01-31T00:00-05:00`, la enseña hasta entonces. Después la vieja queda en blanco para siempre.
 *
 * Sin `PUBLIC_URL` (la laptop de la casa, las pruebas) no hay mudanza: solo quedan los enlaces cortos.
 */

/** Las salas se llaman con cuatro consonantes: ningún enlace se confunde con una palabra. */
const CODE = '[bcdfghjklmnpqrstvwxz]{4}';
/** Los enlaces cortos. La misma cuenta la hacen `client/index.html`, que los traduce, y `sw.js`, que los abre sin señal. */
export const SHORT = new RegExp(`^/(?:(tv)(?:/(${CODE}))?|@(\\w{3,20})|(${CODE})|vivo/([a-z0-9]{8}))/?$`, 'i');
const ROOM = new RegExp(`^/${CODE}/?$`, 'i');
/** Lo que se abre en la barra de direcciones. */
const isPage = (p: string) => p === '/' || p === '/index.html' || SHORT.test(p);
/** Solo se manda a un sitio de aquí dentro. */
const inside = (v: unknown) => (typeof v === 'string' && /^\/(?![/\\])[\x21-\x7e]{0,400}$/.test(v) ? v : '/');
/** Los nombres los escribe la gente: dentro de la página no pueden ser otra cosa que texto. */
const plain = (s: string) => s.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
/** Las páginas no llevan escrita la dirección, que el código es público: dicen esto y se cambia al mandarlas. */
const HERE = 'https://casa.invalid';

/**
 * Desde qué dirección de internet llega alguien. Delante del juego hay varias paradas, y la última es la misma para todo el mundo:
 * la de verdad la apunta la primera, en `cf-connecting-ip` y al principio de la lista de `x-forwarded-for`.
 */
export const ipOf = (r: { headers: IncomingHttpHeaders; ip?: string; address?: string }): string =>
  String(r.headers['cf-connecting-ip'] ?? r.headers['x-forwarded-for'] ?? r.ip ?? r.address ?? '').split(',')[0].trim();

/** Qué versión está publicada: la huella que lleva el archivo del juego. Vacía si todavía no se ha construido. */
export const buildOf = async (dist: string) =>
  /\/assets\/(index-[\w-]+)\.js/.exec(await readFile(path.join(dist, 'index.html'), 'utf8').catch(() => ''))?.[1] ?? '';

interface Options {
  /** Donde quedan las páginas ya construidas. */
  dist: string;
  /** La dirección oficial, `https://ejemplo.com`. */
  home?: string;
  /** La que da el alojamiento. */
  old?: string;
  /** ¿Puede decir la vieja cuál es la nueva? */
  open?: boolean;
  /** Cuándo se apaga la vieja, en milisegundos. */
  until?: number;
  /** Un pase para llegar con la cuenta abierta. Vacío si aquí no la tiene. */
  pass(req: Request): Promise<string>;
  /** Abre la cuenta de quien trae un pase. */
  arrive(req: Request, res: Response, pass: string): Promise<void>;
  /** A qué se juega en esa sala. */
  game(code: string): string | undefined;
  /** La partida que cualquiera puede mirar con ese enlace, y quiénes juegan. */
  live?(id: string): { game: string; people: string[] } | undefined;
}
interface Doors {
  /** ¿Es la dirección vieja, donde ya no se juega? */
  moved(host?: string): boolean;
  /** ¿Se apagó ya del todo? */
  gone(): boolean;
  /** Manda la página del juego. */
  page(req: Request, res: Response, next: NextFunction): void;
}

/**
 * Quien tiene el juego abierto en la vieja pasa a ver la pantalla de la mudanza, toque o no toque algo. Es por dos caminos:
 * este, por su conexión, y sw.js, que además borra lo que el teléfono tenía guardado para abrir sin señal.
 */
export function evict(s: Socket) {
  const go = () => {
    s.emit('mudanza');
    // El juego publicado antes de la mudanza no conoce ese aviso. Ante una sala que no se puede pintar se recarga solo (`Rescue`, en main.tsx).
    s.emit('estado', { phase: 'lobby' });
  };
  go();
  // Si la página aún se estaba pintando, no lo oyó.
  const again = setInterval(go, 1500);
  s.on('disconnect', () => clearInterval(again));
}

/**
 * En su plan gratis, el alojamiento apaga el servidor a los 15 minutos sin visitas: quien entra después espera casi un minuto
 * delante de una pantalla que no es nuestra. Por eso el juego se visita a sí mismo, por su dirección de fuera.
 * Cada 5 minutos, para que dos visitas perdidas no lo duerman. `/salud` no toca la base de datos, que sigue descansando.
 */
export function stayAwake(home: string, every = 5 * 60_000) {
  setInterval(() => void fetch(new URL('/salud', home), { signal: AbortSignal.timeout(20_000) }).then((r) => r.text()).catch(() => {}), every).unref();
}

/**
 * La vieja, ya apagada: ni una letra. Va con la marca del juego (`X-Sabichoso`) y sin error, porque un teléfono que lo tenía
 * guardado, si no la ve, saca su copia (`ours`, en sw.js).
 */
const BLANK = '<!doctype html><html lang="es"><meta charset="utf-8"><title></title></html>';
/** Y lo que ese teléfono tenía guardado se borra solo. */
const FORGET = `self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', (e) => e.waitUntil((async () => {
  for (const k of await caches.keys()) await caches.delete(k);
  await self.clients.claim();
  for (const w of await self.clients.matchAll({ type: 'window' })) if (w.navigate) w.navigate(w.url).catch(() => {});
  await self.registration.unregister();
})()));
`;

export function doors(app: Express, opt: Options): Doors {
  const home = opt.home ? new URL(opt.home) : null;
  const old = home && opt.old && new URL(opt.old).host !== home.host ? new URL(opt.old).host : '';
  const read = (file: string) => readFile(path.join(opt.dist, file), 'utf8');
  const html = (res: Response, text: string) => { res.set({ 'X-Sabichoso': '1', 'Cache-Control': 'no-cache' }).type('html').send(text); };
  const gone = () => !!opt.until && Date.now() >= opt.until;
  /** La pantalla de la mudanza, con lo suyo de cada caso y sin rastro de los otros. */
  const parts: Record<string, boolean> = { abierta: !!opt.open, cerrada: !opt.open, hasta: !!opt.until, siempre: !opt.until };
  const goodbye = async () => (await read('mudanza.html')).replace(/<!--(abierta|cerrada|hasta|siempre)-->([\s\S]*?)<!--\/\1-->/g, (_m, when: string, part: string) => (parts[when] ? part : ''))
    .replaceAll(HERE, home!.origin).replaceAll(new URL(HERE).host, home!.host).replace('data-fin=""', `data-fin="${opt.until}"`);

  app.disable('x-powered-by');
  app.use((req: Request, res: Response, next: NextFunction) => {
    res.set({ 'X-Content-Type-Options': 'nosniff', 'X-Frame-Options': 'DENY', 'Referrer-Policy': 'strict-origin-when-cross-origin' });
    const host = (req.headers.host ?? '').toLowerCase();
    if (home?.protocol === 'https:' && host === home.host) res.set('Strict-Transport-Security', 'max-age=31536000');
    // Mientras no se diga, tampoco se encuentra buscándola.
    if (old && !opt.open) res.set('X-Robots-Tag', 'noindex');
    const asks = ['GET', 'HEAD'].includes(req.method);
    // En la vieja no se hace nada más: ni entrar con la cuenta, ni jugar, ni apuntar fallos.
    if (old && host === old) return gone() ? nothing(req, res) : asks ? void leave(req, res, next).catch(next) : void res.status(410).end();
    if (!home || host === home.host || !asks) return next();
    if (host === `tv.${home.host}`) return res.redirect(302, `${home.origin}/tv${ROOM.test(req.path) ? req.path.replace(/\/$/, '') : ''}`);
    if (host.endsWith(`.${home.host}`)) return res.redirect(301, home.origin + req.originalUrl);
    next();
  });

  /** La dirección vieja, ya apagada. */
  function nothing(req: Request, res: Response) {
    res.set({ 'Cache-Control': 'no-store', 'X-Robots-Tag': 'noindex' });
    if (req.path === '/piezas') return void res.json([]);
    if (req.path === '/sw.js') return void res.type('js').send(FORGET);
    if (!['GET', 'HEAD'].includes(req.method) || !isPage(req.path)) return void res.status(410).end();
    res.set('X-Sabichoso', '1').type('html').send(BLANK);
  }
  /** La dirección vieja. */
  async function leave(req: Request, res: Response, next: NextFunction) {
    if (isPage(req.path)) return html(res, await goodbye());
    // Lo que el teléfono guarda de aquí para abrir sin señal: solo esa pantalla, y suelta el juego.
    if (req.path === '/piezas') return void res.set('Cache-Control', 'no-store').json([...new Set((await goodbye()).match(/\/assets\/[\w.-]+/g) ?? [])]);
    if (req.path === '/sw.js') return void res.set('Cache-Control', 'no-cache').type('js').send((await read('sw.js')).replace('const MOVED = false', 'const MOVED = true'));
    if (req.path === '/entrar/google') return res.redirect(302, opt.open ? home!.origin + req.originalUrl : '/');
    if (req.path !== '/mudanza' || !opt.open) return next();
    // Tocó el botón.
    const to = inside(req.query.a);
    const pass = await opt.pass(req).catch((err) => { console.error('mudanza', (err as Error).message); return ''; });
    res.set({ 'Cache-Control': 'no-store', 'Referrer-Policy': 'no-referrer' });
    res.redirect(302, home!.origin + (pass ? `/llegada?${new URLSearchParams({ p: pass, a: to })}` : to));
  }

  app.get('/llegada', (req, res) => {
    res.set({ 'Cache-Control': 'no-store', 'Referrer-Policy': 'no-referrer' });
    void opt.arrive(req, res, typeof req.query.p === 'string' ? req.query.p : '')
      .catch((err) => console.error('llegada', (err as Error).message))
      .then(() => res.redirect(302, inside(req.query.a)));
  });
  app.get(['/mudanza', '/mudanza.html'], (_req, res) => res.redirect(302, '/'));
  app.get('/privacidad', (_req, res) => res.sendFile(path.join(opt.dist, 'privacidad.html')));

  /** Es siempre la misma página. Solo cambia lo que enseñan WhatsApp y los demás al mandar el enlace de una sala o de una persona. */
  const page: Doors['page'] = (req, res, next) => {
    const [, , , alias, code, air] = SHORT.exec(req.path) ?? [];
    const game = code && opt.game(code.toUpperCase()), live = air && opt.live?.(air.toLowerCase());
    const card = live ? [`${live.game} en vivo`, live.people.length > 1 ? `${listed(live.people.length > 4 ? [...live.people.slice(0, 3), `${live.people.length - 3} más`] : live.people)} están jugando. Entra a mirar.` : `${live.people[0] ?? 'Alguien'} busca con quién jugar. Entra.`] : game ? [`${game} en la sala ${code.toUpperCase()}`, 'Te están esperando para jugar.'] : alias ? [`@${alias} en Sabichoso`, 'Agrégame y jugamos.'] : null;
    read('index.html').then((text) => {
      if (card) for (const [i, name] of ['title', 'description'].entries()) text = text.replace(new RegExp(`(<meta property="og:${name}" content=")[^"]*`), (_m, tag: string) => tag + plain(card[i]));
      // Ni las salas ni las personas salen en los buscadores.
      if (card || code || air) res.set('X-Robots-Tag', 'noindex');
      const host = req.get('host') ?? '';
      html(res, text.replaceAll(HERE, home?.origin ?? (/^[\w.:-]+$/.test(host) ? `${req.protocol}://${host}` : '')));
    }).catch(next);
  };
  app.get(['/', '/index.html', SHORT], page);
  return { page, gone, moved: (host = '') => !!old && host.toLowerCase() === old };
}
