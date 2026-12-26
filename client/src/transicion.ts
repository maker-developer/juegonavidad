import { flushSync } from 'react-dom';

/** abre y cierra: un círculo desde donde se tocó. va y vuelve: la siguiente pantalla empuja a la anterior. cambia: una se funde en la otra. nace: la cotorra del arranque se sienta a la mesa. */
export type Way = 'abre' | 'cierra' | 'va' | 'vuelve' | 'cambia' | 'nace';
export const calm = () => matchMedia('(prefers-reduced-motion: reduce)').matches;

let at: [number, number] = [innerWidth / 2, innerHeight / 2];
const opened: [number, number][] = [];
let turn = 0;
addEventListener('pointerdown', (e) => { at = [e.clientX, e.clientY]; }, { capture: true, passive: true });

/** Los móviles de los últimos años lo hacen solos y sin tirones; en los demás se cambia al momento. */
export const canMorph = () => 'startViewTransition' in document && !document.hidden && !calm();

/** Cambia de pantalla con una transición. Dice si el navegador la hace. `what`: lo que pasa de una pantalla a la otra (ver piel.css). */
export function morph(way: Way, change: () => void, what = ''): boolean {
  if (!canMorph()) { change(); return false; }
  const root = document.documentElement;
  const mine = ++turn;
  if (way === 'abre') opened.push(at);
  // Se cierra hacia el mismo punto desde el que se abrió.
  const [x, y] = way === 'cierra' ? opened.pop() ?? at : at;
  root.dataset.vt = way;
  root.dataset.que = what;
  root.style.setProperty('--vx', `${x}px`);
  root.style.setProperty('--vy', `${y}px`);
  const t = (document as any).startViewTransition(() => flushSync(change));
  // Si otra transición la corta o la pantalla se apaga, el cambio ya está hecho igual.
  for (const p of [t.ready, t.updateCallbackDone]) p.catch(() => {});
  t.finished.catch(() => {}).then(() => { if (turn === mine) { delete root.dataset.vt; delete root.dataset.que; } });
  return true;
}
