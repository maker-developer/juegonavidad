import { useLayoutEffect, useMemo, useRef, useState, type CSSProperties, type ReactNode } from 'react';
import type { PlayerView, RoomView } from '../../shared/types.ts';
import { sentar, type Corro, type Sitio } from './corro.ts';
import { useFaces } from './fx.tsx';
import { Corona } from './Iconos.tsx';
import { Oido } from './Microfono.tsx';
import { Avatar, brief, byId, enMano, Num } from './ui.tsx';
import './tertulia.css';

/*
 * La mesa redonda: todos sentados alrededor, siempre en su sitio, y en el centro lo que pasa.
 * Cada quien se ve abajo, y a los demás donde estarían si se sentara con ellos. En la TV nadie es «yo»: abajo va quien creó la sala.
 */
export interface Asiento {
  className?: string;
  /** Una señal en la esquina de la foto. */
  marca?: ReactNode;
  /** Lo que se cuelga de la foto: los puntos que acaba de ganar, una careta. */
  encima?: ReactNode;
  /** Tocar la foto hace algo. Si no, sirve para dejar de oír a esa persona. */
  toca?: { label: string; on: boolean; press: () => void };
}
interface Props {
  r: RoomView;
  /** En el orden en que están sentados. */
  ids: string[];
  /** A quiénes alumbra la luz. */
  luz: string[];
  /** Tengo una carta sobre la mesa. */
  carta?: boolean;
  asiento: (id: string) => Asiento;
  /** Lo que hay sobre el paño, por debajo de la gente, y lo que va por encima de todo. */
  mantel?: (c: Corro) => ReactNode;
  encima?: (c: Corro) => ReactNode;
  children: (c: Corro) => ReactNode;
}

/** Lo que mide el sitio que queda. Cambia al girar el teléfono y cuando aparece o se va la barra del navegador. */
function useCaja() {
  const ref = useRef<HTMLDivElement>(null);
  const [box, set] = useState<[number, number]>([0, 0]);
  useLayoutEffect(() => {
    const el = ref.current!;
    const f = () => set((b) => (b[0] === el.clientWidth && b[1] === el.clientHeight ? b : [el.clientWidth, el.clientHeight]));
    f();
    if (!('ResizeObserver' in window)) { addEventListener('resize', f); return () => removeEventListener('resize', f); }
    const o = new ResizeObserver(f);
    o.observe(el);
    return () => o.disconnect();
  }, []);
  return [ref, box] as const;
}

/** Como están sentados, empezando por mí. Sin mí en la ronda, por quien entró primero: así la mesa no gira de una ronda a otra. */
export function alrededor(r: RoomView, order: string[]): string[] {
  const first = r.me && order.includes(r.me) ? r.me : r.players.find((p) => order.includes(p.id))?.id;
  const i = Math.max(0, order.indexOf(first ?? ''));
  return [...order.slice(i), ...order.slice(0, i)];
}

export function Tertulia({ r, ids, luz, carta, asiento, mantel, encima, children }: Props) {
  const [ref, [W, H]] = useCaja();
  const tv = !enMano(r);
  const name = (id: string) => (id === r.me ? 'Tú' : brief(r, byId(r, id), 8));
  const face = useFaces(true);
  // Cuando no alumbra a nadie se apaga donde estaba.
  const spot = useRef<(Sitio | undefined)[]>([]);
  const lead = r.players.some((p) => p.place > 1);
  const crew = ids.map(name);
  const c = useMemo(() => (W && H ? sentar(W, H, crew, !!carta, tv ? innerHeight / 100 : 0) : null), [W, H, crew.join(), !!carta, tv]);
  const rim = c ? Math.round(Math.max(9, c.u * 0.17)) : 0, out = c ? Math.round(c.u * 0.1) + rim / 2 : 0;
  return (
    <div ref={ref} className={`tertulia ${tv ? 'en-tele' : ''}`} style={c ? ({ '--u': `${c.u}px`, '--rim': `${rim}px`, '--rot': `${c.rot}px`, '--pin': `${Math.max(16, Math.round(c.u * 0.31))}px`, fontSize: c.em } as CSSProperties) : undefined}>
      {c && <>
        <i className="tablon" style={{ left: c.x - out, top: c.y - out, width: c.w + out * 2, height: c.h + out * 2, borderRadius: c.r + out }} aria-hidden><u style={{ borderRadius: c.r + out - rim }} /></i>
        {/* La luz corre de una persona a la siguiente. */}
        {[0, 1].map((k) => {
          const now = c.sitios[ids.indexOf(luz[k] ?? '')], at = (spot.current[k] = now ?? spot.current[k]);
          return at && <i key={k} className={`resplandor ${now ? 'encendida' : ''}`} style={{ transform: `translate(${at.x}px, ${at.y}px)` }} aria-hidden />;
        })}
        {mantel?.(c)}
        <ul className="corro" aria-label="La mesa">
          {ids.map((id, i) => {
            const p = byId(r, id), s = c.sitios[i], a = asiento(id);
            if (!p) return null;
            const on = luz.includes(id);
            return (
              <li key={id} className={`asiento ${on ? 'alumbra' : ''} ${id === r.me ? 'yo' : ''} ${s.dx > 0.3 ? 'zurda' : ''} ${s.dy > 0.9 ? 'enfrente' : ''} ${p.connected ? '' : 'lejos'} ${a.className ?? ''}`} style={{ transform: `translate(${s.x}px, ${s.y}px)`, '--c': p.color, '--i': i } as CSSProperties} aria-label={`${p.name}, ${p.score} puntos`}>
                <span className="busto">
                  <Avatar r={r} p={p} />
                  {p.place === 1 && lead && <Corona />}
                  {a.marca}
                  {a.toca ? <button className="senalar" aria-pressed={a.toca.on} aria-label={a.toca.label} onClick={a.toca.press} /> : <Oido r={r} p={p} />}
                  {a.encima}
                  {face(id)}
                </span>
                <span className="rotulo"><b>{name(id)}</b>{!tv && <em className={p.score < 0 ? 'neg' : ''}><Num value={p.score} /></em>}</span>
              </li>
            );
          })}
        </ul>
        {children(c)}
        {encima?.(c)}
      </>}
    </div>
  );
}
