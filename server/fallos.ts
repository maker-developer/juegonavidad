import { createHash } from 'node:crypto';
import express, { type Express } from 'express';
import type { Db } from './db.ts';
import { ipOf } from './sitio.ts';

const line = (v: unknown, max: number) => (typeof v === 'string' ? v.replace(/[\u0000-\u001f\u007f]+/g, ' ').trim().slice(0, max) : '');
/** Fuera correos, parámetros de las direcciones y claves largas: del fallo interesa qué se rompió, no a quién. */
export const scrub = (s: string) => s
  // Safari y Firefox escriben «función@dirección»: no es un correo, es justo lo que hace falta para encontrar el fallo.
  .replace(/@(?=https?:)/g, ' ')
  .replace(/[^\s@"'(]+@[^\s@"')[]+/g, '…')
  .replace(/https?:\/\/[^\s)]*\/([^\s/?#)]*)(?:[?#][^\s):]*)?/g, '$1')
  .replace(/data:[^\s)]+/g, 'data:…')
  .replace(/(?<![\w.-])(?=[\w-]*\d)[\w-]{20,}(?![\w-]*\.(?:js|css))/g, '…');

/** «iPhone, iOS 17.4»: lo justo para repetir el fallo. */
export function deviceOf(ua: string): string {
  const v = (re: RegExp) => re.exec(ua)?.[1]?.replace(/_/g, '.') ?? '';
  const browser = /CriOS|Chrome\//.test(ua) ? `Chrome ${v(/(?:CriOS|Chrome)\/(\d+)/)}` : /FxiOS|Firefox\//.test(ua) ? `Firefox ${v(/(?:FxiOS|Firefox)\/(\d+)/)}` : /Safari\//.test(ua) ? `Safari ${v(/Version\/([\d.]+)/)}` : 'otro navegador';
  if (/Tizen|Web0S|SMART-TV|SmartTV|BRAVIA|AFT|GoogleTV|Android TV/i.test(ua)) return `TV, ${browser}`;
  if (/iPhone|iPad|iPod/.test(ua)) return `${/iPad/.test(ua) ? 'iPad' : 'iPhone'}, iOS ${v(/OS ([\d_]+) like/)}${/CriOS|FxiOS/.test(ua) ? `, ${browser}` : ''}`;
  if (/Android/.test(ua)) return `Android ${v(/Android ([\d.]+)/)}, ${browser}`;
  return `${/Mac OS X/.test(ua) ? 'Mac' : /Windows/.test(ua) ? 'Windows' : 'Computadora'}, ${browser}`;
}

/** Libreta de fallos: qué se rompió, dónde y cuántas veces. Sin nombres, cuentas ni direcciones. */
export class Faults {
  private db: Db | null = null;
  private hits: number[] = [];
  private byIp = new Map<string, number>();

  constructor() { setInterval(() => this.byIp.clear(), 3_600_000).unref(); }

  routes(app: Express) {
    // El navegador lo manda como texto para que salga aunque la página se esté cerrando.
    app.post('/api/fallo', express.text({ type: () => true, limit: '6kb' }), (req, res) => {
      res.status(204).end();
      const ip = ipOf(req), n = (this.byIp.get(ip) ?? 0) + 1;
      this.byIp.set(ip, n);
      if (n > 25) return;
      try {
        const d = JSON.parse(String(req.body));
        this.add({ message: line(d.message, 240), stack: typeof d.stack === 'string' ? d.stack.slice(0, 1500) : '', screen: line(d.screen, 60), build: line(d.build, 40), device: deviceOf(String(req.headers['user-agent'] ?? '')) });
      } catch { /* no era un fallo */ }
    });
  }

  add(f: { message: string; stack: string; screen: string; build: string; device: string }) {
    const message = scrub(f.message);
    if (!message) return;
    this.hits = this.hits.filter((t) => Date.now() - t < 3_600_000);
    if (this.hits.length >= 300) return;
    this.hits.push(Date.now());
    const stack = scrub(f.stack).split('\n').map((x) => x.trim()).filter(Boolean).slice(0, 8).join('\n');
    // El mismo fallo en otra versión sigue siendo el mismo: el nombre de los archivos cambia al publicar, así que no cuenta.
    const id = createHash('sha256').update(message + (stack.split('\n').find((x) => !x.includes(message)) ?? '').replace(/-[\w-]{8}(?=\.js)|:\d+/g, '')).digest('hex').slice(0, 16);
    const print = (times: number) => console.error(`🐞 fallo ${id} (${times}): ${message} · ${f.screen || 'sin pantalla'} · ${f.device} · ${stack.replace(/\n/g, ' ← ').slice(0, 400)}`);
    if (!this.db) return print(1);
    this.db.query<{ times: number }>(
      `insert into faults (id, message, stack, screen, device, build) values ($1, $2, $3, $4, $5, $6)
       on conflict (id) do update set times = faults.times + 1, last_at = now(), stack = excluded.stack, screen = excluded.screen, device = excluded.device, build = excluded.build
       returning times`, [id, message, stack, f.screen, f.device, f.build])
      .then(([r]) => { if (r.times === 1 || r.times % 10 === 0) print(r.times); }, () => print(1));
  }
  crash(err: unknown, where: string) {
    console.error(where, err);
    const e = err as Error;
    this.add({ message: String(e?.message ?? err).slice(0, 240), stack: String(e?.stack ?? ''), screen: where, build: '', device: 'servidor' });
  }

  /** Al arrancar, resume en el registro lo que falló en la última semana. */
  async open(db: Db) {
    this.db = db;
    try {
      await db.query(`delete from faults where last_at < now() - interval '60 days'`);
      const list = await db.query(`select id, message, screen, device, times, last_at from faults where last_at > now() - interval '7 days' order by last_at desc limit 12`);
      console.log(`🐞 ${list.length ? `${list.length} fallos distintos esta semana` : 'Sin fallos esta semana'}`);
      for (const f of list) console.log(`   ${f.id} · ${f.times} ${f.times === 1 ? 'vez' : 'veces'} · ${f.message} · ${f.screen} · ${f.device} · ${new Date(f.last_at).toISOString().slice(0, 16)}`);
    } catch (err) { console.error('fallos', (err as Error).message); }
  }
}
