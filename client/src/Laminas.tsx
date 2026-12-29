import { Diana } from './Figuras.tsx';
import type { ReactNode } from 'react';
import type { Game, Pack } from '../../shared/types.ts';
import { Figura } from './tiles.tsx';
import { Ficha } from './Ficha.tsx';
import { Pieza } from './Horno.tsx';
import { I, Ruleta } from './Iconos.tsx';
import { CaballoRey, Crono, CuatroCartas, CuatroFichas, DadoLetra, DobleEsfera, DosDamas, Espia, DobleSeis, Pulsador, Medalla, SinFin, Soplo } from './IconosJuego.tsx';
import { PALOS } from './Naipe.tsx';
import { Cara, Peon } from './Peon.tsx';

/* Los temas. Cada uno es una pieza en 3D con su cielo detrás, los dos con el mismo centro. */
const spark = ([x, y, s]: number[], i: number) => <path key={i} className="titila" style={{ animationDelay: `${(i * 0.53) % 2.4}s` }} d={`M${x} ${y - s}q${s * 0.18} ${s * 0.82} ${s} ${s}q${-s * 0.82} ${s * 0.18} ${-s} ${s}q${-s * 0.18} ${-s * 0.82} ${-s} ${-s}q${s * 0.82} ${-s * 0.18} ${s} ${-s}z`} fill="#fff" />;
const CIELO: Record<Pack, ReactNode> = {
  cine: [-1, 1].map((m) => <g key={m} transform={`translate(${m * 66} -104) scale(${-m} 1)`}><path className={m < 0 ? 'foco' : 'foco otro'} d="M-4 0H4L96 190H34z" fill="#fff" opacity=".17" /></g>),
  series: <g transform="translate(0 -4)" fill="none" stroke="#fff" strokeWidth="7">{[42, 63, 84, 105, 126].map((r, i) => <circle key={r} className="onda" style={{ animationDelay: `${i * 0.22}s` }} r={r} opacity=".17" />)}</g>,
  deportes: <g fill="none" stroke="#fff" strokeWidth="3.200" opacity=".42"><path d="M-170-2h340" /><circle cy="-2" r="43" /></g>,
  musica: <g transform="translate(0 64)" fill="#fff" opacity=".34">{[0, 1, 2].map((g) => <g key={g} className="compas" style={{ animationDelay: `${g * -0.43}s` }}>{Array.from({ length: 21 }, (_, i) => i).filter((i) => i % 3 === g).map((i) => <rect key={i} x={i * 13 - 134.500} y={-(34 + 46 * Math.abs(Math.sin(i * 1.7)))} width="9" height="90" rx="4.500" />)}</g>)}</g>,
  mundo: [[-94, -24, 5], [-70, -6, 2.6], [-58, -31, 3.4], [-84, 8, 2], [-44, 24, 2.4], [36, -33, 4], [44, 27, 3.4], [-36, -37, 1.8], [30, 38, 1.8], [-112, -6, 2.6], [72, -20, 3]].map(spark),
  cuba: <><circle className="sol" cx="4" cy="-7" r="41" fill="#fff0b8" opacity=".45" /><circle cx="4" cy="-7" r="30" fill="#fff4cb" /><g className="nube" fill="#fff" opacity=".9"><path d="M-82-20a7 7 0 0 1 13-3 6 6 0 0 1 9 3.500 4 4 0 0 1 0 8h-23a4.500 4.500 0 0 1 1-8.500z" /><path d="M33-28a6 6 0 0 1 11-2 5 5 0 0 1 8 3 3.500 3.500 0 0 1-.5 7H32a4 4 0 0 1 1-8z" /></g></>,
  mezcla: <g className="destellos" fill="#fff" opacity=".15">{Array.from({ length: 10 }, (_, i) => <path key={i} d="M0 0-30-220h60z" transform={`rotate(${i * 36})`} />)}</g>,
};
/** El respaldo, para quien no pueda abrir la foto. */
const PLANO: Record<Pack, ReactNode> = {
  cine: <><rect x="6" y="20" width="36" height="23" rx="4" fill="#1b1540" /><path d="M6.500 18.500 39 8.500l2 6.500L8.500 25z" fill="#fff" /><path d="m12 16.800 4-1.200 3.500 6-4 1.200zM21.500 13.900l4-1.200 3.500 6-4 1.200zM31 11l4-1.200 3.500 6-4 1.200z" fill="#1b1540" /><path d="m24 26 2 4 4.400.6-3.200 3.100.8 4.400-4-2.100-4 2.100.8-4.400-3.200-3.100L22 30z" fill="#ffc42e" /></>,
  series: <><path d="m16 5 8 9 8-9" fill="none" stroke="#ffc42e" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" /><rect x="4" y="14" width="40" height="28" rx="8" fill="#fb4b61" /><rect x="8.500" y="18.500" width="24" height="19" rx="4.500" fill="#2b2a8c" /><path d="M17.500 23v10l8-5z" fill="#ffc42e" /><circle cx="38" cy="23.500" r="2.600" fill="#ffc42e" /><circle cx="38" cy="32" r="2.600" fill="#ffc42e" /></>,
  deportes: <><path d="M14 4h20v11a10 10 0 0 1-20 0z" fill="#ffc42e" /><path d="M14 8H7.500c0 7 2.500 10 7.500 11M34 8h6.500c0 7-2.500 10-7.500 11" fill="none" stroke="#ffc42e" strokeWidth="3" /><path d="M22 24h4v8h-4z" fill="#e59a0a" /><circle cx="14" cy="34" r="10" fill="#fff" /><path d="m14 28.500 5 3.700-1.900 5.900h-6.200L9 32.200z" fill="#1b1540" /><circle cx="34" cy="34" r="10" fill="#ff7a2e" /><path d="M24 34h20M34 24v20" stroke="#1b1540" strokeWidth="1.800" /></>,
  musica: <><circle cx="20" cy="28" r="16" fill="#1b1540" /><circle cx="20" cy="28" r="10.500" fill="none" stroke="#4b45a0" strokeWidth="1.500" /><circle cx="20" cy="28" r="6" fill="#fb4b61" /><circle cx="20" cy="28" r="1.800" fill="#fff" /><path d="M35 37V9l9-3v7l-5.500 2v22z" fill="#7a4df0" /><ellipse cx="34" cy="37.500" rx="5" ry="4.200" fill="#7a4df0" /></>,
  mundo: <><circle cx="24" cy="24" r="18" fill="#2f86ff" /><path d="M11 15c5-7 13-8 15-5s-3 6-6 7-2 6-5 7-7-4-4-9zM27 22c4-3 10-2 12 1s-3 6-5 9-4 5-6 2 1-4-1-6-2-4 0-6z" fill="#2fcf83" /><path d="M3 31c8 8 34 4 42-12" fill="none" stroke="#ffc42e" strokeWidth="3" strokeLinecap="round" /></>,
  cuba: <><path d="M4 41c6-7 34-7 40 0v3H4z" fill="#fff0c8" /><path d="M22 39c2-8 1-16-1-22l4-1c3 7 4 15 2 23z" fill="#8a4b1c" /><path d="M23 17C17 6 8 8 4 14c7-2 13-1 19 3zM23 17C27 5 38 6 43 12c-8-1-14 1-20 5zM23 17c-9 0-14 6-14 13 4-6 8-10 14-13zM23 17c9-1 15 4 16 12-4-6-9-10-16-12z" fill="#0fa45c" /></>,
  mezcla: <g stroke="#fff" strokeWidth="2.500"><rect x="6" y="12" width="16" height="24" rx="3" fill="#fb4b61" transform="rotate(-18 14 24)" /><rect x="26" y="12" width="16" height="24" rx="3" fill="#4a47c0" transform="rotate(18 34 24)" /><rect x="15" y="9" width="18" height="29" rx="3.500" fill="#ffc42e" /></g>,
};
/** `chico`: el cuadradito de los botones, quieto. */
export const PackArt = ({ k, chico }: { k: Pack; chico?: boolean }) => (
  <i className={`arte de-${k} ${chico ? 'chico' : ''}`} aria-hidden>{!chico && <svg viewBox="-50 -50 100 100" focusable="false">{CIELO[k]}</svg>}<Pieza k={k} big={!chico} plan={<I>{PLANO[k]}</I>} /></i>
);

/** Los puntos de media ficha de dominó, como agujeros. */
const PINTAS = [[], [[0, 0]], [[-5, -5], [5, 5]], [[-5, -5], [0, 0], [5, 5]], [[-5, -5], [5, -5], [-5, 5], [5, 5]], [[-5, -5], [5, -5], [0, 0], [-5, 5], [5, 5]], [[-5, -5.5], [5, -5.5], [-5, 0], [5, 0], [-5, 5.5], [5, 5.5]]]
  .map((l) => (y: string) => l.map(([dx, dy]) => `M${dx - 1.8} ${+y + dy}a1.8 1.8 0 1 0 3.6 0a1.8 1.8 0 1 0-3.6 0z`).join(''));
/** Los dibujos de las fichas del parchís, como agujeros: estrella, gota, corazón y trébol. */
const EMBLEMAS = ['M0-7.500 2.300-2.500 7.600-1.900 3.700 1.700 4.700 7 0 4.300-4.700 7-3.700 1.700-7.600-1.900-2.300-2.500z', 'M0-8C3.500-3 5.500-.500 5.500 2A5.500 5.500 0 0 1-5.500 2C-5.500-.500-3.500-3 0-8z', 'M0 7C-5.700 2.300-7.400-.600-7.400-2.900A3.750 3.750 0 0 1 0-4.600 3.750 3.750 0 0 1 7.400-2.900C7.400-.600 5.700 2.300 0 7z', 'M0-7a3.500 3.500 0 0 1 3.500 3.500 3.500 3.500 0 1 1 0 7 3.500 3.500 0 1 1-7 0 3.500 3.500 0 1 1 0-7A3.500 3.500 0 0 1 0-7z'];
/** Las piezas del ajedrez, de silueta: peón, torre, alfil, caballo y dama. */
const SILUETAS = ['M0-11.500a4.600 4.600 0 0 1 3 8.100c1 3.400 2.600 6.300 5 8.900H-8c2.400-2.600 4-5.500 5-8.900A4.600 4.600 0 0 1 0-11.500zM-9.500 7.500h19V11h-19z', 'M-8-11.500h4.200v3h2.300v-3h3v3h2.300v-3H8V-4.500H6L7.200 5.500H-7.200L-6-4.500h-2zM-9.500 7.500h19V11h-19z', 'M0-13a2 2 0 0 1 1.500 3.300C5-6.500 6.500-3.500 6-1.500 5.500.500 4.200 2 3 2.500l1.200 3h-8.400l1.200-3C-4.200 2-5.500.500-6-1.500-6.500-3.500-5-6.500-1.500-9.700A2 2 0 0 1 0-13zM-9.500 7.500h19V11h-19z', 'M-5 5.500c.500-5 4-6.500 4-10-2 1.500-4.500 2-6 3.500-1.200 1.200-3 .8-3.500-.500C-11.100-3.300-9.500-5-8.500-7-7.500-9.500-5-11.500-2-12l.500-2L1-11.800C6.500-10.500 8.500-5 7.500-1.500 6.800 1 7.500 3.500 8 5.500zM-8.500 7.500h18V11h-18z', 'M-9.500-8.500l3.800 5L-4.500-12 0-4.500 4.500-12 5.700-3.500l3.800-5-2.800 14H-6.700zM-9 7.500H9V11H-9z'];
/* Los juegos, igual: la pieza que los distingue y algo suyo moviéndose detrás. */
const SALON: Record<Game, ReactNode> = {
  preguntas: <g className="destellos" fill="#fff" opacity=".17">{Array.from({ length: 12 }, (_, i) => <path key={i} d="M0 0-26-240h52z" transform={`rotate(${i * 30})`} />)}</g>,
  basta: <g fill="#fff" opacity=".2" fontFamily="Shrikhand" fontSize="25" textAnchor="middle">{([['N', -80, -20, -14], ['S', -62, 30, 9], ['P', 78, -24, 12], ['R', 66, 32, -10], ['L', -36, -34, 8], ['T', 34, -38, -7], ['C', -98, 8, 15], ['V', 100, 8, -12]] as const).map(([l, x, y, a], i) => <text key={l} className="nube" style={{ animationDuration: `${7 + i * 1.3}s`, animationDirection: i % 2 ? 'alternate-reverse' : 'alternate' }} x={x} y={y} transform={`rotate(${a} ${x} ${y})`}>{l}</text>)}</g>,
  impostor: <g fill="#fff" opacity=".19">{([[-84, -18, -14, 1.1], [-58, 30, 10, .8], [82, -22, 12, .9], [62, 30, -10, 1.15], [-34, -36, 8, .7], [36, -38, -8, .7], [104, 12, -12, .8], [-106, 14, 14, .8]] as const).map(([x, y, a, k], i) => <g key={i} transform={`translate(${x} ${y}) rotate(${a}) scale(${k})`}><path className="nube" style={{ animationDuration: `${7 + i * 1.3}s`, animationDirection: i % 2 ? 'alternate-reverse' : 'alternate' }} fillRule="evenodd" d="M-14-5c5-4 10-3 14 0 4-3 9-4 14 0 0 8-4 12-8 11-3 0-4-4-6-4s-3 4-6 4c-4 1-8-3-8-11zM-9-1c1 3 5 3 6 1-1-3-5-3-6-1zM3 0c1 2 5 2 6-1-1-2-5-2-6 1z" /></g>)}</g>,
  domino: <g fill="#fff" opacity=".17">{([[-86, -20, -16, 1, 5, 2], [-60, 28, 12, .8, 3, 6], [84, -22, 14, .9, 4, 1], [62, 30, -12, 1.05, 6, 5], [-36, -38, 9, .65, 2, 2], [38, -40, -9, .65, 1, 3], [106, 14, -14, .8, 5, 4], [-108, 16, 16, .8, 1, 6]] as const).map(([x, y, a, k, p, q], i) => <g key={i} transform={`translate(${x} ${y}) rotate(${a}) scale(${k})`}><path className="nube" style={{ animationDuration: `${7 + i * 1.3}s`, animationDirection: i % 2 ? 'alternate-reverse' : 'alternate' }} fillRule="evenodd" d={`M-9-20H9a3 3 0 0 1 3 3v34a3 3 0 0 1-3 3H-9a3 3 0 0 1-3-3v-34a3 3 0 0 1 3-3zM-8-1V1H8V-1z${PINTAS[p]('-10')}${PINTAS[q]('10')}`} /></g>)}</g>,
  cuadrado: <g fill="#fff" opacity=".19">{([[-86, -20, -14, 1.1, 0], [-60, 28, 10, .85, 1], [84, -22, 12, .95, 2], [62, 30, -10, 1.1, 3], [-36, -38, 8, .7, 2], [38, -40, -8, .7, 0], [106, 14, -12, .85, 1], [-108, 16, 14, .85, 3]] as const).map(([x, y, a, k, p], i) => <g key={i} transform={`translate(${x} ${y}) rotate(${a}) scale(${k})`}><path className="nube" style={{ animationDuration: `${7 + i * 1.3}s`, animationDirection: i % 2 ? 'alternate-reverse' : undefined }} transform="translate(-13 -13)" d={PALOS[p]} /></g>)}</g>,
  parchis: <g fill="#c98f3a" opacity=".3">{([[-86, -20, -14, 1.15, 0], [-60, 29, 10, .9, 1], [84, -22, 12, 1, 2], [62, 31, -10, 1.15, 3], [-36, -39, 8, .72, 2], [38, -40, -8, .72, 0], [106, 14, -12, .9, 1], [-108, 16, 14, .9, 3]] as const).map(([x, y, a, k, p], i) => <g key={i} transform={`translate(${x} ${y}) rotate(${a}) scale(${k})`}><path className="nube" style={{ animationDuration: `${7 + i * 1.3}s`, animationDirection: i % 2 ? 'alternate-reverse' : 'alternate' }} fillRule="evenodd" d={`M0-12a12 12 0 1 0 0 24 12 12 0 1 0 0-24z${EMBLEMAS[p]}`} /></g>)}</g>,
  damas: <g fill="#fff" opacity=".24">{([[-86, -20, 1.15, 1], [-60, 29, .9, 0], [84, -22, 1, 0], [62, 31, 1.15, 1], [-36, -39, .72, 0], [38, -40, .72, 1], [106, 14, .9, 1], [-108, 16, .9, 0]] as const).map(([x, y, k, d], i) => <g key={i} transform={`translate(${x} ${y}) scale(${k})`}><path className="nube" style={{ animationDuration: `${7 + i * 1.3}s`, animationDirection: i % 2 ? 'alternate-reverse' : 'alternate' }} fillRule="evenodd" d={`M0-12a12 12 0 1 0 0 24 12 12 0 1 0 0-24z${d ? 'M-6.500 5-8-3.500-3.500-.500 0-6.500 3.500-.500 8-3.500 6.500 5z' : 'M0-8.500a8.500 8.500 0 1 1 0 17 8.500 8.500 0 1 1 0-17zM0-5a5 5 0 1 0 0 10A5 5 0 1 0 0-5z'}`} /></g>)}</g>,
  ajedrez: <g fill="#fff" opacity=".17">{([[-86, -18, -12, 1.2, 1], [-60, 29, 9, .95, 0], [84, -20, 11, 1.05, 2], [62, 30, -9, 1.2, 3], [-36, -37, 8, .75, 0], [38, -38, -8, .75, 4], [106, 14, -11, .95, 0], [-108, 16, 13, .95, 4]] as const).map(([x, y, a, k, p], i) => <g key={i} transform={`translate(${x} ${y}) rotate(${a}) scale(${k})`}><path className="nube" style={{ animationDuration: `${7 + i * 1.3}s`, animationDirection: i % 2 ? 'alternate-reverse' : 'alternate' }} d={SILUETAS[p]} /></g>)}</g>,
};
/** La pieza de cada juego. */
export const EMBLEMA: Record<Game, (x: { big?: boolean }) => ReactNode> = { preguntas: Ruleta, basta: Pulsador, impostor: Espia, domino: DobleSeis, cuadrado: CuatroCartas, parchis: CuatroFichas, damas: DosDamas, ajedrez: CaballoRey };
export const GameArt = ({ k, chico }: { k: Game; chico?: boolean }) => { const Pieza = EMBLEMA[k]; return <i className={`arte de-${k} ${chico ? 'chico' : ''}`} aria-hidden>{!chico && <svg viewBox="-50 -50 100 100" focusable="false">{SALON[k]}</svg>}<Pieza big={!chico} /></i>; };
/** Tantas losas como letras se van a jugar. */
export const Losetas = ({ n }: { n: number }) => <i className={`esfera losetas n${n}`} aria-hidden>{[...'ABCDEFGHJLMN'.slice(0, n)].map((l) => <b key={l}>{l}</b>)}</i>;
/** Tantas losas como rondas. */
export const Rondas = ({ n }: { n: number }) => <i className={`esfera losetas n${n}`} aria-hidden>{Array.from({ length: n }, (_, i) => <b key={i}>{i + 1}</b>)}</i>;
/** Más fichas cuanto más larga la partida. */
export const Abanico = ({ n }: { n: number }) => <i className={`esfera abanico n${n}`} aria-hidden>{([[6, 6], [5, 3], [4, 1]] as const).slice(0, n).map(([a, b]) => <Ficha key={a} a={a} b={b} />)}</i>;
/** Tantos cuadrados como hay que cerrar. */
export const Marcos = ({ n }: { n: number }) => <i className={`esfera marcos n${n}`} aria-hidden>{Array.from({ length: n }, (_, i) => <svg key={i} viewBox="0 0 40 40" focusable="false"><path d="M8 4H32M36 8V32M32 36H8M4 32V8" /></svg>)}</i>;
/** Tantas fichas como lleva cada quien. */
export const Montoncito = ({ n }: { n: number }) => <i className={`esfera montoncito n${n}`} aria-hidden>{(n === 2 ? [2, 0] : [2, 1, 3, 0]).map((c) => <Peon key={c} c={c} />)}</i>;
export const TOKEN_SHADES: [string, string][] = [['#4a9dff', '#2563eb'], ['#9a6bff', '#6433dc']];
export const FichasArt = () => <i className="arte chico de-peon" aria-hidden><Peon c={2} /></i>;
export const DadosArt = ({ n }: { n: number }) => <i className={`arte chico de-dados n${n}`} aria-hidden><Cara n={5} />{n > 1 && <Cara n={3} />}</i>;
export const DuosArt = ({ on }: { on: boolean }) => <i className={`arte chico de-duos ${on ? '' : 'sin'}`} aria-hidden><Peon c={0} /><Peon c={2} /></i>;
/** El reloj de la partida. Sin reloj, las piezas solas. */
export const Esferas = ({ m, k }: { m: number; k: Game }) => { const Pieza = EMBLEMA[k]; return <i className="esfera esferas" aria-hidden>{m ? <DobleEsfera m={m} big /> : <Pieza big />}</i>; };
export const CLOCK_SHADES: Record<number, [string, string]> = { 3: ['#2ec27b', '#0f7d49'], 5: ['#4a9dff', '#2563eb'], 10: ['#9a6bff', '#6433dc'], 0: ['#ffb545', '#ee7414'] };
export const RelojArt = ({ m }: { m: number }) => <i className={`arte chico de-reloj ${m ? '' : 'sin'}`} aria-hidden><DobleEsfera m={m || 5} /></i>;
/** Las casillas de cada lado: con cuatro o con cinco ya se ve cuál es más grande. */
export const TableroArt = ({ n }: { n: number }) => {
  const k = n / 2, dark = Array.from({ length: k * k }, (_, i) => [i % k, Math.floor(i / k)]).filter(([x, y]) => (x + y) % 2);
  return <i className="arte chico de-tablero" aria-hidden><svg className="ico" viewBox={`0 0 ${k} ${k}`} focusable="false"><path fill="#f3dfb4" d={`M0 0h${k}v${k}H0z`} /><path fill="#7d4322" d={dark.map(([x, y]) => `M${x} ${y}h1v1h-1z`).join('')} /><circle cx="2.5" cy="1.5" r=".37" fill="#fff6df" /><circle cx="1.5" cy="2.5" r=".37" fill="#f0364f" /></svg></i>;
};
export const SoploArt = ({ on }: { on: boolean }) => <i className={`arte chico de-soplo ${on ? '' : 'sin'}`} aria-hidden><Soplo /></i>;
export const SQUARE_SHADES: [string, string][] = [['#b48bff', '#7639e0'], ['#ff86ad', '#dd3a78'], ['#ffb545', '#ee7414']];
export const CuadrosArt = () => <i className="arte chico de-cuadros" aria-hidden><svg className="ico" viewBox="0 0 40 40" focusable="false"><path d="M8 5H32" /><path d="M35 8V32" /><path d="M32 35H8" /><path d="M5 32V8" /></svg></i>;
export const CambioArt = () => <i className="arte chico de-cambio" aria-hidden><Pieza k="cambio" plan={<Diana />} /></i>;
export const GOAL_SHADES: [string, string][] = [['#2fc3a0', '#0b7a66'], ['#4a9dff', '#2563eb'], ['#9a6bff', '#6433dc']];
export const PuntosArt = () => <i className="arte chico de-puntos" aria-hidden><Pieza k="diana" plan={<Diana />} /></i>;
export const PremioArt = ({ on }: { on: boolean }) => <i className={`arte chico de-premios ${on ? '' : 'sin'}`} aria-hidden><Medalla /></i>;
/** Lo que se va a jugar: un número, o sin límite. */
export const TandaArt = ({ n, k }: { n: number; k: 'letra' | 'ronda' }) => <i className={`arte chico ${n ? 'de-abc' : 'de-sinfin'}`} aria-hidden>{!n ? <SinFin /> : k === 'letra' ? <DadoLetra /> : <Crono />}</i>;
export const SHADES: Record<number, [string, string]> = { 3: ['#2ec27b', '#0f7d49'], 5: ['#4a9dff', '#2563eb'], 8: ['#9a6bff', '#6433dc'], 0: ['#ffb545', '#ee7414'] };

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
