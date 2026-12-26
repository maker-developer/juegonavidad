/** La tarjeta del resultado: se dibuja en el propio teléfono y se comparte por WhatsApp o donde sea. */
import { useEffect, useRef, useState } from 'react';
import { Download, Share2, X } from 'lucide-react';
import type { PlayerView, RoomView } from '../../shared/types.ts';
import { toast } from './cuenta.ts';
import { frameSvg, FRAMES } from './marcos.ts';
import { byId, fmt, ranked } from './ui.tsx';
import happy from './ave-feliz.svg';
import sad from './ave-mal.svg';
import './tarjeta.css';

const W = 1080, H = 1350;
const INK = '#1b1540', MANGO = '#ffc42e', BLUE = '#2b2a8c';
const load = (src: string) => new Promise<HTMLImageElement | null>((ok) => { const i = new Image(); i.onload = () => ok(i); i.onerror = () => ok(null); i.src = src; });
const svg = (s: string) => load(`data:image/svg+xml;charset=utf-8,${encodeURIComponent(s)}`);
const secs = (ms: number) => `${(ms / 1000).toFixed(2).replace('.', ',')} s`;

/** Lo mejor que hizo en la noche. Siempre hay algo que contar. */
function moment(r: RoomView, me: PlayerView): [string, string] {
  if (r.best.reflex?.id === me.id) return ['Los mejores reflejos', secs(r.best.reflex.ms)];
  const mine = (r.awards ?? []).filter((a) => a.id === me.id && a.icon !== 'comido')[0];
  if (mine) return [mine.title, mine.detail];
  if (r.best.answer?.id === me.id) return ['La respuesta más rápida', secs(r.best.answer.ms)];
  const all = ranked(r);
  const next = all[all.indexOf(me) + 1];
  if (next) return [`Le gané a ${next.name}`, `por ${fmt(me.score - next.score)} puntos`];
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
  const all = ranked(r);
  const [won, last] = [me.place === 1, me.place === all.length && all.length > 2];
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

  const title = won ? '¡Gané!' : last ? 'Último lugar' : me.place === 2 ? 'Segundo lugar' : me.place === 3 ? 'Tercer lugar' : `Puesto ${me.place} de ${all.length}`;
  text(g, title, W / 2, 806, 128, 960, SHRIK, won ? INK : MANGO);
  text(g, `${me.name}, ${fmt(me.score)} puntos`, W / 2, 876, 52, 940, FRED, on);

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
    text(g, String(p.place), x + 34, 1134, 28, 40, FRED, INK);
    text(g, p.name, x + 124, 1151, 34, cell - 138, FRED, ink, 'left');
    text(g, fmt(p.score), x + 124, 1190, 32, cell - 138, NUN, ink, 'left');
  });
  const when = new Date().toLocaleDateString('es', { day: 'numeric', month: 'long' });
  text(g, `${when}, jugamos ${all.length}`, 70, 1288, 34, 420, NUN, on, 'left');
  text(g, location.host, W - 70, 1288, 34, 500, NUN, on, 'right');

  return new Promise((ok, no) => c.toBlob((x) => (x ? ok(x) : no(new Error('la tarjeta no se pudo crear'))), 'image/jpeg', 0.92));
}

export function ShareResult({ r }: { r: RoomView }) {
  const me = byId(r, r.me);
  const [url, setUrl] = useState('');
  const [open, setOpen] = useState(false);
  const file = useRef<File | null>(null);
  const box = useRef<HTMLDialogElement>(null);
  useEffect(() => () => URL.revokeObjectURL(url), [url]);
  useEffect(() => { if (open) box.current?.showModal(); }, [open]);
  if (!me) return null;
  const show = async () => {
    setOpen(true);
    if (url) return;
    try {
      const blob = await drawCard(r, me);
      file.current = new File([blob], 'sabichoso.jpg', { type: 'image/jpeg' });
      setUrl(URL.createObjectURL(blob));
    } catch { setOpen(false); toast('No se pudo crear la tarjeta. Prueba otra vez.'); }
  };
  const nav = navigator as Navigator & { canShare?: (d: ShareData) => boolean };
  const can = !!file.current && !!nav.share && !!nav.canShare?.({ files: [file.current] });
  const share = () => nav.share({ files: [file.current!], text: `Mi resultado en Sabichoso. ¿Quién se atreve? ${location.origin}` }).catch((err) => { if (err?.name !== 'AbortError') toast('No se pudo compartir. Prueba a guardarla.'); });
  return (
    <>
      <button className="btn sharecard" onClick={() => void show()}><Share2 /> Compartir mi resultado</button>
      {open && (
        <dialog ref={box} className="cardview" aria-label="Tu tarjeta" onClose={() => setOpen(false)} onClick={(e) => e.target === box.current && box.current?.close()}>
          <button className="shut" aria-label="Cerrar" onClick={() => box.current?.close()}><X /></button>
          {url ? <img src={url} alt={`Tarjeta de ${me.name}: puesto ${me.place}, ${fmt(me.score)} puntos`} /> : <div className="making" role="status">Haciendo tu tarjeta…</div>}
          <div className="acts">
            {can && <button className="btn go" onClick={() => void share()}><Share2 /> Compartir</button>}
            {url && <a className={`btn ${can ? 'soft' : 'go'}`} href={url} download="sabichoso.jpg"><Download /> Guardar</a>}
          </div>
        </dialog>
      )}
    </>
  );
}
