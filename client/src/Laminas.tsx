import type { CSSProperties, ReactNode } from 'react';
import type { Pack } from '../../shared/types.ts';
import { calm } from './transicion.ts';

/* Los dibujos de los temas. Se mueven solos: olas, nubes, el mundo que gira y las cartas que se abren. */
const spark = (x: number, y: number, s: number, i: number) => <path key={i} className="titila" style={{ animationDelay: `${(i * 0.53) % 2.4}s` }} d={`M${x} ${y - s}q${s * 0.18} ${s * 0.82} ${s} ${s}q${-s * 0.82} ${s * 0.18} ${-s} ${s}q${-s * 0.18} ${-s * 0.82} ${-s} ${-s}q${s * 0.82} ${-s * 0.18} ${s} ${-s}z`} fill="#fff" />;
const land = 'M12 27q9-11 25-9 10 1 11 8-2 8-11 11-2 6-8 10-6-3-7-9-10-3-10-11zM31 54q10-3 15 5 2 9-5 19-3 10-8 10-4-10-5-17-3-11 3-17zM52 12q8-3 11 1-2 6-8 6-5-3-3-7zM80 47q12-6 23 1 5 8 1 15-5 6-8 16-4 7-9 1-3-10-4-14-9-3-8-12 1-5 5-7zM82 29q9-7 21-5 4 6-4 11-10 5-18 2-2-4 1-8zM110 25q18-11 39-3 8 5 3 13-8 4-10 12-6 9-12 3-4-7-12-7-9-2-11-9-1-6 3-9zM143 69q9-5 16 1 1 8-7 11-9 1-11-4-1-5 2-8z';
const orbit = 'M62 60a66 18 0 0 1 132 0a66 18 0 0 1-132 0';
const plane = <path d="M9 0 1.5-1.6-3.5-8h-3l2.5 6.2-5 .5-2-2.7h-1.8L-11.3 0l-1.5 4h1.8l2-2.7 5 .5L-6.5 8h3L1.5 1.6z" fill="#fff" />;
const fly = (behind: boolean) => (
  <g opacity={behind ? 0 : 1}>{plane}<animateMotion dur="9s" repeatCount="indefinite" rotate="auto" path={orbit} /><animate attributeName="opacity" dur="9s" repeatCount="indefinite" calcMode="discrete" values={behind ? '1;0' : '0;1'} keyTimes="0;.5" /></g>
);
const card = (inside: ReactNode) => <><rect x="-27" y="-40" width="54" height="80" rx="10" fill="#1b154038" transform="translate(3 5)" /><rect x="-27" y="-40" width="54" height="80" rx="10" fill="#fff" /><g>{inside}</g></>;

const ART: Record<Pack, [string, ReactNode]> = {
  mundo: ['66 0 120 120', (
    <><defs><linearGradient id="mu1" x1="0" y1="0" x2="0" y2="1"><stop stopColor="#6d4df0" /><stop offset="1" stopColor="#3320a0" /></linearGradient><linearGradient id="mu2" x1="0" y1="0" x2="1" y2="1"><stop stopColor="#6cc6ff" /><stop offset="1" stopColor="#1c74dd" /></linearGradient><clipPath id="mu3"><circle cx="128" cy="60" r="45" /></clipPath></defs>
      <path d="M-40-30h280v180H-40z" fill="url(#mu1)" />{[[24, 22, 6], [58, 44, 3.5], [40, 64, 2.5], [84, 14, 3], [186, 18, 5], [180, 98, 4], [16, 50, 2.5], [92, 104, 3]].map(([x, y, s], i) => spark(x, y, s, i))}
      <g transform="rotate(-17 128 60)"><path d="M62 60a66 18 0 0 1 132 0" fill="none" stroke="#ffc42e" strokeWidth="4" strokeLinecap="round" />{!calm() && fly(true)}</g>
      <circle cx="128" cy="60" r="45" fill="url(#mu2)" /><g clipPath="url(#mu3)"><g className="gira2" fill="#2fcf83"><path d={land} transform="translate(78 12)" /><path d={land} transform="translate(248 12)" /></g><path d="M173-10v140H98q60-22 60-70T98-10z" fill="#0c3f97" opacity=".3" /></g>
      <path d="M92 44q8-17 26-20" fill="none" stroke="#fff" strokeWidth="5" strokeLinecap="round" opacity=".55" />
      <g transform="rotate(-17 128 60)"><path d="M194 60a66 18 0 0 1-132 0" fill="none" stroke="#ffc42e" strokeWidth="4" strokeLinecap="round" />{!calm() && fly(false)}</g></>
  )],
  cuba: ['58 0 120 120', (
    <><defs><linearGradient id="cu1" x1="0" y1="0" x2="0" y2="1"><stop stopColor="#ff7a5c" /><stop offset=".6" stopColor="#ffb84a" /><stop offset="1" stopColor="#ffe08c" /></linearGradient><linearGradient id="cu2" x1="0" y1="0" x2="0" y2="1"><stop stopColor="#1fb3e0" /><stop offset="1" stopColor="#0a5d9c" /></linearGradient></defs>
      <path d="M-40-30h280V80H-40z" fill="url(#cu1)" /><circle className="halo" cx="118" cy="56" r="38" fill="#fff0b8" opacity=".4" /><circle cx="118" cy="56" r="25" fill="#fff3c4" />
      <g className="nube" fill="#fff" opacity=".85"><path d="M62 26a7 7 0 0 1 13-3 6 6 0 0 1 9 3.5 4 4 0 0 1 0 8H61a4.5 4.5 0 0 1 1-8.5z" /><path d="M150 18a6 6 0 0 1 11-2 5 5 0 0 1 8 3 3.5 3.5 0 0 1-.5 7H149a4 4 0 0 1 1-8z" /></g>
      <path d="M-40 70h280v80H-40z" fill="url(#cu2)" /><path d="M100 76h36M106 82h24M112 88h12" stroke="#ffeab0" strokeWidth="2.6" strokeLinecap="round" opacity=".8" />
      <path d="M166 72l3-6h22l3 6zM174 66l1.5-30h9l1.5 30z" fill="#f6e3c0" /><path d="M180 36h4.5l1.5 30h-6z" fill="#d9bd8c" /><path d="M172 32h16v5h-16z" fill="#fff" /><path d="M175 26h10v6h-10z" fill="#ffc42e" /><path d="M173.5 26q6.5-8 13 0z" fill="#e0405a" />
      <path className="ola" d="M-60 86q10-7 20 0t20 0 20 0 20 0 20 0 20 0 20 0 20 0 20 0 20 0 20 0 20 0 20 0 20 0v60H-60z" fill="#0d74b4" opacity=".75" /><path className="ola otra" d="M-60 96q10-7 20 0t20 0 20 0 20 0 20 0 20 0 20 0 20 0 20 0 20 0 20 0 20 0 20 0 20 0v60H-60z" fill="#085089" />
      <path d="M-40 106h280v50H-40z" fill="#3a3658" /><path d="M-40 101h280v6H-40z" fill="#f4dfb6" /><path d="M-40 113h280" stroke="#ffc42e" strokeWidth="1.8" strokeDasharray="9 8" />
      <g className="carro"><g transform="translate(98 86)"><path d="M0 15c1-4.5 5-6 13-6.5C17 3 23 0 31 0c9.5 0 15 3 19 8.5 9 .5 14 2.5 15 7v4a2.5 2.5 0 0 1-2.5 2.5h-60A2.5 2.5 0 0 1 0 19.5z" fill="#ff5a6c" /><path d="M0 15.5h65v4a2.5 2.5 0 0 1-2.5 2.5h-60A2.5 2.5 0 0 1 0 19.5z" fill="#fff" /><path d="M17.5 8.5C20.5 4.7 25 3 30 3v5.5zM33 3c6.5 0 10.5 1.7 13.5 5.5H33z" fill="#c9f1ff" /><circle cx="62.5" cy="13.5" r="2" fill="#ffe08c" /><g><circle cx="14" cy="21.5" r="6" fill="#1b1540" /><circle cx="14" cy="21.5" r="3" fill="#fff" /><circle cx="50" cy="21.5" r="6" fill="#1b1540" /><circle cx="50" cy="21.5" r="3" fill="#fff" /></g></g></g>
      <path d="M31 118q9-38-2-74l7.5-2q12 36 5 76z" fill="#7a3f17" /><g className="palma"><g fill="#0b8f55"><path d="M33 44Q12 20-9 37q23-2 42 9z" /><path d="M33 44Q22 10-4 13q23 9 37 33z" /><path d="M33 44Q45 9 71 17q-26 5-38 28z" /></g><g fill="#0a6d42"><path d="M33 44q-27 0-32 29 14-19 32-28z" /><path d="M33 44q30-6 41 20-17-16-41-19z" /></g><circle cx="30" cy="48" r="4" fill="#7a3f17" /><circle cx="38" cy="49" r="4" fill="#9a5722" /></g></>
  )],
  mezcla: ['62 0 120 120', (
    <><defs><linearGradient id="me1" x1="0" y1="0" x2="0" y2="1"><stop stopColor="#ff6b9a" /><stop offset="1" stopColor="#c32367" /></linearGradient></defs>
      <path d="M-40-30h280v180H-40z" fill="url(#me1)" /><g className="rayos" fill="#fff" opacity=".13">{Array.from({ length: 10 }, (_, i) => <path key={i} d="M122 66 94-120h56z" transform={`rotate(${i * 36} 122 66)`} />)}</g>
      <g transform="translate(122 100)"><g className="c1"><g transform="translate(0 -40)">{card(<><path d="M-21-28a6 6 0 0 1 6-6h30a6 6 0 0 1 6 6V8h-42z" fill="#ffb84a" /><circle cy="-11" r="11" fill="#ff6675" /><path d="M-21 4q10.5-7 21 0t21 0v24a6 6 0 0 1-6 6h-30a6 6 0 0 1-6-6z" fill="#1390c8" /></>)}</g></g>
        <g className="c3"><g transform="translate(0 -40)">{card(<><rect x="-21" y="-34" width="42" height="68" rx="6" fill="#4a2fbd" /><circle r="16" fill="#46b0ff" /><path d="M-11-8Q-4-15 3-14q1 6-6 8 2 7-4 8-6-3-4-10zM-1 4q8-1 10 6-3 6-8 6-6-6-2-12z" fill="#2fcf83" /></>)}</g></g>
        <g className="c2"><g transform="translate(0 -46)">{card(<><rect x="-21" y="-34" width="42" height="68" rx="6" fill="#ffc42e" /><path d="M-9.5-10c0-6.5 4.3-11 10.3-11 6 0 10.2 4 10.2 9.3 0 7.7-9.7 8.2-9.7 15.7" fill="none" stroke="#1b1540" strokeWidth="7.5" strokeLinecap="round" /><circle cx="1.5" cy="16" r="4.7" fill="#1b1540" /></>)}</g></g></g></>
  )],
};
/** `chico`: el recorte cuadrado para los botones chicos, quieto. */
export const PackArt = ({ k, chico }: { k: Pack; chico?: boolean }) => <svg className={`arte ${chico ? 'chico' : ''}`} viewBox={chico ? ART[k][0] : '0 0 200 120'} preserveAspectRatio="xMidYMid slice" aria-hidden focusable="false">{ART[k][1]}</svg>;

export const HUES: Record<number, [string, string]> = { 15: ['#4a9dff', '#2563eb'], 30: ['#2ec27b', '#0f7d49'], 45: ['#9a6bff', '#6433dc'], 60: ['#ff7482', '#e2304c'] };
/** Un reloj con el pedazo de hora que dura la partida. */
export const Dial = ({ m, big }: { m: number; big?: boolean }) => {
  const [, color] = HUES[m] ?? HUES[30];
  return (
    <svg className={big ? 'esfera' : 'arte chico'} viewBox="0 0 100 100" aria-hidden focusable="false">
      {big ? <circle cx="50" cy="54" r="46" fill="#0e0a26" opacity=".28" /> : <path d="M0 0h100v100H0z" fill={color} />}
      <circle cx="50" cy="50" r={big ? 46 : 37} fill="#fff" />
      <circle className="gajo" cx="50" cy="50" r={big ? 19 : 15} fill="none" stroke={color} strokeWidth={big ? 38 : 30} pathLength={60} strokeDasharray={m >= 60 ? undefined : `${m} 60`} transform="rotate(-90 50 50)" />
      {big && Array.from({ length: 12 }, (_, i) => <path key={i} d={i % 3 ? 'M50 7.5v2.5' : 'M50 7v4.5'} stroke="#1b1540" strokeWidth={i % 3 ? 2 : 3.2} strokeLinecap="round" transform={`rotate(${i * 30} 50 50)`} />)}
      <g stroke="#1b1540" strokeWidth={big ? 5 : 7} strokeLinecap="round"><path d={big ? 'M50 50V20' : 'M50 50V25'} /><path className="aguja" d={big ? 'M50 50V24' : 'M50 50V29'} style={{ '--g': `${m * 6}deg` } as CSSProperties} /></g><circle cx="50" cy="50" r={big ? 5.5 : 7} fill="#1b1540" />
    </svg>
  );
};
