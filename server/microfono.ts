import { isIPv4, isIPv6 } from 'node:net';
import type { Server, Socket } from 'socket.io';
import type { Door } from '../shared/types.ts';
import { BUNCH, BYTES, type Aire, type Crew } from '../shared/voz.ts';
import type { Db } from './db.ts';
import type { Room } from './game.ts';
import { crowd } from './vivo.ts';

interface Seat {
  s: Socket; tab: string; mic: boolean; on: boolean;
  /** De quiénes quiere la voz por el servidor. */
  wants: Set<string>;
  /** Alguien le oye por aquí. */
  needed: boolean;
  place: string;
  /** Hasta qué puerta deja que le oiga quien mira la partida, y si para ellos su foto está encendida. */
  air: Door; lit: boolean;
  /** Lo que lleva dicho y todavía no ha salido hacia el público. */
  bunch: Buffer[];
}
/** `side`: por parejas, si están en el mismo cuarto. Solo lo que alguien ha dicho. `aired`: lo gastado en su público. `spoke`: cuándo se oyó a alguien por última vez. */
interface Hall { seats: Map<string, Seat>; side: Map<string, boolean>; bytes: number; aired: number; door: Door; relay: boolean; spoke: number }
/** Se habla en una sala, que se llama por sus letras, o en la charla de un chat: `d:…` entre dos y `g:…` en un grupo. */
const chatty = (key: string) => key.includes(':');
const duo = (a: string, b: string) => (a < b ? `${a} ${b}` : `${b} ${a}`);
type On = (event: string, fn: (data: any, reply: (r: any) => void) => void) => void;

/** `meter(40, 10_000)`: dice que sí 40 veces cada diez segundos. */
const meter = (max: number, ms: number) => {
  let [n, since] = [0, 0];
  return (by = 1) => { const t = Date.now(); if (t - since > ms) [n, since] = [0, t]; return (n += by) <= max; };
};
/** Lo que ocupa un trozo en el camino: la voz y los sobres en que viaja. Una tanda para el público es más grande y se parte en dos. */
const COST = BYTES + 180;
const ENVELOPE = 230;
/** Trozos por segundo que se reparten entre todas las salas. Por encima se pierde voz, nunca juego: el servidor es pequeño. */
const PER_SECOND = 600;
/** Lo que puede esperar en la puerta de cada aparato: seis trozos de dos sobres, un cuarto de segundo. */
const QUEUE = 12;
/** La parte del tope del mes que puede gastar el público. El resto queda siempre para quienes juegan y no logran conectarse. */
const SHARE = 0.75;
/** Cuántas personas del público pueden oír una misma partida: con más, el servidor no daría abasto y se oiría a saltos. */
const EARS = 100;
const doorOf = (v: unknown): Door => (v === 'publica' || v === 'amistades' ? v : 'privada');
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
 * La voz en vivo. Va directa de un teléfono a otro: aquí se presentan y se dice quién tiene el micrófono abierto.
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
  private toCrowd = meter(PER_SECOND, 1000);
  /** Lo que ha gastado el público desde que arrancó el servidor. */
  private aired = 0;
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
      if (!chatty(code) && !this.room(code)) { this.halls.delete(code); continue; }
      const open = [...h.seats].filter(([, x]) => x.mic).map(([id]) => id);
      for (const [id, x] of h.seats) for (const o of open) if (o !== id) { this.pairs[0]++; if (x.wants.has(o)) this.pairs[1]++; }
    }
    if (this.fresh || this.key !== month()) await this.save();
    if (this.pairs[0] >= 60) {
      console.log(`🎙️ voz: ${Math.round((this.pairs[1] / this.pairs[0]) * 100)} % por el servidor, ${Math.round((this.used + this.fresh) / 1e6)} MB este mes, ${Math.round(this.aired / 1e6)} MB del público`);
      this.pairs = [0, 0];
    }
    for (const [code, h] of this.halls) if (h.relay !== this.relay(h)) this.tell(code, h);
  }
  private relay = (h: Hall) => this.used + this.fresh < this.limit && h.bytes < this.perRoom;

  /** Dónde habla cada aparato: en una sala o en una charla, nunca en las dos. */
  private at = new WeakMap<Socket, { key: string; id: string }>();
  /** Quien estaba en una charla se va a hablar a otro sitio. Lo pone `charla.ts`. */
  moved: (key: string, id: string) => void = () => {};

  private seat(s: Socket) {
    const at = this.at.get(s);
    const hall = at && this.halls.get(at.key);
    const me = at && hall?.seats.get(at.id);
    if (me?.s !== s || (!chatty(at!.key) && (s.data.code !== at!.key || s.data.playerId !== at!.id))) return null;
    return { key: at!.key, id: at!.id, hall: hall!, me };
  }
  private people = (h: Hall) => [...h.seats].map(([id, x]) => ({ id, tab: x.tab, mic: x.mic, on: x.on }));
  /** A cada quien, cómo está la voz de su sala o de su charla. */
  private tell(key: string, h: Hall) {
    h.relay = this.relay(h);
    const people = this.people(h);
    // Con una TV puesta hay un salón con gente alrededor, aunque alguno entre con sus datos y no por el wifi.
    const parlour = [...(this.io.sockets.adapter.rooms.get(key) ?? [])].some((id) => !this.io.sockets.sockets.get(id)?.data.playerId);
    for (const [id, x] of h.seats) {
      // Quien llama por un chat lo hace porque no está al lado: ahí no se supone ni se pregunta nada.
      const rest = chatty(key) ? [] : [...h.seats].filter(([o]) => o !== id).map(([o, y]) => ({ o, said: h.side.get(duo(id, o)), home: y.place === x.place, close: zone(y.place) === zone(x.place) }));
      x.s.emit('voz:gente', {
        at: key, people, near: rest.filter((y) => y.said ?? y.home).map((y) => y.o), ask: rest.some((y) => y.said === undefined && (y.close || parlour)), relay: h.relay,
      } satisfies Crew);
    }
    this.stage(key, h);
    if (!h.seats.size) this.halls.delete(key);
  }
  /** Se sienta a hablar, vuelve con otra conexión o cambia su micrófono. Por persona cuenta un solo aparato: el último. */
  sit(key: string, id: string, s: Socket, tab: string, mic: boolean, air: Door = 'privada') {
    const from = this.at.get(s);
    if (from && (from.key !== key || from.id !== id)) { if (chatty(from.key)) this.moved(from.key, from.id); else this.rise(from.key, from.id, s); }
    const h = this.halls.get(key) ?? { seats: new Map(), side: new Map(), bytes: 0, aired: 0, door: 'privada', relay: true, spoke: Date.now() };
    this.halls.set(key, h);
    const was = h.seats.get(id);
    const me: Seat = was?.s === s ? was : { s, tab: '', mic: false, on: false, wants: new Set(), needed: false, place: placeOf(s), air, lit: false, bunch: [] };
    if (was && was !== me) { this.speaks(key, id, was, false); this.at.delete(was.s); }
    me.tab = tab.slice(0, 16);
    me.mic = mic;
    me.air = air;
    h.seats.set(id, me);
    this.at.set(s, { key, id });
    if (!me.mic) this.speaks(key, id, me, false);
    this.tell(key, h);
    // El aparato de antes se entera de que ya no lleva la voz.
    if (was && was !== me && was.s.connected) was.s.emit('voz:gente', { at: key, people: this.people(h), near: [], ask: false, relay: h.relay } satisfies Crew);
  }
  /** Se levanta. Con `s`, solo si sigue en ese aparato. */
  rise(key: string, id: string, s?: Socket) {
    const h = this.halls.get(key), x = h?.seats.get(id);
    if (!h || !x || (s && x.s !== s)) return;
    this.speaks(key, id, x, false);
    h.seats.delete(id);
    this.at.delete(x.s);
    this.tell(key, h);
  }
  /** Desde cuándo no se oye a nadie. */
  silent(key: string): number {
    const h = this.halls.get(key);
    return !h || [...h.seats.values()].some((x) => x.on) ? Date.now() : h.spoke;
  }
  /** Quien habla solo manda su voz aquí si a alguien le hace falta. */
  private need(key: string, h: Hall) {
    const heard = this.spare(h) && this.ears(key) > 0;
    for (const [id, x] of h.seats) {
      const needed = x.mic && ((h.relay && [...h.seats.values()].some((y) => y !== x && y.wants.has(id))) || (heard && this.airs(key, x)));
      if (needed !== x.needed) { x.needed = needed; x.s.emit('voz:hace-falta', { on: needed }); }
    }
  }
  private speaks(key: string, id: string, x: Seat, on: boolean) {
    if (x.on === on) return;
    x.on = on;
    if (on) x.bunch = [];
    const h = this.halls.get(key);
    if (h) h.spoke = Date.now();
    this.light(key, id, x);
    // En una sala lo ven todos, también la TV; en una charla, quien está dentro.
    if (!chatty(key)) this.io.to(key).emit('voz:habla', { id, on });
    else for (const y of h?.seats.values() ?? []) y.s.emit('voz:habla', { id, on });
  }
  /** Quien ya no está en la sala deja de oírse. */
  follow(room: Room) {
    const h = this.halls.get(room.code);
    if (!h) return;
    if (h.door !== room.door) { h.door = room.door; this.stage(room.code, h); }
    let gone = false;
    for (const [id, x] of h.seats) {
      if (x.s.connected && x.s.data.code === room.code && x.s.data.playerId === id && room.get(id)) continue;
      this.speaks(room.code, id, x, false);
      h.seats.delete(id);
      gone = true;
    }
    if (gone) this.tell(room.code, h);
  }

  // ───────── Quien mira la partida en vivo ─────────

  /** ¿Le oye el público? Solo si lo permitió para una puerta tan abierta como la de ahora. */
  private airs(key: string, x: Seat) {
    const door = chatty(key) ? 'privada' : this.room(key)?.door ?? 'privada';
    return x.mic && door !== 'privada' && (x.air === 'publica' || x.air === door);
  }
  private spare = (h: Hall) => this.used + this.fresh < this.limit * SHARE && h.aired < this.limit / 2;
  private watchers(key: string): Socket[] {
    const ids = this.io.sockets.adapter.rooms.get(crowd(key));
    return ids ? [...ids].flatMap((id) => this.io.sockets.sockets.get(id) ?? []) : [];
  }
  private ears = (key: string) => this.watchers(key).filter((s) => s.data.oye).length;
  /** Cambió quién habla, quién lo permite o quién puede mirar. */
  private stage(key: string, h: Hall) {
    for (const [id, x] of h.seats) this.light(key, id, x);
    this.need(key, h);
    this.show(key, h);
  }
  /** La foto de quien habla se ilumina también para el público, si le puede oír. */
  private light(key: string, id: string, x: Seat) {
    const lit = x.on && this.airs(key, x);
    if (lit === x.lit) return;
    x.lit = lit;
    this.io.to(crowd(key)).emit('voz:habla', { id, on: lit });
  }
  /** Al público, a quiénes puede oír. `only`: a quien acaba de llegar. */
  private show(key: string, h: Hall | undefined, only?: Socket) {
    const crew = [...(h?.seats ?? [])], open = h && this.spare(h) ? crew.filter(([, x]) => this.airs(key, x)).map(([id]) => id) : [];
    const full = this.ears(key) >= EARS;
    for (const s of only ? [only] : this.watchers(key)) {
      const place = placeOf(s);
      s.emit('voz:publico', { open: full && !s.data.oye ? [] : open, near: crew.some(([, x]) => x.place === place) } satisfies Aire);
    }
    if (only) for (const [id, x] of crew) if (x.lit) only.emit('voz:habla', { id, on: true });
  }
  /** Lo que alguien dice sale hacia el público de cinco en cinco trozos, o antes si ya terminó la frase. */
  private broadcast(key: string, h: Hall, id: string, x: Seat, b: Buffer) {
    x.bunch.push(b);
    if (x.bunch.length < BUNCH && !(b[3] & 1)) return;
    const all = Buffer.concat(x.bunch.splice(0)), ears = this.watchers(key).filter((s) => s.data.oye);
    // Ya no queda nadie oyendo: que deje de mandarla.
    if (!ears.length) return this.need(key, h);
    const to = ears.filter((s) => (s.conn as unknown as { writeBuffer: unknown[] }).writeBuffer.length <= QUEUE).map((s) => s.id);
    if (!to.length || !this.toCrowd(to.length)) return;
    const cost = (all.length + ENVELOPE) * to.length;
    this.fresh += cost; this.aired += cost; h.aired += cost;
    this.io.to(to).emit('voz:tanda', id, all);
    if (!this.spare(h)) { this.need(key, h); this.show(key, h); }
  }

  attach(s: Socket, on: On) {
    const [calls, asks, notes, turns, frames] = [meter(30, 10_000), meter(80, 10_000), meter(400, 10_000), meter(80, 10_000), meter(300, 10_000)];

    on('voz:hola', (d, reply) => {
      const { code, playerId: id } = s.data;
      const room = this.room(code);
      if (!room || !id || !room.get(id) || typeof d.tab !== 'string' || !calls()) return reply({ ok: false });
      this.sit(code, id, s, d.tab, d.mic === true, doorOf(d.al));
      reply({ ok: true });
    });

    on('voz:aire', (d) => {
      const x = this.seat(s);
      if (!x || chatty(x.key) || !calls()) return;
      x.me.air = doorOf(d.al);
      this.stage(x.key, x.hall);
    });

    on('voz:oigo', (d, reply) => {
      const key: string | undefined = s.data.mira;
      if (!key || !calls()) return reply({ ok: false });
      const h = this.halls.get(key);
      s.data.oye = d.on === true && (s.data.oye === true || this.ears(key) < EARS);
      if (h) this.need(key, h);
      this.show(key, h, s);
      reply({ ok: true });
    });

    on('voz:adios', () => {
      const x = this.seat(s);
      if (x) { if (chatty(x.key)) this.moved(x.key, x.id); else this.rise(x.key, x.id); }
    });

    on('voz:micro', (d) => {
      const x = this.seat(s);
      if (!x || x.me.mic === (d.on === true) || !calls()) return;
      x.me.mic = d.on === true;
      if (!x.me.mic) this.speaks(x.key, x.id, x.me, false);
      this.tell(x.key, x.hall);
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
      this.need(x.key, x.hall);
    });

    on('voz:habla', (d) => {
      const x = this.seat(s);
      if (x && turns()) this.speaks(x.key, x.id, x.me, d.on === true && x.me.mic);
    });

    on('voz:juntos', (d) => {
      const x = this.seat(s);
      const room = x && this.room(x.key);
      if (!room || !Array.isArray(d.ids) || !calls()) return;
      const { side } = x.hall;
      for (const k of side.keys()) if (!k.split(' ').every((id) => room.get(id))) side.delete(k);
      const here = room.players.map((p) => p.id).filter((id) => id !== x.id);
      const mine = here.filter((id) => d.ids.includes(id));
      for (const id of here) side.set(duo(x.id, id), mine.includes(id));
      // Los que están conmigo también están juntos entre sí.
      mine.forEach((a, i) => mine.slice(i + 1).forEach((b) => side.set(duo(a, b), true)));
      this.tell(x.key, x.hall);
    });

    on('voz:trozo', (b) => {
      const x = this.seat(s);
      if (!x?.me.needed || !Buffer.isBuffer(b) || b.length !== BYTES || !frames()) return;
      if (this.airs(x.key, x.me) && this.spare(x.hall)) this.broadcast(x.key, x.hall, x.id, x.me, b);
      if (!x.hall.relay) return;
      for (const y of x.hall.seats.values()) {
        // A quien va atrasado no se le guarda más: una voz que llega tarde ya no sirve, y le taparía el juego.
        if (y === x.me || !y.wants.has(x.id) || (y.s.conn as unknown as { writeBuffer: unknown[] }).writeBuffer.length > QUEUE || !this.perSecond()) continue;
        this.fresh += COST;
        x.hall.bytes += COST;
        y.s.emit('voz:trozo', x.id, b);
      }
      if (!this.relay(x.hall)) this.tell(x.key, x.hall);
    });

    s.on('disconnect', () => {
      const at = this.at.get(s);
      if (!at) return;
      if (!chatty(at.key)) return this.rise(at.key, at.id, s);
      // En una charla se le guarda el sitio: entre los teléfonos la voz puede seguir aunque el servidor pierda a uno.
      const x = this.halls.get(at.key)?.seats.get(at.id);
      if (x?.s === s) this.speaks(at.key, at.id, x, false);
    });
  }
}
