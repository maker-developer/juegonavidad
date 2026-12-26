import { useEffect, useRef, useSyncExternalStore } from 'react';

/** Las preguntas de «¿seguro?» con la cara del juego, en vez de las del navegador. */
interface Ask { text: string; yes: string; no: string | null; bad: boolean; done(v: boolean): void }
let now: Ask | null = null;
const subs = new Set<() => void>();
const put = (a: Ask | null) => { now?.done(false); now = a; subs.forEach((f) => f()); };

export const sure = (text: string, yes: string, bad = false) => new Promise<boolean>((done) => put({ text, yes, no: 'Cancelar', bad, done }));
/** Pregunta y, si dice que sí, lo hace. */
export const ifSure = (text: string, yes: string, bad: boolean, fn: () => unknown) => void sure(text, yes, bad).then((ok) => { if (ok) fn(); });
export const tell = (text: string) => new Promise<boolean>((done) => put({ text, yes: 'Entendido', no: null, bad: false, done }));

export function Sure() {
  const a = useSyncExternalStore((f) => { subs.add(f); return () => { subs.delete(f); }; }, () => now);
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => { if (a) ref.current?.showModal(); }, [a]);
  if (!a) return null;
  const answer = (v: boolean) => { a.done(v); put(null); };
  return (
    <dialog ref={ref} className="sure" onCancel={(e) => { e.preventDefault(); answer(false); }} onClick={(e) => e.target === ref.current && answer(false)}>
      <div>
        <h3>{a.text}</h3>
        <div className={a.no ? 'pair' : ''}>
          {a.no && <button className="btn no" onClick={() => answer(false)}>{a.no}</button>}
          <button className={`btn ${a.bad ? 'bad' : 'go'}`} onClick={() => answer(true)}>{a.yes}</button>
        </div>
      </div>
    </dialog>
  );
}
