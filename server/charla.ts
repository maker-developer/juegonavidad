import type { Socket } from 'socket.io';
import { CALL_MAX, type CallEvent, type Live } from '../shared/types.ts';
import { clock } from '../shared/voz.ts';
import type { Db } from './db.ts';
import type { Voices } from './microfono.ts';

/*
 * La charla: la voz en vivo de un chat o de un grupo. Alguien toca el micrófono y ya está dentro; los demás lo ven y entran cuando quieran, sin que suene ningún timbre.
 * Aquí se lleva quién está, el contador y lo que queda escrito en la conversación. La voz va por `microfono.ts`, igual que en una sala.
 */
interface Seat {
  s: Socket | null;
  /** Cuándo perdió la señal. Su sitio le espera un momento. */
  gone: number;
}
interface Call {
  chat: string; seats: Map<string, Seat>;
  /** Lo hablado ya, y desde cuándo hay dos o más. El tiempo a solas no cuenta. */
  done: number; since: number;
  /** Desde cuándo no hay nadie más. */
  alone: number;
  /** Todas las personas que pasaron por ella. */
  who: string[];
  /** A quiénes se les cuenta: la gente del chat. */
  people: string[];
  /** Su renglón en la conversación. */
  message: number;
  /** Lo que se escribe en la base va en orden. */
  work: Promise<void>;
}
interface Me { id: string; name: string; photo_v: number }
interface Talk { id: string; kind: 'dm' | 'grupo'; name: string }
type Answer = { ok?: boolean; error?: string } & Record<string, unknown>;
interface Deps {
  voices?: Voices;
  limit: { ok(key: string, max: number, ms: number): boolean };
  sockets(id: string): Iterable<Socket>;
  seat(me: string, chat: unknown): Promise<Talk | null>;
  people(chat: string, me?: string): Promise<{ user_id: string; muted: boolean; state: string | null }[]>;
  /** El renglón de la charla llegó a la conversación, o cambió. */
  spread(kind: 'mensaje' | 'cambio', id: number): Promise<unknown>;
  /** A quien no está mirando, un aviso en su teléfono. */
  call(me: Me, c: Talk): Promise<void>;
}
export interface Times { hush: number; grace: number; alone: number; silence: number; back: number; every: number }
const MINUTE = 60_000;
const no = (error: string): Answer => ({ ok: false, error });
/** Un no definitivo: aunque insista, ahí ya no se entra. */
const never = (error?: string): Answer => ({ ok: false, over: true, ...(error ? { error } : {}) });

export class Calls {
  private live = new Map<string, Call>();
  private born = Date.now();
  private db: Db;
  private deps: Deps;
  private t: Times;

  /**
   * `hush`: quien toca sin querer y cuelga enseguida no molesta a nadie. `grace`: lo que se guarda el sitio de quien pierde la señal. `alone`: lo que se espera a solas.
   * `silence`: sin que nadie diga nada, es que se la dejaron abierta. `back`: recién arrancado el servidor, quienes estaban hablando siguen donde iban.
   */
  constructor(db: Db, deps: Deps, times: Partial<Times> = {}) {
    [this.db, this.deps] = [db, deps];
    this.t = { hush: 1200, grace: 45_000, alone: 5 * MINUTE, silence: 30 * MINUTE, back: 5 * MINUTE, every: 5000, ...times };
    if (deps.voices) deps.voices.moved = (chat, id) => this.leave(chat, id);
    setInterval(() => this.tick(), this.t.every).unref();
  }

  /** Cómo va la charla de ese chat, si hay. */
  of(chat: string): Live | null { const c = this.live.get(chat); return c ? this.view(c) : null; }
  /** ¿Es el renglón de una charla que sigue? */
  running(chat: string, message: number) { return this.live.get(chat)?.message === message; }
  private ms = (c: Call) => c.done + (c.since ? Date.now() - c.since : 0);
  private view = (c: Call): Live => ({ ms: this.ms(c), runs: !!c.since, people: [...c.seats.keys()], away: [...c.seats].filter(([, x]) => x.gone).map(([id]) => id) });
  private tell(c: Call, why?: CallEvent['why']) {
    const e: CallEvent = { chat: c.chat, live: this.live.get(c.chat) === c ? this.view(c) : null, ms: this.ms(c), ...(why ? { why } : {}) };
    for (const id of c.people) for (const s of this.deps.sockets(id)) s.emit('charla', e);
  }
  /** El contador corre mientras hay dos o más, y es el mismo para todos. */
  private count(c: Call, at = Date.now()) {
    if (c.seats.size > 1) { c.since ||= at; c.alone = 0; }
    else { if (c.since) c.done += Math.max(0, at - c.since); c.since = 0; c.alone ||= Date.now(); }
  }
  private data = (c: Call, end = false) => JSON.stringify({ ms: this.ms(c), at: Date.now(), runs: !!c.since, in: [...c.seats.keys()], who: c.who, ...(end ? { end } : {}) });
  private save(c: Call, end = false) {
    const ms = this.ms(c), data = this.data(c, end);
    const body = !end ? 'Quiere hablar' : c.who.length > 1 ? `Hablaron ${clock(ms)}` : 'Quiso hablar';
    c.work = c.work.then(async () => {
      if (!c.message) return;
      const [m] = await this.db.query('update messages set body = $2, data = $3::jsonb where id = $1 and not deleted returning id', [c.message, body, data]);
      if (end && m) await this.deps.spread('cambio', c.message);
    }).catch((err) => console.error('charla', err.message));
  }

  async enter(me: Me, d: any, s: Socket): Promise<Answer> {
    const { voices } = this.deps;
    const [talk, people] = await Promise.all([this.deps.seat(me.id, d.chat), this.deps.people(typeof d.chat === 'string' ? d.chat.slice(0, 60) : '', me.id)]);
    if (!talk || !voices) return never('Ya no estás en esa conversación');
    if (talk.kind === 'dm' && !people.some((p) => p.state === 'amigos')) return never('Para hablar tienen que estar en sus amistades');
    if (typeof d.tab !== 'string') return no('No se pudo');
    // Vuelve de un corte y la charla ya no está: terminó mientras tanto. Salvo que quien se cayó fuera el servidor.
    if (d.back && !this.live.has(talk.id) && !(await this.resume(talk.id))) return never();
    if (!s.connected) return no('Se cortó la conexión');
    // De aquí al final no se espera por nada: dos que tocan a la vez entran en la misma.
    let c = this.live.get(talk.id);
    if (c && !c.seats.has(me.id) && c.seats.size >= CALL_MAX) return never(`Ya hay ${CALL_MAX} personas hablando`);
    const fresh = !c;
    if (!c) {
      if (!this.deps.limit.ok(`charla:${me.id}`, 6, 10 * MINUTE)) return no('Muchas veces seguidas. Espera un rato.');
      c = { chat: talk.id, seats: new Map(), done: 0, since: 0, alone: 0, who: [], people: [], message: 0, work: Promise.resolve() };
      this.live.set(talk.id, c);
    }
    // Se habla en un solo sitio a la vez.
    for (const o of [...this.live.values()]) if (o !== c && o.seats.has(me.id)) this.leave(o.chat, me.id);
    c.people = people.map((p) => p.user_id);
    const known = c.seats.has(me.id);
    c.seats.set(me.id, { s, gone: 0 });
    if (!c.who.includes(me.id)) c.who.push(me.id);
    this.count(c);
    voices.sit(talk.id, me.id, s, d.tab, d.mic === true);
    this.tell(c);
    if (fresh) this.announce(c, me, talk); else if (!known) this.save(c);
    return { live: this.view(c) };
  }
  /** Queda escrito en la conversación y se avisa a quien no está mirando. */
  private announce(c: Call, me: Me, talk: Talk) {
    const on = () => this.live.get(c.chat) === c;
    c.work = new Promise<void>((ok) => setTimeout(ok, this.t.hush)).then(async () => {
      if (!on()) return;
      const [m] = await this.db.query(`insert into messages (chat_id, user_id, kind, body, data) values ($1, $2, 'charla', 'Quiere hablar', $3::jsonb) returning id`, [c.chat, me.id, this.data(c)]);
      c.message = m.id;
      await this.deps.spread('mensaje', m.id);
      if (on()) await this.deps.call(me, talk);
    }).catch((err) => console.error('charla', err.message));
  }
  /** El servidor se reinició con gente hablando. Sus teléfonos se siguen oyendo entre ellos: aquí se recupera por dónde iban. */
  private async resume(chat: string): Promise<boolean> {
    if (Date.now() - this.born > this.t.back) return false;
    const [m] = await this.db.query(`select id, data from messages where chat_id = $1 and kind = 'charla' and not deleted order by id desc limit 1`, [chat]);
    if (this.live.has(chat)) return true;
    const now = Date.now();
    if (!m?.data?.in?.length || m.data.end || now - m.data.at > 12 * 60 * MINUTE) return false;
    const c: Call = {
      chat, seats: new Map((m.data.in as string[]).map((id) => [id, { s: null, gone: now }])), done: m.data.ms + (m.data.runs ? now - m.data.at : 0), since: 0, alone: 0,
      who: m.data.who, people: [], message: m.id, work: Promise.resolve(),
    };
    this.count(c);
    this.live.set(chat, c);
    return true;
  }

  leave(chat: string, id: string, why: CallEvent['why'] = 'fin') {
    const c = this.live.get(chat), x = c?.seats.get(id);
    if (!c || !x) return;
    c.seats.delete(id);
    this.count(c, x.gone || Date.now());
    this.deps.voices!.rise(chat, id);
    // Entre dos, si alguien cuelga se acabó. En un grupo sigue mientras quede alguien.
    if (!c.seats.size || (chat.startsWith('d:') && c.who.length > 1)) return this.end(c, why);
    this.tell(c);
    this.save(c);
  }
  private end(c: Call, why: CallEvent['why']) {
    if (this.live.get(c.chat) !== c) return;
    if (c.since) { c.done = this.ms(c); c.since = 0; }
    this.live.delete(c.chat);
    for (const id of c.seats.keys()) this.deps.voices!.rise(c.chat, id);
    c.seats.clear();
    this.tell(c, why);
    this.save(c, true);
  }
  /** Se acabó para todos: dejaron de ser amistades o la conversación ya no existe. */
  close(chat: string) { const c = this.live.get(chat); if (c) this.end(c, 'fin'); }
  /** Cambió la gente del grupo: quien ya no está deja de oír, y quien llega se entera. */
  async refresh(chat: string) {
    const c = this.live.get(chat);
    if (!c) return;
    const now = (await this.deps.people(chat)).map((p) => p.user_id);
    for (const id of [...c.seats.keys()]) if (!now.includes(id)) this.leave(chat, id);
    c.people = now;
    if (this.live.get(chat) === c) this.tell(c);
  }

  private tick() {
    const now = Date.now();
    for (const c of [...this.live.values()]) {
      for (const [id, x] of [...c.seats]) if (x.gone && now - x.gone > this.t.grace) this.leave(c.chat, id, 'corte');
      if (this.live.get(c.chat) !== c) continue;
      if (c.alone && now - c.alone > this.t.alone) this.end(c, 'solo');
      else if (!c.alone && now - this.deps.voices!.silent(c.chat) > this.t.silence) this.end(c, 'silencio');
    }
  }

  attach(s: Socket, on: (event: string, fn: (me: Me, d: any) => Promise<object>) => void) {
    on('charla:entrar', (me, d) => this.enter(me, d, s));
    on('charla:salir', async (me, d) => {
      const c = this.live.get(String(d.chat)), x = c?.seats.get(me.id);
      // Desde el aparato en el que habla. O desde otra conexión si perdió la señal: colgó sin ella y lo dice al volver.
      if (c && x && (x.s === s || x.gone)) this.leave(c.chat, me.id);
      return {};
    });
    s.on('disconnect', () => {
      for (const c of this.live.values()) for (const x of c.seats.values()) if (x.s === s && !x.gone) { x.gone = Date.now(); this.tell(c); }
    });
  }
}
