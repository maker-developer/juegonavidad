/** Lo común de las pantallas completas: abrirse por encima, dejar sitio al teclado, volver un paso y moverse entre ellas. */
import { useEffect, useRef, useState, useSyncExternalStore, type CSSProperties, type ReactNode, type RefObject } from 'react';
import { flushSync } from 'react-dom';
import { ArrowLeft, X } from 'lucide-react';
import { backdrop, closeTop, useLayer } from './layers.ts';
import { Nav, type Place } from './Nav.tsx';
import './plena.css';

/** Hay sitio para la lista y lo abierto a la vez. */
export const useWide = () => useSyncExternalStore((f) => { addEventListener('resize', f); return () => removeEventListener('resize', f); }, () => innerWidth >= 760 && innerHeight >= 480);

const calm = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
/** `still`: se llegó por la barra de abajo. Ella no se mueve; aparece solo lo de encima. */
export function useModal(ref: RefObject<HTMLDialogElement | null>, still = false) {
  useEffect(() => {
    const d = ref.current!;
    d.showModal();
    if (still && !calm()) for (const x of d.querySelectorAll(':scope > .pane, :scope > .lado')) x.animate?.([{ opacity: 0, transform: 'translateY(10px)' }, { opacity: 1, transform: 'none' }], { duration: 190, easing: 'cubic-bezier(.2, .8, .3, 1)' });
    document.documentElement.classList.add('locked');
    // Con el teclado abierto, ocupa solo lo que se ve.
    const v = window.visualViewport;
    const fit = () => { if (v) { d.classList.toggle('kb', innerHeight - v.height > 120 || v.height < 480); d.style.setProperty('--h', `${v.height}px`); d.style.setProperty('--y', `${v.offsetTop}px`); } };
    fit();
    v?.addEventListener('resize', fit); v?.addEventListener('scroll', fit);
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
/** Escape y «atrás» del teléfono: un paso, no todo. */
export const steps = (ref: RefObject<HTMLDialogElement | null>) => ({
  onCancel: (e: React.SyntheticEvent) => { if (e.target === e.currentTarget) { e.preventDefault(); closeTop(); } },
  onKeyDown: (e: React.KeyboardEvent) => { if (e.key === 'Escape' && !e.nativeEvent.isComposing && (e.target as Element).closest('dialog') === ref.current) { e.preventDefault(); closeTop(); } },
});

/** Una pantalla completa. `tone` es el fondo de su cabecera y la letra que va encima; `bar`, el de la barra del teléfono si es otro. Con `nav`, lleva abajo la barra de las cuatro pantallas. */
export function Screen({ label, name, tone, bar = tone[0], two, nav, back, children, over }: { label: string; name: string; tone: readonly [string, string]; bar?: string; two?: boolean; nav?: Place | false; back: () => void; children: ReactNode; over?: ReactNode }) {
  const ref = useRef<HTMLDialogElement>(null);
  const [still] = useState(!!nav);
  useModal(ref, still);
  useBarTone(bar);
  // El foco empieza en la pantalla, no en su primer botón: quien usa teclado lo encuentra igual con el tabulador.
  useEffect(() => ref.current?.focus({ preventScroll: true }), []);
  useLayer(true, back, true);
  return <dialog ref={ref} tabIndex={-1} className={`sheet plena ${name} ${two ? 'dos' : ''} ${nav ? 'con' : ''} ${still ? 'quieta' : ''}`} aria-label={label} style={{ '--tono': tone[0], '--letra': tone[1] } as CSSProperties} onClose={back} {...steps(ref)}>{children}{nav && <Nav at={nav} />}{over}</dialog>;
}

/** La cabecera. Con `back`, flecha y título pequeño; con `close`, título grande y equis. */
export function Head({ title, back, close, children }: { title: string; back?: () => void; close?: () => void; children?: ReactNode }) {
  return (
    <header className={`chathead ${back ? '' : 'huge'}`}>
      {back && <button aria-label="Volver" onClick={back}><ArrowLeft /></button>}
      {back ? <b className="grow" role="heading" aria-level={2}>{title}</b> : <h2>{title}</h2>}
      {children}
      {close && <button aria-label="Cerrar" onClick={close}><X /></button>}
    </header>
  );
}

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

/** Un menú o un detalle que sube desde abajo. */
export function Lift({ label, close, children }: { label: string; close: () => void; children: ReactNode }) {
  useLayer(true, close);
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const was = document.activeElement as HTMLElement | null;
    box.current?.querySelector('button')?.focus({ preventScroll: true });
    return () => { if (was?.isConnected) was.focus({ preventScroll: true }); };
  }, []);
  return <div className="msgmenu" role="dialog" aria-label={label} {...backdrop(close)}><div ref={box}>{children}</div></div>;
}

const named = (el: Element | null | undefined, v: string) => (el as HTMLElement | null | undefined)?.style.setProperty('view-transition-name', v);
/**
 * Pasa a otra pantalla: entra por la derecha al avanzar y por la izquierda al volver. Con `from` y `to`, la foto viaja de un sitio al otro.
 * Sin esa función del navegador, o si pidió menos movimiento, cambia y ya.
 */
export function travel(way: 'va' | 'vuelve', change: () => void, { after, from, to }: { after?: () => void; from?: Element | null; to?: () => Element | null | undefined } = {}) {
  const start = (document as any).startViewTransition;
  if (!start || calm() || innerWidth >= 760) { flushSync(change); return after?.(); }
  const root = document.documentElement;
  root.dataset.paso = way;
  named(from, 'cara');
  const t = start.call(document, () => { flushSync(change); after?.(); named(to?.(), 'cara'); });
  // Si se toca otra cosa a mitad, el navegador salta al final: no es un fallo.
  t.ready.catch(() => {});
  const end = () => { named(to?.(), ''); if (root.dataset.paso === way) delete root.dataset.paso; };
  t.finished.then(end, end);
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
