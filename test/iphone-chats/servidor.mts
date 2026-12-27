// El juego para mirar los chats en un iPhone simulado, en la puerta 3000: con la base en memoria, dos personas y una conversación larga,
// y con el apuntador (apunta.js) metido en la página. Con un POST a /leo, Leo escribe.
import { spawn } from 'node:child_process';
import { appendFileSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import http from 'node:http';
import net from 'node:net';
import { io as connect } from 'socket.io-client';

const OUT = process.env.SALIDA ?? '/tmp/mirar';
mkdirSync(OUT, { recursive: true });
const wait = (ms: number) => new Promise((ok) => setTimeout(ok, ms));
const until = async <T,>(f: () => T | Promise<T>): Promise<T> => { for (;;) { const v = await Promise.resolve().then(f).catch(() => null); if (v) return v; await wait(150); } };

async function open(port: number) {
  const GAME = port + 1, url = `http://localhost:${GAME}`;
  let log = '';
  const game = spawn('npx', ['tsx', 'server/index.ts'], { env: { ...process.env, PORT: String(GAME), DATABASE_URL: 'memoria' } });
  for (const s of [game.stdout, game.stderr]) s.on('data', (d) => { log += d; appendFileSync(`${OUT}/${port}-juego.txt`, d); });
  process.on('exit', () => game.kill());
  // «Cuentas listas» sale un momento antes de que se pueda entrar.
  await until(() => log.includes('Juego listo'));
  const login = async (name: string) => {
    const email = `${name.toLowerCase()}@prueba.test`;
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
  const [A, B] = await Promise.all(['Ana', 'Leo'].map(login));
  await A.ask('amigos:cambiar', { op: 'pedir', id: B.me.id }); await B.ask('amigos:cambiar', { op: 'aceptar', id: A.me.id });
  const { chat } = await A.ask('chat:con', { id: B.me.id });
  for (let i = 1; i <= 16; i++) await (i % 3 ? A : B).ask('chat:enviar', { chat, kind: 'texto', body: `Mensaje ${i}: son unas buenas partidas, hay que repetirlas cuando volvamos a estar todos juntos en casa` });

  const signed = (c?: string) => (c?.includes('sesion=') ? c : [c, A.cookie].filter(Boolean).join('; '));
  const srv = http.createServer((req, res) => {
    const path = new URL(req.url!, 'http://x').pathname;
    if (path === '/apunta.js') { res.setHeader('Content-Type', 'text/javascript'); res.end(readFileSync('test/iphone-chats/apunta.js')); return; }
    if (path === '/leo') { void B.ask('chat:enviar', { chat, kind: 'texto', body: 'Esto llegó mientras no mirabas' }).then(() => res.end('ok')); return; }
    if (path === '/apunte' || path === '/abierto') {
      let body = '';
      req.on('data', (d) => { body += d; }).on('end', () => { if (path === '/abierto') writeFileSync(`${OUT}/${port}.abierto`, ''); else appendFileSync(`${OUT}/${port}.txt`, `${body}\n`); res.end('ok'); });
      return;
    }
    const { 'if-none-match': _a, 'if-modified-since': _b, ...headers } = req.headers;
    const up = http.request({ port: GAME, method: req.method, path: req.url, headers: { ...headers, cookie: signed(req.headers.cookie), 'accept-encoding': 'identity' } }, (r) => {
      if (!/text\/html/.test(r.headers['content-type'] ?? '')) { res.writeHead(r.statusCode!, r.headers); r.pipe(res); return; }
      let text = '';
      r.setEncoding('utf8').on('data', (d) => { text += d; }).on('end', () => {
        const { 'content-length': _c, etag: _d, 'last-modified': _e, 'content-security-policy': _f, ...rest } = r.headers;
        res.writeHead(r.statusCode!, { ...rest, 'cache-control': 'no-store' });
        res.end(text.replace('</head>', `<script>localStorage.setItem('listo', '${A.me.id}')</script><script src="/apunta.js" defer></script></head>`));
      });
    });
    up.on('error', () => res.destroy());
    req.pipe(up);
  });
  srv.on('upgrade', (req, sock, head) => {
    const up = net.connect(GAME, 'localhost', () => {
      up.write(`${req.method} ${req.url} HTTP/1.1\r\n${Object.entries({ ...req.headers, cookie: signed(req.headers.cookie) }).map(([k, v]) => `${k}: ${v}`).join('\r\n')}\r\n\r\n`);
      up.write(head);
      sock.pipe(up).pipe(sock);
    });
    for (const s of [sock, up]) s.on('error', () => { sock.destroy(); up.destroy(); });
  });
  writeFileSync(`${OUT}/${port}.txt`, '');
  srv.listen(port);
}
await open(3000);
writeFileSync(`${OUT}/listo`, '');
console.log('LISTO');
