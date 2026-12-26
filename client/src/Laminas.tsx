import type { ReactNode } from 'react';
import type { Pack } from '../../shared/types.ts';
import { Pieza } from './Horno.tsx';
import { I } from './Iconos.tsx';

/* Los temas. Cada uno es una pieza en 3D con su cielo detrás, los dos con el mismo centro. */
const spark = ([x, y, s]: number[], i: number) => <path key={i} className="titila" style={{ animationDelay: `${(i * 0.53) % 2.4}s` }} d={`M${x} ${y - s}q${s * 0.18} ${s * 0.82} ${s} ${s}q${-s * 0.82} ${s * 0.18} ${-s} ${s}q${-s * 0.18} ${-s * 0.82} ${-s} ${-s}q${s * 0.82} ${-s * 0.18} ${s} ${-s}z`} fill="#fff" />;
const CIELO: Record<Pack, ReactNode> = {
  mundo: [[-94, -24, 5], [-70, -6, 2.6], [-58, -31, 3.4], [-84, 8, 2], [-44, 24, 2.4], [36, -33, 4], [44, 27, 3.4], [-36, -37, 1.8], [30, 38, 1.8], [-112, -6, 2.6], [72, -20, 3]].map(spark),
  cuba: <><circle className="sol" cx="4" cy="-7" r="41" fill="#fff0b8" opacity=".45" /><circle cx="4" cy="-7" r="30" fill="#fff4cb" /><g className="nube" fill="#fff" opacity=".9"><path d="M-82-20a7 7 0 0 1 13-3 6 6 0 0 1 9 3.500 4 4 0 0 1 0 8h-23a4.500 4.500 0 0 1 1-8.500z" /><path d="M33-28a6 6 0 0 1 11-2 5 5 0 0 1 8 3 3.500 3.500 0 0 1-.5 7H32a4 4 0 0 1 1-8z" /></g></>,
  mezcla: <g className="destellos" fill="#fff" opacity=".15">{Array.from({ length: 10 }, (_, i) => <path key={i} d="M0 0-30-220h60z" transform={`rotate(${i * 36})`} />)}</g>,
};
/** El respaldo, para quien no pueda abrir la foto. */
const PLANO: Record<Pack, ReactNode> = {
  mundo: <><circle cx="24" cy="24" r="18" fill="#2f86ff" /><path d="M11 15c5-7 13-8 15-5s-3 6-6 7-2 6-5 7-7-4-4-9zM27 22c4-3 10-2 12 1s-3 6-5 9-4 5-6 2 1-4-1-6-2-4 0-6z" fill="#2fcf83" /><path d="M3 31c8 8 34 4 42-12" fill="none" stroke="#ffc42e" strokeWidth="3" strokeLinecap="round" /></>,
  cuba: <><path d="M4 41c6-7 34-7 40 0v3H4z" fill="#fff0c8" /><path d="M22 39c2-8 1-16-1-22l4-1c3 7 4 15 2 23z" fill="#8a4b1c" /><path d="M23 17C17 6 8 8 4 14c7-2 13-1 19 3zM23 17C27 5 38 6 43 12c-8-1-14 1-20 5zM23 17c-9 0-14 6-14 13 4-6 8-10 14-13zM23 17c9-1 15 4 16 12-4-6-9-10-16-12z" fill="#0fa45c" /></>,
  mezcla: <g stroke="#fff" strokeWidth="2.500"><rect x="6" y="12" width="16" height="24" rx="3" fill="#fb4b61" transform="rotate(-18 14 24)" /><rect x="26" y="12" width="16" height="24" rx="3" fill="#4a47c0" transform="rotate(18 34 24)" /><rect x="15" y="9" width="18" height="29" rx="3.500" fill="#ffc42e" /></g>,
};
/** `chico`: el cuadradito de los botones, quieto. */
export const PackArt = ({ k, chico }: { k: Pack; chico?: boolean }) => (
  <i className={`arte de-${k} ${chico ? 'chico' : ''}`} aria-hidden>{!chico && <svg viewBox="-50 -50 100 100" focusable="false">{CIELO[k]}</svg>}<Pieza k={k} big={!chico} plan={<I>{PLANO[k]}</I>} /></i>
);

export const HUES: Record<number, [string, string]> = { 15: ['#4a9dff', '#2563eb'], 30: ['#2ec27b', '#0f7d49'], 45: ['#9a6bff', '#6433dc'], 60: ['#ff7482', '#e2304c'] };
const Reloj = ({ m, color }: { m: number; color: string }) => (
  <svg className="ico" viewBox="0 0 100 100" aria-hidden focusable="false">
    <circle cx="50" cy="50" r="46" fill="#fff" /><circle cx="50" cy="50" r="19" fill="none" stroke={color} strokeWidth="38" pathLength={60} strokeDasharray={m >= 60 ? undefined : `${m} 60`} transform="rotate(-90 50 50)" />
    <g stroke="#1b1540" strokeWidth="5" strokeLinecap="round"><path d="M50 50V20" /><path d="M50 50V24" transform={`rotate(${m * 6} 50 50)`} /></g><circle cx="50" cy="50" r="5.5" fill="#1b1540" />
  </svg>
);
/** Un reloj de oro con el pedazo de hora que dura la partida. */
export const Dial = ({ m, big }: { m: number; big?: boolean }) => {
  const k = HUES[m] ? m : 30, color = HUES[k][1];
  return <i className={big ? 'esfera' : 'arte chico'} style={big ? undefined : { background: `linear-gradient(${HUES[k][0]}, ${color})` }}><Pieza k={`rato${k}`} big={big} plan={<Reloj m={m} color={color} />} /></i>;
};
