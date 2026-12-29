import { useEffect, useRef, type MouseEvent } from 'react';

// Lo que se abre encima de la conversación, en orden: Escape y «atrás» cierran solo lo último.
const layers: { close: () => void; base: boolean }[] = [];
/** Con algo abierto encima, la barra de abajo se aparta: si no, taparía el menú. */
const mark = () => document.documentElement.classList.toggle('encima', layers.some((l) => !l.base));
/** `base`: la pantalla misma, que va debajo de todo lo que se abra en ella. */
export function useLayer(open: boolean, close: () => void, base = false) {
  const last = useRef(close); last.current = close;
  useEffect(() => {
    if (!open) return;
    const it = { close: () => last.current(), base };
    if (base) layers.unshift(it); else layers.push(it);
    mark();
    return () => { layers.splice(layers.indexOf(it), 1); mark(); };
  }, [open]);
}
export const layered = () => layers.length > 0;
/** Cierra lo último abierto. Dice si había algo. */
export function closeTop(): boolean {
  const top = layers.at(-1);
  top?.close();
  return !!top;
}

// Un menú que se abre con el dedo todavía puesto: al levantarlo, ese toque no debe cerrarlo ni pulsar lo que quedó debajo.
let holding = false;
export const heldOpen = () => { holding = true; };
/** Lo que lleva el fondo de un menú: tocar fuera lo cierra. */
export const backdrop = (close: () => void) => ({
  onPointerDownCapture: () => { holding = false; },
  onClickCapture: (e: MouseEvent) => { if (holding && e.detail) { e.stopPropagation(); e.preventDefault(); } holding = false; },
  onClick: (e: MouseEvent) => { if (e.target === e.currentTarget) close(); },
  onContextMenu: (e: MouseEvent) => e.preventDefault(),
});
