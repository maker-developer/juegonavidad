import { useEffect, useRef, type ReactNode } from 'react';
import { useDim } from './Fondo.tsx';
import { Cerrar } from './Iconos.tsx';
import './hoja.css';

/** Una hoja que sube desde abajo; en pantallas anchas, una tarjeta en el centro. El título va centrado, entre dos huecos iguales. */
export function Hoja({ open, close, title, left, children, className = '' }: { open: boolean; close: () => void; title: string; left?: ReactNode; children: ReactNode; className?: string }) {
  const ref = useRef<HTMLDialogElement>(null);
  useDim(open);
  useEffect(() => {
    const d = ref.current;
    if (open && d && !d.hasAttribute('open')) d.showModal();
    if (!open && d?.hasAttribute('open')) d.close();
  }, [open]);
  return (
    <dialog ref={ref} className={`cajon piel ${className}`} aria-label={title} onClose={close} onClick={(e) => { if (e.target === ref.current) close(); }}>
      {open && (
        <div>
          <header>{left ?? <span />}<h2>{title}</h2><button className="redondo" aria-label="Cerrar" onClick={close}><Cerrar /></button></header>
          {children}
        </div>
      )}
    </dialog>
  );
}
