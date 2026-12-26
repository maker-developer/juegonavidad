import { useEffect, useRef, useState, type ReactNode } from 'react';
import { ArrowLeft } from 'lucide-react';
import { PACKS, type Pack } from '../../shared/types.ts';
import { minutes, pack } from './net.ts';
import './pasos.css';

/**
 * Una decisión por pantalla: se avanza al tocar y se vuelve con la flecha o con «atrás» del teléfono.
 * `root` es la pantalla de la que se parte.
 */
export function useSteps<T extends string>(root: T) {
  const [[step, way], set] = useState<[T, 'va' | 'vuelve' | '']>([root, '']);
  const depth = useRef(0);
  useEffect(() => {
    const back = (e: PopStateEvent) => {
      const to = (e.state?.paso?.[0] === root ? e.state.paso[1] : root) as T;
      depth.current = e.state?.paso?.[2] ?? 0;
      set([to, 'vuelve']);
    };
    addEventListener('popstate', back);
    return () => removeEventListener('popstate', back);
  }, [root]);
  return {
    step, way,
    go: (to: T) => { depth.current++; history.pushState({ paso: [root, to, depth.current] }, ''); set([to, 'va']); },
    back: () => { if (depth.current) history.back(); else set([root, 'vuelve']); },
    /** De golpe a la pantalla de partida, por muchas que se hayan pasado. */
    home: () => { if (depth.current) history.go(-depth.current); else set([root, 'vuelve']); },
  };
}

/** Una pantalla del recorrido: llena el móvil, nunca se desplaza. */
export function Step({ title, way, back, at, of, children }: { title: string; way: string; back: () => void; at?: number; of?: number; children: ReactNode }) {
  const head = useRef<HTMLHeadingElement>(null);
  useEffect(() => { head.current?.focus({ preventScroll: true }); }, []);
  return (
    <section className={`paso ${way}`}>
      <header><button aria-label="Volver" onClick={back}><ArrowLeft /></button>{of ? <i className="puntos" role="img" aria-label={`Paso ${at} de ${of}`}>{Array.from({ length: of }, (_, i) => <b key={i} className={i < at! ? 'ya' : ''} />)}</i> : <span />}<span className="igual" /></header>
      <h2 ref={head} tabIndex={-1}>{title}</h2>
      {children}
    </section>
  );
}

const ART: Record<Pack, ReactNode> = {
  cuba: (
    <><path d="M0 0h200v120H0z" fill="#ffb21f" /><circle cx="140" cy="60" r="34" fill="#ffd873" /><circle cx="140" cy="60" r="24" fill="#ff6675" />
      <path d="M0 72h200v48H0z" fill="#1390c8" /><path d="M118 80h44M126 88h28M132 96h16" stroke="#ffb0a0" strokeWidth="3" strokeLinecap="round" /><path d="M0 92q12-7 25 0t25 0 25 0 25 0 25 0 25 0 25 0 25 0v28H0z" fill="#0f74ad" />
      <path d="M0 120v-16q46-20 98 16z" fill="#ffe3a1" /><path d="M46 110q8-36-2-68l7-2q11 34 5 70z" fill="#8a4b1c" /><path d="M46 62l7-2M48 76l7-1M49 90l7 0" stroke="#6d3812" strokeWidth="2" />
      <g fill="#0b8f55"><path d="M47 43Q25 21 5 39q24-5 42 4z" /><path d="M47 43Q35 12 10 15q23 8 37 28z" /><path d="M47 43Q58 10 82 18q-24 5-35 25z" /></g><g fill="#0a6f43"><path d="M47 43q-26-1-29 27 12-18 29-27z" /><path d="M47 43q28-5 37 19-15-15-37-19z" /></g><circle cx="45" cy="47" r="4" fill="#8a4b1c" /><circle cx="53" cy="48" r="4" fill="#a35a24" /></>
  ),
  mundo: (
    <><path d="M0 0h200v120H0z" fill="#4a2fbd" /><g fill="#fff"><circle cx="20" cy="22" r="2.2" /><circle cx="178" cy="20" r="1.8" /><circle cx="162" cy="96" r="2.4" /><circle cx="32" cy="92" r="1.600" /><circle cx="54" cy="12" r="1.400" /><circle cx="184" cy="62" r="1.400" /></g>
      <circle cx="100" cy="61" r="44" fill="#3aa7ff" /><path d="M100 17a44 44 0 0 1 0 88 53 53 0 0 0 0-88z" fill="#1f86e0" /><g fill="#2cc67c"><path d="M68 32q14-12 30-12 2 12-10 16 7 9-2 16-11 0-16 11-12-4-12-12 3-11 10-19z" /><path d="M89 66q16-4 21 9 2 14-12 25-11-11-13-20-3-9 4-14z" /><path d="M121 31q16 7 21 23-9 9-18 4-10-6-10-14 0-9 7-13z" /></g>
      <path d="M54 75C36 84 29 92 34 97c11 11 60-4 92-25s46-42 35-49c-5-4-16 0-28 5" fill="none" stroke="#ffc42e" strokeWidth="6" strokeLinecap="round" /></>
  ),
  mezcla: (
    <><path d="M0 0h200v120H0z" fill="#e2437f" /><path d="M20 120 84 0h36L56 120zM116 120 176 0h24v28l-50 92z" fill="#cf2f6c" />
      <g transform="rotate(-13 78 66)"><rect x="48" y="22" width="60" height="82" rx="10" fill="#fff" /><rect x="54" y="28" width="48" height="70" rx="6" fill="#ffb21f" /><circle cx="78" cy="53" r="12" fill="#ff6675" /><path d="M54 70q12-7 24 0t24 0v22a6 6 0 0 1-6 6H60a6 6 0 0 1-6-6z" fill="#1390c8" /></g>
      <g transform="rotate(12 124 64)"><rect x="94" y="18" width="60" height="82" rx="10" fill="#fff" /><rect x="100" y="24" width="48" height="70" rx="6" fill="#4a2fbd" /><circle cx="124" cy="59" r="18" fill="#3aa7ff" /><path d="M112 49q7-7 14-7 0 7-7 9 2 7-5 9-6-4-2-11zM122 63q9 0 11 7-4 7-9 7-6-7-2-14z" fill="#2cc67c" /></g></>
  ),
};
export const PackArt = ({ k }: { k: Pack }) => <svg viewBox="0 0 200 120" preserveAspectRatio="xMidYMid slice" aria-hidden>{ART[k]}</svg>;

/** Un reloj con el pedazo de hora que dura la partida. */
export function Dial({ m }: { m: number }) {
  const a = (m / 60) * 2 * Math.PI;
  return (
    <svg className="esfera" viewBox="0 0 100 100" aria-hidden>
      <circle cx="50" cy="50" r="46" fill="#1b1540" /><circle cx="50" cy="50" r="39" fill="#fff" />
      {m === 60 ? <circle cx="50" cy="50" r="39" fill="#ff6675" /> : <path d={`M50 50V11A39 39 0 ${m > 30 ? 1 : 0} 1 ${50 + 39 * Math.sin(a)} ${50 - 39 * Math.cos(a)}Z`} fill="#ff6675" />}
      {[0, 1, 2, 3].map((q) => <path key={q} d="M50 15v7" stroke="#1b1540" strokeWidth="4" strokeLinecap="round" transform={`rotate(${q * 90} 50 50)`} />)}
      <path d="M50 50V24" stroke="#1b1540" strokeWidth="6" strokeLinecap="round" transform={`rotate(${m * 6} 50 50)`} /><circle cx="50" cy="50" r="6" fill="#1b1540" />
    </svg>
  );
}

export function PickPack({ value, pick }: { value: Pack; pick: (p: Pack) => void }) {
  return (
    <div className="temas" role="group" aria-label="Preguntas">
      {(Object.keys(PACKS) as Pack[]).map((k) => <button key={k} aria-pressed={value === k} onClick={() => { pack.set(k); pick(k); }}><PackArt k={k} /><b>{PACKS[k].name}</b></button>)}
    </div>
  );
}
export function PickTime({ value, pick, busy }: { value: number; pick: (m: number) => void; busy?: boolean }) {
  return (
    <div className="ratos" role="group" aria-label="Duración">
      {[15, 30, 45, 60].map((m) => <button key={m} disabled={busy} aria-pressed={value === m} onClick={() => { minutes.set(m); pick(m); }}><Dial m={m} /><b>{m}<small> min</small></b></button>)}
    </div>
  );
}
