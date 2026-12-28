import { useEffect, useRef, useSyncExternalStore } from 'react';
import { useDim } from './Fondo.tsx';
import './hoja.css';

/** Las preguntas de «¿seguro?» con la cara del juego, en vez de las del navegador. */
interface Ask { text: string; /** Lo que hay que saber antes de contestar, en una línea. */ more?: string; yes: string; no: string | null; bad: boolean; done(v: boolean): void }
let now: Ask | null = null;
const subs = new Set<() => void>();
const put = (a: Ask | null) => { now?.done(false); now = a; subs.forEach((f) => f()); };

export const sure = (text: string, yes: string, bad = false, more?: string, no = 'Cancelar') => new Promise<boolean>((done) => put({ text, more, yes, no, bad, done }));
/** Pregunta y, si dice que sí, lo hace. */
export const ifSure = (text: string, yes: string, bad: boolean, fn: () => unknown) => void sure(text, yes, bad).then((ok) => { if (ok) fn(); });
export const tell = (text: string) => new Promise<boolean>((done) => put({ text, yes: 'Entendido', no: null, bad: false, done }));

export function Sure() {
  const a = useSyncExternalStore((f) => { subs.add(f); return () => { subs.delete(f); }; }, () => now);
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => { if (a) ref.current?.showModal(); }, [a]);
  useDim(!!a);
  if (!a) return null;
  const answer = (v: boolean) => { a.done(v); put(null); };
  return (
    <dialog ref={ref} className="cajon sure piel" onCancel={(e) => { e.preventDefault(); answer(false); }} onClick={(e) => e.target === ref.current && answer(false)}>
      <div>
        <h2>{a.text}{a.more && <small>{a.more}</small>}</h2>
        <div className={!a.no ? '' : a.no === 'Cancelar' && a.yes.length < 11 ? 'par' : 'par dos'}>
          {a.no && <button className="btn blanco" onClick={() => answer(false)}>{a.no}</button>}
          <button className={`btn ${a.bad ? '' : 'verde'}`} onClick={() => answer(true)}>{a.yes}</button>
        </div>
      </div>
    </dialog>
  );
}
