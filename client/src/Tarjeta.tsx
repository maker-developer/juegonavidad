/** La tarjeta del resultado: se dibuja en el propio teléfono y se comparte por WhatsApp o donde sea. */
import { useEffect, useRef, useState } from 'react';
import { GAMES, type PlayerView, type RoomView } from '../../shared/types.ts';
import { toast } from './cuenta.ts';
import { Avion, Dado } from './Iconos.tsx';
import { Bajar } from './IconosJuego.tsx';
import { HOW, whyOf } from './duelo.ts';
import { tap } from './sound.ts';
import { frameSvg, FRAMES } from './marcos.ts';
import { byId, fmt, leavers, outcome, ranked } from './ui.tsx';
import happy from './ave-feliz.svg';
import sad from './ave-mal.svg';

const W = 1080, H = 1350;
const INK = '#1b1540', MANGO = '#ffc42e', BLUE = '#2b2a8c';
const load = (src: string) => new Promise<HTMLImageElement | null>((ok) => { const i = new Image(); i.onload = () => ok(i); i.onerror = () => ok(null); i.src = src; });
const svg = (s: string) => load(`data:image/svg+xml;charset=utf-8,${encodeURIComponent(s)}`);
const secs = (ms: number) => `${(ms / 1000).toFixed(2).replace('.', ',')} s`;

const said = (r: RoomView, p: PlayerView) => { const { n, unit } = outcome(r, p); return `${fmt(n)} ${unit}`; };
/** En las damas y el ajedrez, contra quién jugó. */
const rival = (r: RoomView, me: PlayerView) => (r.duelo ? byId(r, r.duelo.seats.find((id) => id !== me.id)) : undefined);
/** Lo mejor que hizo en la noche. Siempre hay algo que contar. */
function moment(r: RoomView, me: PlayerView): [string, string] {
  const other = rival(r, me), end = r.duelo?.end;
  if (other && r.duelo!.won === null) return [`Tablas con ${other.name}`, whyOf(r, r.duelo!).toLowerCase()];
  if (other && end && me.place === 1) return [`Le gané a ${other.name}`, HOW[end] ?? ''];
  if (r.best.reflex?.id === me.id) return ['Los mejores reflejos', secs(r.best.reflex.ms)];
  const mine = (r.awards ?? []).filter((a) => a.id === me.id && a.icon !== 'comido')[0];
  // Suelto, «12 únicas» no dice nada: se cuenta en qué juego fue.
  if (mine) return [mine.title, r.game !== 'preguntas' ? `${mine.detail} en ${GAMES[r.game].name}` : mine.detail];
  if (r.best.answer?.id === me.id) return ['La respuesta más rápida', secs(r.best.answer.ms)];
  const next = ranked(r).find((p) => p.place > me.place);
  if (next && next.score < me.score) return [`Le gané a ${next.name}`, `por ${fmt(me.score - next.score)} ${r.parchis ? 'casilla' : r.cuadrado ? 'lado' : 'punto'}${me.score - next.score === 1 ? '' : 's'}`];
  if (r.forfeit) return ['Aguanté hasta el final', 'y me quedé con la partida'];
  return ['Esto no se queda así', 'quiero la revancha'];
}

function circle(g: CanvasRenderingContext2D, img: HTMLImageElement | null, p: PlayerView, x: number, y: number, r: number) {
  g.save();
  g.beginPath(); g.arc(x, y, r, 0, Math.PI * 2); g.closePath();
  g.fillStyle = p.color; g.fill(); g.clip();
  if (img) {
    const side = Math.min(img.naturalWidth, img.naturalHeight);
    g.drawImage(img, (img.naturalWidth - side) / 2, (img.naturalHeight - side) / 2, side, side, x - r, y - r, r * 2, r * 2);
  } else {
    g.fillStyle = '#fff'; g.font = `600 ${r}px 'Fredoka Variable', sans-serif`; g.textAlign = 'center'; g.textBaseline = 'middle';
    g.fillText([...p.name][0]?.toUpperCase() ?? '?', x, y + r * 0.05);
  }
  g.restore();
}
async function frame(g: CanvasRenderingContext2D, id: string | null, x: number, y: number, r: number) {
  const art = id && FRAMES[id] ? await svg(frameSvg(id)) : null;
  // El dibujo mide 150×160 con la foto de radio 50 centrada en 75,85.
  const k = r / 50;
  if (art) g.drawImage(art, x - 75 * k, y - 85 * k, 150 * k, 160 * k);
  else { g.lineWidth = r * 0.09; g.strokeStyle = '#fff'; g.beginPath(); g.arc(x, y, r, 0, Math.PI * 2); g.stroke(); }
}
function box(g: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number, color: string) {
  g.beginPath(); g.moveTo(x + r, y); g.arcTo(x + w, y, x + w, y + h, r); g.arcTo(x + w, y + h, x, y + h, r); g.arcTo(x, y + h, x, y, r); g.arcTo(x, y, x + w, y, r); g.closePath();
  g.fillStyle = color; g.fill();
}
/** Escribe en una línea, achicando la letra si no cabe. */
function text(g: CanvasRenderingContext2D, s: string, x: number, y: number, size: number, max: number, font: string, color: string, align: CanvasTextAlign = 'center') {
  g.textAlign = align; g.textBaseline = 'alphabetic'; g.fillStyle = color;
  let n = size;
  do g.font = font.replace('$', `${n}px`); while (g.measureText(s).width > max && (n -= 2) > 20);
  g.fillText(s, x, y);
}
const SHRIK = "400 $ 'Shrikhand', serif", FRED = "600 $ 'Fredoka Variable', sans-serif", NUN = "800 $ 'Nunito Variable', sans-serif";

export async function drawCard(r: RoomView, me: PlayerView): Promise<Blob> {
  await Promise.all([SHRIK, FRED, NUN].map((f) => document.fonts?.load(f.replace('$', '80px'), 'Añ1').catch(() => {})));
  const all = ranked(r).filter((p) => p.place > 0);
  // Quien se fue también jugó, y quedó por detrás de todos.
  const many = all.length + leavers(r).length, other = rival(r, me), even = !!r.duelo && r.duelo.won === null, won = me.place === 1 && !even, last = me.place === many && many > 2;
  const src = (p: PlayerView) => (p.photo ? load(`/foto/${r.code}/${p.id}?v=${p.photo}`) : Promise.resolve(null));
  const top = all.slice(0, 3);
  const [photo, bird, ...faces] = await Promise.all([src(me), load(last ? sad : happy), ...top.map(src)]);
  const c = document.createElement('canvas');
  c.width = W; c.height = H;
  const g = c.getContext('2d')!;

  // Losas de fondo, con rayos si ganó.
  g.fillStyle = won ? MANGO : BLUE; g.fillRect(0, 0, W, H);
  if (won) {
    g.fillStyle = '#ffffff4d';
    for (let i = 0; i < 18; i++) { const a = (i * Math.PI) / 9; g.beginPath(); g.moveTo(W / 2, 455); g.arc(W / 2, 455, 1400, a, a + Math.PI / 18); g.closePath(); g.fill(); }
  } else {
    g.strokeStyle = '#ffffff17'; g.lineWidth = 17;
    for (let y = -20; y < H + 120; y += 270) for (let x = 0; x < W + 200; x += 270) for (const q of [36, 82, 126]) { g.beginPath(); g.arc(x, y, q, 0, Math.PI * 2); g.stroke(); }
  }
  const on = won ? INK : '#fff';
  text(g, 'Sabichoso', W / 2, 118, 86, 800, SHRIK, on);

  const R = 205, Y = 455;
  circle(g, photo, me, W / 2, Y, R);
  await frame(g, me.frame, W / 2, Y, R);

  const title = even ? '¡Tablas!' : other && !won ? '¡Qué partida!' : won ? ((r.domino ?? r.cuadrado ?? r.parchis)?.pairs ? '¡Ganamos!' : '¡Gané!') : last ? 'Último lugar' : me.place === 2 ? 'Segundo lugar' : me.place === 3 ? 'Tercer lugar' : `Puesto ${me.place} de ${many}`;
  text(g, title, W / 2, 806, 128, 960, SHRIK, won ? INK : MANGO);
  text(g, other ? `${me.name} contra ${other.name}` : `${me.name}, ${said(r, me)}`, W / 2, 876, 52, other ? 530 : 940, FRED, on);

  // Lo mejor de la noche, con la cotorra asomada.
  const [a, b] = moment(r, me);
  box(g, 70, 922, W - 140, 140, 40, won ? INK : '#fff');
  const say = won ? '#fff' : INK;
  text(g, a, 112, 985, 46, 640, FRED, say, 'left');
  text(g, b, 112, 1033, 38, 640, NUN, won ? '#ffdf8a' : '#5a35b8', 'left');
  if (bird) { const h = 236, w = (h * bird.naturalWidth) / (bird.naturalHeight || 1); g.save(); g.beginPath(); g.rect(0, 0, W, 1062); g.clip(); g.drawImage(bird, W - 110 - w, 850, w, h); g.restore(); }

  // El podio de la partida.
  const cell = (W - 140 - 24 * (top.length - 1)) / top.length;
  top.forEach((p, i) => {
    const x = 70 + i * (cell + 24);
    const mine = p.id === me.id;
    box(g, x, 1092, cell, 128, 34, mine ? '#fff' : won ? '#ffffffa6' : '#ffffff24');
    const ink = mine || won ? INK : '#fff';
    circle(g, faces[i], p, x + 66, 1156, 44);
    box(g, x + 14, 1104, 40, 40, 20, ['#ffc42e', '#dfe4f0', '#f3b27a'][i]);
    text(g, even ? '=' : String(p.place), x + 34, 1134, 28, 40, FRED, INK);
    text(g, p.name, x + 124, 1151, 34, cell - 138, FRED, ink, 'left');
    const wins = r.duelo ? (r.duelo.tally[r.duelo.seats.indexOf(p.id)] ?? 0) : 0;
    text(g, r.duelo ? `${wins} ${wins === 1 ? 'ganada' : 'ganadas'}` : r.parchis || r.cuadrado ? said(r, p) : fmt(p.score), x + 124, 1190, 32, cell - 138, NUN, ink, 'left');
  });
  const when = new Date().toLocaleDateString('es', { day: 'numeric', month: 'long' });
  text(g, `${when}, jugamos ${many}`, 70, 1288, 34, 420, NUN, on, 'left');
  text(g, location.host, W - 70, 1288, 34, 500, NUN, on, 'right');

  return new Promise((ok, no) => c.toBlob((x) => (x ? ok(x) : no(new Error('la tarjeta no se pudo crear'))), 'image/jpeg', 0.92));
}

/** Tu tarjeta, lista para mandar. Se dibuja al abrir la pantalla. */
export function Tarjeta({ r }: { r: RoomView }) {
  const me = byId(r, r.me)!;
  const [url, setUrl] = useState('');
  const file = useRef<File | null>(null);
  useEffect(() => {
    let live = true;
    let made = '';
    void drawCard(r, me).then((blob) => {
      if (!live) return;
      file.current = new File([blob], 'sabichoso.jpg', { type: 'image/jpeg' });
      setUrl(made = URL.createObjectURL(blob));
    }, () => { if (live) toast('No se pudo crear la tarjeta.'); });
    return () => { live = false; URL.revokeObjectURL(made); };
  }, []);
  const nav = navigator as Navigator & { canShare?: (d: ShareData) => boolean };
  const can = !!url && !!nav.share && !!nav.canShare?.({ files: [file.current!] });
  const share = () => { tap(); nav.share({ files: [file.current!], text: `Mi resultado en Sabichoso. ¿Quién se atreve? ${location.origin}` }).catch((err) => { if (err?.name !== 'AbortError') toast('No se pudo compartir.'); }); };
  return (
    <div className="mi-tarjeta">
      <div>{url ? <img src={url} alt={r.duelo ? `Tarjeta de ${me.name}: ${whyOf(r, r.duelo)}` : `Tarjeta de ${me.name}: puesto ${me.place}, ${said(r, me)}`} /> : <Dado />}</div>
      <p>{can && <button className="btn verde" onClick={share}><Avion />Compartir</button>}<a className="btn blanco" aria-disabled={!url} href={url || undefined} download="sabichoso.jpg"><Bajar />Guardar</a></p>
    </div>
  );
}
