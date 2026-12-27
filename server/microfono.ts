import { isIPv4, isIPv6 } from 'node:net';
import type { Server, Socket } from 'socket.io';
import { BYTES, hushOf, type Crew, type Hush } from '../shared/voz.ts';
import type { Db } from './db.ts';
import type { Room } from './game.ts';

interface Seat {
  s: Socket; tab: string; mic: boolean; on: boolean; hush: Hush;
  /** De quiénes quiere la voz por el servidor. */
  wants: Set<string>;
  /** Alguien le oye por aquí. */
  needed: boolean;
  place: string;
}
/** `side`: por parejas, si están en el mismo cuarto. Solo lo que alguien ha dicho. */
interface Hall { seats: Map<string, Seat>; side: Map<string, boolean>; bytes: number; relay: boolean }
const duo = (a: string, b: string) => (a < b ? `${a} ${b}` : `${b} ${a}`);
type On = (event: string, fn: (data: any, reply: (r: any) => void) => void) => void;

/** `meter(40, 10_000)`: dice que sí 40 veces cada diez segundos. */
const meter = (max: number, ms: number) => {
  let [n, since] = [0, 0];
  return () => { const t = Date.now(); if (t - since > ms) [n, since] = [0, t]; return ++n <= max; };
};
/** Lo que ocupa un trozo en el camino: la voz y los sobres en que viaja. */
const COST = BYTES + 180;
/** Trozos por segundo que se reparten entre todas las salas. Por encima se pierde voz, nunca juego: el servidor es pequeño. */
const PER_SECOND = 600;
/** Lo que puede esperar en la puerta de cada aparato: seis trozos de dos sobres, un cuarto de segundo. */
const QUEUE = 12;
const month = () => `voz:${new Date().toISOString().slice(0, 7)}`;

/** Desde qué casa entra alguien. Detrás de un mismo wifi todos salen por la misma dirección; con IPv6, por el mismo principio. */
export function placeOf(s: Pick<Socket, 'handshake'>): string {
  const ip = String(s.handshake.headers['x-forwarded-for'] ?? s.handshake.address).split(',')[0].trim().replace(/^::ffff:(?=\d+\.)/i, '');
  if (isIPv4(ip)) return /^(10|127|192\.168|172\.(1[6-9]|2\d|3[01]))\./.test(ip) ? 'casa' : ip;
  if (!isIPv6(ip)) return 'casa';
  if (/^(::1$|f[cde])/i.test(ip)) return 'casa';
  const [head, tail] = ip.toLowerCase().split('::').map((x) => (x ? x.split(':') : []));
  const all = tail ? [...head, ...Array(8 - head.length - tail.length).fill('0'), ...tail] : head;
  return all.slice(0, 4).map((x) => x.replace(/^0+(?=.)/, '')).join(':');
}

/** El barrio de internet de una dirección: con datos móviles, dos teléfonos de un mismo cuarto salen por sitios distintos pero cercanos. */
const zone = (place: string) => place.split(/[.:]/).slice(0, 2).join(' ');

/**
 * La voz en vivo. Va directa de un teléfono a otro: aquí se presentan, se dice quién tiene el micrófono abierto y a quién le toca silencio.
 * Si dos no logran conectarse, su voz pasa por aquí, con un tope al mes: el alojamiento gratis apaga el juego si se gasta de más.
 */
export class Voices {
  private halls = new Map<string, Hall>();
  private db: Db | null = null;
  /** Lo gastado este mes que ya está apuntado, y lo que falta por apuntar. */
  private used = 0;
  private fresh = 0;
  private key = month();
  private perSecond = meter(PER_SECOND, 1000);
  /** Parejas que se oyen, minuto a minuto, y cuántas necesitaron el servidor. */
  private pairs = [0, 0];
  private room: (code: string) => Room | undefined;
  private io: Server;
  private limit: number;
  private perRoom: number;

  constructor(io: Server, room: (code: string) => Room | undefined, { limit = Number(process.env.VOZ_MB ?? 2000) * 1e6, perRoom = 200e6, every = 60_000 } = {}) {
    [this.io, this.room, this.limit, this.perRoom] = [io, room, limit, perRoom];
    setInterval(() => void this.minute(), every).unref();
  }

  async open(db: Db) { this.db = db; await this.save(); }
  private async save() {
    if (this.key !== month()) { this.key = month(); this.used = 0; }
    if (!this.db) return;
    const n = this.fresh;
    try {
      // Se suma en la base, por si al publicar hay dos servidores a la vez.
      const [row] = await this.db.query<{ value: string }>(
        `insert into config values ($1, $2) on conflict (key) do update set value = (config.value::bigint + excluded.value::bigint)::text returning value`, [this.key, String(n)]);
      this.used = Number(row.value);
      this.fresh -= n;
    } catch (err) { console.error('voz', (err as Error).message); }
  }
  private async minute() {
    for (const [code, h] of this.halls) {
      if (!this.room(code)) { this.halls.delete(code); continue; }
      const open = [...h.seats].filter(([, x]) => x.mic).map(([id]) => id);
      for (const [id, x] of h.seats) for (const o of open) if (o !== id) { this.pairs[0]++; if (x.wants.has(o)) this.pairs[1]++; }
    }
    if (this.fresh || this.key !== month()) await this.save();
    if (this.pairs[0] >= 60) {
      console.log(`🎙️ voz: ${Math.round((this.pairs[1] / this.pairs[0]) * 100)} % por el servidor, ${Math.round((this.used + this.fresh) / 1e6)} MB este mes`);
      this.pairs = [0, 0];
    }
    for (const [code, h] of this.halls) if (h.relay !== this.relay(h)) this.tell(code, h);
  }
  private relay = (h: Hall) => this.used + this.fresh < this.limit && h.bytes < this.perRoom;

  private seat(s: Socket) {
    const { code, playerId: id } = s.data as { code?: string; playerId?: string | null };
    const hall = code ? this.halls.get(code) : undefined;
    const me = id ? hall?.seats.get(id) : undefined;
    return me?.s === s ? { code: code!, id: id!, hall: hall!, me } : null;
  }
  private people = (h: Hall) => [...h.seats].map(([id, x]) => ({ id, tab: x.tab, mic: x.mic, on: x.on }));
  /** A cada quien, cómo está la voz de la sala. */
  private tell(code: string, h: Hall) {
    h.relay = this.relay(h);
    const people = this.people(h);
    // Con una TV puesta hay un salón con gente alrededor, aunque alguno entre con sus datos y no por el wifi.
    const parlour = [...(this.io.sockets.adapter.rooms.get(code) ?? [])].some((id) => !this.io.sockets.sockets.get(id)?.data.playerId);
    for (const [id, x] of h.seats) {
      const rest = [...h.seats].filter(([o]) => o !== id).map(([o, y]) => ({ o, said: h.side.get(duo(id, o)), home: y.place === x.place, close: zone(y.place) === zone(x.place) }));
      x.s.emit('voz:gente', {
        people, near: rest.filter((y) => y.said ?? y.home).map((y) => y.o), ask: rest.some((y) => y.said === undefined && (y.close || parlour)), relay: h.relay, hush: x.hush,
      } satisfies Crew);
    }
    this.need(h);
    if (!h.seats.size) this.halls.delete(code);
  }
  /** Quien habla solo manda su voz aquí si a alguien le hace falta. */
  private need(h: Hall) {
    for (const [id, x] of h.seats) {
      const needed = h.relay && x.mic && [...h.seats.values()].some((y) => y !== x && y.wants.has(id));
      if (needed !== x.needed) { x.needed = needed; x.s.emit('voz:hace-falta', { on: needed }); }
    }
  }
  private speaks(code: string, id: string, x: Seat, on: boolean) {
    if (x.on === on) return;
    x.on = on;
    this.io.to(code).emit('voz:habla', { id, on });
  }
  private hush(room: Room, h: Hall, quiet = false) {
    // Sin ningún micrófono abierto no hay nada que callar.
    const live = [...h.seats.values()].some((x) => x.mic);
    const r = live ? room.view(null) : null;
    for (const [id, x] of h.seats) {
      const now = r ? hushOf(r, id, room.onTheSpot(id), !!room.engine) : '';
      if (now === x.hush) continue;
      x.hush = now;
      if (now === 'todos') this.speaks(room.code, id, x, false);
      if (!quiet) x.s.emit('voz:calla', now);
    }
  }

  /** Va antes que el estado: cuando la pregunta sale en pantalla, los demás ya no se oyen. */
  follow(room: Room) {
    const h = this.halls.get(room.code);
    if (!h) return;
    let gone = false;
    for (const [id, x] of h.seats) {
      if (x.s.connected && x.s.data.code === room.code && x.s.data.playerId === id && room.get(id)) continue;
      this.speaks(room.code, id, x, false);
      h.seats.delete(id);
      gone = true;
    }
    this.hush(room, h);
    if (gone) this.tell(room.code, h);
  }

  attach(s: Socket, on: On) {
    const [calls, asks, notes, turns, frames] = [meter(30, 10_000), meter(80, 10_000), meter(400, 10_000), meter(80, 10_000), meter(300, 10_000)];

    on('voz:hola', (d, reply) => {
      const { code, playerId: id } = s.data;
      const room = this.room(code);
      if (!room || !id || !room.get(id) || typeof d.tab !== 'string' || !calls()) return reply({ ok: false });
      const h = this.halls.get(code) ?? { seats: new Map(), side: new Map(), bytes: 0, relay: true };
      this.halls.set(code, h);
      const was = h.seats.get(id);
      const me: Seat = was?.s === s ? was : { s, tab: '', mic: false, on: false, hush: '', wants: new Set(), needed: false, place: placeOf(s) };
      if (was && was !== me) this.speaks(code, id, was, false);
      me.tab = d.tab.slice(0, 16);
      me.mic = d.mic === true;
      h.seats.set(id, me);
      if (!me.mic) this.speaks(code, id, me, false);
      this.hush(room, h, true);
      this.tell(code, h);
      // El aparato de antes se entera de que ya no lleva la voz.
      if (was && was !== me && was.s.connected) was.s.emit('voz:gente', { people: this.people(h), near: [], ask: false, relay: h.relay, hush: '' } satisfies Crew);
      reply({ ok: true });
    });

    on('voz:adios', () => {
      const x = this.seat(s);
      if (!x) return;
      this.speaks(x.code, x.id, x.me, false);
      x.hall.seats.delete(x.id);
      this.tell(x.code, x.hall);
    });

    on('voz:a', (d) => {
      const x = this.seat(s);
      const to = x?.hall.seats.get(d.to);
      if (!x || !to || to === x.me || to.tab !== d.tab || typeof d.d !== 'string' || d.d.length > 16_000 || !notes()) return;
      to.s.emit('voz:de', { from: x.id, tab: x.me.tab, d: d.d });
    });

    on('voz:pide', (d) => {
      const x = this.seat(s);
      if (!x || !Array.isArray(d.ids) || !asks()) return;
      x.me.wants = new Set(d.ids.slice(0, 16).filter((id: unknown) => typeof id === 'string' && id !== x.id && x.hall.seats.has(id)));
      this.need(x.hall);
    });

    on('voz:habla', (d) => {
      const x = this.seat(s);
      if (x && turns()) this.speaks(x.code, x.id, x.me, d.on === true && x.me.mic && x.me.hush !== 'todos');
    });

    on('voz:juntos', (d) => {
      const x = this.seat(s);
      const room = x && this.room(x.code);
      if (!room || !Array.isArray(d.ids) || !calls()) return;
      const { side } = x.hall;
      for (const k of side.keys()) if (!k.split(' ').every((id) => room.get(id))) side.delete(k);
      const here = room.players.map((p) => p.id).filter((id) => id !== x.id);
      const mine = here.filter((id) => d.ids.includes(id));
      for (const id of here) side.set(duo(x.id, id), mine.includes(id));
      // Los que están conmigo también están juntos entre sí.
      mine.forEach((a, i) => mine.slice(i + 1).forEach((b) => side.set(duo(a, b), true)));
      this.tell(x.code, x.hall);
    });

    on('voz:trozo', (b) => {
      const x = this.seat(s);
      if (!x?.me.needed || !Buffer.isBuffer(b) || b.length !== BYTES || !frames()) return;
      for (const y of x.hall.seats.values()) {
        // A quien va atrasado no se le guarda más: una voz que llega tarde ya no sirve, y le taparía el juego.
        if (y === x.me || y.hush || !y.wants.has(x.id) || (y.s.conn as unknown as { writeBuffer: unknown[] }).writeBuffer.length > QUEUE || !this.perSecond()) continue;
        this.fresh += COST;
        x.hall.bytes += COST;
        y.s.emit('voz:trozo', x.id, b);
      }
      if (!this.relay(x.hall)) this.tell(x.code, x.hall);
    });

    s.on('disconnect', () => {
      for (const [code, h] of this.halls) for (const [id, x] of h.seats) if (x.s === s) {
        this.speaks(code, id, x, false);
        h.seats.delete(id);
        this.tell(code, h);
      }
    });
  }
}
