import type { Server, Socket } from 'socket.io';
import { REACTIONS, type LiveCard, type RoomView, type Wisher } from '../shared/types.ts';
import { MAX_PLAYERS, type Room } from './game.ts';

/*
 * Partidas en vivo: mirar sin jugar. Quien manda en la sala decide quién puede: nadie, sus amistades o cualquiera, también sin cuenta.
 *
 * Quien mira no está en la sala. Va por un canal aparte (`mira:KMPT`), así que nada de lo que se manda a la sala le llega por
 * descuido: ni la copia de la partida, ni el chat, ni la voz. Recibe lo mismo que enseñaría una TV, sin manos ni secretos,
 * y con otro nombre en vez del código, que sirve para entrar. La voz de quien lo permite se la manda `microfono.ts`.
 */

export const crowd = (code: string) => `mira:${code}`;
/** Gente mirando una misma partida. Pasado de ahí, el servidor no daría abasto. */
const FULL = 300;
/** Lo que se junta antes de contarlo: con cien personas aplaudiendo, un aviso y no cien. */
const BEAT = 450;
const WISHES = 20;

/** Quién mira, según su cuenta. `null`: no tiene. */
export interface Ties { id: string; name: string; photo: number; frame: string | null; friends: Set<string>; blocked: Set<string> }
interface Wish extends Wisher { s: Socket }
interface Stand {
  seats: Set<Socket>;
  /** Quienes quieren jugar la siguiente, por orden, y a quiénes ya se les dijo que no: siguen apuntados para ellos, y nadie más lo ve. */
  wishes: Map<string, Wish>; no: Set<string>;
  cheers: Map<string, number>; clap?: ReturnType<typeof setTimeout>; news?: ReturnType<typeof setTimeout>;
}
interface Options { rooms(): Iterable<Room>; ties(s: Socket): Promise<Ties | null>; /** ¿Hay que tener cuenta para jugar? */ strict(): boolean }
type Reply = (r: { ok: true; on?: boolean } | { ok: false; error: string; gone?: boolean; login?: boolean }) => void;

export class Lives {
  private io: Server;
  private opt: Options;
  /** Por el código de la sala: si la sala revive de su copia, el público sigue siendo el suyo. */
  private stands = new Map<string, Stand>();
  constructor(io: Server, opt: Options) { this.io = io; this.opt = opt; }

  /** La sala de un enlace para mirar, mientras se pueda. */
  room(id: unknown): Room | undefined {
    if (typeof id !== 'string' || id.length !== 8) return undefined;
    for (const r of this.opt.rooms()) if (r.air === id && r.door !== 'privada') return r;
    return undefined;
  }
  private stand(code: string): Stand {
    let x = this.stands.get(code);
    if (!x) this.stands.set(code, (x = { seats: new Set(), wishes: new Map(), no: new Set(), cheers: new Map() }));
    return x;
  }
  private may(room: Room, who: Ties | null): boolean {
    if (who && room.players.some((p) => p.user && who.blocked.has(p.user.id))) return false;
    if (room.door === 'publica') return true;
    const boss = room.get(room.hostId)?.user?.id;
    return room.door === 'amistades' && !!who && !!boss && (who.id === boss || who.friends.has(boss));
  }

  /** Lo que ve el público: lo de la TV, sin el código de la sala ni el alias de nadie. */
  static view(room: Room): RoomView {
    const v = room.view(null), bare = <P extends { alias: string | null }>(p: P): P => ({ ...p, alias: null });
    return { ...v, code: room.air, air: room.air, mira: true, tv: false, players: v.players.map(bare), gone: v.gone.map(bare) };
  }

  // ───────── El público ─────────

  async enter(s: Socket, id: unknown, reply: Reply) {
    const over = { ok: false as const, gone: true, error: 'Esta partida ya no está en vivo' };
    if (!this.room(id)) return reply(over);
    const who = await this.opt.ties(s), room = this.room(id);
    // Mientras se miraba quién es, pudo irse o entrar en una sala a jugar.
    if (!s.connected || s.data.playerId) return reply({ ok: false, error: 'Ya estás en una sala' });
    if (!room || !this.may(room, who)) return reply(!room || who ? over : { ...over, login: true, error: 'Solo la ven sus amistades' });
    const { seats } = this.stand(room.code);
    if (!seats.has(s) && seats.size >= FULL) return reply({ ok: false, gone: true, error: 'Ya no cabe más gente mirando' });
    if (s.data.mira !== room.code) this.out(s);
    s.data = { mira: room.code };
    s.join(crowd(room.code));
    seats.add(s);
    s.emit('estado', Lives.view(room));
    s.emit('vivo', { n: seats.size });
    this.tell(room.code);
    reply({ ok: true });
  }
  out(s: Socket) {
    const code = s.data.mira as string | undefined, x = code && this.stands.get(code);
    if (!code || !x) return;
    delete s.data.mira;
    s.leave(crowd(code));
    x.seats.delete(s);
    for (const [id, w] of x.wishes) if (w.s === s) x.wishes.delete(id);
    this.tell(code);
  }
  /** Se acabó mirar. */
  private end(code: string, list: Iterable<Socket>) {
    for (const s of [...list]) { this.out(s); s.emit('vivo:fin'); }
  }
  /** La sala ya no existe. */
  drop(code: string) {
    const x = this.stands.get(code);
    if (!x) return;
    this.end(code, x.seats);
    clearTimeout(x.clap); clearTimeout(x.news);
    this.stands.delete(code);
  }
  see(s: Socket): RoomView | null {
    for (const r of this.opt.rooms()) if (r.code === s.data.mira) return Lives.view(r);
    return null;
  }

  private doors = new WeakMap<Room, string>();
  /** Algo cambió en la sala: el público lo ve, si todavía puede. */
  follow(room: Room) {
    const x = this.stands.get(room.code), was = this.doors.get(room), now = `${room.door}:${room.hostId}`;
    this.doors.set(room, now);
    if (!x) return;
    if (room.door === 'privada' || !room.players.some((p) => !p.out)) return this.end(room.code, x.seats);
    if (was && was !== now) {
      this.tell(room.code);
      // Se quedó solo para las amistades de quien manda: sale quien no lo sea.
      if (room.door === 'amistades') for (const s of x.seats) void this.opt.ties(s).then((who) => { if (s.data.mira === room.code && !this.may(room, who)) this.end(room.code, [s]); }).catch(() => this.end(room.code, [s]));
    }
    if (x.seats.size) this.io.to(crowd(room.code)).emit('estado', Lives.view(room));
  }

  /** Cuánta gente mira. A quien manda, además, quiénes quieren jugar. */
  tell(code: string) {
    const x = this.stands.get(code);
    if (x) x.news ??= setTimeout(() => { x.news = undefined; this.say(code, x); }, BEAT);
  }
  private say(code: string, x: Stand, only?: Socket) {
    const room = [...this.opt.rooms()].find((r) => r.code === code), n = x.seats.size;
    for (const id of only ? [only.id] : this.io.sockets.adapter.rooms.get(code) ?? []) {
      const s = this.io.sockets.sockets.get(id);
      const wishes = room && s?.data.playerId === room.hostId ? [...x.wishes].filter(([w]) => !x.no.has(w)).map(([, { s: _s, ...w }]) => w) : [];
      s?.emit('vivo', { n, wishes });
    }
    if (!only) this.io.to(crowd(code)).emit('vivo', { n });
  }
  /** A quien acaba de entrar o de volver a la sala. */
  greet(s: Socket) {
    const x = this.stands.get(s.data.code);
    if (x) this.say(s.data.code, x, s); else s.emit('vivo', { n: 0, wishes: [] });
  }

  cheer(s: Socket, emoji: string) {
    const code = s.data.mira as string, x = this.stands.get(code);
    if (!x || !REACTIONS.includes(emoji)) return;
    x.cheers.set(emoji, (x.cheers.get(emoji) ?? 0) + 1);
    x.clap ??= setTimeout(() => {
      x.clap = undefined;
      this.io.to(code).to(crowd(code)).emit('publico', Object.fromEntries(x.cheers));
      x.cheers.clear();
    }, BEAT);
  }
  /** Las de quienes juegan también las ve el público. */
  relay(code: string, event: string, data: unknown) { this.io.to(code).to(crowd(code)).emit(event, data); }

  // ───────── Quiero jugar ─────────

  async wish(s: Socket, on: boolean, name: string, reply: Reply) {
    const code = s.data.mira as string | undefined, x = code && this.stands.get(code);
    if (!x) return reply({ ok: false, error: 'Esta partida ya no está en vivo' });
    if (!on) {
      for (const [id, w] of x.wishes) if (w.s === s) x.wishes.delete(id);
      this.tell(code);
      return reply({ ok: true, on: false });
    }
    const who = await this.opt.ties(s);
    if (!who && this.opt.strict()) return reply({ ok: false, login: true, error: 'Para jugar hay que entrar con una cuenta' });
    if (!s.connected || s.data.mira !== code) return;
    const w: Wish = { s, id: who?.id ?? s.id, name: who?.name ?? name, photo: who?.photo ?? 0, frame: who?.frame ?? null };
    if (!w.name) return reply({ ok: false, error: 'Escribe tu nombre' });
    if (!x.wishes.has(w.id) && x.wishes.size >= WISHES) return reply({ ok: false, error: 'Ya hay mucha gente esperando' });
    x.wishes.set(w.id, w);
    this.tell(code);
    reply({ ok: true, on: true });
  }
  /** Quien manda dice que sí o que no. Con un sí, su teléfono recibe el código y entra como cualquiera. */
  answer(s: Socket, room: Room, id: unknown, yes: boolean, reply: Reply) {
    const x = this.stands.get(room.code), w = typeof id === 'string' && x?.wishes.get(id);
    if (s.data.playerId !== room.hostId) return reply({ ok: false, error: 'Lo decide quien manda en la sala' });
    if (!x || !w) return reply({ ok: false, error: 'Ya no está mirando' });
    if (!yes) { x.no.add(w.id); this.tell(room.code); return reply({ ok: true }); }
    if (room.playing) return reply({ ok: false, error: 'Podrá entrar cuando acabe la partida' });
    if (room.players.filter((p) => !p.out).length >= MAX_PLAYERS) return reply({ ok: false, error: `La sala está llena (${MAX_PLAYERS})` });
    x.wishes.delete(w.id);
    this.tell(room.code);
    w.s.emit('vivo:pasa', { code: room.code });
    reply({ ok: true });
  }

  // ───────── La lista ─────────

  /** Las que esta persona puede mirar ahora: primero las de sus amistades y luego las que tienen más público. */
  async list(s: Socket): Promise<LiveCard[]> {
    const open = [...this.opt.rooms()].filter((r) => r.door !== 'privada' && r.phase !== 'podium' && r.live().length);
    if (!open.length) return [];
    const who = await this.opt.ties(s);
    return open.filter((r) => this.may(r, who)).map((r): LiveCard => {
      const here = r.players.filter((p) => p.connected);
      return {
        id: r.air, game: r.game, host: r.get(r.hostId)?.name ?? here[0].name, count: here.length, playing: r.playing, watching: this.stands.get(r.code)?.seats.size ?? 0,
        people: here.slice(0, 4).map((p) => ({ id: p.id, name: p.name, photo: p.photoV, color: p.color, frame: p.user?.frame ?? null })),
        friend: !!who && here.some((p) => p.user && who.friends.has(p.user.id)),
      };
    }).sort((a, b) => Number(b.friend) - Number(a.friend) || b.watching - a.watching || Number(b.playing) - Number(a.playing)).slice(0, 12);
  }
}
