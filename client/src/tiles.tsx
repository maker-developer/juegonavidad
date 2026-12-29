import type { ReactNode } from 'react';
import { Pieza } from './Horno.tsx';
import './casillas.css';
import type { LandIcon, MiniKind, Square } from '../../shared/types.ts';

const RED = '#dc2a41';
const GOLD = '#ffc53d';
const NAVY = '#1d2f55';
const W = '#fff';

const Svg = ({ children }: { children: ReactNode }) => <svg viewBox="0 0 48 48" aria-hidden focusable="false">{children}</svg>;
const Word = ({ children, fill, size = 17, y = 30 }: { children: string; fill: string; size?: number; y?: number }) => (
  <text x="24" y={y} textAnchor="middle" fontFamily="'Fredoka Variable', system-ui, sans-serif" fontWeight="700" fontSize={size} fill={fill}>{children}</text>
);
const sword = (
  <>
    <path d="M6 5l8 2 20 21-5 5L8 13z" fill={W} />
    <path d="M9 8l21 23-1 2L8 13z" fill="#e9c3ce" />
    <path d="M26 38 39 25" stroke={GOLD} strokeWidth="4.5" strokeLinecap="round" />
    <path d="M34 33l7 8" stroke={GOLD} strokeWidth="5" strokeLinecap="round" />
  </>
);

/** Dibujos propios de las casillas y los minijuegos: se entienden de lejos y pesan casi nada. */
export const ART: Record<LandIcon | Exclude<MiniKind, 'duelo'>, ReactNode> = {
  salida: (
    <Svg>
      <path d="M32 10h5v9h-5z" fill="#c9d5ea" />
      <path d="M24 8 7 22h5v17h24V22h5z" fill={W} stroke={W} strokeWidth="3" strokeLinejoin="round" />
      <path d="M19.5 40.5V31a4.5 4.5 0 0 1 9 0v9.5z" fill={RED} />
      <circle cx="24" cy="20" r="3" fill={GOLD} />
    </Svg>
  ),
  // Una losa hidráulica.
  normal: (
    <Svg>
      <path d="M0 0h13A13 13 0 0 1 0 13zM48 0v13A13 13 0 0 1 35 0zM48 48H35a13 13 0 0 1 13-13zM0 48V35a13 13 0 0 1 13 13z" fill="#6f6ce6" />
      <path d="M24 5c3.400 10 8.600 15.400 19 19-10.400 3.600-15.600 9-19 19-3.400-10-8.600-15.400-19-19 10.400-3.600 15.600-9 19-19z" fill="#8f8cf5" />
      <path d="M24 14.500c2 5 4.500 7.500 9.500 9.500-5 2-7.500 4.500-9.500 9.500-2-5-4.500-7.500-9.500-9.500 5-2 7.500-4.500 9.500-9.500z" fill="#3a38a6" /><circle cx="24" cy="24" r="2.600" fill="#dcdafd" />
    </Svg>
  ),
  estrella: (
    <Svg>
      <path d="M24 6l5.4 11.3 12.4 1.6-9.1 8.6 2.3 12.3L24 33.8 13 39.8l2.3-12.3-9.1-8.6 12.4-1.6z" fill={W} stroke={W} strokeWidth="3" strokeLinejoin="round" />
      <path d="M24 6v27.8L13 39.8l2.3-12.3-9.1-8.6 12.4-1.6z" fill="#ffe9b0" />
    </Svg>
  ),
  regalo: (
    <Svg>
      <path d="M24 14C20 3 9 5 12 11c1.5 3 8 3 12 3zm0 0c4-11 15-9 12-3-1.5 3-8 3-12 3z" fill={RED} />
      <rect x="9" y="21" width="30" height="20" rx="3" fill={W} />
      <rect x="6" y="13.5" width="36" height="9.5" rx="2.5" fill={W} />
      <path d="M9 23h30v2.5H9z" fill="#cfe9dd" />
      <path d="M20.5 13.5h7V41h-7z" fill={RED} />
    </Svg>
  ),
  carbon: (
    <Svg>
      <path d="M5 28 13 12l14-5 13 9 3 15-10 11H14z" fill="#202837" />
      <path d="M13 12l8 7-7 23-9-14z" fill="#333e53" />
      <path d="M27 7l13 9-19 3-8-7z" fill="#4a5870" />
      <Word fill={W} size={16} y={34}>−50</Word>
    </Svg>
  ),
  escudo: (
    <Svg>
      <path d="M24 5.5l16 5V22c0 11-7 17-16 21C15 39 8 33 8 22V10.5z" fill={W} />
      <path d="M24 5.5l16 5V22c0 11-7 17-16 21z" fill="#bcd4ff" />
      <path d="M16.5 23.5l5.5 5.5 10-11" fill="none" stroke="#2d6be0" strokeWidth="4.5" strokeLinecap="round" strokeLinejoin="round" />
    </Svg>
  ),
  robo: (
    <Svg>
      <path d="M4 18c7-6 14-4 20-1 6-3 13-5 20 1 1 10-4 17-11 17-5 0-6-5-9-5s-4 5-9 5C8 35 3 28 4 18z" fill={W} />
      <ellipse cx="15" cy="23.5" rx="5" ry="3.6" fill="#3d2185" /><ellipse cx="33" cy="23.5" rx="5" ry="3.6" fill="#3d2185" />
      <circle cx="16.5" cy="22.5" r="1.4" fill={W} /><circle cx="34.5" cy="22.5" r="1.4" fill={W} />
    </Svg>
  ),
  doble: (
    <Svg>
      <circle cx="24" cy="25.5" r="17.5" fill="#b9500a" /><circle cx="24" cy="23" r="17.5" fill={W} />
      <circle cx="24" cy="23" r="13.5" fill="#ffe3c2" />
      <Word fill="#c0520a" size={18} y={29.5}>×2</Word>
    </Svg>
  ),
  cambio: (
    <Svg>
      <path d="M7 12h21V6l13 9-13 9v-6H7z" fill={W} stroke={W} strokeWidth="2" strokeLinejoin="round" />
      <path d="M41 30H20v-6L7 33l13 9v-6h21z" fill="#bdeef3" stroke="#bdeef3" strokeWidth="2" strokeLinejoin="round" />
    </Svg>
  ),
  fiesta: (
    <Svg>
      <path d="M7 42 17 17l15 15z" fill={W} stroke={W} strokeWidth="2.5" strokeLinejoin="round" />
      <path d="M13.5 26l8.5 11.5-6 2.3-5-6.6z" fill={GOLD} />
      <path d="M23 15c-3-5 4-6 1-11M33 25c5-3 6 4 11 1" fill="none" stroke={GOLD} strokeWidth="3" strokeLinecap="round" />
      <circle cx="34" cy="8" r="3" fill={W} /><circle cx="40" cy="17" r="2.5" fill="#8fd3ff" /><circle cx="28" cy="19" r="2.5" fill="#8fd3ff" />
      <path d="M33 14l4-4" stroke={W} strokeWidth="3" strokeLinecap="round" />
    </Svg>
  ),
  sorpresa: (
    <Svg>
      <rect x="15" y="7" width="23" height="33" rx="4" fill="#ffc4e0" transform="rotate(12 26 24)" />
      <rect x="11" y="7" width="24" height="34" rx="4" fill={W} transform="rotate(-7 23 24)" />
      <text x="23" y="33" textAnchor="middle" transform="rotate(-7 23 24)" fontFamily="'Fredoka Variable', system-ui, sans-serif" fontWeight="700" fontSize="27" fill="#cf2f84">?</text>
    </Svg>
  ),
  cohete: (
    <Svg>
      <g transform="rotate(38 24 24)">
        <path d="M19 32h10l-5 14z" fill={GOLD} />
        <path d="M16.5 20 8 30v6l9-4zM31.5 20 40 30v6l-9-4z" fill={RED} />
        <path d="M24 1.5c8 6.5 10 16 8 30.5H16c-2-14.5 0-24 8-30.5z" fill={W} />
        <circle cx="24" cy="17" r="4.3" fill={NAVY} /><circle cx="22.8" cy="15.8" r="1.3" fill={W} />
      </g>
    </Svg>
  ),
  duelo: <Svg><g>{sword}</g><g transform="translate(48) scale(-1 1)">{sword}</g></Svg>,
  carcel: (
    <Svg>
      <rect x="6" y="6" width="36" height="36" rx="6" fill="#11151e" />
      <circle cx="24" cy="25" r="10.5" fill={GOLD} />
      <circle cx="20" cy="23.5" r="1.7" fill={NAVY} /><circle cx="28" cy="23.5" r="1.7" fill={NAVY} />
      <path d="M20 31q4-3.5 8 0" fill="none" stroke={NAVY} strokeWidth="2" strokeLinecap="round" />
      <path d="M14.5 7v34M24 7v34M33.5 7v34" stroke="#c9d3e3" strokeWidth="3.6" />
      <rect x="6" y="6" width="36" height="36" rx="6" fill="none" stroke={W} strokeWidth="4" />
    </Svg>
  ),
  pasos: (
    <Svg>
      <g fill={W}>
        <ellipse cx="16" cy="25" rx="6" ry="9.5" transform="rotate(-8 16 25)" /><ellipse cx="17.5" cy="39" rx="4.3" ry="4.5" />
        <ellipse cx="32" cy="15" rx="6" ry="9.5" transform="rotate(8 32 15)" /><ellipse cx="30.5" cy="29" rx="4.3" ry="4.5" />
      </g>
    </Svg>
  ),
  vuelta: (
    <Svg>
      <path d="M11 5v38" stroke={W} strokeWidth="4.5" strokeLinecap="round" />
      <path d="M13 7h28v20H13z" fill={W} />
      <path d="M13 7h7v6.7h-7zM27 7h7v6.7h-7zM20 13.7h7v6.6h-7zM34 13.7h7v6.6h-7zM13 20.3h7V27h-7zM27 20.3h7V27h-7z" fill={NAVY} />
    </Svg>
  ),
  comer: (
    <Svg>
      <path d="M23 24 40 12.5A19.5 19.5 0 1 0 40 35.5z" fill={GOLD} stroke={GOLD} strokeWidth="2" strokeLinejoin="round" />
      <circle cx="23" cy="13.5" r="2.8" fill={NAVY} />
      <circle cx="35" cy="24" r="3" fill={W} /><circle cx="44" cy="24" r="3" fill={W} />
    </Svg>
  ),
  relampago: <Svg><path d="M28 3 9 27h12l-3 18 21-26H26z" fill={GOLD} stroke={GOLD} strokeWidth="2.5" strokeLinejoin="round" /><path d="M28 3 9 27h12l1-6z" fill="#ffe7a3" /></Svg>,
  probable: (
    <Svg>
      <path d="M8 24h32v14a4 4 0 0 1-4 4H12a4 4 0 0 1-4-4z" fill={W} /><path d="M5 19.5h38V26H5z" fill="#d6e2f5" />
      <path d="M15 22.7h18" stroke={NAVY} strokeWidth="3" strokeLinecap="round" />
      <rect x="16" y="4" width="16" height="18" rx="2" fill={GOLD} /><path d="M20 12.5l3 3 5.5-6" fill="none" stroke={NAVY} strokeWidth="2.8" strokeLinecap="round" strokeLinejoin="round" />
    </Svg>
  ),
  reflejos: (
    <Svg>
      <path d="M20 3h8v5h-8zM36 9l4 4" fill={W} stroke={W} strokeWidth="3" strokeLinecap="round" />
      <circle cx="24" cy="27" r="17" fill={W} /><circle cx="24" cy="27" r="12.5" fill="#d9f3e6" />
      <path d="M24 27V17M24 27l6 4" stroke={RED} strokeWidth="3.5" strokeLinecap="round" /><circle cx="24" cy="27" r="2.8" fill={NAVY} />
    </Svg>
  ),
  ojimetro: (
    <Svg>
      <circle cx="22" cy="26" r="18" fill={W} /><circle cx="22" cy="26" r="13" fill={RED} /><circle cx="22" cy="26" r="8" fill={W} /><circle cx="22" cy="26" r="3.5" fill={RED} />
      <path d="M22 26 39 9" stroke={NAVY} strokeWidth="3.2" strokeLinecap="round" /><path d="M36 12l1-7 4 4 4 .5-6 6z" fill={GOLD} />
    </Svg>
  ),
  bomba: (
    <Svg>
      <circle cx="21" cy="29" r="16" fill="#1b2230" /><circle cx="15" cy="23" r="4" fill="#55617a" />
      <path d="M28 11l6 6-4 4-6-6z" fill="#3a465c" />
      <path d="M32 13c3-6 6 1 9-5" fill="none" stroke="#f3dfb8" strokeWidth="2.8" strokeLinecap="round" />
      <path className="spark" d="M41 1l1.5 4L47 5l-3 3.5 2 4-4.5-1.5L38 14l.3-4.7L34.5 7l4.5-1z" fill={RED} stroke={W} strokeWidth="1.4" />
    </Svg>
  ),
  memoria: (
    <Svg>
      <path d="M3 24C10 13 17 9 24 9s14 4 21 15C38 35 31 39 24 39S10 35 3 24z" fill={W} />
      <circle cx="24" cy="24" r="10" fill="#0f94a3" /><circle cx="24" cy="24" r="5" fill={NAVY} /><circle cx="27" cy="21" r="2.3" fill={W} />
    </Svg>
  ),
  minoria: (
    <Svg>
      <path d="M24 6v35M14 42h20" stroke={W} strokeWidth="4" strokeLinecap="round" /><path d="M8 18 40 10" stroke={W} strokeWidth="4" strokeLinecap="round" />
      <path d="M1.5 28h14a7 7 0 0 1-14 0z" fill={GOLD} /><path d="M32.5 20h14a7 7 0 0 1-14 0z" fill="#bdeef3" />
      <path d="M8 18l-5 10M8 18l5 10M40 10l-5 10M40 10l5 10" stroke={W} strokeWidth="1.8" />
    </Svg>
  ),
};

const SAME: Partial<Record<keyof typeof ART, string>> = { salida: 'casa', duelo: 'espadas', robo: 'antifaz_claro', relampago: 'rayo', ojimetro: 'diana' };
/** El mismo dibujo, en 3D. El plano queda de respaldo, y estampado en las losas de la mesa del inicio, que ya son de bulto. */
export const Figura = ({ k, big }: { k: keyof typeof ART; big?: boolean }) => (k === 'normal' ? <>{ART.normal}</> : <Pieza k={SAME[k] ?? k} big={big} plan={ART[k]} />);

/** Lo que se lee bajo el dibujo en la TV y en las reglas. */
export const LABEL: Record<Square, string> = {
  salida: 'Salida', normal: '', estrella: 'Seguro', regalo: 'Regalo', carbon: 'Carbón', escudo: 'Escudo', robo: 'Robo',
  doble: 'Doble', cambio: 'Cambio', fiesta: '¡Fiesta!', sorpresa: 'Sorpresa', cohete: 'Cohete', duelo: 'Duelo', carcel: 'Cárcel',
};
export const MEANING: [Square, string][] = [
  ['salida', 'Salida: al dar la vuelta ganas 200 y te llevas el bote'], ['estrella', 'Seguro: nadie te come'],
  ['regalo', 'Regalo: 50, 100 o 150'], ['carbon', 'Carbón: pierdes 50, que van al bote'], ['escudo', 'Escudo: te protege una vez'],
  ['robo', 'Robo: le quitas 50 a quien quieras'], ['doble', 'Doble: tu próxima pregunta vale el doble'],
  ['cambio', 'Cambio: cambias de puesto con alguien'], ['fiesta', '¡Fiesta!: minijuego para todos'],
  ['sorpresa', 'Sorpresa: una carta que puede cambiarlo todo'], ['cohete', 'Cohete: avanzas 4 casillas más'],
  ['duelo', 'Duelo: retas a alguien por 100 puntos'], ['carcel', 'Cárcel: si fallas tu próxima pregunta, no tiras'],
];
