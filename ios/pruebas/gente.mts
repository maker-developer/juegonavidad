/** Ocho personas simuladas con foto que entran a una sala y juegan. Uso: gente.mts CÓDIGO [servidor] */
import { crc32, deflateSync } from 'node:zlib';
import { io } from 'socket.io-client';

const [code, url = 'http://localhost:3000'] = process.argv.slice(2);
const NOMBRES = ['Yusimí', 'Ernesto', 'Mamá Lola', 'Papo', 'Yanelis', 'Dayana', 'Leo', 'Kike'];

/** Una cara sencilla en PNG, para no usar fotos de nadie. */
function cara(i: number) {
  const n = 128, piel = [[141, 85, 36], [224, 172, 105], [198, 134, 66], [241, 194, 125], [92, 58, 33]][i % 5];
  const h = (i * 47) % 360, tono = (k: number) => Math.round(150 + 90 * Math.cos(((h + k) * Math.PI) / 180));
  const filas = Buffer.alloc(n * (n * 3 + 1));
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
    const d = (cx: number, cy: number, rx: number, ry: number) => ((x - cx) / rx) ** 2 + ((y - cy) / ry) ** 2 < 1;
    let c = [tono(0), tono(120), tono(240)];
    if (d(64, 138, 50, 34)) c = [tono(200), tono(320), tono(80)];
    if (d(64, 48, 35, 33)) c = i % 3 === 1 ? [225, 225, 230] : [35, 24, 20];
    if (d(64, 68, 29, 35)) c = piel;
    if (d(53, 64, 4, 5) || d(75, 64, 4, 5)) c = [20, 14, 30];
    if (d(64, 82, 12, 7) && y > 82) c = [255, 255, 255];
    filas.set(c, y * (n * 3 + 1) + 1 + x * 3);
  }
  const trozo = (t: string, d: Buffer) => {
    const b = Buffer.concat([Buffer.from(t), d]), r = Buffer.alloc(b.length + 8);
    r.writeUInt32BE(d.length); b.copy(r, 4); r.writeUInt32BE(crc32(b), b.length + 4);
    return r;
  };
  const cab = Buffer.alloc(13);
  cab.writeUInt32BE(n); cab.writeUInt32BE(n, 4); cab.set([8, 2, 0, 0, 0], 8);
  const png = Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), trozo('IHDR', cab), trozo('IDAT', deflateSync(filas)), trozo('IEND', Buffer.alloc(0))]);
  return `data:image/png;base64,${png.toString('base64')}`;
}

NOMBRES.forEach((name, i) => setTimeout(() => {
  const s = io(url);
  s.on('connect', async () => {
    const r = await s.emitWithAck('unirse', { code, name, photo: cara(i) });
    console.log(name, r.ok ? 'entró' : r.error);
  });
  const act = (a: object) => setTimeout(() => s.emit('accion', a), 400 + Math.random() * 2200);
  const azar = () => Math.floor(Math.random() * 4);
  let ultima = '';
  s.on('estado', (r: any) => {
    const clave = `${r.phase}${r.turn?.n}${r.move?.count}${r.mini?.round}${r.mini?.step}${r.tie?.round}`;
    if (clave === ultima) return;
    ultima = clave;
    const mio = r.turn?.targetId === r.me, otros = r.players.filter((p: any) => p.id !== r.me);
    const otro = otros[Math.floor(Math.random() * otros.length)]?.id;
    if (name === 'Kike' && r.turn?.n >= 2 && r.phase === 'reveal') return void s.disconnect();
    if (r.phase === 'difficulty' && mio) act({ type: 'difficulty', value: 1 + (i % 3) });
    if (r.phase === 'bet' && !mio) act({ type: 'bet', value: i % 2 === 0 });
    if (r.phase === 'answer' && mio) act({ type: 'answer', value: azar() });
    if (r.phase === 'steal' && !mio && i % 3 === 0) act({ type: 'buzz' });
    if (r.phase === 'stealAnswer' && r.turn.thiefId === r.me) act({ type: 'answer', value: azar() });
    if (r.phase === 'roll' && mio) act({ type: 'roll' });
    if (r.phase === 'pick' && mio) act({ type: 'pick', id: otro });
    const g = r.mini;
    if (r.phase === 'miniShow' && g.duel && !g.duel.includes(r.me)) act({ type: 'mini', value: g.duel[i % 2] });
    if (r.phase === 'miniAsk') {
      if (g.kind === 'probable') act({ type: 'mini', value: otro });
      else if (g.kind === 'minoria') act({ type: 'mini', value: i % 3 ? 0 : 1 });
      else if (g.kind === 'ojimetro') act({ type: 'mini', value: g.range.min + Math.floor(Math.random() * ((g.range.max - g.range.min) / g.range.step)) * g.range.step });
      else if (g.kind === 'reflejos') setTimeout(() => s.emit('accion', { type: 'mini', value: 220 + i * 40 }), 220 + i * 40);
      else if (g.kind !== 'bomba' && (!g.duel || g.duel.includes(r.me))) act({ type: 'mini', value: azar() });
      else if (g.holder === r.me) {
        const [a, op, b] = g.question.text.split(' ');
        const bien = op === '+' ? +a + +b : op === '−' ? +a - +b : +a * +b;
        act({ type: 'mini', value: g.question.options.indexOf(String(bien)) });
      }
    }
    if (r.phase === 'finalBet') act({ type: 'finalBet', value: 100 });
    if (r.phase === 'finalAsk') act({ type: 'finalAnswer', value: azar() });
    if (r.phase === 'tieAsk' && r.tie.ids.includes(r.me)) act({ type: 'tieAnswer', value: azar() });
    if (['spin', 'landed', 'rolling', 'podium'].includes(r.phase) && Math.random() < 0.4) setTimeout(() => s.emit('reaccion', { emoji: ['😂', '👏', '🔥'][i % 3] }), Math.random() * 2500);
  });
}, 250 * i));
setTimeout(() => process.exit(0), 12 * 60_000);
