import { useEffect, useRef, type CSSProperties } from 'react';
import type { RoomView } from '../../shared/types.ts';
import { Cotorra } from './Cotorra.tsx';
import { serverNow } from './net.ts';
import { calm } from './transicion.ts';
import { Avatar, byId } from './ui.tsx';

const SPIN = 4300;
const COLORS = ['#ff6675', '#ffc42e', '#2cc67c', '#38a1ff', '#8f63ff', '#ff9a3d'];

/** La ruleta: aro con bombillas, un gajo por persona, la cotorra en el eje y una aguja que tropieza con cada gajo. */
export function Wheel({ r }: { r: RoomView }) {
  const t = r.turn!;
  const ids = t.wheel;
  const seg = 360 / ids.length;
  const idx = Math.max(0, ids.indexOf(t.targetId));
  const disc = useRef<HTMLDivElement>(null);
  const needle = useRef<HTMLElement>(null);
  useEffect(() => {
    const end = 360 * 6 - (idx + 0.5) * seg;
    const el = disc.current!;
    if (!el.animate) { el.style.transform = `rotate(${end}deg)`; return; }
    const still = calm();
    // Si alguien entra tarde, la ruleta va por donde toca.
    const gone = Math.max(0, r.total - (r.endsAt - serverNow()));
    const a = el.animate([{ transform: 'rotate(0deg)' }, { transform: `rotate(${end}deg)` }], { duration: still ? 1 : SPIN, easing: 'cubic-bezier(.12,.75,.12,1)', fill: 'forwards' });
    a.currentTime = still ? 1 : Math.min(gone, SPIN);
    let raf = 0;
    let last = -1;
    const watch = () => {
      const m = getComputedStyle(el).transform.match(/matrix\(([^,]+), ([^,]+)/);
      const at = m ? Math.floor(((Math.atan2(Number(m[2]), Number(m[1])) * 180) / Math.PI + 360) / seg) : 0;
      if (last >= 0 && at !== last) needle.current?.animate([{ transform: 'rotate(-24deg)' }, { transform: 'none' }], { duration: 170, easing: 'cubic-bezier(.3,1.6,.5,1)' });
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
      <div className="buje"><Cotorra mood="feliz" /></div>
      <i className="puntero" ref={needle}><svg viewBox="0 0 40 52" aria-hidden><path d="M20 50 5.500 22A16.500 16.500 0 1 1 34.500 22z" fill="#17113a" /><path d="M20 44 9 21a13 13 0 1 1 22 0z" fill="#ffc42e" /><path d="M20 44 31 21A13 13 0 0 0 20 5z" fill="#eda312" /><circle cx="20" cy="16.500" r="5" fill="#17113a" /></svg></i>
    </div>
  );
}
