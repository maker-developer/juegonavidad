/** Base de datos. Sin DATABASE_URL no hay cuentas y el juego funciona igual. */
export interface Db { query<T = any>(text: string, params?: unknown[]): Promise<T[]> }

/** En un bloqueo se anota quién lo puso. Esto dice que se bloquearon las dos personas: si una se arrepiente, el de la otra sigue. */
export const BOTH = '*';

const SCHEMA = `
create table if not exists config (key text primary key, value text not null);
create table if not exists users (
  id text primary key, alias text not null, name text not null,
  photo bytea, photo_type text, photo_v int not null default 0,
  google text unique, email text unique, findable boolean not null default true,
  created_at timestamptz not null default now(), seen_at timestamptz not null default now()
);
create unique index if not exists users_alias on users (lower(alias) text_pattern_ops);
create index if not exists users_name on users (lower(name) text_pattern_ops);
create table if not exists sessions (
  hash text primary key, user_id text not null references users on delete cascade, expires_at timestamptz not null
);
create index if not exists sessions_user on sessions (user_id);
create table if not exists mail_codes (email text primary key, hash text not null, tries int not null default 0, expires_at timestamptz not null);
-- a < b siempre: una sola fila por pareja. "by" es quien pidió la amistad o quien bloqueó.
create table if not exists friends (
  a text not null references users on delete cascade, b text not null references users on delete cascade,
  state text not null check (state in ('pedida', 'amigos', 'bloqueo')), by_id text not null, at timestamptz not null default now(),
  primary key (a, b), check (a < b)
);
create index if not exists friends_b on friends (b);
create table if not exists games (id text primary key, pack text not null, minutes int not null, players int not null, ended_at timestamptz not null default now());
create table if not exists results (
  game_id text not null references games on delete cascade, user_id text not null references users on delete cascade,
  place int not null, score int not null, asked int not null, right_ int not null, steals int not null, bets_won int not null,
  fast int, reflex int, topics jsonb not null, victims jsonb not null, primary key (game_id, user_id)
);
create index if not exists results_user on results (user_id);
create table if not exists pushes (
  endpoint text primary key, user_id text not null references users on delete cascade, keys jsonb not null
);
create index if not exists pushes_user on pushes (user_id);
create table if not exists chats (
  id text primary key, kind text not null check (kind in ('dm', 'grupo')), name text not null default '',
  owner text references users on delete set null, created_at timestamptz not null default now()
);
-- from_id: quien entra a un grupo no ve lo anterior. read_id: hasta dónde leyó.
create table if not exists chat_members (
  chat_id text not null references chats on delete cascade, user_id text not null references users on delete cascade,
  joined_at timestamptz not null default now(), from_id int not null default 0, read_id int not null default 0, muted boolean not null default false,
  primary key (chat_id, user_id)
);
create index if not exists chat_members_user on chat_members (user_id);
create table if not exists messages (
  id serial primary key, chat_id text not null references chats on delete cascade, user_id text not null references users on delete cascade,
  kind text not null, body text not null default '', reply_to int references messages on delete set null, key text, w int, h int,
  deleted boolean not null default false, created_at timestamptz not null default now(), unique (user_id, key)
);
create index if not exists messages_chat on messages (chat_id, id);
create index if not exists messages_reply on messages (reply_to) where reply_to is not null;
create table if not exists message_photos (message_id int primary key references messages on delete cascade, type text not null, data bytea not null);
create table if not exists chat_reactions (
  message_id int not null references messages on delete cascade, user_id text not null references users on delete cascade, emoji text not null,
  at timestamptz not null default now(), primary key (message_id, user_id)
);
create index if not exists chat_reactions_user on chat_reactions (user_id);
-- frame: la insignia que bordea la foto. Mientras frame_auto sea cierto, es la mejor que tenga.
alter table users add column if not exists frame text;
alter table users add column if not exists frame_auto boolean not null default true;
-- data: lo que cada juego cuenta de quien lo juega, además de sus puntos (server/marcas.ts). Las de preguntas tienen sus columnas.
alter table results add column if not exists data jsonb;
-- data: lo propio de cada clase de mensaje. La crónica no tiene remitente.
alter table messages add column if not exists data jsonb;
alter table messages alter column user_id drop not null;
create unique index if not exists messages_cronica on messages (chat_id, key) where user_id is null;
create table if not exists poll_votes (
  message_id int not null references messages on delete cascade, user_id text not null references users on delete cascade, option int not null,
  at timestamptz not null default now(), primary key (message_id, user_id)
);
create index if not exists poll_votes_user on poll_votes (user_id);
-- pinned_at: la conversación va fija arriba en su lista.
alter table chat_members add column if not exists pinned_at timestamptz;
-- site: desde qué dirección se activaron los avisos. Vacío, la de antes de tener dominio propio.
alter table pushes add column if not exists site text;
-- Fallos en los aparatos, sin decir de quién: uno por clase de fallo, con las veces que pasó.
create table if not exists faults (
  id text primary key, message text not null, stack text not null, screen text not null, device text not null, build text not null,
  times int not null default 1, first_at timestamptz not null default now(), last_at timestamptz not null default now()
);
`;

export async function openDb(url: string | undefined): Promise<Db | null> {
  if (!url) return null;
  if (url === 'memoria') {
    // Para probar sin instalar nada.
    const { PGlite } = await import('@electric-sql/pglite');
    const lite = new PGlite();
    await lite.exec(SCHEMA);
    return { query: async (text, params) => (await lite.query(text, params as any[])).rows as any[] };
  }
  const { default: pg } = await import('pg');
  const local = /@(localhost|127\.0\.0\.1)[:/]/.test(url);
  // Con `ssl` se comprueba siempre de quién es el certificado. El `sslmode` que trae la dirección haría lo mismo hoy y menos en la próxima versión de la librería.
  if (!local) url = url.replace(/([?&])sslmode=(?:require|prefer|verify-ca|verify-full)(?:&|$)/, '$1').replace(/[?&]$/, '');
  // Sin conexiones ociosas, para que la base gratis pueda dormir.
  const pool = new pg.Pool({
    connectionString: url, max: 5, idleTimeoutMillis: 10_000, connectionTimeoutMillis: 8_000, query_timeout: 10_000,
    ...(local || /sslmode=/.test(url) ? {} : { ssl: true }),
  });
  pool.on('error', (err) => console.error('base de datos', err.message));
  await pool.query(SCHEMA);
  return { query: async (text, params) => (await pool.query(text, params as any[])).rows };
}
