import { createServer } from 'node:http';
import { networkInterfaces } from 'node:os';
import path from 'node:path';
import express from 'express';
import { Server, type Socket } from 'socket.io';
import { MAX_PLAYERS, Room, type Player } from './game.ts';
import { REACTIONS, type Action } from '../shared/types.ts';

const PORT = Number(process.env.PORT ?? 3000);
const DIST = path.resolve(import.meta.dirname, '../dist');
const LETTERS = 'BCDFGHJKLMNPQRSTVWXZ';
const HOST_GRACE = 25_000;
const ROOM_TTL = 3 * 60 * 60 * 1000;

const rooms = new Map<string, Room>();
const app = express();
const http = createServer(app);
const io = new Server(http, { maxHttpBufferSize: 600_000, pingInterval: 10_000, pingTimeout: 12_000 });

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
app.get('/api/red', (_req, res) => { res.json({ url: lanUrl() }); });
app.get('/foto/:code/:id', (req, res) => {
  const photo = rooms.get(req.params.code)?.get(req.params.id)?.photo;
  if (!photo) { res.status(404).end(); return; }
  res.set({ 'Content-Type': photo.type, 'Cache-Control': 'private, max-age=86400', 'X-Content-Type-Options': 'nosniff' });
  res.send(photo.data);
});
app.use(express.static(DIST));
app.use((_req, res) => { res.sendFile(path.join(DIST, 'index.html')); });

function broadcast(room: Room) {
  const ids = io.sockets.adapter.rooms.get(room.code);
  if (!ids) return;
  for (const id of ids) {
    const s = io.sockets.sockets.get(id);
    if (!s) continue;
    const pid: string | null = s.data.playerId ?? null;
    if (pid && !room.get(pid)) {
      s.leave(room.code);
      s.data = {};
      s.emit('expulsado');
      continue;
    }
    s.emit('estado', room.view(pid));
  }
}

function parsePhoto(value: unknown): Player['photo'] {
  if (typeof value !== 'string' || value.length > 400_000) return null;
  const m = /^data:(image\/(?:jpeg|png|webp));base64,([A-Za-z0-9+/=]+)$/.exec(value);
  return m ? { type: m[1], data: Buffer.from(m[2], 'base64') } : null;
}
const cleanName = (v: unknown) => (typeof v === 'string' ? v.replace(/\s+/g, ' ').trim().slice(0, 14) : '');
const cleanCode = (v: unknown) => (typeof v === 'string' ? v.trim().toUpperCase() : '');

function newCode() {
  let code: string;
  do code = Array.from({ length: 4 }, () => LETTERS[Math.floor(Math.random() * LETTERS.length)]).join('');
  while (rooms.has(code));
  return code;
}

type Reply = (r: { ok: true; code: string; token?: string } | { ok: false; error: string }) => void;

function enter(s: Socket, room: Room, player: Player | null) {
  leave(s);
  s.data = { code: room.code, playerId: player?.id ?? null };
  s.join(room.code);
  if (player) room.setConnected(player, true);
  else room.setTv(true);
  s.emit('estado', room.view(player?.id ?? null));
}

function leave(s: Socket) {
  const { code, playerId } = s.data as { code?: string; playerId?: string | null };
  s.data = {};
  if (!code) return;
  s.leave(code);
  const room = rooms.get(code);
  if (playerId === null) return room?.setTv(false);
  const p = room?.get(playerId);
  if (!room || !p) return;
  // El mismo jugador puede tener otra pestaña abierta.
  for (const id of io.sockets.adapter.rooms.get(code) ?? []) {
    if (id !== s.id && io.sockets.sockets.get(id)?.data.playerId === p.id) return;
  }
  room.setConnected(p, false);
  if (room.hostId === p.id) setTimeout(() => room.ensureHost(), HOST_GRACE);
}

io.on('connection', (s) => {
  const on = (event: string, fn: (data: any, reply: Reply) => void) =>
    s.on(event, (data: unknown, reply: unknown) => {
      try {
        fn(data && typeof data === 'object' ? data : {}, typeof reply === 'function' ? (reply as Reply) : () => {});
      } catch (err) {
        console.error(event, err);
      }
    });

  on('crear', (d, reply) => {
    const name = cleanName(d.name);
    if (!name) return reply({ ok: false, error: 'Escribe tu nombre' });
    const room = new Room(newCode(), broadcast);
    if (Array.isArray(d.used)) {
      d.used.slice(0, 2000).forEach((x: unknown) => typeof x === 'string' && x.length < 20 && room.used.add(x));
    }
    rooms.set(room.code, room);
    const p = room.join(name, parsePhoto(d.photo));
    enter(s, room, p);
    reply({ ok: true, code: room.code, token: p.token });
  });

  on('unirse', (d, reply) => {
    const room = rooms.get(cleanCode(d.code));
    if (!room) return reply({ ok: false, error: 'No existe esa sala. Revisa el código.' });
    const name = cleanName(d.name);
    if (!name) return reply({ ok: false, error: 'Escribe tu nombre' });
    if (room.players.length >= MAX_PLAYERS) return reply({ ok: false, error: `La sala está llena (${MAX_PLAYERS})` });
    if (room.players.some((p) => p.name.toLowerCase() === name.toLowerCase())) {
      return reply({ ok: false, error: 'Ya hay alguien con ese nombre. Usa otro.' });
    }
    const p = room.join(name, parsePhoto(d.photo));
    enter(s, room, p);
    reply({ ok: true, code: room.code, token: p.token });
  });

  on('volver', (d, reply) => {
    const room = rooms.get(cleanCode(d.code));
    const p = room?.players.find((x) => x.token === d.token);
    if (!room || !p) return reply({ ok: false, error: 'Esa partida ya terminó' });
    enter(s, room, p);
    reply({ ok: true, code: room.code });
  });

  on('tv', (d, reply) => {
    const room = rooms.get(cleanCode(d.code));
    if (!room) return reply({ ok: false, error: 'No existe esa sala. Revisa el código.' });
    enter(s, room, null);
    reply({ ok: true, code: room.code });
  });

  on('accion', (a) => {
    const room = rooms.get(s.data.code);
    const p = room?.get(s.data.playerId);
    if (!room || !p) return;
    room.act(p, a as Action);
    // El anfitrión guarda las preguntas ya salidas para no repetirlas otro día.
    if (p.id === room.hostId) s.emit('usadas', [...room.used]);
  });

  let lastReaction = 0;
  on('reaccion', (d) => {
    const { code, playerId } = s.data;
    if (!playerId || !REACTIONS.includes(d.emoji) || Date.now() - lastReaction < 350) return;
    lastReaction = Date.now();
    io.to(code).emit('reaccion', { id: playerId, emoji: d.emoji });
  });

  on('salir', () => leave(s));
  s.on('disconnect', () => leave(s));
});

setInterval(() => {
  for (const [code, room] of rooms) {
    if (Date.now() - room.touched > ROOM_TTL) {
      room.destroy();
      rooms.delete(code);
    }
  }
}, 10 * 60 * 1000).unref();

process.on('uncaughtException', (err) => console.error('error inesperado', err));

http.listen(PORT, '0.0.0.0', () => {
  console.log(`\n🎄 Juego listo en http://localhost:${PORT}`);
  const lan = lanUrl();
  if (lan) console.log(`📱 Desde los móviles en el mismo wifi: ${lan}\n`);
});
