/** Lo común de las pantallas completas: abrirse por encima, dejar sitio al teclado, volver un paso y moverse entre ellas. */
import { createContext, useContext, useEffect, useLayoutEffect, useRef, useState, useSyncExternalStore, type CSSProperties, type ReactNode, type RefObject } from 'react';
import { Cerrar, Volver } from './Figuras.tsx';
import { backdrop, closeTop, useLayer } from './layers.ts';
import { Nav, type Place } from './Nav.tsx';
import { tap } from './sound.ts';
import { calm } from './viaje.ts';
import './plena.css';

/** Hay sitio para la lista y lo abierto a la vez. */
export const useWide = () => useSyncExternalStore((f) => { addEventListener('resize', f); return () => removeEventListener('resize', f); }, () => innerWidth >= 760 && innerHeight >= 480);

export { moving, travel } from './viaje.ts';
/** `still`: se llegó por la barra de abajo. Ella no se mueve; aparece solo lo de encima. */
export function useModal(ref: RefObject<HTMLDialogElement | null>, still = false) {
  useEffect(() => {
    const d = ref.current!;
    d.showModal();
    if (still && !calm()) for (const x of d.querySelectorAll(':scope > .pane, :scope > .lado')) x.animate?.([{ opacity: 0, transform: 'translateY(10px)' }, { opacity: 1, transform: 'none' }], { duration: 190, easing: 'cubic-bezier(.2, .8, .3, 1)' });
    document.documentElement.classList.add('locked');
    // Con el teclado abierto, ocupa solo lo que se ve.
    const v = window.visualViewport;
    // Hay navegadores que encogen la ventana entera: ahí se sabe porque queda baja y se está escribiendo.
    const typing = () => !!document.activeElement?.matches('input, textarea');
    const fit = () => { if (v) { d.classList.toggle('kb', innerHeight - v.height > 120 || (v.height < 480 && typing())); d.style.setProperty('--h', `${v.height}px`); d.style.setProperty('--y', `${v.offsetTop}px`); } };
    fit();
    v?.addEventListener('resize', fit); v?.addEventListener('scroll', fit);
    d.addEventListener('focusin', fit); d.addEventListener('focusout', fit);
    return () => { document.documentElement.classList.remove('locked'); v?.removeEventListener('resize', fit); v?.removeEventListener('scroll', fit); };
  }, []);
}
/** La barra del teléfono, del color de la cabecera. */
export function useBarTone(color: string | null) {
  useEffect(() => {
    const meta = document.querySelector('meta[name=theme-color]');
    if (!meta || !color) return;
    const was = meta.getAttribute('content')!;
    meta.setAttribute('content', color);
    return () => { if (meta.getAttribute('content') === color) meta.setAttribute('content', was); };
  }, [color]);
}
/** Tras varios «atrás» seguidos, Chrome cierra la ventana aunque se le diga que no. Si todavía queda algo que ver, sigue abierta. */
function keepOpen(d: HTMLDialogElement | null) {
  if (!d?.isConnected || d.open) return;
  d.style.animation = 'none';
  d.showModal();
  d.focus({ preventScroll: true });
}
/** Al cambiar de pantalla desaparece el botón que se tocó: el foco se queda en la ventana y no se pierde detrás. */
export function useKeptFocus(ref: RefObject<HTMLDialogElement | null>) {
  useEffect(() => { if (!document.activeElement || document.activeElement === document.body) ref.current?.focus({ preventScroll: true }); });
}
/** Escape y «atrás» del teléfono: un paso, no todo. */
export const steps = (ref: RefObject<HTMLDialogElement | null>) => ({
  onCancel: (e: React.SyntheticEvent) => { if (e.target !== e.currentTarget) return; e.preventDefault(); closeTop(); if (!e.cancelable) requestAnimationFrame(() => keepOpen(ref.current)); },
  onClose: () => keepOpen(ref.current),
  onKeyDown: (e: React.KeyboardEvent) => { if (e.key === 'Escape' && !e.nativeEvent.isComposing && (e.target as Element).closest('dialog') === ref.current) { e.preventDefault(); closeTop(); } },
});

/** La franja de arriba, para que siga en la barra del teléfono. */
export const ANIL = '#2b2a8c';
/** Cada botón de estas pantallas suena y se siente como los del inicio. La barra de abajo ya lo hace sola. */
export const taps = { onClickCapture: (e: React.MouseEvent) => { const at = e.target as Element; if (at.tagName !== 'INPUT' && at.closest('button, a, label') && !at.closest('.nav')) tap(.09); } };

/** Una pantalla completa. `bar`: el color de la barra del teléfono. Con `nav`, lleva abajo la barra de las cuatro pantallas. */
export function Screen({ label, name, bar = ANIL, two, nav, back, children, over }: { label: string; name: string; bar?: string; two?: boolean; nav?: Place | false; back: () => void; children: ReactNode; over?: ReactNode }) {
  const ref = useRef<HTMLDialogElement>(null);
  const [still] = useState(!!nav);
  useModal(ref, still);
  useBarTone(bar);
  // El foco empieza en la pantalla, no en su primer botón: quien usa teclado lo encuentra igual con el tabulador.
  useEffect(() => ref.current?.focus({ preventScroll: true }), []);
  useKeptFocus(ref);
  useLayer(true, back, true);
  return <dialog ref={ref} tabIndex={-1} className={`sheet plena piel ${name} ${two ? 'dos' : ''} ${nav ? 'con' : ''} ${still ? 'quieta' : ''}`} aria-label={label} {...steps(ref)} {...taps}>{children}{nav && <Nav at={nav} />}{over}</dialog>;
}

/** La cabecera. Con `back`, flecha y título pequeño; con `close`, título grande y equis. */
export function Head({ title, back, left, close, children }: { title: string; back?: () => void; left?: ReactNode; close?: () => void; children?: ReactNode }) {
  return (
    <header className={`chathead ${back || left ? '' : 'huge'}`}>
      {left}
      {back && <button className="redondo" aria-label="Volver" onClick={back}><Volver /></button>}
      {back || left ? <b className="grow" role="heading" aria-level={2}>{title}</b> : <h2>{title}</h2>}
      {children}
      {close && <button className="redondo" aria-label="Cerrar" onClick={close}><Cerrar /></button>}
    </header>
  );
}

/** El color de alguien, para su pared y la letra que va encima. Con letra blanca, la pared va más honda para que se lea. */
export const colors = ([back, letter]: readonly string[]) => ({ '--tono': back, '--letra': letter, ...(letter === '#fff' ? { '--halo': '#ffffff47', '--rayo': '#ffffff1f', '--hondo': '#0e0a2657' } : { '--halo': '#ffffff8c', '--rayo': '#ffffff40', '--hondo': '#0e0a2600' }) }) as CSSProperties;
/** La pared de una persona: su color, con los rayos saliendo de la foto. */
export const Wall = () => <i className="muro" aria-hidden><i /></i>;

/** Los botones sobre la cabecera con cara. Al bajar, se vuelve una barra con el nombre para no pisar lo que pasa por debajo. */
export function Bar({ title, scroll, left, right }: { title: string; scroll?: RefObject<HTMLElement | null>; left?: ReactNode; right?: ReactNode }) {
  const [past, setPast] = useState(false);
  useEffect(() => {
    const el = scroll?.current;
    if (!el) return;
    // Al montarse, la pantalla todavía no se ve y la cabecera mide cero.
    const look = () => setPast(el.scrollTop > Math.max(60, (el.querySelector<HTMLElement>('.heroe')?.offsetHeight ?? 0) - 100));
    look();
    el.addEventListener('scroll', look, { passive: true });
    return () => el.removeEventListener('scroll', look);
  }, []);
  return <nav className={`flotan ${past ? 'fija' : ''}`}>{left ?? <span />}<b aria-hidden>{title}</b>{right ?? <span />}</nav>;
}

const Leave = createContext<(then?: () => void) => void>((then) => then?.());
/** Dentro de una hoja: hace lo pedido y la quita con su salida. */
export const useLeave = () => useContext(Leave);
/** Una hoja que sube desde abajo. Se va tocando fuera, con «atrás» o arrastrándola. */
export function Lift({ label, close, className = '', grip, children }: { label: string; close: () => void; className?: string; /** Con algo que escribir: solo el asa la arrastra. */ grip?: boolean; children: ReactNode }) {
  const box = useRef<HTMLDivElement>(null);
  const gone = useRef(false);
  const leave = (then?: () => void) => {
    if (gone.current) return;
    gone.current = true;
    then?.();
    const el = box.current;
    if (!el?.animate || calm()) return close();
    el.parentElement!.classList.add('sale');
    const out = innerWidth >= 760 ? { opacity: 0, transform: 'scale(.94)' } : { opacity: 1, transform: 'translateY(105%)' };
    el.animate([{ opacity: 1, transform: el.style.transform || 'none' }, out], { duration: 190, easing: 'cubic-bezier(.4, 0, 1, 1)', fill: 'forwards' }).finished.then(close, close);
  };
  useLayer(true, () => leave());
  useEffect(() => {
    const was = document.activeElement as HTMLElement | null, el = box.current!;
    // Si no cabe entera, el dedo la desplaza y solo el asa la arrastra.
    if (grip || el.scrollHeight > el.clientHeight + 2) el.classList.add('larga');
    if (!el.contains(document.activeElement)) el.querySelector<HTMLElement>('button, input')?.focus({ preventScroll: true });
    // Si lo escogido ya puso el foco en otro sitio, se queda ahí.
    return () => { if (was?.isConnected && (!document.activeElement || document.activeElement === document.body)) was.focus({ preventScroll: true }); };
  }, []);
  const from = useRef<{ y: number; t: number; on: boolean } | null>(null);
  const moved = useRef(false);
  const drop = (e: React.PointerEvent) => {
    const d = from.current, el = box.current!, y = e.clientY - (d?.y ?? 0);
    from.current = null;
    if (!d?.on) return;
    if (e.type === 'pointerup' && (y > el.offsetHeight * .4 || (y > 36 && y / (e.timeStamp - d.t) > .4))) return leave();
    el.animate?.([{ transform: `translateY(${Math.max(0, y)}px)` }, { transform: 'none' }], { duration: 260, easing: 'cubic-bezier(.2, 1.3, .4, 1)' });
    el.style.transform = '';
  };
  const drag = {
    onPointerDown: (e: React.PointerEvent) => {
      moved.current = false;
      const free = e.pointerType !== 'mouse' && innerWidth < 760 && (!box.current!.classList.contains('larga') || !!(e.target as Element).closest('.asa'));
      from.current = free ? { y: e.clientY, t: e.timeStamp, on: false } : null;
    },
    onPointerMove: (e: React.PointerEvent) => {
      const d = from.current, el = box.current!;
      if (!d || gone.current) return;
      const y = e.clientY - d.y;
      if (!d.on) { if (Math.abs(y) < 7) return; d.on = moved.current = true; el.setPointerCapture(e.pointerId); }
      // Hacia arriba no hay más: cede un poco y vuelve.
      el.style.transform = `translateY(${y > 0 ? y : y * .12}px)`;
    },
    onPointerUp: drop, onPointerCancel: drop,
    onClickCapture: (e: React.MouseEvent) => { if (moved.current) { moved.current = false; e.stopPropagation(); e.preventDefault(); } },
  };
  return <div className={`msgmenu ${className}`} role="dialog" aria-label={label} {...backdrop(() => leave())}><div ref={box} {...drag}><i className="asa" aria-hidden /><Leave.Provider value={leave}>{children}</Leave.Provider></div></div>;
}
/** Un renglón de una hoja: su dibujo, lo que hace, y la hoja se va. */
export function Act({ icon, children, onClick, bad }: { icon: ReactNode; children: ReactNode; onClick: () => void; bad?: boolean }) {
  const leave = useLeave();
  return <button className={bad ? 'bad' : ''} onClick={() => leave(onClick)}>{icon}<span>{children}</span></button>;
}

const shown = new Map<string, number>();
/** Un número que sube hasta su valor: la primera vez desde cero; después, desde el último que se vio. */
export function Num({ id, n, show = String }: { id: string; n: number; show?: (n: number) => string }) {
  const ref = useRef<HTMLSpanElement>(null);
  useLayoutEffect(() => {
    const el = ref.current!, was = shown.get(id) ?? 0;
    shown.set(id, n);
    if (was === n || calm()) return;
    let t0 = 0, raf = 0;
    const step = (t: number) => {
      t0 ||= t;
      const k = Math.min(1, (t - t0) / 620);
      el.textContent = show(Math.round(was + (n - was) * (1 - (1 - k) ** 3)));
      if (k < 1) raf = requestAnimationFrame(step);
    };
    el.textContent = show(was);
    raf = requestAnimationFrame(step);
    return () => { cancelAnimationFrame(raf); el.textContent = show(n); };
  }, [id, n]);
  return <span ref={ref}>{show(n)}</span>;
}

/** El botón «atrás» del navegador también vuelve un paso, en vez de salirse del juego. */
export function useBrowserBack(open: boolean, isOpen: () => boolean) {
  useEffect(() => {
    if (!open) return;
    if (!history.state?.capa) history.pushState({ capa: true }, '');
    const pop = () => {
      const asking = document.querySelector('dialog.sure');
      if (asking) asking.dispatchEvent(new Event('cancel', { cancelable: true })); else closeTop();
      if (isOpen()) history.pushState({ capa: true }, '');
    };
    addEventListener('popstate', pop);
    return () => {
      removeEventListener('popstate', pop);
      // Se cerró tocando la pantalla: sobra el paso que se había apuntado. Se espera por si se está abriendo otra.
      setTimeout(() => { if (!isOpen() && history.state?.capa) history.back(); });
    };
  }, [open]);
}
