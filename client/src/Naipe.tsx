import { memo, type ReactNode } from 'react';
import { rank, RANKS, red, spoken, suit, type Suit } from '../../shared/cuadrado.ts';
import './naipe.css';

/* La baraja: papel marfil, filo de oro y el número en la letra de los títulos. Las figuras son su palo con corona, tiara o gorra. */
const PALO: Record<Suit, string> = {
  corazones: 'M24 43C11 33.500 4 25.500 4 16.500A10.800 10.800 0 0 1 24 11a10.800 10.800 0 0 1 20 5.500C44 25.500 37 33.500 24 43z',
  picas: 'M24 4.500C30.500 14 43.500 20 43.500 30a9.600 9.600 0 0 1-16.300 6.900c.400 3.300 1.800 5.400 4.300 7.100h-15c2.500-1.700 3.900-3.800 4.300-7.100A9.600 9.600 0 0 1 4.500 30C4.500 20 17.500 14 24 4.500z',
  treboles: 'M24 3.500a9.700 9.700 0 0 1 8.300 14.700 9.700 9.700 0 1 1-5.300 16.200c.500 4.600 2 7.600 4.900 9.600H16.100c2.900-2 4.400-5 4.900-9.600a9.700 9.700 0 1 1-5.300-16.200A9.700 9.700 0 0 1 24 3.500z',
  diamantes: 'M24 3C29.300 11.200 35 18 41.500 24 35 30 29.300 36.800 24 45 18.700 36.800 13 30 6.500 24 13 18 18.700 11.200 24 3z',
};
export const PALOS = Object.values(PALO);
const ORO = '#ffc23d', SOMBRA = '#dd8f0c';
const GORRO: Partial<Record<string, (tint: string, deep: string) => ReactNode>> = {
  K: (tint) => <><path d="M-18 5-23-17l12 9L0-24l11 16 12-9-5 22z" fill={ORO} /><path d="M-18 5h36v-7h-36z" fill={SOMBRA} /><g fill={tint}><circle cx="-23" cy="-18" r="3" /><circle cx="0" cy="-25" r="3.500" /><circle cx="23" cy="-18" r="3" /></g></>,
  Q: () => <><path d="M-19 5c-2-11 0-18 5-19 4 0 6 5 7 9 0-10 3-17 7-17s7 7 7 17c1-4 3-9 7-9 5 1 7 8 5 19z" fill={ORO} /><path d="M-19 5h38v-6h-38z" fill={SOMBRA} /><g fill="#fff" stroke={SOMBRA} strokeWidth="1.200"><circle cx="0" cy="-15" r="4.200" /><circle cx="-14" cy="-14" r="3" /><circle cx="14" cy="-14" r="3" /></g></>,
  J: (_, deep) => <><path d="M5-6C9-21 22-29 35-28 33-16 23-6 9-2z" fill={ORO} /><path d="M11-5C17-15 24-21 31-24" fill="none" stroke={SOMBRA} strokeWidth="2" strokeLinecap="round" /><path d="M-20 5C-23-9-9-16 4-14 15-13 20-6 19 5z" fill={deep} /><path d="M-20 5h39v-6h-39z" fill={SOMBRA} /></>,
};

/** Una carta boca arriba. Llena el ancho de lo que la contiene. */
export const Carta = memo(function Carta({ c }: { c: number }) {
  const k = RANKS[rank(c)], tint = red(c) ? '#e42f4b' : '#1c1648', hat = GORRO[k], palo = PALO[suit(c)];
  return (
    <span className="cu-naipe">
      <svg viewBox="0 0 100 140" role="img" aria-label={spoken(c)} focusable="false">
        <rect x="4.500" y="4.500" width="91" height="131" rx="8" fill="none" stroke="#dba544" strokeWidth="1.700" />
        <text x={k === '10' ? 7.500 : 10} y="45" fontFamily="Shrikhand" fontSize="47" fill={tint} {...(k === '10' ? { textLength: 46, lengthAdjust: 'spacingAndGlyphs' } : {})}>{k}</text>
        <path d={palo} fill={tint} transform="translate(12.500 51) scale(.52)" />
        <path d={palo} fill={tint} transform={hat ? 'translate(39 79) scale(1.060)' : 'translate(35.500 72) scale(1.180)'} />
        <path d={palo} fill="#fff" opacity=".12" transform={hat ? 'translate(43 82) scale(.7)' : 'translate(40 76) scale(.78)'} />
        {hat && <g transform="translate(64.500 80) rotate(7)">{hat(tint, red(c) ? '#a3152f' : '#4038a0')}</g>}
      </svg>
    </span>
  );
});

/** Los cuadraditos del dorso, en diagonal. */
const TRAMA = Array.from({ length: 9 }, (_, y) => Array.from({ length: 6 }, (_, x) => [14 + x * 14.400, 14 + y * 14] as const)).flat().map(([x, y]) => `M${x} ${y - 4.500}l4.500 4.500-4.500 4.500-4.500-4.500z`).join('');
export const Dorso = memo(function Dorso() {
  return (
    <span className="cu-naipe cu-dorso" aria-hidden>
      <svg viewBox="0 0 100 140" focusable="false">
        <rect x="5.500" y="5.500" width="89" height="129" rx="7.500" fill="none" stroke="#ffd27a" strokeWidth="2" />
        <path d={TRAMA} fill="#fff" opacity=".13" />
        <g transform="translate(50 70) rotate(45)"><rect x="-23" y="-23" width="46" height="46" rx="5" fill="#3a27a8" stroke="#ffd27a" strokeWidth="3.500" /><rect x="-11" y="-11" width="22" height="22" rx="3" fill="#ff5d72" /></g>
      </svg>
    </span>
  );
});
