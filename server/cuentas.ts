import { createHash, createHmac, randomBytes, randomInt, timingSafeEqual } from 'node:crypto';
import express, { type Express, type Request, type Response } from 'express';
import type { Server, Socket } from 'socket.io';
import webpush from 'web-push';
import { FRAME_RANK, LEFT, type Account, type Card, type Notice, type Relation, type Rivalry, type Session, type Stats, type Trophy } from '../shared/types.ts';
import { fold, match } from '../shared/buscar.ts';
import type { Times } from './charla.ts';
import { Chat } from './chat.ts';
import { BOTH, type Db } from './db.ts';
import { SCALE, type Player, type Room } from './game.ts';
import type { Voices } from './microfono.ts';
import { ipOf } from './sitio.ts';
import { tell } from './tabla.ts';
import { line as text, whole } from './texto.ts';
import type { Ties } from './vivo.ts';

const DAY = 86_400_000;
const SESSION_DAYS = 180;
const CODE_MINUTES = 10;
/** Con la partida en marcha, lo que lleva fuera alguien cuando se le recuerda que vuelva. */
const REMIND = 60_000 * SCALE;
/** Si al guardar una partida la base no contesta, los segundos que se espera cada vez para probar de nuevo: aguanta casi diez minutos caída. */
const AGAIN = [5, 10, 30, 60, 180, 300];
const RESERVED = new Set(['sabichoso', 'admin', 'soporte', 'ayuda', 'moderador', 'oficial', 'robot']);
/** Solo se manda a los servicios de avisos de los navegadores. */
const PUSH_HOSTS = /^(fcm\.googleapis\.com|updates\.push\.services\.mozilla\.com|[a-z0-9-]+\.push\.apple\.com|[a-z0-9.-]+\.notify\.windows\.com)$/;

const sha = (s: string) => createHash('sha256').update(s).digest('hex');
const newId = () => randomBytes(9).toString('base64url');
const same = (a: string, b: string) => { const [x, y] = [Buffer.from(a), Buffer.from(b)]; return x.length === y.length && timingSafeEqual(x, y); };
const cleanMail = (v: unknown) => { const m = text(v, 200).toLowerCase(); return /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(m) ? m : ''; };

interface Row {
  id: string; alias: string; name: string; photo_v: number; email: string | null; findable: boolean; created_at: Date | string;
  frame: string | null; frame_auto: boolean;
}
export interface Mail { send(to: string, code: string): Promise<void> }
interface Options {
  photo(value: unknown): Player['photo'];
  room(code: string): Room | undefined;
  rooms(): Iterable<Room>;
  mail?: Mail | null;
  /** Milisegundos que se espera antes de dar por ida a una persona: un corte de wifi no la apaga y la enciende. */
  calm?: number;
  /** La voz en vivo, para hablar también desde los chats. */
  voices?: Voices;
  /** Para las pruebas. */
  push?: typeof webpush.sendNotification;
  times?: Partial<Times>;
  google?: { id: string; secret: string; exchange?: (code: string, uri: string) => Promise<Record<string, unknown>> } | null;
  base?: string;
  /** Los avisos solo van a los teléfonos que los activaron en esta dirección: en la vieja, cerrada o apagada, no podrían abrirlos. */
  only?: () => string | null;
  /** La dirección a la que devuelve Google, si en su consola todavía no está anotada la oficial. Vacía, o la misma que la oficial, es como no ponerla. */
  back?: string;
}

/** Frena a quien insiste demasiado. */
class Limit {
  private hits = new Map<string, number[]>();
  private swept = 0;
  ok(key: string, max: number, ms: number) {
    const now = Date.now();
    const list = (this.hits.get(key) ?? []).filter((t) => now - t < ms);
    const fine = list.length < max;
    if (fine) list.push(now);
    this.hits.set(key, list);
    // Se tiran los apuntes viejos de vez en cuando. En cada llamada no: con mucha gente dentro son miles.
    if (this.hits.size > 5000 && now - this.swept > 60_000) {
      this.swept = now;
      for (const [k, v] of this.hits) if (!v.length || now - v[v.length - 1] > 3_600_000) this.hits.delete(k);
    }
    return fine;
  }
}

const cookie = (req: { headers: { cookie?: string } }, name: string) =>
  req.headers.cookie?.split(/;\s*/).find((c) => c.startsWith(name + '='))?.slice(name.length + 1) ?? '';

export class Accounts {
  private db: Db;
  private io: Server;
  private opt: Options;
  readonly limit = new Limit();
  private vapid: { publicKey: string; privateKey: string } | null = null;
  private who = new WeakMap<Socket, Promise<Row | null>>();
  private live = new Map<string, Set<Socket>>();
  private recorded = new WeakMap<Room, Set<string>>();
  /** Partidas que se están guardando, y la señal de que hay que hacerlo ya. */
  private saving = new Set<Promise<void>>();
  private hurry = () => {};
  private rush = new Promise<void>((ok) => { this.hurry = ok; });
  private chat: Chat;

  constructor(db: Db, io: Server, opt: Options) {
    this.db = db;
    this.io = io;
    this.opt = opt;
    this.chat = new Chat(db, {
      limit: this.limit, photo: opt.photo, room: opt.room, sockets: (id) => this.live.get(id) ?? [], status: (id) => this.status(id),
      push: (id, body, ttl) => this.push(id, body, ttl), voices: opt.voices, times: opt.times,
    });
  }

  async start() {
    const [row] = await this.db.query(`select value from config where key = 'vapid'`);
    if (row) this.vapid = JSON.parse(row.value);
    else {
      await this.db.query(`insert into config values ('vapid', $1) on conflict do nothing`, [JSON.stringify(webpush.generateVAPIDKeys())]);
      this.vapid = JSON.parse((await this.db.query(`select value from config where key = 'vapid'`))[0].value);
    }
    const sweep = () => Promise.all([
      this.db.query('delete from sessions where expires_at < now()'), this.db.query('delete from mail_codes where expires_at < now()'),
    ]).catch((err) => console.error('limpieza', err.message));
    void sweep();
    void this.frameAll();
    setInterval(sweep, DAY).unref();
  }

  // ───────── Entrar ─────────

  private base(req: Request) { return this.opt.base ?? `${req.protocol}://${req.get('host')}`; }
  private setCookie(req: Request, res: Response, name: string, value: string, ms: number, path = '/') {
    res.cookie(name, value, { httpOnly: true, sameSite: 'lax', secure: this.base(req).startsWith('https'), maxAge: ms, path });
  }
  private async openSession(req: Request, res: Response, userId: string) {
    const token = randomBytes(32).toString('base64url');
    await this.db.query('insert into sessions values ($1, $2, $3)', [sha(token), userId, new Date(Date.now() + SESSION_DAYS * DAY).toISOString()]);
    this.setCookie(req, res, 'sesion', token, SESSION_DAYS * DAY);
  }
  private async fromCookie(req: { headers: { cookie?: string } }): Promise<Row | null> {
    const token = cookie(req, 'sesion');
    if (!token) return null;
    const [u] = await this.db.query<Row>(
      `update users set seen_at = now() from sessions s where s.hash = $1 and s.expires_at > now() and users.id = s.user_id
       returning users.id, alias, name, photo_v, email, findable, created_at, frame, frame_auto`, [sha(token)]);
    return u ?? null;
  }

  /** Pases de un solo uso: quien tenía la cuenta abierta en la dirección vieja llega a la nueva sin volver a entrar. */
  private passes = new Map<string, { id: string; from: string; until: number }>();
  /** Un pase solo sirve en el aparato que lo pidió: mandado por un enlace a otra persona, no abre nada. */
  private device = (req: Request) => sha(`${ipOf(req)} ${req.headers['user-agent'] ?? ''}`);
  async pass(req: Request): Promise<string> {
    const me = await this.fromCookie(req);
    if (!me) return '';
    for (const [k, v] of this.passes) if (v.until < Date.now()) this.passes.delete(k);
    const token = randomBytes(32).toString('base64url');
    this.passes.set(sha(token), { id: me.id, from: this.device(req), until: Date.now() + 60_000 });
    return token;
  }
  async arrive(req: Request, res: Response, token: string): Promise<void> {
    const p = this.passes.get(sha(token));
    this.passes.delete(sha(token));
    // Quien ya entró en la nueva se queda con la cuenta que tiene.
    if (p && p.until > Date.now() && p.from === this.device(req) && !(await this.fromCookie(req))) await this.openSession(req, res, p.id);
  }

  private async freeAlias(from: string) {
    let base = from.normalize('NFD').replace(/[^a-zA-Z0-9]/g, '').toLowerCase().slice(0, 11);
    if (base.length < 3 || RESERVED.has(base)) base = 'jugador';
    for (let digits = 2; ; digits++) {
      for (let i = 0; i < 6; i++) {
        const alias = base + String(randomInt(10 ** (digits - 1), 10 ** digits));
        if (!(await this.db.query('select 1 from users where lower(alias) = $1', [alias])).length) return alias;
      }
    }
  }
  /** Devuelve la cuenta de ese correo o de ese Google, y la crea si es la primera vez. */
  private async account(by: { google?: string; email: string | null; name?: string }): Promise<string> {
    if (by.google) {
      const [u] = await this.db.query('select id from users where google = $1', [by.google]);
      if (u) return u.id;
    }
    if (by.email) {
      const [u] = await this.db.query('update users set google = coalesce(google, $2) where email = $1 returning id', [by.email, by.google ?? null]);
      if (u) return u.id;
    }
    const name = text(by.name, 14) || 'Jugador';
    const id = newId();
    await this.db.query('insert into users (id, alias, name, google, email) values ($1, $2, $3, $4, $5)',
      [id, await this.freeAlias(name), name, by.google ?? null, by.email]);
    void this.count();
    return id;
  }

  routes(app: Express) {
    const json = express.json({ limit: '4kb' });
    const safe = (fn: (req: Request, res: Response) => Promise<unknown>) => (req: Request, res: Response) => {
      fn(req, res).catch((err) => {
        // Un archivo demasiado grande o mal mandado no es un fallo del servidor.
        const status = err.status >= 400 && err.status < 500 ? err.status : 500;
        if (status === 500) console.error(req.path, err.message);
        if (!res.headersSent) res.status(status).json({ error: 'No se pudo. Prueba otra vez.' });
      });
    };

    app.get('/cara/:id', safe(async (req, res) => {
      const [u] = await this.db.query('select photo, photo_type from users where id = $1', [whole(req.params.id as string)]);
      if (!u?.photo) return res.status(404).end();
      res.set({ 'Content-Type': u.photo_type, 'Cache-Control': 'private, max-age=604800', 'X-Content-Type-Options': 'nosniff' });
      res.send(Buffer.from(u.photo));
    }));

    app.get('/chat-voz/:id', safe(async (req, res) => {
      const me = await this.fromCookie(req);
      const p = me && await this.chat.picture(me.id, Number(req.params.id));
      if (!p || !p.type.startsWith('audio/')) return res.status(404).end();
      res.set({ 'Content-Type': p.type, 'Cache-Control': 'private, max-age=604800, immutable', 'X-Content-Type-Options': 'nosniff', 'Accept-Ranges': 'bytes' });
      // El iPhone pide el sonido por trozos y no lo toca si no se los dan.
      const part = req.range(p.data.length);
      if (part === -1) return res.status(416).set('Content-Range', `bytes */${p.data.length}`).end();
      if (!part || part === -2 || part.type !== 'bytes' || part.length !== 1) return res.send(p.data);
      const { start, end } = part[0];
      res.status(206).set('Content-Range', `bytes ${start}-${end}/${p.data.length}`).send(p.data.subarray(start, end + 1));
    }));
    app.get('/chat-foto/:id', safe(async (req, res) => {
      const me = await this.fromCookie(req);
      const p = me && await this.chat.picture(me.id, Number(req.params.id));
      if (!p) return res.status(404).end();
      res.set({ 'Content-Type': p.type, 'Cache-Control': 'private, max-age=604800, immutable', 'X-Content-Type-Options': 'nosniff' });
      res.send(p.data);
    }));

    const file = express.raw({ type: ['image/jpeg', 'image/png', 'image/webp', 'audio/webm'], limit: '1mb' });
    app.post('/api/chat-archivo', safe(async (req, res) => {
      const me = await this.fromCookie(req);
      if (!me) return res.status(401).json({ ok: false, error: 'Entra con tu cuenta' });
      // Hasta saber quién es no se recibe el archivo.
      await new Promise<void>((ok, no) => file(req, res, (err?: unknown) => (err ? no(err) : ok())));
      // Lo escrito va en una cabecera y no en la dirección, que suele quedar en los registros de los servidores.
      let said = '';
      try { said = decodeURIComponent(req.get('x-texto') ?? ''); } catch { /* mal escrita: la foto sale sin texto */ }
      if (!Buffer.isBuffer(req.body)) return res.status(400).json({ ok: false, error: 'No se pudo enviar' });
      res.json({ ok: true, ...(await this.chat.upload(me, req.query, req.get('content-type')!.split(';')[0], req.body, said)) });
    }));

    const g = this.opt.google, { base, back } = this.opt;
    const bridge = base && back && new URL(back).host !== new URL(base).host ? new URL(back) : null;
    const uri = (req: Request) => `${bridge?.origin ?? this.base(req)}/entrar/google/vuelta`;
    /** Va firmado: así, donde devuelva Google, se sabe que lo pedimos nosotros. */
    const sign = (n: string) => `${n}.${createHmac('sha256', g!.secret).update(n).digest('base64url')}`;
    app.get('/entrar/google', (req, res) => {
      if (!g) return void res.redirect('/');
      const state = sign(randomBytes(16).toString('base64url'));
      this.setCookie(req, res, 'google', state, 10 * 60_000, '/entrar');
      res.redirect('https://accounts.google.com/o/oauth2/v2/auth?' + new URLSearchParams({
        client_id: g.id, redirect_uri: uri(req), response_type: 'code', scope: 'openid email profile', state, prompt: 'select_account',
      }));
    });
    app.get('/entrar/google/vuelta', safe(async (req, res) => {
      const said = typeof req.query.state === 'string' ? req.query.state : '';
      // Google devolvió a la otra dirección: se sigue hasta la oficial, que es donde se pidió y donde está la cookie.
      if (g && bridge && req.get('host') === bridge.host && same(sign(said.split('.')[0]), said)) return res.redirect(base + req.originalUrl);
      const state = cookie(req, 'google');
      res.clearCookie('google', { path: '/entrar' });
      if (!g || !state || !same(state, said) || typeof req.query.code !== 'string') return res.redirect('/?cuenta=no');
      try {
        const who = await (g.exchange ?? this.exchange)(req.query.code, uri(req));
        const iss = String(who.iss);
        if (who.aud !== g.id || !['https://accounts.google.com', 'accounts.google.com'].includes(iss) || Number(who.exp) * 1000 < Date.now() || typeof who.sub !== 'string') throw new Error('identidad no válida');
        const email = who.email_verified === true ? cleanMail(who.email) || null : null;
        await this.openSession(req, res, await this.account({ google: who.sub, email, name: String(who.given_name ?? who.name ?? '') }));
        res.redirect('/?cuenta=si');
      } catch (err) {
        console.error('google', (err as Error).message);
        res.redirect('/?cuenta=no');
      }
    }));

    app.post('/api/codigo', json, safe(async (req, res) => {
      const mail = this.opt.mail;
      const email = cleanMail(req.body?.email);
      if (!mail || !email) return res.status(400).json({ error: 'Escribe un correo válido' });
      if (!this.limit.ok(`ip:${ipOf(req)}`, 15, 3_600_000) || !this.limit.ok(`mail:${email}`, 3, CODE_MINUTES * 60_000)) {
        return res.status(429).json({ error: 'Ya te mandamos varios códigos. Espera unos minutos.' });
      }
      const code = String(randomInt(0, 1_000_000)).padStart(6, '0');
      await this.db.query(
        `insert into mail_codes values ($1, $2, 0, $3) on conflict (email) do update set hash = excluded.hash, tries = 0, expires_at = excluded.expires_at`,
        [email, sha(email + code), new Date(Date.now() + CODE_MINUTES * 60_000).toISOString()]);
      await mail.send(email, code);
      res.json({ ok: true });
    }));
    app.post('/api/entrar', json, safe(async (req, res) => {
      const email = cleanMail(req.body?.email);
      if (!this.opt.mail || !this.limit.ok(`entrar:${ipOf(req)}`, 30, 3_600_000)) return res.status(429).json({ error: 'Demasiados intentos. Espera un rato.' });
      // El intento se cuenta antes de comparar.
      const [row] = await this.db.query('update mail_codes set tries = tries + 1 where email = $1 and expires_at > now() and tries < 5 returning hash', [email]);
      if (!row || !same(row.hash, sha(email + text(req.body?.code, 6)))) return res.status(400).json({ error: 'Ese código no es, o ya venció' });
      await this.db.query('delete from mail_codes where email = $1', [email]);
      await this.openSession(req, res, await this.account({ email, name: text(req.body?.name, 14) }));
      res.json({ ok: true });
    }));
    app.post('/api/salir', json, safe(async (req, res) => {
      const token = cookie(req, 'sesion');
      if (token) {
        const [was] = await this.db.query('delete from sessions where hash = $1 returning user_id', [sha(token)]);
        // Las demás pestañas de este navegador vuelven a conectar, ya sin cuenta.
        for (const s of [...this.live.get(was?.user_id) ?? []]) if (cookie(s.handshake, 'sesion') === token) s.disconnect(true);
      }
      res.clearCookie('sesion', { path: '/' });
      res.json({ ok: true });
    }));
  }

  private exchange = async (code: string, redirect_uri: string): Promise<Record<string, unknown>> => {
    const g = this.opt.google!;
    const r = await fetch('https://oauth2.googleapis.com/token', {
      method: 'POST', signal: AbortSignal.timeout(10_000),
      body: new URLSearchParams({ code, client_id: g.id, client_secret: g.secret, redirect_uri, grant_type: 'authorization_code' }),
    });
    const body = await r.json() as { id_token?: string; error?: string };
    if (!r.ok || !body.id_token) throw new Error(`Google respondió ${r.status} ${body.error ?? ''}`);
    // Llega directo de Google por TLS: no hace falta comprobar la firma.
    return JSON.parse(Buffer.from(body.id_token.split('.')[1], 'base64url').toString());
  };

  // ───────── Partidas ─────────

  /** Deja en el registro del servidor cuántas cuentas hay, sin datos de nadie. */
  async count() {
    try {
      const [n] = await this.db.query(`select count(*)::int total, count(*) filter (where created_at > now() - interval '1 day')::int nuevas,
        (select count(*)::int from games) partidas from users`);
      console.log(`📊 ${n.total} cuentas (${n.nuevas} en el último día), ${n.partidas} partidas guardadas`);
    } catch (err) { console.error('recuento', (err as Error).message); }
  }

  /** Con alguna forma de entrar configurada, para jugar hay que tener cuenta. */
  get required() { return !!(this.opt.google || this.opt.mail); }
  /** La cuenta de esta conexión. Se pregunta una vez. Si la base no contestó, da un error, y la próxima vez se le vuelve a preguntar. */
  player(s: Socket): Promise<Row | null> {
    let who = this.who.get(s);
    if (!who) {
      who = this.fromCookie(s.handshake).then((u) => { if (u && s.connected) this.comes(s, u); return u; });
      this.who.set(s, who);
      who.catch(() => this.who.delete(s));
    }
    return who;
  }
  private comes(s: Socket, u: Row) {
    let list = this.live.get(u.id);
    if (!list) this.live.set(u.id, (list = new Set()));
    list.add(s);
    this.presence(u.id);
    s.on('disconnect', () => { list.delete(s); if (!list.size && this.live.get(u.id) === list) this.live.delete(u.id); this.left(u.id); });
    // Se sentó a jugar mientras la base no contestaba: su puesto queda ahora a su nombre.
    const room = s.data.code && this.opt.room(s.data.code), p = room && room.get(s.data.playerId);
    if (p && !p.user) room.link(p, u);
  }

  /** Si quien entra a la sala tiene cuenta, su puesto queda a su nombre. */
  link(s: Socket, room: Room, p: Player) {
    void this.player(s).then((u) => { if (u && s.data.code === room.code && s.data.playerId === p.id) room.link(p, u); }).catch(() => {});
  }

  /** Guarda el resultado de cada cuenta: al llegar al podio, y en cuanto alguien abandona. Se puede llamar las veces que haga falta. */
  record(room: Room) {
    const over = room.phase === 'podium', { cast, gameId } = room;
    if (!gameId || cast.length < 2 || room.phase === 'lobby') return;
    let done = this.recorded.get(room);
    if (!done) this.recorded.set(room, (done = new Set()));
    // Quien abandona ya perdió, aunque la partida siga. A quien sacaron no se le apunta nada, y quien se quedó esperando puesto no tiene lugar.
    const all = [...room.gone.filter((x) => x.why !== 'sacado').map(({ p }) => ({ p, place: LEFT })), ...(over ? room.standings().filter((x) => x.place > 0) : [])]
      // Unas tablas no son una victoria de nadie.
      .map((x) => (room.engine?.even && x.place === 1 ? { ...x, place: 2 } : x));
    const rows = all.filter((x) => x.p.user && !done.has(`${gameId}:${x.p.user.id}`)).map(({ p, place }) => [
      gameId, p.user!.id, place, p.score, p.stats.asked, p.stats.right, p.stats.steals, p.stats.betsWon, p.log.fast, p.log.reflex,
      JSON.stringify(p.log.topics), JSON.stringify(p.log.victims),
    ]);
    if (!rows.length) return;
    for (const r of rows) done.add(`${gameId}:${r[1]}`);
    const game = [gameId, room.label, room.length, cast.length];
    const story = over ? tell(room) : null;
    const [code, users] = [room.code, cast.flatMap((p) => (p.user ? [p.user.id] : []))];
    let had: Map<string, Trophy[]> | null = null;
    const save = async (tries = 0): Promise<void> => {
      try {
        if (!had) { const all = new Map<string, Trophy[]>(); for (const r of rows) all.set(r[1] as string, await this.won(r[1] as string)); had = all; }
        await this.db.query('insert into games (id, pack, minutes, players) values ($1, $2, $3, $4) on conflict do nothing', game);
        let fresh = 0;
        for (const r of rows) {
          fresh += (await this.db.query(
            `insert into results select $1::text, u.id, $3::int, $4::int, $5::int, $6::int, $7::int, $8::int, $9::int, $10::int, $11::jsonb, $12::jsonb
             from users u where u.id = $2 on conflict do nothing returning place`, r)).length;
        }
        // Si alguien la había dejado antes, estaba apuntada con la hora y la gente de entonces.
        if (over && fresh) await this.db.query('update games set players = greatest(players, $2), ended_at = now() where id = $1', [gameId, cast.length]);
        for (const [id, before] of had) await this.earn(id, before);
        if (story) await this.chat.chronicle({ id: gameId, code, at: Date.now() }, users, story);
      } catch (err) {
        console.error('resultado', (err as Error).message);
        const wait = AGAIN[tries];
        if (wait) { await Promise.race([new Promise((ok) => setTimeout(ok, wait * 1000)), this.rush]); return save(tries + 1); }
      }
    };
    const job: Promise<void> = save().finally(() => this.saving.delete(job));
    this.saving.add(job);
  }
  /** El servidor se apaga: termina de guardar lo que tenga a medias. */
  async settle() { this.hurry(); await Promise.allSettled([...this.saving]); }

  // ───────── Insignias ─────────

  private async won(id: string) { return (await this.stats(id)).trophies.filter((t) => t.won); }
  /** Pone al día el marco de su foto y, si acaba de ganar insignias, se lo dice. */
  private async earn(id: string, before: Trophy[]) {
    const now = await this.won(id);
    await this.reframe(id, now);
    const fresh = now.filter((t) => !before.some((x) => x.id === t.id));
    if (fresh.length) for (const s of this.live.get(id) ?? []) s.emit('insignias', fresh);
  }
  private async reframe(id: string, won: Trophy[]): Promise<Row | null> {
    const best = FRAME_RANK.find((t) => won.some((w) => w.id === t)) ?? null;
    // Un marco escogido se respeta mientras la insignia siga siendo suya.
    const [u] = await this.db.query<Row>(
      `update users set frame = case when frame_auto then $2 when frame = any($3) then frame end where id = $1
       returning id, alias, name, photo_v, email, findable, created_at, frame, frame_auto`, [id, best, won.map((w) => w.id)]);
    if (u) {
      for (const room of this.opt.rooms()) room.reframe(id, u.frame);
      for (const s of this.live.get(id) ?? []) this.who.get(s)?.then((x) => { if (x) x.frame = u.frame; }, () => {});
    }
    return u ?? null;
  }
  /** Quien ya había jugado antes de que existieran los marcos también recibe el suyo. */
  private async frameAll() {
    try {
      for (const u of await this.db.query(`select id from users where frame is null and frame_auto and exists (select 1 from results where user_id = users.id) limit 2000`)) await this.reframe(u.id, await this.won(u.id));
    } catch (err) { console.error('marcos', (err as Error).message); }
  }

  // ───────── Amigos ─────────

  private status(id: string): NonNullable<Card['status']> {
    const list = this.live.get(id);
    // En un corte breve sigue como estaba, igual que lo ven sus amistades.
    if (!list?.size) return (this.leaving.has(id) && this.shown.get(id)) || 'fuera';
    for (const s of list) {
      const room = s.data.code && this.opt.room(s.data.code);
      if (room && room.phase !== 'lobby' && room.phase !== 'podium') return 'jugando';
    }
    return 'libre';
  }
  private static card = (u: any, rel: Relation): Card => ({ id: u.id, alias: u.alias, name: u.name, photo: u.photo_v, frame: u.frame ?? null, rel });
  private static rel = (me: string, f: { state: string | null; by_id: string | null } | undefined): Relation =>
    !f?.state || f.state === 'bloqueo' ? null : f.state === 'amigos' ? 'amigo' : f.by_id === me ? 'enviada' : 'recibida';
  private static pair = (x: string, y: string) => (x < y ? [x, y] : [y, x]);

  /** Lo último que se contó a sus amistades. Quien no sale aquí está fuera. */
  private shown = new Map<string, NonNullable<Card['status']>>();
  private leaving = new Map<string, ReturnType<typeof setTimeout>>();
  private seated = new WeakMap<Room, Set<string>>();
  /** Si cambió su estado, se lo cuenta a las amistades que tienen el juego abierto. Sin cambio no toca la base. */
  private presence(id: string) {
    clearTimeout(this.leaving.get(id));
    this.leaving.delete(id);
    const now = this.status(id);
    if (now === (this.shown.get(id) ?? 'fuera')) return;
    if (now === 'fuera') this.shown.delete(id); else this.shown.set(id, now);
    this.db.query(`select case when a = $1 then b else a end id from friends where (a = $1 or b = $1) and state = 'amigos'`, [id])
      .then((rows) => { for (const f of rows) for (const s of this.live.get(f.id) ?? []) s.emit('presencia', { id, status: now }); })
      .catch((err) => console.error('presencia', err.message));
  }
  private left(id: string) {
    clearTimeout(this.leaving.get(id));
    this.leaving.set(id, setTimeout(() => this.presence(id), this.opt.calm ?? 4000).unref());
  }
  /** Quien entra o sale de una partida cambia de estado, también si lo sacaron de la sala. */
  private presences(room: Room) {
    const now = new Set(room.players.flatMap((p) => (p.user ? [p.user.id] : [])));
    const all = new Set([...now, ...this.seated.get(room) ?? []]);
    this.seated.set(room, now);
    // Se mira al terminar: la conexión de quien sale todavía figura en la sala.
    if (all.size) setImmediate(() => { for (const id of all) if (this.live.has(id)) this.presence(id); });
  }
  /** La amistad entre dos personas cambió: sus listas y su conversación se ponen al día sin esperar. */
  private changed(ids: string[], except?: Socket, talks = true) {
    for (const id of ids) this.bonds.delete(id);
    for (const id of ids) for (const s of this.live.get(id) ?? []) {
      if (s !== except) s.emit('amistades');
      if (talks) s.emit('chat', { kind: 'lista' });
    }
  }

  private async friends(me: string): Promise<Card[]> {
    const rows = await this.db.query(
      `select u.id, u.alias, u.name, u.photo_v, u.frame, f.state, f.by_id from friends f join users u on u.id = case when f.a = $1 then f.b else f.a end
       where (f.a = $1 or f.b = $1) and f.state <> 'bloqueo' order by lower(u.name)`, [me]);
    const duels = await this.db.query(
      `select b.user_id id, count(*) filter (where a.place < b.place)::int won, count(*) filter (where a.place > b.place)::int lost
       from results a join results b on b.game_id = a.game_id and b.user_id <> a.user_id where a.user_id = $1 group by b.user_id`, [me]);
    const duel = new Map(duels.map((d) => [d.id, [d.won, d.lost] as [number, number]]));
    return rows.map((u) => {
      const rel = Accounts.rel(me, u);
      return { ...Accounts.card(u, rel), ...(rel === 'amigo' ? { status: this.status(u.id), duel: duel.get(u.id) ?? [0, 0] } : {}) };
    });
  }
  /** Con quién tiene amistad y con quién hay un bloqueo. Lo pregunta la lista de partidas en vivo cada pocos segundos: se guarda un rato. */
  private bonds = new Map<string, { at: number; friends: Set<string>; blocked: Set<string> }>();
  async ties(s: Socket): Promise<Ties | null> {
    const u = await this.player(s);
    if (!u) return null;
    let x = this.bonds.get(u.id);
    if (!x || Date.now() - x.at > 120_000) {
      const rows = await this.db.query(`select case when a = $1 then b else a end id, state from friends where (a = $1 or b = $1) and state in ('amigos', 'bloqueo')`, [u.id]);
      const all = (state: string) => new Set<string>(rows.filter((f) => f.state === state).map((f) => f.id));
      if (this.bonds.size > 2000) this.bonds.clear();
      this.bonds.set(u.id, (x = { at: Date.now(), friends: all('amigos'), blocked: all('bloqueo') }));
    }
    return { id: u.id, name: u.name, photo: u.photo_v, frame: u.frame, friends: x.friends, blocked: x.blocked };
  }
  private async between(me: string, other: string) {
    return (await this.db.query('select state, by_id from friends where a = $1 and b = $2', Accounts.pair(me, other)))[0] as { state: string; by_id: string } | undefined;
  }
  /** Personas con lo que las une a quien busca. `where` puede usar $1, que es quien busca. */
  private people(me: string, where: string, params: unknown[] = []) {
    return this.db.query(
      `with mias as (select case when a = $1 then b else a end id from friends where (a = $1 or b = $1) and state = 'amigos'),
       juntos as (select b.user_id id, count(*)::int n from results a join results b on b.game_id = a.game_id and b.user_id <> a.user_id where a.user_id = $1 group by b.user_id),
       comun as (select case when f.a = m.id then f.b else f.a end id, count(*)::int n from friends f join mias m on m.id in (f.a, f.b) where f.state = 'amigos' group by 1)
       select u.id, u.alias, u.name, u.photo_v, u.frame, f.state, f.by_id, coalesce(j.n, 0) games, coalesce(c.n, 0) mutual
       from users u left join friends f on f.a = least(u.id, $1) and f.b = greatest(u.id, $1) left join juntos j on j.id = u.id left join comun c on c.id = u.id
       where u.id <> $1 and (u.findable or f.state = 'amigos') and coalesce(f.state, '') <> 'bloqueo' and ${where}`, [me, ...params]);
  }
  private static met(u: any, rel: Relation): Card {
    return { ...Accounts.card(u, rel), ...(u.mutual ? { mutual: u.mutual } : {}), ...(u.games ? { games: u.games } : {}) };
  }
  private async search(me: string, raw: string): Promise<Card[]> {
    const q = fold(raw);
    if (q.replace(/[^\p{L}\p{N}]/gu, '').length < 2) return [];
    // La base descarta lo que no se parece en nada; el orden fino se decide aquí.
    const like = (s: string) => s.replace(/[\\%_]/g, '\\$&');
    const parts = q.split(' ').slice(0, 4);
    const plain = `translate(lower(u.name), 'áàäâãéèëêíìïîóòöôõúùüûñç', 'aaaaaeeeeiiiiooooouuuunc')`;
    let rows = await this.people(me, `(u.alias like $2 or ${parts.map((_, i) => `${plain} like $${i + 3}`).join(' and ')}) order by u.seen_at desc limit 300`,
      [`%${like(q)}%`, ...parts.map((p) => `%${like(p)}%`)]);
    const score = () => rows.map((u) => ({ u, rank: match(q, u) })).filter((x) => x.rank >= 0);
    let hits = score();
    if (!hits.length && q.length >= 4) {
      rows = await this.people(me, 'true order by u.seen_at desc limit 3000');
      hits = score();
    }
    return hits.sort((a, b) => a.rank - b.rank || b.u.games - a.u.games || b.u.mutual - a.u.mutual || a.u.name.localeCompare(b.u.name, 'es')).slice(0, 20)
      .map(({ u }) => Accounts.met(u, Accounts.rel(me, u)));
  }
  /** Lo que han jugado juntas, de lo más nuevo a lo más viejo. */
  private async rivalry(me: string, id: string): Promise<{ ok: false; error: string } | { rivalry: Rivalry }> {
    const [a, b] = [me, id].sort();
    const [f] = await this.db.query(`select 1 from friends where a = $1 and b = $2 and state = 'amigos'`, [a, b]);
    if (!f) return { ok: false, error: 'Ya no está en tus amistades' };
    const rows = await this.db.query(
      `select g.ended_at, g.players, x.place, x.score, y.place their_place, y.score their_score, count(*) over ()::int games
       from results x join results y on y.game_id = x.game_id and y.user_id = $2 join games g on g.id = x.game_id where x.user_id = $1 order by g.ended_at desc limit 60`, [me, id]);
    const side = (r: any) => Math.sign(r.their_place - r.place);
    let n = 0;
    while (n < rows.length && side(rows[n]) !== 0 && side(rows[n]) === side(rows[0])) n++;
    return { rivalry: { games: rows[0]?.games ?? 0, streak: n ? n * side(rows[0]) : 0,
      last: rows.slice(0, 5).map((r) => ({ at: +new Date(r.ended_at), place: r.place, score: r.score, theirPlace: r.their_place, theirScore: r.their_score, players: r.players })) } };
  }
  /** Gente con la que ya jugó o que conoce a sus amistades. */
  private async known(me: string): Promise<Card[]> {
    const rows = await this.people(me, 'f.state is null and (j.n > 0 or c.n > 0) order by coalesce(j.n, 0) desc, coalesce(c.n, 0) desc, u.seen_at desc limit 6');
    return rows.map((u) => Accounts.met(u, null));
  }
  /** Por el QR, el enlace o la sala: alias exacto, aunque no salga en la búsqueda. */
  private async byAlias(me: string, alias: string): Promise<Card | null> {
    const [u] = await this.db.query('select id, alias, name, photo_v, frame from users where lower(alias) = $1 and id <> $2', [alias.toLowerCase(), me]);
    if (!u) return null;
    const f = await this.between(me, u.id);
    return f?.state === 'bloqueo' ? null : Accounts.card(u, Accounts.rel(me, f));
  }

  private async friendship(me: Row, op: string, id: string, s?: Socket): Promise<{ ok: boolean; error?: string; rel?: Relation }> {
    if (id === me.id || !(await this.db.query('select 1 from users where id = $1', [id])).length) return { ok: false, error: 'Esa cuenta ya no existe' };
    const [a, b] = Accounts.pair(me.id, id);
    if (op === 'pedir') {
      if (!this.limit.ok(`pedir:${me.id}`, 30, 3_600_000)) return { ok: false, error: 'Muchas solicitudes seguidas. Espera un rato.' };
      // Si la otra persona ya la había pedido, quedan como amigos.
      const [f] = await this.db.query(
        `insert into friends (a, b, state, by_id) values ($1, $2, 'pedida', $3)
         on conflict (a, b) do update set state = case when friends.state = 'pedida' and friends.by_id <> $3 then 'amigos' else friends.state end
         returning state, by_id, (xmax = 0) as fresh`, [a, b, me.id]);
      if (f.state === 'bloqueo') return { ok: true, rel: 'enviada' };
      const rel = Accounts.rel(me.id, f);
      if (f.fresh || rel === 'amigo') this.changed([me.id, id], s, rel === 'amigo');
      if (f.fresh) void this.notify(id, { kind: 'solicitud', from: Accounts.card(me, 'recibida') });
      else if (rel === 'amigo') void this.notify(id, { kind: 'aceptada', from: Accounts.card(me, 'amigo') });
      return { ok: true, rel };
    }
    if (op === 'aceptar') {
      const [f] = await this.db.query(`update friends set state = 'amigos' where a = $1 and b = $2 and state = 'pedida' and by_id <> $3 returning state`, [a, b, me.id]);
      if (!f) return { ok: false, error: 'Esa solicitud ya no está' };
      this.changed([me.id, id], s);
      void this.notify(id, { kind: 'aceptada', from: Accounts.card(me, 'amigo') });
      return { ok: true, rel: 'amigo' };
    }
    if (op === 'quitar') {
      const gone = await this.db.query(`delete from friends where a = $1 and b = $2 and state <> 'bloqueo' returning a`, [a, b]);
      if (gone.length) { this.changed([me.id, id], s); this.chat.calls.close(`d:${a}:${b}`); }
      return { ok: true, rel: null };
    }
    if (op === 'bloquear') {
      await this.db.query(`insert into friends (a, b, state, by_id) values ($1, $2, 'bloqueo', $3)
        on conflict (a, b) do update set state = 'bloqueo', by_id = case when friends.state = 'bloqueo' and friends.by_id <> $3 then '${BOTH}' else $3 end`, [a, b, me.id]);
      // A la otra persona le llega lo mismo que si solo la quitaran: no se le dice que la bloquearon.
      this.changed([me.id, id], s);
      this.chat.calls.close(`d:${a}:${b}`);
      return { ok: true, rel: null };
    }
    if (op === 'desbloquear') {
      await this.db.query(`delete from friends where a = $1 and b = $2 and state = 'bloqueo' and by_id = $3`, [a, b, me.id]);
      // Si la otra persona también la había bloqueado, su bloqueo sigue.
      await this.db.query(`update friends set by_id = $3 where a = $1 and b = $2 and state = 'bloqueo' and by_id = '${BOTH}'`, [a, b, id]);
      for (const x of [me.id, id]) this.bonds.delete(x);
      return { ok: true, rel: null };
    }
    return { ok: false, error: 'No se pudo' };
  }

  // ───────── Avisos ─────────

  private emit(id: string, n: Notice) {
    const list = this.live.get(id);
    for (const s of list ?? []) s.emit('aviso', n);
    return !!list?.size;
  }
  /** Con el juego abierto sale ahí; si no, como aviso del teléfono. */
  private async notify(id: string, n: Notice): Promise<'dentro' | 'aviso' | 'fuera'> {
    const inside = this.emit(id, n);
    if (this.looking(id)) return 'dentro';
    const icon = n.from.photo ? `/cara/${n.from.id}?v=${n.from.photo}` : undefined;
    const sent = await this.push(id, n.kind === 'invitacion'
      ? { title: `${n.from.name} te invita a jugar`, body: `Sala ${n.code}. Toca para entrar.`, url: `/?sala=${n.code}&ya`, tag: 'invitacion', go: 'Entrar', icon }
      : n.kind === 'solicitud' ? { title: `${n.from.name} quiere agregarte`, body: `@${n.from.alias} te mandó una solicitud`, url: '/?amigos', tag: `amistad-${n.from.id}`, go: 'Ver', icon }
        : { title: `${n.from.name} aceptó tu solicitud`, body: 'Ya pueden chatear y jugar', url: '/?amigos', tag: `amistad-${n.from.id}`, icon }, n.kind === 'invitacion' ? 900 : 86400);
    return inside ? 'dentro' : sent ? 'aviso' : 'fuera';
  }
  /** Tiene el juego abierto y a la vista: el teléfono no hace falta que suene. */
  private looking(id: string) { return [...this.live.get(id) ?? []].some((s) => !this.chat.away(s)); }

  private told = new WeakMap<Room, string>();
  /** A quien se fue a otra cosa se le avisa de que empezó la partida o de que le toca. */
  turn(room: Room) {
    this.presences(room);
    const t = room.phase === 'difficulty' ? room.turn : null;
    const tiles = room.phase === 'tile' ? room.domino!.playing : room.phase === 'throw' ? room.parchis!.playing : room.phase === 'think' ? room.duelo!.playing : null;
    const key = room.phase === 'lobby' ? 'sala' : t ? `turno${t.n}` : tiles ? `ficha${tiles.n}` : '';
    const before = this.told.get(room);
    if (room.phase === 'lobby') { this.told.set(room, key); return; }
    const url = `/?sala=${room.code}&ya`;
    const tell = (p: Player, note: object) => {
      if (!p.user || this.looking(p.user.id) || !this.limit.ok(`turno:${p.user.id}`, 1, 20_000)) return;
      this.push(p.user.id, { ...note, tag: 'turno', url }, 60).catch((err) => console.error('aviso de turno', err.message));
    };
    this.miss(room, url);
    if (before === 'sala') {
      this.told.set(room, 'empezo');
      for (const p of room.players) tell(p, { title: '¡Empezó la partida!', body: `Te esperan en la sala ${room.code}`, go: 'Volver' });
    } else if (t && before !== key) {
      this.told.set(room, key);
      const p = room.get(t.targetId);
      if (p) tell(p, { title: '¡Te toca!', body: 'La pregunta es para ti. Vuelve antes de que se acabe el tiempo.', go: 'Jugar' });
    } else if (tiles && before !== key) {
      this.told.set(room, key);
      const p = room.get(tiles.id);
      if (p) tell(p, { title: '¡Te toca!', body: room.parchis ? 'Los dados te esperan.' : room.duelo ? 'Es tu turno de mover.' : 'La mesa espera tu ficha.', go: 'Jugar' });
    }
  }
  private missed = new WeakMap<Player, { since: number; what: string }>();
  /** A quien se quedó sin señal, o salió un momento, se le avisa antes de darle la partida por perdida. */
  private miss(room: Room, url: string) {
    const { wait } = room, now = Date.now();
    for (const p of room.players) {
      if (!p.in || p.connected || !p.user || !room.playing) continue;
      const what = wait?.ids.includes(p.id) ? 'espera' : now - p.awayAt > REMIND ? 'sigue' : '';
      const old = this.missed.get(p);
      if (!what || (old?.since === p.awayAt && old.what === what) || this.looking(p.user.id)) continue;
      this.missed.set(p, { since: p.awayAt, what });
      const note = what === 'espera' ? { title: 'Te están esperando', body: 'La partida se paró por ti. Vuelve enseguida o la pierdes.' }
        : { title: 'La partida sigue sin ti', body: 'Te guardamos el sitio un par de minutos. Si no vuelves, la pierdes.' };
      this.push(p.user.id, { ...note, tag: 'turno', url, go: 'Volver' }, 60).catch((err) => console.error('aviso de espera', err.message));
    }
  }

  /** Lo que tiene por atender: solicitudes y conversaciones sin leer. Es también el número del icono. */
  private async waiting(id: string) {
    const [f] = await this.db.query(`select count(*)::int n from friends where (a = $1 or b = $1) and state = 'pedida' and by_id <> $1`, [id]);
    return { pending: f.n as number, unread: await this.chat.unread(id) };
  }

  /** Manda un aviso a los teléfonos de esa persona y dice a cuántos llegó. */
  private async push(id: string, note: object, ttl: number): Promise<number> {
    const subs = await this.db.query('select endpoint, keys from pushes where user_id = $1 and ($2::text is null or site = $2)', [id, this.opt.only?.() ?? null]);
    if (!subs.length) return 0;
    let sent = 0;
    const w = await this.waiting(id);
    const body = JSON.stringify({ ...note, n: w.pending + w.unread });
    await Promise.all(subs.map(async (x) => {
      try {
        await (this.opt.push ?? webpush.sendNotification)({ endpoint: x.endpoint, keys: x.keys }, body, {
          TTL: ttl, urgency: 'high', timeout: 8000,
          vapidDetails: { subject: this.opt.base?.startsWith('https') ? this.opt.base : 'https://example.com', ...this.vapid! },
        });
        sent++;
      } catch (err) {
        const code = (err as { statusCode?: number }).statusCode;
        if (code === 404 || code === 410) await this.db.query('delete from pushes where endpoint = $1', [x.endpoint]).catch(() => {});
        else console.error('aviso', code ?? (err as Error).message);
      }
    }));
    return sent;
  }

  // ───────── Perfil ─────────

  private view(u: Row): Account {
    return { id: u.id, alias: u.alias, name: u.name, photo: u.photo_v, email: u.email, findable: u.findable, frame: u.frame, autoFrame: u.frame_auto, fresh: Date.now() - +new Date(u.created_at) < 5 * 60_000 };
  }
  private async stats(id: string): Promise<Stats> {
    const [[t], [topic], [victim], [social]] = await Promise.all([
      this.db.query(`select count(*)::int games, count(*) filter (where place < ${LEFT})::int finished, count(*) filter (where place = 1)::int wins, count(*) filter (where place <= 3)::int podiums,
        coalesce(sum(asked), 0)::int asked, coalesce(sum(right_), 0)::int "right", coalesce(sum(steals), 0)::int steals,
        coalesce(sum(bets_won), 0)::int "betsWon", min(fast) fast, min(reflex) reflex,
        coalesce(bool_or(asked >= 4 and right_ = asked and place < ${LEFT}), false) perfect from results where user_id = $1`, [id]),
      this.db.query(`select key as name, sum((value->>0)::int)::int "right", sum((value->>1)::int)::int asked from results, jsonb_each(topics)
        where user_id = $1 group by key having sum((value->>1)::int) >= 3 order by sum((value->>0)::int)::float / sum((value->>1)::int) desc, asked desc, key limit 1`, [id]),
      this.db.query(`select key as name, sum(value::int)::int times from results, jsonb_each_text(victims) where user_id = $1 group by key order by times desc, key limit 1`, [id]),
      this.db.query(`select count(*)::int n from friends where (a = $1 or b = $1) and state = 'amigos'`, [id]),
    ]);
    // Una partida abandonada cuenta como jugada y perdida, pero no como terminada.
    const { perfect, finished, ...rest } = t;
    const trophy = (tid: string, name: string, how: string, won: boolean): Trophy => ({ id: tid, name, how, won });
    const reach = (tid: string, name: string, how: string, have: number, need: number): Trophy => ({ ...trophy(tid, name, how, have >= need), count: [Math.min(have, need), need] });
    return {
      ...rest, topic: topic ?? null, victim: victim ?? null,
      trophies: [
        trophy('estreno', 'Estreno', 'Termina tu primera partida', finished >= 1),
        trophy('corona', 'Corona', 'Gana una partida', t.wins >= 1),
        reach('fijo', 'De la casa', 'Termina 10 partidas', finished, 10),
        reach('leyenda', 'Leyenda', 'Gana 10 partidas', t.wins, 10),
        trophy('perfecto', 'Sin fallar', 'Acierta todas tus preguntas en una partida, con 4 o más', perfect),
        reach('sabio', 'Sabichoso', 'Acierta 100 preguntas', t.right, 100),
        reach('mano', 'Mano ligera', 'Roba 10 preguntas', t.steals, 10),
        reach('adivino', 'Adivino', 'Gana 50 apuestas', t.betsWon, 50),
        trophy('rayo', 'Rayo', 'Acierta en menos de 2 segundos', t.fast !== null && t.fast < 2000),
        trophy('gato', 'Gato', 'Reacciona en menos de 0,30 s en Reflejos', t.reflex !== null && t.reflex < 300),
        reach('pandilla', 'Pandilla', 'Ten 5 amistades', social.n, 5),
      ],
    };
  }

  attach(s: Socket) {
    this.player(s).catch((err) => console.error('sesión', err.message));
    /** Todo lo de aquí exige haber entrado; `me` se relee porque pudo cambiar en otro aparato. */
    const on = (event: string, fn: (me: Row, d: any) => Promise<object>) => s.on(event, async (data: unknown, reply: unknown) => {
      if (typeof reply !== 'function') return;
      try {
        const u = await this.player(s);
        const [me] = u ? await this.db.query<Row>('select id, alias, name, photo_v, email, findable, created_at, frame, frame_auto from users where id = $1', [u.id]) : [];
        if (!me) return reply({ ok: false, error: 'Entra con tu cuenta' });
        if (!this.limit.ok(`todo:${me.id}`, 240, 60_000)) return reply({ ok: false, error: 'Vas muy rápido. Espera un momento.' });
        reply({ ok: true, ...(await fn(me, Object.fromEntries(Object.entries(data ?? {}).map(([k, v]) => [k, typeof v === 'string' ? whole(v) : v])))) });
      } catch (err) {
        console.error(event, (err as Error).message);
        reply({ ok: false, error: 'No se pudo. Prueba otra vez.' });
      }
    });

    s.on('cuenta', async (_d: unknown, reply: unknown) => {
      if (typeof reply !== 'function') return;
      const out: Session = { on: true, google: !!this.opt.google, mail: !!this.opt.mail, me: null, pending: 0, unread: 0, vapid: this.vapid?.publicKey ?? null };
      try {
        const u = await this.player(s);
        const [me] = u ? await this.db.query<Row>('select id, alias, name, photo_v, email, findable, created_at, frame, frame_auto from users where id = $1', [u.id]) : [];
        if (me) {
          out.me = this.view(me);
          Object.assign(out, await this.waiting(me.id));
        }
      } catch (err) { console.error('cuenta', (err as Error).message); out.wait = true; }
      reply(out);
    });
    on('cuenta:guardar', async (me, d) => {
      const name = d.name === undefined ? me.name : text(d.name, 14);
      if (!name) return { ok: false, error: 'Escribe tu nombre' };
      const alias = d.alias === undefined ? me.alias : text(d.alias, 20).replace(/^@/, '').toLowerCase();
      if (alias !== me.alias) {
        if (!/^[a-z0-9_]{3,16}$/.test(alias)) return { ok: false, error: 'El alias lleva de 3 a 16 letras o números, sin espacios ni acentos' };
        if (RESERVED.has(alias)) return { ok: false, error: 'Ese alias no se puede usar' };
        if ((await this.db.query('select 1 from users where lower(alias) = $1 and id <> $2', [alias, me.id])).length) return { ok: false, error: 'Ese alias ya es de otra persona' };
      }
      if (d.frame !== undefined) {
        const won = await this.won(me.id);
        const id = text(d.frame, 20);
        if (id && id !== 'auto' && !won.some((t) => t.id === id)) return { ok: false, error: 'Todavía no tienes ese trofeo' };
        await this.db.query('update users set frame_auto = $2, frame = $3 where id = $1', [me.id, id === 'auto', id === 'auto' ? null : id || null]);
        await this.reframe(me.id, won);
      }
      const photo = d.photo ? this.opt.photo(d.photo) : null;
      if (d.photo && !photo) return { ok: false, error: 'No se pudo guardar esa foto' };
      const [u] = await this.db.query<Row>(
        `update users set name = $2, alias = $3, findable = $4, photo = coalesce($5, photo), photo_type = coalesce($6, photo_type), photo_v = photo_v + $7
         where id = $1 returning id, alias, name, photo_v, email, findable, created_at, frame, frame_auto`,
        [me.id, name, alias, typeof d.findable === 'boolean' ? d.findable : me.findable, photo?.data ?? null, photo?.type ?? null, photo ? 1 : 0]);
      return { me: this.view(u) };
    });
    on('cuenta:datos', async (me, d) => {
      const id = text(d.id, 20) || me.id;
      if (id !== me.id && (await this.between(me.id, id))?.state !== 'amigos') return { ok: false, error: 'Solo se ven las estadísticas de tus amistades' };
      const stats = await this.stats(id);
      // Al ver su perfil se pone al día el marco: la de las amistades no depende de jugar.
      const u = id === me.id ? await this.reframe(id, stats.trophies.filter((t) => t.won)) : null;
      return { stats, ...(u ? { me: this.view(u) } : {}) };
    });
    on('cuenta:borrar', async (me) => {
      const known = (await this.db.query('select case when a = $1 then b else a end id from friends where a = $1 or b = $1', [me.id])).map((f) => f.id);
      await this.chat.forget(me.id);
      await this.db.query('delete from users where id = $1', [me.id]);
      this.changed(known);
      for (const room of this.opt.rooms()) room.unlink(me.id);
      for (const x of [...this.live.get(me.id) ?? []]) if (x !== s) x.disconnect(true);
      return {};
    });
    on('amigos', async (me) => ({ friends: await this.friends(me.id) }));
    on('amigos:buscar', async (me, d) => (this.limit.ok(`buscar:${me.id}`, 60, 60_000) ? { found: await this.search(me.id, text(d.q, 20)) } : { ok: false, error: 'Espera un momento' }));
    on('amigos:historia', async (me, d) => this.rivalry(me.id, text(d.id, 20)));
    on('amigos:conocidos', async (me) => ({ known: await this.known(me.id) }));
    on('amigos:alias', async (me, d) => {
      if (!this.limit.ok(`buscar:${me.id}`, 60, 60_000)) return { ok: false, error: 'Espera un momento' };
      const card = await this.byAlias(me.id, text(d.alias, 20));
      return card ? { card } : { ok: false, error: 'No encontramos esa cuenta' };
    });
    on('amigos:cambiar', async (me, d) => this.friendship(me, text(d.op, 12), text(d.id, 20), s));
    on('amigos:bloqueados', async (me) => ({
      blocked: (await this.db.query(`select u.id, u.alias, u.name, u.photo_v, u.frame from friends f join users u on u.id = case when f.a = $1 then f.b else f.a end
        where (f.a = $1 or f.b = $1) and f.state = 'bloqueo' and f.by_id in ($1, '${BOTH}') order by lower(u.name)`, [me.id])).map((u) => Accounts.card(u, null)),
    }));
    on('amigos:invitar', async (me, d) => {
      const id = text(d.id, 20);
      const room = s.data.code && this.opt.room(s.data.code);
      if (!room || !s.data.playerId) return { ok: false, error: 'Primero crea o entra a una sala' };
      if ((await this.between(me.id, id))?.state !== 'amigos') return { ok: false, error: 'Solo puedes invitar a tus amistades' };
      if (room.players.some((p: Player) => p.user?.id === id && p.connected)) return { ok: false, error: 'Ya está en la sala' };
      if (!this.limit.ok(`invitar:${me.id}:${id}`, 1, 15_000)) return { ok: false, error: 'Ya le avisaste. Dale unos segundos.' };
      return { how: await this.notify(id, { kind: 'invitacion', from: Accounts.card(me, 'amigo'), code: room.code }) };
    });
    this.chat.attach(s, on);
    on('avisos', async (me, d) => {
      const e = typeof d.endpoint === 'string' ? d.endpoint : '';
      if (d.off) { await this.db.query('delete from pushes where endpoint = $1 and user_id = $2', [e, me.id]); return {}; }
      let url: URL;
      try { url = new URL(e); } catch { return { ok: false, error: 'Aviso no válido' }; }
      const { p256dh, auth: key } = d.keys ?? {};
      if (url.protocol !== 'https:' || !PUSH_HOSTS.test(url.hostname) || url.port || e.length > 1000 || typeof p256dh !== 'string' || typeof key !== 'string' || p256dh.length > 200 || key.length > 100) {
        return { ok: false, error: 'Este navegador no admite avisos' };
      }
      const site = s.handshake.headers.host ?? '';
      await this.db.query('insert into pushes (endpoint, user_id, keys, site) values ($1, $2, $3, $4) on conflict (endpoint) do update set user_id = excluded.user_id, keys = excluded.keys, site = excluded.site',
        [e, me.id, JSON.stringify({ p256dh, auth: key }), site]);
      // Con los avisos puestos en la dirección oficial, los de la vieja sobran: sonarían dos veces en el mismo teléfono.
      if (this.opt.base && site === new URL(this.opt.base).host) {
        await this.db.query(`delete from pushes where user_id = $1 and site is distinct from $2 and split_part(endpoint, '/', 3) = $3`, [me.id, site, url.host]);
      }
      // Al activarlos llega uno de muestra: así se ve que funcionan en este teléfono.
      if (d.hello && !this.limit.ok(`muestra:${me.id}`, 3, 60_000)) return {};
      if (d.hello) void this.push(me.id, { title: 'Avisos activados', body: 'Así te enterarás de invitaciones, mensajes y cuando te toque.', tag: 'muestra', url: '/' }, 60);
      return {};
    });
  }
}

/** Correo con Resend. Sin clave ni remitente, esa forma de entrar no se ofrece. */
export function mailer(env: NodeJS.ProcessEnv): Mail | null {
  if (env.DATABASE_URL === 'memoria') return { send: async (to, code) => console.log(`código para ${to}: ${code}`) };
  const { RESEND_API_KEY: key, MAIL_FROM: from } = env;
  if (!key || !from) return null;
  return {
    async send(to, code) {
      const r = await fetch('https://api.resend.com/emails', {
        method: 'POST', signal: AbortSignal.timeout(10_000), headers: { Authorization: `Bearer ${key}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({ from, to, subject: `${code} es tu código de Sabichoso`, text: `Tu código para entrar en Sabichoso es ${code}.\n\nVence en ${CODE_MINUTES} minutos. Si no lo pediste, no hagas nada.` }),
      });
      if (!r.ok) throw new Error(`Resend respondió ${r.status}`);
    },
  };
}
