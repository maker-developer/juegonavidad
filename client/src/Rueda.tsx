import { useEffect, useLayoutEffect, useRef, useState, type CSSProperties } from 'react';
import type { RoomView } from '../../shared/types.ts';
import { can3d } from './cubilete.ts';
import { sheet, studio } from './estudio.ts';
import { serverNow } from './net.ts';
import type { Face } from './ruleta3d.ts';
import { clack } from './sound.ts';
import { calm } from './transicion.ts';
import { Avatar, byId } from './ui.tsx';

/** Lo que sirve para el 3D va aparte y se trae en la sala: al empezar ya está listo. */
let kit: typeof import('./ruleta3d.ts') | null = null;
let slow = false;
let fine = Math.min(2.5, globalThis.devicePixelRatio || 1);
const facesOf = (r: RoomView): Face[] => r.players.map((p) => ({ id: p.id, name: p.name, color: p.color, photo: p.photo ? `/foto/${r.code}/${p.id}?v=${p.photo}` : null, frame: p.frame ?? null }));
let warming: Promise<unknown> = Promise.resolve();
/** Compila, modela y pinta las fotos mientras nadie lo ve. */
export function warmWheel(r: RoomView) {
  const faces = facesOf(r);
  warming = warming.then(async () => {
    if (slow || !can3d() || !faces.length) return;
    const g = studio()!, m = await import('./mesa3d.ts'), k = await import('./ruleta3d.ts');
    if (!kit) await m.prepareWheel(g);
    await k.paintFaces(faces, faces.length > 9 && fine > 1.5 ? 2048 : 1024);
    k.uploadFaces(g);
    // El primer dibujo es el más lento: se hace fuera de la pantalla, si nadie está usando el lienzo.
    if (!kit && !sheet.isConnected) { sheet.width = sheet.height = 256; const d = new k.Draw(g, faces, [], faces[0].id, ''); d.tick(0.01, true); d.draw(g, d.camera(5, 256, 256)); d.free(g); }
    kit = k;
  }).catch((e) => { slow = true; console.warn('Ruleta sin 3D:', e); });
  return warming;
}

/** Dónde quedó la foto de quien salió, para que la pantalla siguiente la recoja de ahí. */
let left: { box: DOMRect; at: number } | null = null;
/** Coloca una foto donde la dejó la ruleta y la lleva a su sitio. */
export function pickUp(el: HTMLElement | null) {
  const from = left;
  left = null;
  if (!el?.animate || !from || performance.now() - from.at > 900 || calm()) return;
  // La entrada de la pantalla la movería a la vez.
  for (let e: HTMLElement | null = el.parentElement; e && !e.classList.contains('stage'); e = e.parentElement) e.style.animation = 'none';
  const to = el.getBoundingClientRect(), k = from.box.width / to.width;
  el.animate([{ transform: `translate(${from.box.left + from.box.width / 2 - to.left - to.width / 2}px, ${from.box.top + from.box.height / 2 - to.top - to.height / 2}px) scale(${k})` }, { transform: 'none' }], { duration: 480, easing: 'cubic-bezier(.3,1.25,.4,1)' });
}

/** La ruleta. `onWin`: ya se sabe quién es. */
export function Wheel({ r, onWin }: { r: RoomView; onWin: () => void }) {
  const [real, setReal] = useState(() => !!kit && !slow && can3d() && kit.painted(facesOf(r).filter((p) => r.turn!.wheel.includes(p.id))));
  return real ? <Turned r={r} onWin={onWin} lost={() => setReal(false)} /> : <Flat r={r} onWin={onWin} />;
}

/** En 3D: la mesa con sus medallas, el eje de oro y la aguja. */
function Turned({ r, onWin, lost }: { r: RoomView; onWin: () => void; lost: () => void }) {
  const t = r.turn!;
  const host = useRef<HTMLDivElement>(null);
  const medal = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const g = studio(), box = host.current!, k = kit!, area = box.closest<HTMLElement>('.foro') ?? box.closest('main')!;
    if (!g || g.isContextLost()) return lost();
    k.uploadFaces(g);
    const faces = facesOf(r), d = new k.Draw(g, t.wheel.map((id) => faces.find((f) => f.id === id)!).filter(Boolean), t.pool, t.targetId, `${r.code}${t.n}`), still = calm();
    let raf = 0, last = 0, told = false, unit = 1, w = 0, h = 0, x0 = 0, y0 = 0, late = 0, count = 0;
    const fit = () => {
      const a = area.getBoundingClientRect(), b = box.getBoundingClientRect(), over = b.height * 0.16;
      x0 = Math.max(0, a.left) - b.left; y0 = -Math.min(over, b.top - Math.max(0, a.top));
      const wide = Math.min(innerWidth, a.right) - Math.max(0, a.left), tall = b.height - y0 + Math.min(over, Math.min(innerHeight, a.bottom) - b.bottom);
      unit = Math.min((Math.min(b.left + b.width / 2 - Math.max(0, a.left), Math.min(innerWidth, a.right) - b.left - b.width / 2) * 2) / k.Draw.WIDE, b.height / k.Draw.TALL); w = Math.round(wide * fine); h = Math.round(tall * fine);
      if (sheet.width !== w || sheet.height !== h) { sheet.width = w; sheet.height = h; }
      sheet.style.cssText = `position:absolute;pointer-events:none;left:${x0}px;top:${y0}px;width:${wide}px;height:${tall}px`;
      // El centro de la mesa, en el centro de su sitio.
      sx = (b.width / 2 - x0) * fine - w / 2; sy = (b.height / 2 - y0) * fine - h / 2;
    };
    let sx = 0, sy = 0;
    const show = () => {
      const c = d.camera(unit * fine, w, h);
      c.x += sx; c.y += sy;
      const pick = d.crew.medals[d.crew.pick], el = medal.current!;
      pick.hide = d.won;
      d.draw(g, c);
      if (!d.won) return;
      // La foto de quien sale es la de verdad: se ve nítida, y la recoge la pantalla siguiente.
      const [x, y, R] = d.spot(c), size = (d.crew.size * 0.86 * 2 * unit * 2.2);
      el.style.visibility = 'visible'; el.style.fontSize = `${size}px`;
      el.style.transform = `translate(${(x / fine + x0).toFixed(2)}px, ${(y / fine + y0).toFixed(2)}px) scale(${((R / fine) * 2 / size).toFixed(4)})`;
      if (!told) { told = true; onWin(); }
      left = { box: el.firstElementChild!.getBoundingClientRect(), at: performance.now() };
    };
    box.insertBefore(sheet, box.firstChild);
    // Si alguien entra tarde, va por donde toca.
    const gone = still ? 9 : Math.max(0, r.total - (r.endsAt - serverNow())) / 1000;
    if (gone > 0.12) d.skip(Math.min(9, gone));
    fit(); show();
    const frame = (now: number) => {
      raf = requestAnimationFrame(frame);
      if (g.isContextLost()) { cancelAnimationFrame(raf); return lost(); }
      const gap = last ? now - last : 16;
      last = now;
      if (gap > 200) d.skip(gap / 1000); else d.tick(gap / 1000);
      // Si el aparato no llega, menos puntos. Si ni así, la próxima vez sale la plana.
      if (!navigator.webdriver && gap < 200) { late += gap; if (++count === 14) { if (late > 14 * 34) { if (fine > 0.6) { fine *= 0.72; fit(); } else if (late > 14 * 50) slow = true; } late = count = 0; } }
      show();
    };
    if (!still) raf = requestAnimationFrame(frame);
    const watch = 'ResizeObserver' in window ? new ResizeObserver(() => { fit(); show(); }) : null;
    watch?.observe(area); watch?.observe(box);
    return () => { cancelAnimationFrame(raf); watch?.disconnect(); if (sheet.parentNode === box) sheet.remove(); d.free(g); };
  }, [t.n]);
  return <div className="ruleta torno" ref={host} aria-hidden><div className="despegue" ref={medal}><Avatar r={r} p={byId(r, t.targetId)} /></div></div>;
}

const SPIN = 4300;
const COLORS = ['#ff6675', '#ffc42e', '#2cc67c', '#38a1ff', '#8f63ff', '#ff9a3d'];
/** La plana, para donde no hay 3D: aro con bombillas, un gajo por persona y una aguja que tropieza con cada gajo. */
function Flat({ r, onWin }: { r: RoomView; onWin: () => void }) {
  const t = r.turn!;
  const ids = t.wheel;
  const seg = 360 / ids.length;
  const idx = Math.max(0, ids.indexOf(t.targetId));
  const disc = useRef<HTMLDivElement>(null);
  const needle = useRef<HTMLElement>(null);
  useEffect(() => {
    const end = 360 * 6 - (idx + 0.5) * seg;
    const el = disc.current!;
    if (!el.animate) { el.style.transform = `rotate(${end}deg)`; onWin(); return; }
    const still = calm();
    // Si alguien entra tarde, la ruleta va por donde toca.
    const gone = Math.max(0, r.total - (r.endsAt - serverNow()));
    const a = el.animate([{ transform: 'rotate(0deg)' }, { transform: `rotate(${end}deg)` }], { duration: still ? 1 : SPIN, easing: 'cubic-bezier(.12,.75,.12,1)', fill: 'forwards' });
    a.currentTime = still ? 1 : Math.min(gone, SPIN);
    let raf = 0;
    let last = -1;
    let heard = 0;
    a.onfinish = onWin;
    const watch = () => {
      const m = getComputedStyle(el).transform.match(/matrix\(([^,]+), ([^,]+)/);
      const at = m ? Math.floor(((Math.atan2(Number(m[2]), Number(m[1])) * 180) / Math.PI + 360) / seg) : 0;
      if (last >= 0 && at !== last) needle.current?.animate([{ transform: 'rotate(-24deg)' }, { transform: 'none' }], { duration: 170, easing: 'cubic-bezier(.3,1.6,.5,1)' });
      if (last >= 0 && at !== last && performance.now() - heard > 45) { heard = performance.now(); clack(0.16); }
      last = at;
      if (a.playState === 'running') raf = requestAnimationFrame(watch);
    };
    if (!still) raf = requestAnimationFrame(watch);
    return () => { a.cancel(); cancelAnimationFrame(raf); };
  }, [t.n]);
  // Dos vecinos nunca llevan el mismo color.
  const tone = (i: number) => COLORS[i === ids.length - 1 && i % 6 === 0 && i ? 3 : i % 6];
  const slices = ids.map((_, i) => `${tone(i)} ${i * seg}deg ${(i + 1) * seg}deg`).join(',');
  const gone = Math.max(0, r.total - (r.endsAt - serverNow()));
  return (
    <div className="ruleta" style={{ '--llega': `${Math.max(0, SPIN - gone)}ms` } as CSSProperties}>
      <div className="bombillas">{Array.from({ length: 24 }, (_, i) => <i key={i} style={{ transform: `rotate(${i * 15}deg)` }}><b /></i>)}</div>
      <div className="disco" ref={disc} style={{ background: `conic-gradient(${slices})` }}>
        {ids.map((id, i) => <u key={`l${id}`} style={{ transform: `rotate(${i * seg}deg)` }} />)}
        {ids.map((id, i) => (
          <div key={id} className={`tajada ${t.pool.includes(id) ? '' : 'ya'} ${i === idx ? 'elegida' : ''}`} style={{ transform: `rotate(${(i + 0.5) * seg}deg)`, '--s': Math.min(1, 9 / ids.length) } as CSSProperties}><Avatar r={r} p={byId(r, id)} /></div>
        ))}
      </div>
      <div className="buje" />
      <i className="puntero" ref={needle}><svg viewBox="0 0 40 52" aria-hidden><path d="M20 50 5.500 22A16.500 16.500 0 1 1 34.500 22z" fill="#17113a" /><path d="M20 44 9 21a13 13 0 1 1 22 0z" fill="#ffc42e" /><path d="M20 44 31 21A13 13 0 0 0 20 5z" fill="#eda312" /><circle cx="20" cy="16.500" r="5" fill="#17113a" /></svg></i>
    </div>
  );
}
