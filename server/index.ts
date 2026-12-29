import { createCipheriv, createDecipheriv, createHash, randomBytes } from 'node:crypto';
import { readdir } from 'node:fs/promises';
import { createServer } from 'node:http';
import { networkInterfaces } from 'node:os';
import path from 'node:path';
import { deflateSync, inflateSync } from 'node:zlib';
import express, { type NextFunction, type Request, type Response } from 'express';
import { Server, type Socket } from 'socket.io';
import { MAX_PLAYERS, Room, SCALE, type Gone, type Player, type Snapshot } from './game.ts';
import { GAMES, REACTIONS, STICKERS, type Action, type LiveCard, type RoomMessage } from '../shared/types.ts';
import { Trees } from './tree.ts';
import { Accounts, mailer } from './cuentas.ts';
import { openDb } from './db.ts';
import { Faults } from './fallos.ts';
import { meter, Voices } from './microfono.ts';
import { buildOf, doors, evict, stayAwake } from './sitio.ts';
import { line } from './texto.ts';
import { Lives } from './vivo.ts';

const PORT = Number(process.env.PORT ?? 3000);
const DIST = path.resolve(import.meta.dirname, '../dist');
const LETTERS = 'BCDFGHJKLMNPQRSTVWXZ';
/** Lo que se aguanta una conexión caída antes de dar a alguien por ausente: recargar la página o cambiar de red no se nota. */
const BLINK = 4000 * SCALE;
/** Lo que dura una sala sin nadie conectado, lo que dura vacía y lo más que dura en una TV encendida sin que nadie toque nada. */
const ROOM_TTL = 3 * 60 * 60 * 1000, EMPTY_TTL = 10 * 60 * 1000, SHOWN_TTL = 24 * 60 * 60 * 1000;

const rooms = new Map<string, Room>();
const app = express();
app.set('trust proxy', 1);
const http = createServer(app);
const io = new Server(http, { maxHttpBufferSize: 1_200_000, pingInterval: 10_000, pingTimeout: 12_000 });

/** Dirección en el wifi de la casa, para el QR cuando el juego corre en una laptop. */
function lanUrl(): string | null {
  for (const list of Object.values(networkInterfaces())) {
    for (const n of list ?? []) {
      if (n.family === 'IPv4' && /^(192\.168|10\.|172\.(1[6-9]|2\d|3[01]))/.test(n.address)) {
        return `http://${n.address}:${PORT}`;
      }
    }
  }
  return null;
}

app.get('/salud', (_req, res) => { res.send('ok'); });
const { PUBLIC_URL, RENDER_EXTERNAL_URL } = process.env;
/** ¿Puede decir la dirección vieja cuál es la nueva? Lo decide Alejandro. Con una fecha, lo dice hasta entonces y después se apaga. */
const until = Date.parse(process.env.MUDANZA ?? '') || undefined;
const open = process.env.MUDANZA === 'abierta' || !!until;
const { moved, gone, page } = doors(app, {
  dist: DIST, home: PUBLIC_URL, old: RENDER_EXTERNAL_URL, open, until,
  pass: async (req) => (await accounts?.pass(req)) ?? '', arrive: async (req, res, pass) => { await accounts?.arrive(req, res, pass); },
  game: (code) => { const r = rooms.get(code); return r && GAMES[r.game].name; },
  live: (id) => { const r = lives.room(id); return r && r.door === 'publica' ? { game: GAMES[r.game].name, people: r.players.filter((p) => p.connected).map((p) => p.name) } : undefined; },
});
if (PUBLIC_URL && RENDER_EXTERNAL_URL) stayAwake(PUBLIC_URL);
const faults = new Faults();
faults.routes(app);
app.get('/api/red', (_req, res) => { res.json({ url: PUBLIC_URL || RENDER_EXTERNAL_URL ? null : lanUrl() }); });
app.get('/foto/:code/:id', (req, res) => {
  const photo = (rooms.get(req.params.code) ?? lives.room(req.params.code))?.face(req.params.id)?.photo;
  if (!photo) { res.status(404).end(); return; }
  res.set({ 'Content-Type': photo.type, 'Cache-Control': 'private, max-age=86400', 'X-Content-Type-Options': 'nosniff' });
  res.send(photo.data);
});
const voices = new Voices(io, (code) => rooms.get(code));
const lives = new Lives(io, { rooms: () => rooms.values(), ties: async (s) => (await accounts?.ties(s)) ?? null, strict: () => !!accounts?.required });
const trees = new Trees(io, app, {
  newCode, parsePhoto, isRoom: (code) => rooms.has(code),
  moveScreens(seat: any, code) {
    const room = rooms.get(seat?.code);
    if (!room || room.get(room.hostId)?.token !== seat.token) return;
    for (const id of io.sockets.adapter.rooms.get(room.code) ?? []) {
      const s = io.sockets.sockets.get(id);
      if (s?.data.playerId === null) s.emit('arbol:ir', code);
    }
  },
});
// Para jugar hay que tener cuenta. Solo si la base de datos no responde se juega sin ella, para no parar la fiesta.
let accounts: Accounts | null = null;
const cuentas = express();
app.use((req, res, next) => (accounts ? cuentas(req, res, next) : next()));
async function openAccounts(wait = 5000): Promise<void> {
  try {
    const db = await openDb(process.env.DATABASE_URL);
    if (!db) return;
    const { GOOGLE_CLIENT_ID: id, GOOGLE_CLIENT_SECRET: secret } = process.env;
    const next = new Accounts(db, io, {
      photo: parsePhoto, room: (code) => rooms.get(code), rooms: () => rooms.values(), voices, mail: mailer(process.env),
      google: id && secret ? { id, secret } : null, base: PUBLIC_URL ?? RENDER_EXTERNAL_URL, back: process.env.GOOGLE_VUELTA,
      only: () => (PUBLIC_URL && (!open || gone()) ? new URL(PUBLIC_URL).host : null),
    });
    await next.start();
    cuentas.set('trust proxy', 1);
    next.routes(cuentas);
    accounts = next;
    for (const s of io.sockets.sockets.values()) if (!moved(s.handshake.headers.host)) next.attach(s);
    io.emit('cuentas');
    console.log('👤 Cuentas listas');
    void next.count();
    void faults.open(db);
    void voices.open(db);
  } catch (err) {
    console.error('cuentas', (err as Error).message);
    setTimeout(() => void openAccounts(Math.min(wait * 2, 300_000)), wait).unref();
  }
}

// Lo de /assets lleva su huella en el nombre: si cambia, cambia el nombre. Se guarda para siempre.
app.use('/assets', express.static(path.join(DIST, 'assets'), { immutable: true, maxAge: '1y', index: false }), (_req, res) => { res.status(404).end(); });
// Todo lo que el juego necesita para abrir sin señal. Lo pide sw.js para dejarlo guardado en el teléfono.
app.get('/piezas', async (_req, res) => {
  const all = await readdir(path.join(DIST, 'assets')).catch(() => []);
  res.set('Cache-Control', 'no-store').json(all.filter((f) => /\.(js|css|svg|webp)$|-latin-[a-z0-9]+-normal-[\w-]+\.woff2$/.test(f) && !/^(viejo|mudanza)/.test(f)).map((f) => `/assets/${f}`));
});
app.use(express.static(DIST, { index: false }));
app.use(page);
// Lo que llega roto o demasiado grande se rechaza sin llenar el registro: no es un fallo del servidor.
app.use((err: Error & { status?: number }, req: Request, res: Response, next: NextFunction) => {
  const status = err.status && err.status >= 400 && err.status < 500 ? err.status : 500;
  if (status === 500) console.error(req.path, err.message);
  if (res.headersSent) return next(err);
  res.status(status).end();
});

// ───────── Copia de seguridad ─────────
// El servidor no guarda nada en disco. Cada aparato de la sala conserva una copia cifrada de la
// partida; si el servidor se reinicia, el primero que vuelve la entrega y la sala revive.

// Cambiar esta marca cierra todas las partidas abiertas: sus copias dejan de servir.
const ERA = '2026-12-26';
const KEY = createHash('sha256').update(ERA).update(process.env.BACKUP_KEY || randomBytes(32)).digest();
const sealed = new WeakMap<Snapshot, string>();

function seal(s: Snapshot): string {
  let text = sealed.get(s);
  if (!text) {
    const iv = randomBytes(12);
    const c = createCipheriv('aes-256-gcm', KEY, iv);
    const body = Buffer.concat([c.update(deflateSync(JSON.stringify(s))), c.final()]);
    text = Buffer.concat([iv, c.getAuthTag(), body]).toString('base64');
    sealed.set(s, text);
  }
  return text;
}
function unseal(text: unknown): Snapshot | null {
  if (typeof text !== 'string' || text.length > 200_000) return null;
  try {
    const raw = Buffer.from(text, 'base64');
    const d = createDecipheriv('aes-256-gcm', KEY, raw.subarray(0, 12));
    d.setAuthTag(raw.subarray(12, 28));
    const s: Snapshot = JSON.parse(inflateSync(Buffer.concat([d.update(raw.subarray(28)), d.final()])).toString());
    return Date.now() - s.at < ROOM_TTL ? s : null;
  } catch {
    return null;
  }
}
/** Salas recuperadas, con la hora de la copia que las revivió. */
const revived = new WeakMap<Room, number>();
/** Busca la sala y, si ya no existe, la reconstruye con la copia que trae el aparato. */
function findRoom(code: unknown, backup: unknown): Room | undefined {
  const id = cleanCode(code);
  const room = rooms.get(id);
  // El primero en volver puede traer una copia vieja: mientras no se haya jugado nada, vale la más nueva que llegue.
  if (room && !(revived.has(room) && revived.get(room) === room.saved?.at)) return room;
  const s = unseal(backup);
  if (!s || s.code !== id || (room && s.at <= room.saved!.at)) return room;
  console.log(`[${id}] partida recuperada (${s.stage}, turno ${s.turnCount})`);
  const back = Room.restore(s, broadcast, whisper);
  revived.set(back, s.at);
  if (room) {
    back.adopt(room);
    room.destroy();
    const said = talks.get(room);
    if (said) talks.set(back, said);
  }
  rooms.set(id, back);
  return back;
}

const lastSaved = new WeakMap<Room, Snapshot>();
const lastUsed = new WeakMap<Room, number>();

/** Un recado corto para todos los aparatos de la sala. */
const whisper = (room: Room, event: string, data: unknown) => { lives.relay(room.code, event, data); };

function broadcast(room: Room) {
  accounts?.record(room);
  accounts?.turn(room);
  voices.follow(room);
  lives.follow(room);
  const ids = io.sockets.adapter.rooms.get(room.code);
  if (!ids) return;
  giveHeld(room, ids);
  if (room.saved && lastSaved.get(room) !== room.saved) {
    lastSaved.set(room, room.saved);
    io.to(room.code).emit('respaldo', seal(room.saved));
  }
  // Cada móvil recuerda las preguntas que ya vio, para que no le salgan otro día.
  if (room.used.size && lastUsed.get(room) !== room.used.size) io.to(room.code).emit('usadas', [...room.used]);
  lastUsed.set(room, room.used.size);
  for (const id of ids) {
    const s = io.sockets.sockets.get(id);
    if (!s) continue;
    const pid: string | null = s.data.playerId ?? null, p = room.get(pid);
    if (pid && (!p || p.out)) {
      s.leave(room.code);
      s.data = {};
      s.emit('expulsado', { why: room.gone.find((x) => x.p.id === pid)?.why ?? 'sacado' });
      continue;
    }
    s.emit('estado', room.view(pid));
  }
}

// ───────── Chat de la sala ─────────

const talks = new WeakMap<Room, RoomMessage[]>();
const held = new WeakMap<Socket, RoomMessage[]>();
/** A quien le toca no le llega el chat mientras los demás ya ven su pregunta: podrían soplarle. */
const deaf = (room: Room, id: string | null | undefined) => !!id && room.onTheSpot(id);
function giveHeld(room: Room, ids: Iterable<string>) {
  for (const id of ids) {
    const s = io.sockets.sockets.get(id);
    const list = s && held.get(s);
    if (!s || !list || deaf(room, s.data.playerId)) continue;
    held.delete(s);
    for (const m of list) s.emit('sala:chat', m);
  }
}

function parsePhoto(value: unknown): Player['photo'] {
  if (typeof value !== 'string' || value.length > 400_000) return null;
  const m = /^data:(image\/(?:jpeg|png|webp));base64,([A-Za-z0-9+/=]+)$/.exec(value);
  return m ? { type: m[1], data: Buffer.from(m[2], 'base64') } : null;
}
const cleanName = (v: unknown) => line(v, 14);
const cleanCode = (v: unknown) => (typeof v === 'string' ? v.trim().toUpperCase() : '');

function newCode() {
  let code: string;
  do code = Array.from({ length: 4 }, () => LETTERS[Math.floor(Math.random() * LETTERS.length)]).join('');
  while (rooms.has(code) || trees.has(code));
  return code;
}

/**
 * `gone`: la sala o el puesto ya no existen, no vale la pena reintentar. `why`: la sala sigue, pero sin esa persona; la dejó, se le acabó
 * el tiempo para volver, la sacaron o, si no estaba jugando, simplemente ya no está.
 */
type Reply = (r: { ok: true; code?: string; token?: string; tree?: boolean; list?: LiveCard[]; on?: boolean } | { ok: false; error: string; gone?: boolean; login?: boolean; why?: Gone['why'] | 'fuera' }) => void;

/** Las conexiones de un puesto: puede haber más de una, si tiene el juego abierto en dos pestañas. */
const holding = (code: string, id: string) =>
  [...(io.sockets.adapter.rooms.get(code) ?? [])].flatMap((x) => { const s = io.sockets.sockets.get(x); return s?.data.playerId === id ? [s] : []; });

function enter(s: Socket, room: Room, player: Player | null) {
  const { code, playerId } = s.data as { code?: string; playerId?: string | null };
  const before = code && code !== room.code ? rooms.get(code) : undefined, was = before?.get(playerId);
  // Entrar en otra sala es irse de la que tenía.
  if (before && was) quit(before, was, s);
  else leave(s);
  s.data = { code: room.code, playerId: player?.id ?? null };
  s.join(room.code);
  if (player) accounts?.link(s, room, player);
  if (player) room.setConnected(player, true);
  else room.setTv(true);
  if (room.saved) s.emit('respaldo', seal(room.saved));
  held.delete(s);
  s.emit('estado', room.view(player?.id ?? null));
  if (player) s.emit('sala:chats', deaf(room, player.id) ? [] : talks.get(room) ?? []);
  lives.greet(s);
}

/** Esta conexión deja la sala. Si era la última de su puesto y no vuelve enseguida, esa persona está sin señal. */
function leave(s: Socket) {
  const { code, playerId } = s.data as { code?: string; playerId?: string | null };
  lives.out(s);
  s.data = {};
  if (!code) return;
  s.leave(code);
  if (!playerId) return rooms.get(code)?.setTv(false);
  setTimeout(() => {
    const room = rooms.get(code), p = room?.get(playerId);
    if (room && p && !holding(code, playerId).length) room.setConnected(p, false);
  }, BLINK).unref();
}

/** Se va porque quiere, con todas sus pestañas. A media partida, la pierde. */
function quit(room: Room, p: Player, s: Socket) {
  for (const x of holding(room.code, p.id)) {
    x.leave(room.code);
    x.data = {};
    if (x !== s) x.emit('expulsado', { why: 'sale' });
  }
  room.quit(p.id);
}

const build = await buildOf(DIST);
io.on('connection', (s) => {
  if (moved(s.handshake.headers.host)) return evict(s);
  // Nadie toca veinte veces por segundo. Lo que pase de ahí no se atiende. La voz lleva su propia cuenta.
  const pace = meter(200, 10_000);
  s.use(([event], next) => { if (event === 'voz:trozo' || event === 'voz:a' || pace()) next(); });
  // Quien tiene abierta la página de antes se pone al día sola (client/src/version.ts).
  if (build) s.emit('version', build);
  const on = (event: string, fn: (data: any, reply: Reply) => void | Promise<void>) =>
    s.on(event, (data: unknown, reply: unknown) => {
      try {
        const answer = typeof reply === 'function' ? (reply as Reply) : () => {};
        const done = fn(data && typeof data === 'object' ? data : {}, answer);
        if (done) done.catch((err) => { console.error(event, err.message); answer({ ok: false, error: 'No pudimos comprobar tu cuenta. Prueba otra vez.' }); });
      } catch (err) {
        console.error(event, err);
      }
    });

  /** Quién juega en esta conexión. `undefined`: le falta entrar con su cuenta y ya se le dijo. */
  const whoPlays = async (reply: Reply) => {
    if (!accounts?.required) return null;
    const user = await accounts.player(s);
    if (!s.connected) return undefined;
    if (!user) reply({ ok: false, login: true, error: 'Para jugar hay que entrar con una cuenta. Recarga la página web.' });
    return user ?? undefined;
  };

  on('crear', async (d, reply) => {
    const user = await whoPlays(reply);
    if (user === undefined) return;
    if (user && !accounts!.limit.ok(`sala:${user.id}`, 30, 600_000)) return reply({ ok: false, error: 'Creaste muchas salas seguidas. Espera un rato.' });
    const name = cleanName(d.name);
    if (!name) return reply({ ok: false, error: 'Escribe tu nombre' });
    const room = new Room(newCode(), broadcast, undefined, whisper);
    if (Array.isArray(d.used)) room.sawBefore(d.used.slice(0, 2000));
    room.setup(d);
    rooms.set(room.code, room);
    const p = room.join(name, parsePhoto(d.photo));
    enter(s, room, p);
    reply({ ok: true, code: room.code, token: p.token });
  });

  on('unirse', async (d, reply) => {
    const user = await whoPlays(reply);
    if (user === undefined) return;
    const room = rooms.get(cleanCode(d.code));
    if (!room) return reply({ ok: false, error: 'No existe esa sala. Revisa el código.' });
    const name = cleanName(d.name);
    if (!name) return reply({ ok: false, error: 'Escribe tu nombre' });
    // Quien se quedó fuera (otro navegador, otro móvil) recupera su puesto con su cuenta o, sin ella, con su mismo nombre.
    const mine = user && room.players.find((p) => p.user?.id === user.id);
    const same = mine || room.players.find((p) => p.name.toLowerCase() === name.toLowerCase());
    if (same && (mine || (!holding(room.code, same.id).length && (!user || !same.user)))) {
      const photo = parsePhoto(d.photo);
      if (photo) Object.assign(same, { photo, photoV: same.photoV + 1 });
      enter(s, room, same);
      return reply({ ok: true, code: room.code, token: same.token });
    }
    if (room.playing && room.gone.some(({ p, why }) => why === 'sacado' && (user && p.user ? p.user.id === user.id : p.name.toLowerCase() === name.toLowerCase()))) {
      return reply({ ok: false, error: 'Te sacaron de esta partida. Puedes entrar cuando termine.' });
    }
    if (room.players.filter((p) => !p.out).length >= MAX_PLAYERS) return reply({ ok: false, error: `La sala está llena (${MAX_PLAYERS})` });
    if (same) {
      return reply({ ok: false, error: 'Ya hay alguien con ese nombre. Usa otro.' });
    }
    if (Array.isArray(d.used)) room.sawBefore(d.used.slice(0, 2000).filter((x: unknown) => !room.used.has(x as string)));
    const p = room.join(name, parsePhoto(d.photo));
    enter(s, room, p);
    reply({ ok: true, code: room.code, token: p.token });
  });

  on('volver', (d, reply) => {
    const room = findRoom(d.code, d.backup);
    const p = room?.players.find((x) => x.token === d.token && !x.out);
    if (!room || !p) return reply({ ok: false, gone: true, error: 'Esa partida ya terminó', why: room && (room.gone.find((x) => x.p.token === d.token)?.why ?? 'fuera') });
    if (!p.photo) {
      p.photo = parsePhoto(d.photo);
      if (p.photo) p.photoV++;
    }
    enter(s, room, p);
    reply({ ok: true, code: room.code });
  });

  if (accounts) accounts.attach(s);
  else s.on('cuenta', (_d: unknown, reply: unknown) => { if (!accounts && typeof reply === 'function') reply({ on: false }); });
  trees.attach(s, on as Parameters<Trees['attach']>[1]);
  voices.attach(s, on);

  on('tv', (d, reply) => {
    if (trees.has(cleanCode(d.code))) return reply({ ok: true, code: cleanCode(d.code), tree: true });
    const room = findRoom(d.code, d.backup);
    if (!room) return reply({ ok: false, gone: true, error: 'No existe esa sala. Revisa el código.' });
    enter(s, room, null);
    reply({ ok: true, code: room.code });
  });

  on('accion', (a, reply) => {
    const room = rooms.get(s.data.code);
    const p = room?.get(s.data.playerId);
    if (!room || !p) return;
    room.act(p, a as Action);
    // Quien toca con mala señal sabe así que llegó, y no lo repite.
    reply({ ok: true, code: room.code });
  });

  // En ¡Basta!, lo que va escribiendo: si se cae la señal o alguien grita, no se pierde.
  on('borrador', (d) => {
    const room = rooms.get(s.data.code);
    const p = room?.get(s.data.playerId);
    if (room && p) room.draft(p, d);
  });

  // Un móvil que se desbloquea pregunta si sigue dentro y recibe el estado al día.
  on('sincronizar', (_d, reply) => {
    const { code, playerId } = s.data, seen = lives.see(s);
    if (seen) { s.emit('estado', seen); return reply({ ok: true, code: seen.code }); }
    const room = rooms.get(code);
    if (!room || (playerId && !room.get(playerId))) return reply({ ok: false, error: 'fuera' });
    s.emit('estado', room.view(playerId ?? null));
    reply({ ok: true, code });
  });

  let lastReaction = 0;
  on('reaccion', (d) => {
    const { code, playerId } = s.data;
    if (!REACTIONS.includes(d.emoji) || Date.now() - lastReaction < 350) return;
    lastReaction = Date.now();
    if (s.data.mira) lives.cheer(s, d.emoji);
    else if (playerId) lives.relay(code, 'reaccion', { id: playerId, emoji: d.emoji });
  });

  // ───────── En vivo: mirar sin jugar ─────────

  let looked = 0;
  on('vivos', async (_d, reply) => {
    if (Date.now() - looked < 500) return reply({ ok: false, error: 'Espera un momento' });
    looked = Date.now();
    reply({ ok: true, code: '', list: await lives.list(s) });
  });
  on('mirar', async (d, reply) => {
    if (s.data.playerId) return reply({ ok: false, error: 'Primero sal de tu sala' });
    if (s.data.code) leave(s);
    await lives.enter(s, d.id, reply);
  });
  on('quiero', (d, reply) => lives.wish(s, d.on === true, cleanName(d.name), reply));
  on('quiero:responder', (d, reply) => {
    const room = rooms.get(s.data.code);
    if (!room) return reply({ ok: false, error: 'Ya no estás en la sala' });
    lives.answer(s, room, d.id, d.yes === true, reply);
  });

  let talk: number[] = [];
  on('sala:chat', (d, reply) => {
    const { code, playerId } = s.data;
    const room = rooms.get(code);
    const p = room?.get(playerId);
    if (!room || !p) return reply({ ok: false, error: 'Ya no estás en la sala' });
    if (deaf(room, p.id)) return reply({ ok: false, error: room.impostor ? 'Alguien está adivinando. El chat vuelve enseguida.' : room.engine ? 'Ahora a escribir. El chat vuelve al terminar.' : 'Es tu turno. El chat vuelve cuando respondas.' });
    if (room.phase === 'finalAsk' || room.phase === 'tieAsk') return reply({ ok: false, error: 'Ahora no, que se copian. Vuelve al terminar la pregunta.' });
    const sticker = d.kind === 'sticker';
    const body = sticker ? String(d.body) : line(d.body, 200);
    if (!body || (sticker && !Object.hasOwn(STICKERS, body))) return reply({ ok: false, error: 'Escribe algo' });
    talk = talk.filter((t) => Date.now() - t < 10_000);
    if (talk.length >= 8) return reply({ ok: false, error: 'Vas muy rápido. Espera unos segundos.' });
    talk.push(Date.now());
    const list = talks.get(room) ?? [];
    const m: RoomMessage = { id: (list[list.length - 1]?.id ?? 0) + 1, from: p.id, name: p.name, kind: sticker ? 'sticker' : 'texto', body, at: Date.now() };
    talks.set(room, [...list.slice(-79), m]);
    for (const id of io.sockets.adapter.rooms.get(code) ?? []) {
      const x = io.sockets.sockets.get(id);
      if (!x?.data.playerId) continue;
      if (deaf(room, x.data.playerId)) held.set(x, [...(held.get(x) ?? []), m]);
      else x.emit('sala:chat', m);
    }
    reply({ ok: true, code });
  });

  // Con `token` vale también desde fuera: quien se fue sin señal lo dice en cuanto la recupera.
  on('salir', (d, reply) => {
    const room = rooms.get(d.token ? cleanCode(d.code) : s.data.code);
    const p = d.token ? room?.players.find((x) => x.token === d.token) : room?.get(s.data.playerId);
    if (room && p) quit(room, p, s);
    else if (!d.token || s.data.code === room?.code) leave(s);
    reply({ ok: true, code: room?.code ?? '' });
  });
  s.on('disconnect', () => leave(s));
});

setInterval(() => {
  for (const [code, room] of rooms) {
    const life = io.sockets.adapter.rooms.has(code) ? SHOWN_TTL : room.players.length ? ROOM_TTL : EMPTY_TTL;
    if (Date.now() - room.touched < life) continue;
    room.destroy();
    rooms.delete(code);
    lives.drop(code);
  }
}, EMPTY_TTL / 2).unref();

setInterval(() => {
  for (const room of rooms.values()) {
    try { room.watchdog(); } catch (err) { console.error('vigilante', err); }
  }
}, 4000).unref();

// Al actualizar o reiniciar, se corta enseguida para que los móviles pasen al servidor nuevo. Los resultados que se estaban guardando terminan de guardarse.
let closing = false;
for (const signal of ['SIGTERM', 'SIGINT'] as const) process.on(signal, () => {
  if (closing) return;
  closing = true;
  void io.close();
  setTimeout(() => process.exit(0), 20_000);
  void Promise.resolve(accounts?.settle()).finally(() => process.exit(0));
});
process.on('unhandledRejection', (err) => faults.crash(err, 'promesa sin atender'));
process.on('uncaughtException', (err) => faults.crash(err, 'error inesperado'));

// Se espera a las cuentas, para que nadie llegue antes que ellas. Si la base no responde, el intento termina solo en segundos.
await openAccounts();
http.listen(PORT, '0.0.0.0', () => {
  console.log(`\n🦜 Juego listo en http://localhost:${PORT}`);
  const lan = lanUrl();
  if (lan) console.log(`📱 Desde los móviles en el mismo wifi: ${lan}\n`);
});
