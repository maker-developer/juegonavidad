import { useCallback, useEffect, useState, useSyncExternalStore, type ComponentType, type CSSProperties, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import type { LandIcon } from '../../shared/types.ts';
import ave from './ave.svg';

export const RING: LandIcon[] = ['salida', 'normal', 'estrella', 'robo', 'normal', 'cohete', 'sorpresa', 'normal', 'regalo', 'carbon', 'fiesta', 'normal', 'doble', 'duelo', 'normal', 'escudo'];
export const GOOD: LandIcon[] = ['estrella', 'cohete', 'sorpresa', 'regalo', 'fiesta', 'doble', 'escudo'];
export const BAD: LandIcon[] = ['robo', 'carbon', 'duelo'];
/** ¿Hay otra pantalla delante? Nada se mueve detrás de ella. */
export const busy = () => document.hidden || !!document.querySelector('dialog[open], .paso, .chatapp');
export interface MesaProps { face?: ReactNode; /** Un puñado de chispas sobre la ficha. */ spark: () => void }

/** Dónde estaba la cotorra de la pantalla de arranque al irse: desde ahí salta a la mesa. */
let left: DOMRect | null = null;
let since = 0;
export const cradle = {
  leave: (r?: DOMRect) => { left = r ?? null; since = Date.now(); },
  at: () => (Date.now() - since < 12_000 ? left : null),
  take: () => { const r = cradle.at(); left = null; return r; },
};

let part: ComponentType<MesaProps> | null = null;
let coming: Promise<void> | null = null;
const subs = new Set<() => void>();
const set = (p: ComponentType<MesaProps>) => { const c = document.querySelector('.cuna'); if (c) cradle.leave(c.getBoundingClientRect()); part = p; subs.forEach((f) => f()); };
/** La mesa llega aparte: el inicio y sus botones no la esperan. Si el aparato no puede con el 3D, viene la plana. */
export const bringTable = (): Promise<void> => (coming ??= (async () => {
  if (!document.documentElement.classList.contains('viejo')) {
    const m = await import('./Viva.tsx');
    try { await m.ready(() => void flat()); return set(m.Viva); } catch (e) { console.warn('Sin 3D:', e); }
  }
  await flat();
})().catch(() => { coming = null; setTimeout(() => void bringTable(), 1500); }));
const flat = async () => set((await import('./Plana.tsx')).Plana);

/** La mesa del juego, viva: se tira el dado, la ficha avanza y la cotorra reacciona. Enseña de qué va sin una palabra. Se puede tocar. Si el servidor duerme, ella también. */
export function Escena({ face, corner, signal, children }: { face?: ReactNode; corner?: ReactNode; signal?: ReactNode; children?: ReactNode }) {
  const Mesa = useSyncExternalStore((f) => { subs.add(f); return () => { subs.delete(f); }; }, () => part);
  const [boom, setBoom] = useState(0);
  const spark = useCallback(() => setBoom((n) => n + 1), []);
  useEffect(() => void bringTable(), []);
  const from = Mesa ? null : cradle.at();
  return (
    <div className="escena"><div className="vista"><div className="eje">
      <div className="pared" aria-hidden><i /></div><i className="alba" aria-hidden /><i className="telon" aria-hidden />
      {Mesa && <Mesa face={face} spark={spark} />}
      {boom > 0 && <span className="chispas" key={boom} aria-hidden>{Array.from({ length: 9 }, (_, i) => <i key={i} style={{ '--a': `${i * 40 + 12}deg`, '--c': ['#ffc42e', '#fff', '#ff6675'][i % 3] } as CSSProperties} />)}</span>}
      {children}
    </div>{corner}</div>
      {signal}
      {/* Mientras llega la mesa, la cotorra espera donde estaba. */}
      {from && createPortal(<img className="cuna" src={ave} alt="" style={{ left: from.left, top: from.top }} />, document.body)}
    </div>
  );
}
