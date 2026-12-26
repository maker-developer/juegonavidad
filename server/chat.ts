import { randomBytes } from 'node:crypto';
import type { Socket } from 'socket.io';
import { CHAT_REACTIONS, GROUP_MAX, STICKERS, type ChatEvent, type ChatMessage, type ChatRow, type Member } from '../shared/types.ts';
import type { Db } from './db.ts';
import type { Room } from './game.ts';

const PAGE = 40;
const TEXT_MAX = 1000;

interface Me { id: string; name: string; photo_v: number }
type Answer = { ok?: boolean; error?: string } & Record<string, unknown>;
type On = (event: string, fn: (me: Me, d: any) => Promise<object>) => void;
interface Deps {
  limit: { ok(key: string, max: number, ms: number): boolean };
  photo(value: unknown): { type: string; data: Buffer } | null;
  room(code: string): Room | undefined;
  sockets(id: string): Iterable<Socket>;
  status(id: string): Member['status'];
  push(id: string, body: object, ttl: number): Promise<number>;
}

const no = (error: string): Answer => ({ ok: false, error });
const line = (v: unknown, max: number) => (typeof v === 'string' ? v.replace(/\s+/g, ' ').trim().slice(0, max) : '');
/** Conserva los saltos de línea, sin dejar que un mensaje ocupe la pantalla con renglones vacíos. */
const body = (v: unknown) => (typeof v === 'string' ? v.replace(/\r/g, '').replace(/[\u0000-\u0009\u000b-\u001f\u007f]/g, '').replace(/\n{3,}/g, '\n\n').trim().slice(0, TEXT_MAX) : '');
const num = (v: unknown) => (Number.isInteger(v) && (v as number) > 0 && (v as number) < 2 ** 31 ? (v as number) : 0);
const side = (v: unknown) => Math.min(4000, Math.max(1, Math.round(Number(v)) || 1));

const MESSAGE = `select m.id, m.chat_id, m.user_id, coalesce(u.name, 'Alguien') "name", m.kind, m.body, m.w, m.h, m.deleted, m.created_at, m.key,
  r.id rid, r.user_id ruser, coalesce(ru.name, 'Alguien') rname, r.kind rkind, r.body rbody, r.deleted rdeleted,
  (select jsonb_agg(jsonb_build_array(x.emoji, x.user_id) order by x.at) from chat_reactions x where x.message_id = m.id) hearts
  from messages m left join users u on u.id = m.user_id left join messages r on r.id = m.reply_to left join users ru on ru.id = r.user_id`;

const isGroup = (chat: string) => chat.startsWith('g:');
/** En un grupo, lo que escribe alguien a quien `me` bloqueó no existe para `me`. Las notas del grupo sí se ven. */
const HIDDEN = (m: string, me: string) => `(${m}.kind <> 'nota' and ${m}.chat_id like 'g:%' and exists (select 1 from friends b where b.state = 'bloqueo' and b.by_id = ${me}
  and b.a = least(${m}.user_id, ${me}) and b.b = greatest(${m}.user_id, ${me})))`;
/** El mensaje como lo ve esa persona: sin citas ni reacciones de quien bloqueó. */
function clean(m: ChatMessage, me: string, blocks: Set<string>): ChatMessage {
  if (!blocks.size) return m;
  const off = (id: string) => blocks.has(`${me}>${id}`);
  return { ...m, reply: m.reply && off(m.reply.from) ? null : m.reply, reactions: m.reactions.map((r) => ({ ...r, by: r.by.filter((id) => !off(id)) })).filter((r) => r.by.length) };
}

/** Mensajes entre amistades y en grupos. */
export class Chat {
  private db: Db;
  private deps: Deps;
  /** Conexiones con la pantalla apagada o la página escondida: esas sí necesitan el aviso del teléfono. */
  private hidden = new WeakSet<Socket>();
  away(s: Socket) { return this.hidden.has(s); }

  constructor(db: Db, deps: Deps) {
    this.db = db;
    this.deps = deps;
  }

  private view(m: any): ChatMessage {
    const reactions: ChatMessage['reactions'] = [];
    for (const [emoji, by] of m.hearts ?? []) {
      const r = reactions.find((x) => x.emoji === emoji);
      if (r) r.by.push(by); else reactions.push({ emoji, by: [by] });
    }
    return {
      id: m.id, chat: m.chat_id, from: m.user_id, name: m.name, kind: m.kind, body: m.deleted ? '' : m.body, at: +new Date(m.created_at),
      deleted: m.deleted, reactions, key: m.key ?? undefined,
      ...(m.kind === 'foto' ? { w: m.w, h: m.h } : {}),
      ...(m.kind === 'invitacion' ? { open: !!this.deps.room(m.body) } : {}),
      reply: m.rid ? { id: m.rid, from: m.ruser, name: m.rname, kind: m.rkind, body: m.rdeleted ? '' : m.rbody.slice(0, 140), deleted: m.rdeleted } : null,
    };
  }
  private async message(id: number) { return this.view((await this.db.query(`${MESSAGE} where m.id = $1`, [id]))[0]); }

  /** Solo devuelve la conversación si esa persona está dentro. */
  private async seat(me: string, chat: unknown) {
    if (typeof chat !== 'string' || chat.length > 60) return null;
    const [c] = await this.db.query(`select c.id, c.kind, c.name, c.owner, m.from_id, m.read_id, m.muted from chat_members m join chats c on c.id = m.chat_id where c.id = $1 and m.user_id = $2`, [chat, me]);
    return c as { id: string; kind: 'dm' | 'grupo'; name: string; owner: string | null; from_id: number; read_id: number; muted: boolean } | undefined ?? null;
  }
  /** Con `me`, dice también qué tiene cada quien con esa persona. */
  private async people(chat: string, me = ''): Promise<{ user_id: string; muted: boolean; state: string | null }[]> {
    return this.db.query(`select m.user_id, m.muted, f.state from chat_members m left join friends f on f.a = least(m.user_id, $2) and f.b = greatest(m.user_id, $2) where m.chat_id = $1`, [chat, me]);
  }
  /** Quién bloqueó a quién entre esas personas, como «quien bloqueó>a quién». */
  private async blocks(chat: string, ids: string[]): Promise<Set<string>> {
    if (!isGroup(chat)) return new Set();
    const rows = await this.db.query(`select a, b, by_id from friends where state = 'bloqueo' and a = any($1) and b = any($1)`, [ids]);
    return new Set(rows.map((f) => `${f.by_id}>${f.by_id === f.a ? f.b : f.a}`));
  }
  private async friends(me: string, ids: string[]): Promise<string[]> {
    const rows = await this.db.query(
      `select case when a = $1 then b else a end id from friends where (a = $1 or b = $1) and state = 'amigos'`, [me]);
    const all = new Set(rows.map((r) => r.id));
    return [...new Set(ids)].filter((id) => all.has(id));
  }
  private tell(ids: string[], e: ChatEvent, except?: Socket) {
    for (const id of ids) for (const s of this.deps.sockets(id)) if (s !== except) s.emit('chat', e);
  }
  /** Reparte un mensaje. A quien bloqueó a su autor no le llega. */
  private spread(kind: 'mensaje' | 'cambio', message: ChatMessage, ids: string[], blocks: Set<string>, except?: Socket) {
    for (const id of ids) if (!blocks.has(`${id}>${message.from}`)) this.tell([id], { kind, message: clean(message, id, blocks) }, except);
  }

  private async rows(me: string, only?: string): Promise<ChatRow[]> {
    const chats = await this.db.query(
      `select c.id, c.kind, c.name, c.owner, m.muted, l.id last,
         (select count(*)::int from messages x where x.chat_id = c.id and x.id > greatest(m.read_id, m.from_id) and x.user_id <> $1 and x.kind <> 'nota' and not x.deleted and not ${HIDDEN('x', '$1')}) unread
       from chat_members m join chats c on c.id = m.chat_id
       left join lateral (select x.id from messages x where x.chat_id = c.id and x.id > m.from_id and not ${HIDDEN('x', '$1')} order by x.id desc limit 1) l on true
       where m.user_id = $1 and ($2::text is null or c.id = $2) and (l.id is not null or c.kind = 'grupo' or $2::text is not null)
       order by l.id desc nulls last limit 100`, [me, only ?? null]);
    if (!chats.length) return [];
    const ids = chats.map((c) => c.id);
    const members = await this.db.query(
      `select m.chat_id, m.read_id, u.id, u.alias, u.name, u.photo_v, f.state, f.by_id from chat_members m join users u on u.id = m.user_id
       left join friends f on f.a = least(u.id, $2) and f.b = greatest(u.id, $2) where m.chat_id = any($1) order by m.joined_at, u.id`, [ids, me]);
    const lasts = new Map((await this.db.query(`${MESSAGE} where m.id = any($1)`, [chats.map((c) => c.last).filter(Boolean)])).map((m) => [m.id, this.view(m)]));
    return chats.map((c) => {
      const inside = members.filter((m) => m.chat_id === c.id);
      const other = inside.find((m) => m.id !== me);
      return {
        id: c.id, kind: c.kind, name: c.kind === 'dm' ? other?.name ?? 'Alguien' : c.name, owner: c.owner, muted: c.muted, unread: c.unread, last: lasts.get(c.last) ?? null,
        can: c.kind === 'grupo' || other?.state === 'amigos',
        members: inside.map((m) => ({ id: m.id, alias: m.alias, name: m.name, photo: m.photo_v, read: m.read_id, status: m.state === 'amigos' ? this.deps.status(m.id) : 'fuera',
          rel: m.state === 'amigos' ? 'amigo' as const : m.state === 'pedida' ? (m.by_id === me ? 'enviada' as const : 'recibida' as const) : null, ...(m.state === 'bloqueo' && m.by_id === me ? { blocked: true } : {}) })),
      };
    });
  }
  /** Conversaciones con algo sin leer, sin contar las silenciadas. */
  async unread(me: string): Promise<number> {
    const [n] = await this.db.query(
      `select count(*)::int n from chat_members m where m.user_id = $1 and not m.muted and exists (
         select 1 from messages x where x.chat_id = m.chat_id and x.id > greatest(m.read_id, m.from_id) and x.user_id <> $1 and x.kind <> 'nota' and not x.deleted and not ${HIDDEN('x', '$1')})`, [me]);
    return n.n;
  }

  private async page(me: string, chat: string, from: number, before: number) {
    const [list, mine] = await Promise.all([
      this.db.query(`${MESSAGE} where m.chat_id = $1 and m.id > $2 and ($3 = 0 or m.id < $3) and not ${HIDDEN('m', '$4::text')} order by m.id desc limit ${PAGE + 1}`, [chat, from, before, me]),
      isGroup(chat) ? this.db.query(`select case when a = $1 then b else a end id from friends where (a = $1 or b = $1) and state = 'bloqueo' and by_id = $1`, [me]) : [],
    ]);
    const blocks = new Set(mine.map((x) => `${me}>${x.id}`));
    return { messages: list.slice(0, PAGE).reverse().map((m) => clean(this.view(m), me, blocks)), more: list.length > PAGE };
  }
  private async note(chat: string, me: Me, text: string) {
    const [m] = await this.db.query(`insert into messages (chat_id, user_id, kind, body) values ($1, $2, 'nota', $3) returning id`, [chat, me.id, text]);
    this.tell((await this.people(chat)).map((p) => p.user_id), { kind: 'mensaje', message: await this.message(m.id) });
  }

  /** Una foto que llega por HTTP: con mala señal tarda, y por la conexión de la partida la cortaría. */
  upload(me: Me, q: Record<string, unknown>, photo: string) {
    return this.send(me, { chat: q.chat, key: q.key, reply: Number(q.reply), w: q.w, h: q.h, kind: 'foto', photo });
  }
  private async send(me: Me, d: any, s?: Socket): Promise<Answer> {
    const [c, people] = await Promise.all([this.seat(me.id, d.chat), this.people(line(d.chat, 60), me.id)]);
    if (!c) return no('Ya no estás en esa conversación');
    if (c.kind === 'dm' && !people.some((p) => p.state === 'amigos')) return no('Para escribirle tienen que estar en sus amistades');
    if (!this.deps.limit.ok(`chat:${me.id}`, 20, 10_000)) return no('Vas muy rápido. Espera unos segundos.');
    let kind: ChatMessage['kind'] = 'texto', text = '', photo: ReturnType<Deps['photo']> = null;
    if (d.kind === 'texto') { text = body(d.body); if (!text) return no('Escribe algo'); }
    else if (d.kind === 'sticker') { kind = 'sticker'; text = String(d.body); if (!Object.hasOwn(STICKERS, text)) return no('Ese sticker no existe'); }
    else if (d.kind === 'foto') {
      kind = 'foto';
      photo = this.deps.photo(d.photo);
      if (!photo) return no('No se pudo enviar esa foto');
      if (!this.deps.limit.ok(`fotos:${me.id}`, 60, 86_400_000)) return no('Ya mandaste 60 fotos hoy. Mañana puedes seguir.');
    } else if (d.kind === 'invitacion') {
      kind = 'invitacion';
      const room = s?.data.code && this.deps.room(s.data.code);
      if (!room || !s?.data.playerId) return no('Primero crea o entra a una sala');
      if (!this.deps.limit.ok(`invita:${c.id}:${me.id}`, 1, 15_000)) return no('Ya mandaste la invitación. Dales unos segundos.');
      text = room.code;
    } else return no('No se pudo enviar');

    const key = line(d.key, 40) || randomBytes(9).toString('base64url');
    const reply = num(d.reply) && (await this.db.query('select id from messages where id = $1 and chat_id = $2 and id > $3', [d.reply, c.id, c.from_id]))[0]?.id;
    // Con mala señal el mismo mensaje puede llegar dos veces: la clave hace que cuente una.
    const [m] = await this.db.query(
      `with nuevo as (insert into messages (chat_id, user_id, kind, body, reply_to, key, w, h) values ($1, $2, $3, $4, $5, $6, $7, $8)
         on conflict (user_id, key) do nothing returning id),
       foto as (insert into message_photos select id, $9::text, $10::bytea from nuevo where $9::text is not null),
       leido as (update chat_members set read_id = greatest(read_id, nuevo.id) from nuevo where chat_members.chat_id = $1 and chat_members.user_id = $2)
       select id from nuevo`,
      [c.id, me.id, kind, text, reply || null, key, photo ? side(d.w) : null, photo ? side(d.h) : null, photo?.type ?? null, photo?.data ?? null]);
    if (!m) {
      const [old] = await this.db.query('select id from messages where user_id = $1 and key = $2', [me.id, key]);
      return { message: await this.message(old.id) };
    }
    const ids = people.map((p) => p.user_id);
    const [message, blocks] = await Promise.all([this.message(m.id), this.blocks(c.id, ids)]);
    this.spread('mensaje', message, ids, blocks, s);
    const say = kind === 'texto' ? text.slice(0, 160) : kind === 'foto' ? '📷 Foto' : kind === 'sticker' ? `🦜 ${STICKERS[text as keyof typeof STICKERS].text}` : `Te invita a jugar en la sala ${text}`;
    const note = { title: c.kind === 'grupo' ? `${me.name} en ${c.name}` : me.name, body: say, tag: `chat-${c.id}`, url: kind === 'invitacion' ? `/?sala=${text}&ya` : `/?chat=${encodeURIComponent(c.id)}`,
      go: kind === 'invitacion' ? 'Entrar' : 'Responder', ...(me.photo_v ? { icon: `/cara/${me.id}?v=${me.photo_v}` } : {}) };
    for (const p of people) {
      if (p.user_id === me.id || (p.muted && kind !== 'invitacion') || blocks.has(`${p.user_id}>${me.id}`)) continue;
      if ([...this.deps.sockets(p.user_id)].some((x) => !this.hidden.has(x))) continue;
      void this.deps.push(p.user_id, note, kind === 'invitacion' ? 900 : 86_400).catch((err) => console.error('aviso de chat', err.message));
    }
    return { message: clean(message, me.id, blocks) };
  }

  /** Al borrarse una cuenta se van sus conversaciones privadas, y sus grupos pasan a otra persona. */
  async forget(id: string) {
    const chats = (await this.db.query('select chat_id from chat_members where user_id = $1', [id])).map((c) => c.chat_id);
    const others = chats.length ? (await this.db.query('select distinct user_id from chat_members where chat_id = any($1) and user_id <> $2', [chats, id])).map((p) => p.user_id) : [];
    await this.db.query(`delete from chats c using chat_members m where m.chat_id = c.id and m.user_id = $1 and c.kind = 'dm'`, [id]);
    for (const c of await this.db.query(`select chat_id from chat_members where user_id = $1`, [id])) await this.out(c.chat_id, id);
    this.tell(others, { kind: 'lista' });
  }
  private async out(chat: string, id: string) {
    await this.db.query('delete from chat_members where chat_id = $1 and user_id = $2', [chat, id]);
    const [next] = await this.db.query('select user_id from chat_members where chat_id = $1 order by joined_at, user_id limit 1', [chat]);
    if (!next) await this.db.query('delete from chats where id = $1', [chat]);
    else await this.db.query('update chats set owner = $2 where id = $1 and owner = $3', [chat, next.user_id, id]);
  }

  /** La foto de un mensaje, solo para quien está en la conversación. */
  async picture(me: string, id: number): Promise<{ type: string; data: Buffer } | null> {
    const [p] = await this.db.query(
      `select p.type, p.data from message_photos p join messages m on m.id = p.message_id join chat_members c on c.chat_id = m.chat_id
       where m.id = $1 and c.user_id = $2 and m.id > c.from_id`, [num(id), me]);
    return p ? { type: p.type, data: Buffer.from(p.data) } : null;
  }

  attach(s: Socket, on: On) {
    s.on('visible', (v: unknown) => { if (v) this.hidden.delete(s); else this.hidden.add(s); });

    on('chats', async (me) => ({ chats: await this.rows(me.id) }));
    on('chat:con', async (me, d) => {
      const [id] = await this.friends(me.id, [line(d.id, 20)]);
      if (!id) return no('Para escribirle tienen que estar en sus amistades');
      const chat = `d:${[me.id, id].sort().join(':')}`;
      await this.db.query(`insert into chats (id, kind) values ($1, 'dm') on conflict do nothing`, [chat]);
      await this.db.query('insert into chat_members (chat_id, user_id) values ($1, $2), ($1, $3) on conflict do nothing', [chat, me.id, id]);
      return { chat };
    });
    on('chat:abrir', async (me, d) => {
      const c = await this.seat(me.id, d.chat);
      if (!c) return no('Esa conversación ya no existe');
      const [[row], page] = await Promise.all([this.rows(me.id, c.id), this.page(me.id, c.id, c.from_id, num(d.before))]);
      return { chat: row, ...page };
    });
    on('chat:enviar', (me, d) => this.send(me, d, s));
    on('chat:leido', async (me, d) => {
      const c = await this.seat(me.id, d.chat);
      const id = num(d.id);
      if (!c || !id || id <= c.read_id) return {};
      const [r] = await this.db.query(`update chat_members set read_id = greatest(read_id, least($3, (select max(id) from messages where chat_id = $1))) where chat_id = $1 and user_id = $2 returning read_id`, [c.id, me.id, id]);
      this.tell((await this.people(c.id)).map((p) => p.user_id), { kind: 'leido', chat: c.id, user: me.id, id: r.read_id }, s);
      return {};
    });
    on('chat:escribe', async (me, d) => {
      const c = await this.seat(me.id, d.chat);
      if (c && this.deps.limit.ok(`escribe:${me.id}`, 6, 10_000)) {
        const ids = (await this.people(c.id)).map((p) => p.user_id);
        const blocks = await this.blocks(c.id, ids);
        this.tell(ids.filter((id) => id !== me.id && !blocks.has(`${id}>${me.id}`)), { kind: 'escribe', chat: c.id, user: me.id });
      }
      return {};
    });
    /** Un mensaje que esta persona puede ver. */
    const seen = async (me: Me, id: unknown) => {
      const [m] = await this.db.query(
        `select m.id, m.chat_id, m.user_id, m.kind, m.deleted from messages m join chat_members c on c.chat_id = m.chat_id and c.user_id = $2 where m.id = $1 and m.id > c.from_id`, [num(id), me.id]);
      return m as { id: number; chat_id: string; user_id: string; kind: string; deleted: boolean } | undefined;
    };
    const changed = async (me: Me, m: { id: number; chat_id: string }) => {
      const [message, people] = await Promise.all([this.message(m.id), this.people(m.chat_id)]);
      const ids = people.map((p) => p.user_id);
      const blocks = await this.blocks(m.chat_id, ids);
      this.spread('cambio', message, ids, blocks, s);
      return { message: clean(message, me.id, blocks) };
    };
    on('chat:reaccion', async (me, d) => {
      const m = await seen(me, d.id);
      if (!m || m.deleted || m.kind === 'nota') return no('Ese mensaje ya no está');
      if (d.emoji === null) await this.db.query('delete from chat_reactions where message_id = $1 and user_id = $2', [m.id, me.id]);
      else if (CHAT_REACTIONS.includes(d.emoji)) await this.db.query('insert into chat_reactions values ($1, $2, $3) on conflict (message_id, user_id) do update set emoji = excluded.emoji', [m.id, me.id, d.emoji]);
      else return no('No se pudo');
      return changed(me, m);
    });
    on('chat:borrar', async (me, d) => {
      const m = await seen(me, d.id);
      if (!m || m.user_id !== me.id || m.kind === 'nota') return no('Solo puedes borrar tus mensajes');
      await this.db.query(`update messages set deleted = true, body = '' where id = $1`, [m.id]);
      await this.db.query('delete from message_photos where message_id = $1', [m.id]);
      await this.db.query('delete from chat_reactions where message_id = $1', [m.id]);
      return changed(me, m);
    });

    on('chat:grupo', async (me, d) => {
      const name = line(d.name, 30);
      if (!name) return no('Ponle un nombre al grupo');
      const ids = await this.friends(me.id, Array.isArray(d.people) ? d.people.slice(0, GROUP_MAX - 1).map(String) : []);
      if (!ids.length) return no('Escoge al menos a una persona');
      if (!this.deps.limit.ok(`grupo:${me.id}`, 10, 3_600_000)) return no('Creaste muchos grupos seguidos. Espera un rato.');
      const chat = `g:${randomBytes(9).toString('base64url')}`;
      await this.db.query(`insert into chats (id, kind, name, owner) values ($1, 'grupo', $2, $3)`, [chat, name, me.id]);
      await this.db.query('insert into chat_members (chat_id, user_id) select $1, unnest($2::text[])', [chat, [me.id, ...ids]]);
      await this.note(chat, me, `${me.name} creó el grupo`);
      return { chat };
    });
    on('chat:editar', async (me, d) => {
      const c = await this.seat(me.id, d.chat);
      if (!c || c.kind !== 'grupo') return no('Ya no estás en ese grupo');
      const people = (await this.people(c.id)).map((p) => p.user_id);
      const name = d.name === undefined ? '' : line(d.name, 30);
      if (d.name !== undefined) {
        if (!name) return no('Ponle un nombre al grupo');
        await this.db.query('update chats set name = $2 where id = $1', [c.id, name]);
        await this.note(c.id, me, `${me.name} cambió el nombre a «${name}»`);
      }
      if (Array.isArray(d.add)) {
        const ids = (await this.friends(me.id, d.add.slice(0, GROUP_MAX).map(String))).filter((id) => !people.includes(id));
        if (people.length + ids.length > GROUP_MAX) return no(`Un grupo admite hasta ${GROUP_MAX} personas`);
        if (!ids.length) return no('Escoge al menos a una persona');
        // Quien entra después no ve lo que se habló antes.
        await this.db.query(`insert into chat_members (chat_id, user_id, from_id) select $1, unnest($2::text[]), coalesce((select max(id) from messages where chat_id = $1), 0) on conflict do nothing`, [c.id, ids]);
        const names = (await this.db.query('select name from users where id = any($1) order by name', [ids])).map((u) => u.name);
        await this.note(c.id, me, `${me.name} agregó a ${names.join(', ')}`);
      }
      if (typeof d.remove === 'string') {
        if (c.owner !== me.id || d.remove === me.id || !people.includes(d.remove)) return no('Solo quien administra el grupo puede sacar a alguien');
        const [u] = await this.db.query('select name from users where id = $1', [d.remove]);
        await this.out(c.id, d.remove);
        await this.note(c.id, me, `${me.name} sacó a ${u?.name ?? 'alguien'}`);
      }
      this.tell([...new Set([...people, ...(await this.people(c.id)).map((p) => p.user_id)])], { kind: 'lista' });
      return {};
    });
    on('chat:salir', async (me, d) => {
      const c = await this.seat(me.id, d.chat);
      if (!c || c.kind !== 'grupo') return no('Ya no estás en ese grupo');
      await this.note(c.id, me, `${me.name} salió del grupo`);
      const people = (await this.people(c.id)).map((p) => p.user_id);
      await this.out(c.id, me.id);
      this.tell(people, { kind: 'lista' });
      return {};
    });
    on('chat:silenciar', async (me, d) => {
      await this.db.query('update chat_members set muted = $3 where chat_id = $1 and user_id = $2', [line(d.chat, 60), me.id, d.on === true]);
      return {};
    });
  }
}
