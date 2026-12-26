// La web instalada en un iPhone simulado, con el Safari de verdad. Arranca el juego con la base en memoria y una cuenta con
// amistades y chats, y delante pone una puerta, la 3000, que sirve la página tal como se publica.
// La página hace sola el recorrido (gira.js) y pide aquí cada captura. Se instala desde /instalar, una hoja quieta con el mismo
// manifiesto: con la mesa del inicio moviéndose, la prueba esperaría para siempre a que Safari se quede quieto.
import { execFile, spawn } from 'node:child_process';
import { appendFileSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import http from 'node:http';
import net from 'node:net';
import { io as connect } from 'socket.io-client';

const OUT = process.env.SALIDA ?? '/tmp/mirar';
const UDID = process.env.UDID ?? 'booted';
const GAME = 3001;
mkdirSync(OUT, { recursive: true });

let log = '';
const game = spawn('npx', ['tsx', 'server/index.ts'], { env: { ...process.env, PORT: String(GAME), DATABASE_URL: 'memoria', TIME_SCALE: '0.5' } });
for (const s of [game.stdout, game.stderr]) s.on('data', (d) => { log += d; appendFileSync(`${OUT}/juego.txt`, d); });
process.on('exit', () => game.kill());
const wait = (ms: number) => new Promise((ok) => setTimeout(ok, ms));
const until = async <T,>(f: () => T | Promise<T>): Promise<T> => { for (;;) { const v = await Promise.resolve().then(f).catch(() => null); if (v) return v; await wait(150); } };
await until(() => log.includes('Cuentas listas'));

const url = `http://localhost:${GAME}`;
const login = async (name: string) => {
  const email = `${name.toLowerCase().replace(/\W/g, '')}@prueba.test`;
  const post = (path: string, body: object) => fetch(url + path, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
  await post('/api/codigo', { email });
  const code = await until(() => log.match(new RegExp(`código para ${email}: (\\d+)`))?.[1]);
  const res = await post('/api/entrar', { email, code, name });
  const cookie = res.headers.getSetCookie().find((c) => c.startsWith('sesion='))!.split(';')[0];
  const s = connect(url, { extraHeaders: { cookie }, transports: ['websocket'], forceNew: true });
  const ask = (e: string, d: object = {}): Promise<any> => s.timeout(8000).emitWithAck(e, d);
  await ask('cuenta:guardar', { name });
  return { ask, cookie, me: (await ask('cuenta')).me };
};
const [A, B, C, D] = await Promise.all(['Alejandro', 'Yanelis', 'Leo', 'Rosa'].map(login));
for (const x of [B, C, D]) { await A.ask('amigos:cambiar', { op: 'pedir', id: x.me.id }); await x.ask('amigos:cambiar', { op: 'aceptar', id: A.me.id }); }
const { chat } = await A.ask('chat:con', { id: B.me.id });
for (const [u, body] of [[B, '¡Hola! ¿Jugamos esta noche?'], [A, '¡Claro! A las 9 en mi casa.'], [B, 'Yo llevo los dulces']] as const) await u.ask('chat:enviar', { chat, kind: 'texto', body });
const group = (await A.ask('chat:grupo', { name: 'La familia', people: [B.me.id, C.me.id] })).chat;
await C.ask('chat:enviar', { chat: group, kind: 'texto', body: '¿Quién trae la TV?' });

const QUIET = readFileSync('dist/index.html', 'utf8').replace(/<script[\s\S]*?<\/script>|<link[^>]*(stylesheet|modulepreload)[^>]*>|<img[^>]*>/g, '');
const signed = (c?: string) => (c?.includes('sesion=') ? c : [c, A.cookie].filter(Boolean).join('; '));
/** Una puerta: deja pasar todo al juego, ya con la cuenta puesta, y añade el recorrido a la página. */
function door(port: number) {
  const srv = http.createServer((req, res) => {
    const u = new URL(req.url!, 'http://x');
    if (u.pathname === '/instalar') { res.setHeader('Content-Type', 'text/html; charset=utf-8'); res.end(QUIET); return; }
    if (u.pathname === '/gira.js') { res.setHeader('Content-Type', 'text/javascript'); res.end(readFileSync('test/iphone/gira.js')); return; }
    if (u.pathname === '/captura' || u.pathname === '/fin') {
      let body = '';
      req.on('data', (d) => { body += d; }).on('end', () => {
        appendFileSync(`${OUT}/medidas.txt`, `${port} ${u.searchParams.get('n') ?? 'fin'} ${body}\n`);
        if (u.pathname === '/fin') { writeFileSync(`${OUT}/${port}.fin`, body); res.end('ok'); return; }
        execFile('xcrun', ['simctl', 'io', UDID, 'screenshot', '--type=jpeg', `${OUT}/${port}-${u.searchParams.get('n')}.jpg`], (err) => { if (err) appendFileSync(`${OUT}/medidas.txt`, `${err.message}\n`); res.end('ok'); });
      });
      return;
    }
    const { 'if-none-match': _a, 'if-modified-since': _b, ...headers } = req.headers;
    const up = http.request({ port: GAME, method: req.method, path: req.url, headers: { ...headers, cookie: signed(req.headers.cookie), 'accept-encoding': 'identity' } }, (r) => {
      const page = /text\/html/.test(r.headers['content-type'] ?? '');
      if (!page && !u.pathname.endsWith('.webmanifest')) { res.writeHead(r.statusCode!, r.headers); r.pipe(res); return; }
      let text = '';
      r.setEncoding('utf8').on('data', (d) => { text += d; }).on('end', () => {
        const { 'content-length': _c, etag: _d, 'last-modified': _e, ...rest } = r.headers;
        res.writeHead(r.statusCode!, { ...rest, 'cache-control': 'no-store' });
        res.end(page ? text.replace('</head>', '<script src="/gira.js" defer></script></head>') : text);
      });
    });
    up.on('error', () => res.destroy());
    req.pipe(up);
  });
  srv.on('upgrade', (req, sock, head) => {
    const up = net.connect(GAME, 'localhost', () => {
      const headers = { ...req.headers, cookie: signed(req.headers.cookie) };
      up.write(`${req.method} ${req.url} HTTP/1.1\r\n${Object.entries(headers).map(([k, v]) => `${k}: ${v}`).join('\r\n')}\r\n\r\n`);
      up.write(head);
      sock.pipe(up).pipe(sock);
    });
    for (const s of [sock, up]) s.on('error', () => { sock.destroy(); up.destroy(); });
  });
  srv.listen(port);
}
door(3000);
writeFileSync(`${OUT}/listo`, '');
console.log('LISTO');
