/** Pasar de una pantalla a otra dentro de amistades, chats y perfil. */
import { flushSync } from 'react-dom';

export const calm = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
/** Se está pasando de una pantalla a otra: lo que llega con ella no se anima aparte. */
export const moving = () => !!document.documentElement.dataset.paso;

const named = (el: Element | null | undefined, v: string) => (el as HTMLElement | null | undefined)?.style.setProperty('view-transition-name', v);
export interface Trip { after?: () => void; from?: Element | null; to?: () => Element | null | undefined }
/**
 * Pasa a otra pantalla: entra por la derecha al avanzar y por la izquierda al volver. Con `from` y `to`, la foto viaja de un sitio al otro; con `foto`, solo ella.
 * Sin esa función del navegador, o si pidió menos movimiento, cambia y ya.
 */
export function travel(way: 'va' | 'vuelve' | 'foto', change: () => void, { after, from, to }: Trip = {}) {
  const start = (document as any).startViewTransition;
  if (!start || calm() || innerWidth >= 760) { flushSync(change); return after?.(); }
  const root = document.documentElement;
  root.dataset.paso = way;
  named(from, 'cara');
  const t = start.call(document, () => { flushSync(change); after?.(); named(from, ''); named(to?.(), 'cara'); });
  // Si se toca otra cosa a mitad, el navegador salta al final: no es un fallo.
  t.ready.catch(() => {});
  const end = () => { named(from, ''); named(to?.(), ''); if (root.dataset.paso === way) delete root.dataset.paso; };
  t.finished.then(end, end);
}
