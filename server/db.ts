/** Base de datos. Sin DATABASE_URL no hay cuentas y el juego funciona igual. */
export interface Db { query<T = any>(text: string, params?: unknown[]): Promise<T[]> }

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
  // Sin conexiones ociosas, para que la base gratis pueda dormir.
  const pool = new pg.Pool({
    connectionString: url, max: 5, idleTimeoutMillis: 10_000, connectionTimeoutMillis: 8_000, query_timeout: 10_000,
    ...(local || /sslmode=/.test(url) ? {} : { ssl: true }),
  });
  pool.on('error', (err) => console.error('base de datos', err.message));
  await pool.query(SCHEMA);
  return { query: async (text, params) => (await pool.query(text, params as any[])).rows };
}
