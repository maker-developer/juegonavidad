/**
 * Los dibujos de chats, amistades y perfil. Son de la misma familia que `Iconos.tsx`: piezas llenas, la luz arriba a la
 * izquierda, cada color con su sombra y su brillo, y sin contornos. Los que ya existen allí se usan de allí.
 */
import type { ReactNode, SVGProps } from 'react';
import { Pieza } from './Horno.tsx';

export { Apuesta, Avion, Camara, Campana, Cerrar, Corona as CoronaPuesta, Dado, Fichas, Globo, Lapiz, Listo, Mas, Trofeo, Volver } from './Iconos.tsx';

type Props = SVGProps<SVGSVGElement>;
const draw = (box: number, kind: string, body: ReactNode) => ({ className = '', ...p }: Props) => (
  <svg className={`ico ${kind} ${className}`} viewBox={`0 0 ${box} ${box}`} fill="none" strokeLinecap="round" strokeLinejoin="round" aria-hidden={p['aria-label'] ? undefined : true} role={p['aria-label'] ? 'img' : undefined} focusable="false" {...p}>{body}</svg>
);
/** Un objeto: su pieza en 3D (`Horno.tsx`), y este dibujo para quien no pueda abrirla. */
const fig = (body: ReactNode, k: string) => {
  const Plano = draw(48, 'fig', body);
  return ({ className = '', ...p }: Props) => <Pieza k={k} className={`fig ${className}`} label={p['aria-label']} plan={<Plano className={className} {...p} />} />;
};
const sign = (body: ReactNode) => draw(24, 'signo', body);

// ───────── Colores: el suyo, su sombra y su brillo ─────────
const INK = '#1b1540', W = '#fff', LILA = '#dfdaf8', LILA2 = '#ada7e5';
const RED = '#ff5168', RED2 = '#d42c49', RED3 = '#ffc9cf';
const BLUE = '#3a9bff', BLUE2 = '#1c6ce0', BLUE3 = '#cde8ff';
const GREEN = '#2cc67c', GREEN2 = '#149457', GREEN3 = '#aaf7cd';
const GOLD = '#ffc42e', GOLD2 = '#ec980f', GOLD3 = '#fff0bd';
const GRAPE = '#9a6bff', GRAPE2 = '#6a3cdb', GRAPE3 = '#e2d5ff';
const FIRE = '#ff8a33', FIRE2 = '#e55c12';
const GREY = '#a9a4cf', GREY2 = '#7f79ad', GREY3 = '#dedbf2';

const star = (x: number, y: number, r: number, fill: string, inner = .46, tips = 5) => (
  <path fill={fill} stroke={fill} strokeWidth={r * .22} d={`M${Array.from({ length: tips * 2 }, (_, i) => { const a = (Math.PI * i) / tips - Math.PI / 2, s = i % 2 ? r * inner : r; return `${(x + s * Math.cos(a)).toFixed(1)} ${(y + s * Math.sin(a)).toFixed(1)}`; }).join('L')}Z`} />
);
/** Una rueda de ocho dientes iguales. */
const cog = (x: number, y: number, r: number) => `M${Array.from({ length: 32 }, (_, i) => { const a = ((i >> 2) * 45 + [-17, -9.5, 9.5, 17][i % 4] - 90) * Math.PI / 180, k = i % 4 === 1 || i % 4 === 2 ? r : r * .76; return `${(x + k * Math.cos(a)).toFixed(2)} ${(y + k * Math.sin(a)).toFixed(2)}`; }).join('L')}Z`;
/** El brillo: un trazo claro que sigue el borde. */
const shine = (d: string, color: string, w = 2.6) => <path d={d} stroke={color} strokeWidth={w} />;

/** Una ficha del tablero, igual que las de la barra. */
const pawn = (at: string, a: string, b: string, c: string) => (
  <g transform={at}>
    <path fill={a} d="M0-3.5C-3.2 5-8.7 9.5-9.7 16.2-10.3 20.6-5.5 22 0 22s10.3-1.4 9.7-5.800C8.7 9.5 3.2 5 0-3.500z" /><path fill={b} d="M0-3.500C3.2 5 8.7 9.5 9.7 16.2 10.3 20.6 5.5 22 0 22c5-3.5 3.5-15 0-25.500z" />
    <ellipse cy="1.3" rx="6" ry="2.5" fill={b} /><circle cy="-7.5" r="8.3" fill={a} /><path fill={b} d="M3.2-15.150A8.3 8.3 0 0 1-2.5.420 10.5 10.5 0 0 0 3.2-15.150z" /><ellipse cx="-3" cy="-10.3" rx="2.7" ry="1.9" fill={c} transform="rotate(-32 -3 -10.3)" />
  </g>
);

// ───────── Premios y récords ─────────
export const Corona = fig(<>
  <path fill={GOLD} stroke={GOLD} strokeWidth="2" d="M6 17.5l9.5 7L24 10l8.5 14.5 9.5-7-3.3 21.300A3.5 3.5 0 0 1 35.2 42H12.800a3.5 3.5 0 0 1-3.5-3.200z" /><path fill="#eda312" stroke="#eda312" strokeWidth="1" d="M24 10l8.5 14.5 9.5-7-3.3 21.300A3.5 3.5 0 0 1 35.2 42H24z" />
  {shine('M10 34.500h28', GOLD3)}<circle cx="24" cy="28" r="3.6" fill={RED} /><circle cx="6" cy="15" r="3.5" fill={GOLD} /><circle cx="24" cy="8" r="4" fill={GOLD} /><circle cx="42" cy="15" r="3.5" fill="#eda312" />
</>, 'corona');

export const Crono = fig(<>
  <path stroke={RED2} strokeWidth="5" d="M37 12.5l1.8-1.8" /><rect x="19" y="2.5" width="10" height="5.5" rx="2.5" fill={RED2} /><path fill={RED2} d="M21.5 6h5v6h-5z" />
  <circle cx="24" cy="28.5" r="17" fill={RED2} /><circle cx="24" cy="26" r="17" fill={RED} />
  <circle cx="24" cy="26" r="11.6" fill={W} /><path fill={LILA} d="M31.5 17.2a11.6 11.6 0 1 1-16.3 16.3c7.7 2 16.3-4.3 16.3-16.3z" />
  <path stroke={LILA2} strokeWidth="2" d="M24 17.2v1M24 33.8v1M15.2 26h1M31.8 26h1" /><path stroke={INK} strokeWidth="3.4" d="M24 26l4.7-5" /><circle cx="24" cy="26" r="2.4" fill={INK} />{shine('M10.7 21.5c1.2-3.3 3.5-6 6.6-7.7', RED3)}
</>, 'crono');

export const Rayo = fig(<>
  <path fill={GOLD} stroke={GOLD} strokeWidth="3" d="M28 4.5 10 27h11l-4 17 20.5-24H26.5z" />
  <path fill={GOLD2} stroke={GOLD2} strokeWidth="3" d="M37.5 20 17 44l3.2-13.5L29 20z" />
  {shine('M23.5 13.5 16.5 22.3', GOLD3, 2.8)}
</>, 'rayo');

export const Libro = fig(<>
  <path fill={BLUE2} d="M8 11a7 7 0 0 1 7-7h21a4 4 0 0 1 4 4v32.5a4 4 0 0 1-4 4H14a6 6 0 0 1-6-6z" />
  <path fill={W} d="M14.5 33.5H38v7H14.5a3.5 3.5 0 0 1 0-7z" /><path stroke={LILA2} strokeWidth="1.6" d="M15.5 37H38" />
  <path fill={BLUE} d="M15 4h21a4 4 0 0 1 4 4v25.5H14.5A6.5 6.5 0 0 0 8 38.5V11a7 7 0 0 1 7-7z" /><path fill={BLUE2} fillOpacity=".55" d="M15 4v29.5h-.5A6.5 6.5 0 0 0 8 38.5V11a7 7 0 0 1 7-7z" />
  {star(27.5, 18.5, 7.5, GOLD)}{shine('M20 8.2h7', BLUE3)}
</>, 'libro');

const mask = 'M4 14.5c6-5.5 14-4.5 20-1.5 6-3 14-4 20 1.5 1.8 11.5-3.3 20-11.5 20-5.3 0-5.7-5.3-8.5-5.3s-3.2 5.3-8.5 5.3c-8.2 0-13.3-8.5-11.5-20z';
export const Antifaz = fig(<>
  <path fill={GRAPE2} d={mask} transform="translate(0 4)" /><path fill={GRAPE} d={mask} />
  <ellipse cx="14.8" cy="21.8" rx="6" ry="4.9" fill={W} transform="rotate(8 14.8 21.8)" /><ellipse cx="33.2" cy="21.8" rx="6" ry="4.9" fill={W} transform="rotate(-8 33.2 21.8)" />
  <circle cx="17.2" cy="22" r="2.9" fill={INK} /><circle cx="35.6" cy="22" r="2.9" fill={INK} /><circle cx="18.2" cy="20.9" r="1" fill={W} /><circle cx="36.6" cy="20.9" r="1" fill={W} />{shine('M7.6 15.6c2.4-1.6 5-2 7.6-1.7', GRAPE3)}
</>, 'antifaz');

export const Diana = fig(<>
  <circle cx="22.5" cy="28" r="17.5" fill={RED2} /><circle cx="22.5" cy="25.5" r="17.5" fill={RED} /><circle cx="22.5" cy="25.5" r="12.2" fill={W} /><circle cx="22.5" cy="25.5" r="7" fill={RED} /><circle cx="22.5" cy="25.5" r="2.2" fill={W} />
  {shine('M8.6 21c1-3.4 3.2-6.2 6-8', RED3)}<path stroke={INK} strokeWidth="3" d="M22.5 25.5 37 11" /><path fill={GOLD} stroke={GOLD} strokeWidth="2" d="M35 13V7.5l5-5V8z" /><path fill={GOLD2} stroke={GOLD2} strokeWidth="2" d="M35 13h5.5l5-5H40z" />
</>, 'diana');

export const Birrete = fig(<>
  <path fill="#0f7a45" d="M11.5 22v9.5c0 4.4 5.6 7.5 12.5 7.5s12.5-3.1 12.5-7.5V22z" /><path fill="#17995b" d="M11.5 22v9.5c0 3.7 3.9 6.4 9.2 7.2C17 34 16 28 16.5 22z" />
  <path fill={GREEN2} stroke={GREEN2} strokeWidth="3" d="M24 11 44 20 24 29 4 20z" /><path fill={GREEN} stroke={GREEN} strokeWidth="3" d="M24 8 44 17 24 26 4 17z" />
  <path stroke={GOLD2} strokeWidth="2.6" d="M24 17l14.5 4v9" /><circle cx="24" cy="17" r="2.7" fill={GOLD} /><path fill={GOLD} stroke={GOLD} strokeWidth="2" d="M37 31h3l1.8 9.5h-6.6z" />{shine('M10.5 15.3 21 10.6', GREEN3)}
</>, 'birrete');

export const Cristal = fig(<>
  <path fill={GOLD2} d="M11 36.5h26l3.5 5.6c1 1.6 0 3-1.7 3H9.2c-1.7 0-2.7-1.4-1.7-3z" /><path fill={GOLD} d="M13 33.5h22l3.6 6c.6 1.1 0 2-1.2 2H10.6c-1.2 0-1.8-.9-1.2-2z" />
  <circle cx="24" cy="20" r="17" fill={GRAPE} /><path fill={GRAPE2} d="M34.8 6.9A17 17 0 1 1 11 30.9C22.5 34 36 24 34.8 6.9z" />
  <path fill={GOLD3} d="M25 11c.7 5.3 3 7.6 8.3 8.3-5.3.7-7.6 3-8.3 8.3-.7-5.3-3-7.6-8.3-8.3 5.3-.7 7.6-3 8.3-8.3z" />{shine('M11.5 16c1-3.2 3-5.7 5.8-7.2', GRAPE3, 3)}
</>, 'cristal');

export const Gato = fig(<>
  <path fill={FIRE} stroke={FIRE} strokeWidth="3" d="M8.5 23 8 7l11 7z" /><path fill={FIRE2} stroke={FIRE2} strokeWidth="3" d="M39.5 23 40 7l-11 7z" />
  <path fill="#ffc9cf" d="M10.8 17.3v-6.2l4.7 3zM37.2 17.3v-6.2l-4.7 3z" />
  <path fill={FIRE} d="M24 11c11.5 0 19 6.5 19 16.5S35.5 44 24 44 5 37.5 5 27.5 12.5 11 24 11z" /><path fill={FIRE2} d="M30 11.8c8 2 13 7.6 13 15.7C43 37.5 35.5 44 24 44c-2 0-3.8-.2-5.5-.6C33 41 38 26 30 11.8z" />
  <path stroke="#b8420a" strokeWidth="3" d="M24 12.5v5M18.3 13.5l1.2 3.8M29.7 13.5l-1.2 3.8" /><ellipse cx="24" cy="36" rx="8.5" ry="6" fill="#fff3dc" />
  <ellipse cx="15.5" cy="26" rx="4.8" ry="5.4" fill={W} /><ellipse cx="32.5" cy="26" rx="4.8" ry="5.4" fill={W} /><ellipse cx="16.5" cy="26" rx="2.5" ry="4.3" fill={INK} /><ellipse cx="33.5" cy="26" rx="2.5" ry="4.3" fill={INK} /><circle cx="17.4" cy="24" r="1.2" fill={W} /><circle cx="34.4" cy="24" r="1.2" fill={W} />
  <path fill={RED} stroke={RED} strokeWidth="1.4" d="M22.3 32.5h3.4L24 34.3z" /><path stroke={INK} strokeWidth="1.8" d="M24 34.5c0 2-1.5 3-3.3 2.7M24 34.5c0 2 1.5 3 3.3 2.7" />{shine('M9 24c.8-2.3 2-4 3.8-5.4', '#ffd3a8')}
</>, 'gato');

export const Casa = fig(<>
  <path fill={RED2} d="M32 7h5.5v10H32z" /><path fill="#ffe3a6" d="M9 21h30v18.5a4 4 0 0 1-4 4H13a4 4 0 0 1-4-4z" /><path fill="#f3c25f" d="M31 21h8v18.5a4 4 0 0 1-4 4h-8c4-6 5-14 4-22.5z" />
  <path fill={RED2} stroke={RED2} strokeWidth="4" d="M5 25.5 24 10l19 15.5z" /><path fill={RED} stroke={RED} strokeWidth="4" d="M5 22.5 24 7l19 15.5z" />
  <path fill={BLUE2} d="M19 43.5V34a5 5 0 0 1 10 0v9.5z" /><path fill={BLUE} d="M19 43.5V34a5 5 0 0 1 7.5-4.3V43.5z" /><circle cx="26" cy="37.5" r="1.3" fill={GOLD} />{shine('M13.5 17.5 21.5 11', RED3)}
</>, 'casa');

export const Medalla = fig(<>
  <path fill={GRAPE} d="M10 3h11l7 17-8.5 5z" /><path fill={GRAPE2} d="M38 3H27l-7 17 8.5 5z" /><path fill={GRAPE3} d="M13.5 3h3l7.5 18-2.6 1.5z" />
  <circle cx="24" cy="31.5" r="13.5" fill={GOLD2} /><circle cx="24" cy="29.5" r="13.5" fill={GOLD} /><circle cx="24" cy="29.5" r="9.5" fill="#f7ae1c" />{star(24, 30, 6.6, W)}{shine('M13.2 26.5c.8-2.7 2.4-4.8 4.7-6.2', GOLD3)}
</>, 'medalla');

export const Fiesta = fig(<>
  <path fill={GOLD} stroke={GOLD} strokeWidth="3" d="M5 43 15 17.5 30.5 33z" /><path fill={GOLD2} stroke={GOLD2} strokeWidth="3" d="M5 43 24 27l6.5 6z" />
  <path fill={RED} d="M9.5 31.5 13.3 22l3.5 14.8-5 2zM19.5 21l8 14.5-5.3 2.1-4.7-18.5z" fillOpacity=".95" />
  <ellipse cx="23" cy="25" rx="11.5" ry="4.6" fill="#8a1f36" transform="rotate(45 23 25)" />
  <path stroke={BLUE} strokeWidth="3" d="M24 22c1-6 5-8 4-14M29 27c6-2 7-6 13-5" /><circle cx="38" cy="9" r="3" fill={GREEN} /><circle cx="19" cy="7" r="2.5" fill={GRAPE} /><circle cx="42" cy="32" r="2.5" fill={RED} /><path fill={GOLD} stroke={GOLD} strokeWidth="1.5" d="M33 15.5l3.5-.8.8 3.5-3.5.8z" /><path fill={GREEN2} d="M35 36l4 1.5-1.5 4-4-1.5z" />
</>, 'fiesta');

export const Llama = fig(<>
  <path fill={FIRE} d="M23 2.5c1.5 0 2 1 2.7 2.8C28.5 12 39.5 16.5 39.5 29c0 9.5-6.7 16-15.5 16S8.5 38.5 8.5 29c0-5.8 2.7-9.8 5.3-12.7 1-1.1 2.5-.6 2.9.8.5 2 1.3 3.3 2.3 3.9-.6-6 .4-12.5 2.4-16.8.4-.9.8-1.7 1.6-1.7z" />
  <path fill={FIRE2} d="M25.7 5.3C28.5 12 39.5 16.5 39.5 29c0 9.2-6.3 15.6-14.7 16C33.5 38 34.5 24 26.3 12.5c-1.2-1.7-1.3-5-.6-7.2z" />
  <path fill={GOLD} d="M24.6 21.5c2 4.7 7.9 7 7.9 13.8 0 5.4-3.7 8.7-8.5 8.7s-8.5-3.3-8.5-8.2c0-3.5 1.7-5.8 3.2-7.5.8-.8 1.7-.4 1.9.6.2 1.2.6 1.9 1.3 2.2-.2-3.6.3-7 1.3-9.4.3-.7 1.1-.8 1.4-.2z" /><path fill={GOLD3} d="M24.2 33.5c1 2.2 3.8 3 3.8 6 0 2.7-1.8 4.3-4 4.3s-4-1.6-4-4c0-3 3.2-3.7 4.2-6.3z" />
  {shine('M12.5 27.5c.1-2 .6-3.8 1.4-5.4', '#ffd3a8')}
</>, 'llama');

const blade = (light: string, dark: string) => <><path fill={light} stroke={light} strokeWidth="2" d="M8 6.5 9 14l20.5 21 4.5-4.5L13.5 9.5z" /><path fill={dark} d="M7.3 5.6c.4-.3.8-.3 1.3-.2l5.4 3 .2.2 21 21.2-3.3 3.3z" /></>;
const hilt = <><path stroke={GOLD2} strokeWidth="4.6" d="M26 39.5 38.5 27" /><path stroke={RED2} strokeWidth="5" d="M34.5 35.5 40.5 41.5" /><circle cx="41.3" cy="42.3" r="2.9" fill={GOLD} /></>;
export const Espadas = fig(<><g transform="matrix(-1 0 0 1 48 0)">{blade(LILA2, GREY2)}{hilt}</g>{blade(W, LILA)}{hilt}</>, 'espadas');

export const Podio = fig(<>
  <path fill={BLUE2} d="M3 27.5h14V44H6.5A3.5 3.5 0 0 1 3 40.5z" /><path fill={BLUE} d="M3 26a3 3 0 0 1 3-3h11v18H6.5A3.5 3.5 0 0 1 3 37.5z" />
  <path fill={FIRE2} d="M31 32h14v8.5a3.5 3.5 0 0 1-3.5 3.5H31z" /><path fill={FIRE} d="M31 29h11a3 3 0 0 1 3 3v5.5a3.5 3.5 0 0 1-3.5 3.5H31z" />
  <path fill={GOLD2} d="M16 16h16v28H16z" /><path fill={GOLD} d="M16 15a3 3 0 0 1 3-3h10a3 3 0 0 1 3 3v26H16z" />{star(24, 6.7, 4.6, RED)}
  <path stroke={W} strokeWidth="3.4" d="M21.7 22.3 24.7 20v11.5" />{shine('M6.5 27.5v4', BLUE3, 2.2)}
</>, 'podio');

// ───────── Ajustes y menús ─────────
const bell = (a: string, b: string, c: string) => <>
  <path fill={b} d="M17 38h14a7 7 0 0 1-14 0z" /><circle cx="24" cy="6.5" r="3.5" fill={b} /><path fill={a} d="M24 6c8.5 0 13 6 13 14 0 8.5 2 11.5 5 14.5 1.5 1.6.5 4.5-2 4.500H8c-2.5 0-3.5-2.9-2-4.5 3-3 5-6 5-14.500C11 12 15.5 6 24 6z" />
  <path fill={b} d="M24 6c8.5 0 13 6 13 14 0 8.5 2 11.5 5 14.5 1.5 1.6.5 4.5-2 4.500H27c4-7 5-22-3-33z" />{shine('M17 14.500c1.2-2.4 3-3.7 5.5-4', c, 3)}
</>;
const cross = <><path stroke={W} strokeWidth="8.4" d="M8.5 8 39.5 39" /><path stroke={RED} strokeWidth="4.4" d="M8.5 8 39.5 39" /></>;
export const CampanaNo = fig(<>{bell(GREY, GREY2, GREY3)}{cross}</>, 'campana_no');

const horn = (a: string, b: string, c: string) => <>
  <path fill={b} d="M4 21a3.5 3.5 0 0 1 3.5-3.5H14L24.3 8c1.7-1.6 4.2-.5 4.2 1.7v31.1c0 2.3-2.6 3.4-4.2 1.8L14 33H7.5A3.5 3.5 0 0 1 4 29.5z" />
  <path fill={a} d="M4 18.5A3.5 3.5 0 0 1 7.5 15H14l10.3-9.3c1.7-1.5 4.2-.4 4.2 1.8v29c0 2.2-2.5 3.3-4.2 1.8L14 30.5H7.5A3.5 3.5 0 0 1 4 27z" />{shine('M8.5 19.3H13', c)}
</>;
export const Altavoz = fig(<>{horn(BLUE, BLUE2, BLUE3)}<path stroke={GOLD} strokeWidth="4" d="M34.3 17.5c2.7 3.2 2.7 8.8 0 12" /><path stroke={GOLD2} strokeWidth="4" d="M39.5 12c5.3 6.3 5.3 16.7 0 23" /></>, 'altavoz');
export const AltavozNo = fig(<>{horn(GREY, GREY2, GREY3)}<path stroke={RED} strokeWidth="4.4" d="M35 18.5l9 9M44 18.5l-9 9" /></>, 'altavoz_no');

export const LupaColor = fig(<>
  <path stroke={GOLD2} strokeWidth="8.5" d="M33 34.5l7.5 7.5" /><path stroke={GOLD} strokeWidth="8.5" d="M32 32l8 8" />
  <circle cx="20" cy="21.5" r="16.5" fill={GRAPE2} /><circle cx="20" cy="19.5" r="16.5" fill={GRAPE} /><circle cx="20" cy="19.5" r="11.2" fill={BLUE3} /><path fill="#9fd0ff" d="M27.9 11.6A11.2 11.2 0 1 1 12 27.4c8 .6 16.3-6.5 15.9-15.8z" />{shine('M13.6 17.5c.7-2.2 2.2-3.8 4.3-4.6', W, 3)}
</>, 'lupa');

export const Prohibido = fig(<><circle cx="24" cy="26.5" r="19" fill={RED2} /><circle cx="24" cy="22.5" r="19" fill={RED} /><rect x="12" y="18.5" width="24" height="8" rx="4" fill={W} />{shine('M9.5 16.5c1.5-4 4.6-7 8.6-8.4', RED3)}</>, 'prohibido');

export const Puerta = fig(<>
  <rect x="5" y="4" width="25" height="40" rx="4.5" fill="#8f88cf" /><path fill={GOLD2} d="M8 7.5 22.5 11c1.5.4 2.5 1.6 2.5 3.2V44H9.5A4.5 4.5 0 0 1 5 39.5V8.5C5 7.5 6.5 7.1 8 7.5z" /><path fill={GOLD} d="M8 7.5 18.5 10v34h-9A4.5 4.5 0 0 1 5 39.5V8.5C5 7.5 6.5 7.1 8 7.5z" /><circle cx="20.5" cy="27" r="2" fill={INK} />
  <path stroke={GREEN2} strokeWidth="5.4" d="M30 27.5h12M36.5 20.5l6.5 7-6.5 7" /><path stroke={GREEN} strokeWidth="5.4" d="M30 25h12M36.5 18l6.5 7-6.5 7" />
</>, 'puerta');

export const Papelera = fig(<>
  <path stroke={RED2} strokeWidth="4" d="M18.5 8.5V7a2.5 2.5 0 0 1 2.5-2.5h6A2.5 2.5 0 0 1 29.5 7v1.5" />
  <path fill={RED} d="M9.5 15h29l-2.4 25.2a4.7 4.7 0 0 1-4.7 4.3H16.6a4.7 4.7 0 0 1-4.7-4.3z" /><path fill={RED2} fillOpacity=".75" d="M30 15h8.5l-2.4 25.2a4.7 4.7 0 0 1-4.7 4.3H25c4.5-8 6-19 5-29.5z" />
  <path stroke={RED3} strokeWidth="3" d="M18 22.5l1 14.5M24.5 22.5V37M31 22.5l-1 14.5" /><rect x="5.5" y="8.5" width="37" height="8" rx="4" fill={RED2} /><rect x="5.5" y="8.5" width="37" height="5.6" rx="2.8" fill={RED} />
</>, 'papelera');

export const Candado = fig(<>
  <path stroke={LILA2} strokeWidth="5.4" d="M15 22v-7a9 9 0 0 1 18 0v7" /><path stroke={LILA} strokeWidth="2" d="M14.2 18v-3a9.8 9.8 0 0 1 5-8.5" />
  <rect x="7" y="22" width="34" height="23" rx="6.5" fill={GOLD2} /><rect x="7" y="19" width="34" height="23" rx="6.5" fill={GOLD} /><circle cx="24" cy="28.5" r="3.6" fill={INK} /><path stroke={INK} strokeWidth="3.6" d="M24 29v5" />{shine('M12 27.5c0-2 1-3.5 3-3.7', GOLD3)}
</>, 'candado');

export const Movil = fig(<>
  <rect x="11" y="3" width="26" height="42" rx="6" fill={LILA2} /><rect x="11" y="3" width="26" height="39.5" rx="6" fill={W} /><rect x="14.5" y="8" width="19" height="29.5" rx="2.5" fill={BLUE} /><path fill={BLUE2} d="M33.5 8v27a2.5 2.5 0 0 1-2.5 2.5H18.5C27 32 33 22 33.5 8z" />
  <path stroke={W} strokeWidth="4" d="M24 14v14M18 22.5l6 6 6-6" />
</>, 'movil');

export const Chincheta = fig(<g transform="rotate(38 24 24)">
  <path stroke={LILA2} strokeWidth="3.4" d="M24 30v15" /><path fill={RED2} d="M11 28.5c0-4.5 3-7 6.5-8.5h13c3.5 1.5 6.5 4 6.5 8.5 0 1.7-1 2.7-2.7 2.7H13.7c-1.7 0-2.7-1-2.7-2.7z" /><path fill={RED} d="M11 27c0-4.5 3-7 6.5-8.5h9c-1 4-1.3 7.5-.5 11H13.7C12 29.5 11 28.7 11 27z" />
  <path fill={RED} d="M17.5 7h13v14h-13z" /><path fill={RED2} d="M26.5 7h4v14h-4.2z" /><rect x="13.5" y="3" width="21" height="6.6" rx="3.3" fill={RED2} /><rect x="13.5" y="2.5" width="21" height="5" rx="2.5" fill={RED} />{shine('M21 11v6', RED3)}
</g>, 'chincheta');
export const ChinchetaNo = fig(<><g transform="rotate(38 24 24)">
  <path stroke={GREY3} strokeWidth="3.4" d="M24 30v15" /><path fill={GREY} d="M11 28.5c0-4.5 3-8.5 6.5-10V7h13v11.5c3.5 1.5 6.5 5.5 6.5 10 0 1.7-1 2.7-2.7 2.7H13.7c-1.7 0-2.7-1-2.7-2.7z" /><path fill={GREY2} d="M26.5 7h4v11.5c3.5 1.5 6.5 5.5 6.5 10 0 1.7-1 2.7-2.7 2.7H26c1.5-8 1.5-16 .5-24.2z" /><rect x="13.5" y="2.5" width="21" height="6.6" rx="3.3" fill={GREY2} />
</g>{cross}</>, 'chincheta_no');

export const Leido = fig(<><path stroke={GREEN2} strokeWidth="6" d="M4 28.5l8.5 8.5L29 18M24 35.5l1.5 1.5L43 18" /><path stroke={GREEN} strokeWidth="6" d="M4 25l8.5 8.5L29 14.5M24 32l1.5 1.5L43 14.5" /></>, 'leido');

const back = 'M20.5 9.5v7.3C35 17 42 25.5 42.5 37c-5-7.3-11.5-10-22-9.8v7.3L6 22z';
export const Contesta = fig(<><path fill={BLUE2} stroke={BLUE2} strokeWidth="4" d={back} transform="translate(0 3.5)" /><path fill={BLUE} stroke={BLUE} strokeWidth="4" d={back} />{shine('M10 20.8l7.3-6.4', BLUE3)}</>, 'contesta');

export const Copia = fig(<>
  <rect x="15" y="4" width="26" height="31" rx="5" fill={BLUE2} /><rect x="7" y="13" width="26" height="32" rx="5" fill={BLUE2} /><rect x="7" y="11" width="26" height="31.5" rx="5" fill={BLUE} /><path stroke={W} strokeWidth="3" d="M13.5 20h13M13.5 27h13M13.5 34h7.5" />
</>, 'copia');

export const Imagen = fig(<>
  <rect x="4" y="8" width="40" height="36" rx="7" fill={GREEN2} /><rect x="4" y="5" width="40" height="36" rx="7" fill="#8fd0ff" /><circle cx="33.5" cy="14.5" r="4.7" fill={GOLD} />
  <path fill={GREEN2} d="M17 41 31.5 22.5c1.3-1.6 3.2-1.6 4.5 0L44 32v2a7 7 0 0 1-7 7z" /><path fill={GREEN} d="M4 32.5 14 20c1.3-1.6 3.5-1.6 4.8 0L35 41H11a7 7 0 0 1-7-7z" />{shine('M8.8 14c0-2.6 1.3-4 3.7-4.2', W)}
</>, 'imagen');

export const Barras = fig(<>
  <rect x="5" y="23" width="11" height="20.5" rx="3.5" fill={RED2} /><rect x="5" y="23" width="8" height="20.5" rx="3.5" fill={RED} /><rect x="18.5" y="5" width="11" height="38.5" rx="3.5" fill={GREEN2} /><rect x="18.5" y="5" width="8" height="38.5" rx="3.5" fill={GREEN} /><rect x="32" y="14" width="11" height="29.5" rx="3.5" fill={BLUE2} /><rect x="32" y="14" width="8" height="29.5" rx="3.5" fill={BLUE} />
  {shine('M8.3 27.3v4.2M21.8 9.5v6M35.3 18.3v4.7', W, 2.4)}
</>, 'barras');

export const PeonMas = fig(<>{pawn('translate(16.5 20.5)', BLUE, BLUE2, BLUE3)}<circle cx="35" cy="36" r="10" fill={GREEN2} /><circle cx="35" cy="34" r="10" fill={GREEN} /><path stroke={W} strokeWidth="3.8" d="M35 29v10M30 34h10" /></>, 'peon_mas');
export const PeonMenos = fig(<>{pawn('translate(16.5 20.5)', GREY, GREY2, GREY3)}<circle cx="35" cy="36" r="10" fill={RED2} /><circle cx="35" cy="34" r="10" fill={RED} /><path stroke={W} strokeWidth="3.8" d="M30 34h10" /></>, 'peon_menos');

/** La cara de la cotorra, para los stickers. */
export const Loro = fig(<>
  <path fill={GREEN2} d="M20 9.5C17.5 6 18 3.5 19.5 1.5c1.5 1.2 2.3 2.8 2.9 4.6.5-2 1.6-3.7 3.6-5.1 1 2 .9 3.7.7 5.3 1.4-1.3 3-2 5-1.8-1 2.2-2.2 3.8-4 5z" />
  <path fill="#1db36b" d="M24 6.5c11 0 18 7.7 18 19.5S35 46.5 24 46.5 6 37.8 6 26 13 6.5 24 6.5z" /><path fill={GREEN2} d="M31 7.9C38 10.5 42 17 42 26c0 11.8-7 20.5-18 20.5-1.5 0-3-.2-4.3-.5C35 42 38 22 31 7.9z" />
  <circle cx="15.5" cy="24" r="8.5" fill={W} stroke={INK} strokeWidth="3.2" /><circle cx="32.5" cy="24" r="8.5" fill={W} stroke={INK} strokeWidth="3.2" /><circle cx="17.7" cy="25" r="3.7" fill={INK} /><circle cx="33.7" cy="25" r="3.7" fill={INK} /><circle cx="19" cy="23.6" r="1.3" fill={W} /><circle cx="35" cy="23.6" r="1.3" fill={W} />
  <path fill="#ffd277" d="M24 28.5c4.5 0 6.7 2.6 6 6-.7 3.3-3.7 4.5-6 8-2.3-3.5-5.3-4.7-6-8-.7-3.4 1.5-6 6-6z" /><path fill="#ffe9b5" d="M24 28.5c3 0 4.9 1.1 5.7 2.9-3.2-.9-8.2-.9-11.4 0 .8-1.8 2.7-2.9 5.7-2.9z" />
</>, 'loro');

export const Rueda = fig(<>
  <path fill={GREY2} stroke={GREY2} strokeWidth="3" d={cog(24, 25.5, 18.5)} /><path fill={GREY} stroke={GREY} strokeWidth="3" d={cog(24, 22, 18.5)} />
  <circle cx="24" cy="22" r="7.8" fill={GREY2} /><ellipse cx="24" cy="23.2" rx="7" ry="6.4" fill={INK} />{shine('M13 17.5c1-2.3 2.5-4 4.7-5.2', GREY3)}
</>, 'engranaje');

/** En vivo: la cámara de grabar, con sus dos carretes. */
export const Rodaje = fig(<>
  <circle cx="14" cy="13" r="9.5" fill={GOLD2} /><circle cx="14" cy="12" r="9.5" fill={GOLD} /><circle cx="14" cy="12" r="3.4" fill={INK} /><circle cx="31" cy="14.500" r="7.500" fill={GOLD2} /><circle cx="31" cy="13.500" r="7.500" fill={GOLD} /><circle cx="31" cy="13.500" r="2.700" fill={INK} />
  <path fill={INK} d="M35 30.500 46 24v18l-11-6z" /><rect x="3" y="22" width="34" height="22" rx="6.500" fill={RED2} /><rect x="3" y="20" width="34" height="21.500" rx="6.500" fill={RED} />{shine('M8 27.500c0-2 1-3.500 3-3.500', RED3)}
</>, 'vivo');

// ───────── Signos de un color ─────────
/** Cuánta gente mira. */
export const Ojo = sign(<><path stroke="currentColor" strokeWidth="3" d="M2.200 12C4.500 7.500 8 5.200 12 5.200s7.500 2.300 9.800 6.800c-2.300 4.500-5.800 6.800-9.800 6.800S4.500 16.500 2.200 12z" /><circle cx="12" cy="12" r="3.600" fill="currentColor" /></>);
export const Puntos = sign(<g fill="currentColor"><circle cx="4.6" cy="12" r="2.6" /><circle cx="12" cy="12" r="2.6" /><circle cx="19.4" cy="12" r="2.6" /></g>);
export const Lupa = sign(<><circle cx="10.3" cy="10.3" r="6.8" stroke="currentColor" strokeWidth="3.2" /><path stroke="currentColor" strokeWidth="4" d="M16 16l4.7 4.7" /></>);
export const Visto = sign(<path stroke="currentColor" strokeWidth="3.7" d="M4.3 13l5 5L19.7 6.5" />);
export const Vistos = sign(<path stroke="currentColor" strokeWidth="3" d="M1.7 13l4.4 4.5L15 7M11.6 16l1.4 1.5L22.3 7" />);
export const Reloj = sign(<><circle cx="12" cy="12" r="8.8" stroke="currentColor" strokeWidth="3" /><path stroke="currentColor" strokeWidth="2.8" d="M12 7.5V12l2.8 2" /></>);
export const Micro = sign(<><rect x="7.7" y="1.5" width="8.6" height="13.4" rx="4.3" fill="currentColor" /><path stroke="currentColor" strokeWidth="2.9" d="M4.2 11.3a7.8 7.8 0 0 0 15.6 0M12 19.3v2.7" /></>);
/** No se le oye: un altavoz con su equis. */
export const Mudo = sign(<><path fill="currentColor" stroke="currentColor" strokeWidth="2.4" d="M3.2 9.3h3.300l5.300-4.500v14.400l-5.300-4.500H3.200z" /><path stroke="currentColor" strokeWidth="2.900" d="M16 9l5.400 6M21.400 9L16 15" /></>);
export const Abajo = sign(<path stroke="currentColor" strokeWidth="3.3" d="M4.7 13.2l7.3 7.3 7.3-7.3M12 19.7V3.5" />);
export const Sigue = sign(<path stroke="currentColor" strokeWidth="3.5" d="M8.5 4.8 15.7 12l-7.2 7.2" />);
export const Baja = sign(<path stroke="currentColor" strokeWidth="3.5" d="M4.8 8.5 12 15.7l7.2-7.2" />);
export const Suena = sign(<path fill="currentColor" stroke="currentColor" strokeWidth="4" d="M8 5.7 18.5 12 8 18.3z" />);
export const Pausa = sign(<g fill="currentColor"><rect x="4.7" y="3.5" width="5.6" height="17" rx="2.2" /><rect x="13.7" y="3.5" width="5.6" height="17" rx="2.2" /></g>);
export const Fijo = sign(<path fill="currentColor" d="M8.2 1.7h7.6a1.6 1.6 0 0 1 .7 3l-.5.3.5 5.3c1.8 1 3 2.7 3 4.6 0 .9-.7 1.6-1.6 1.6h-4.4v4.4a1.5 1.5 0 0 1-3 0v-4.4H6.1c-.9 0-1.6-.7-1.6-1.6 0-1.9 1.2-3.6 3-4.6L8 5l-.5-.3a1.6 1.6 0 0 1 .7-3z" transform="rotate(38 12 12)" />);
export const Callado = sign(<><path fill="currentColor" d="M12 1.5a2 2 0 0 1 2 1.6c3 .8 5 3.3 5 6.6v3l1.7 2.5c.9 1.3 0 3.1-1.6 3.1H4.9c-1.6 0-2.5-1.8-1.6-3.1L5 12.7v-3c0-3.3 2-5.8 5-6.6a2 2 0 0 1 2-1.6zM9 20h6a3 3 0 0 1-6 0z" /><path style={{ stroke: 'var(--corte, #fff)' }} strokeWidth="6.4" d="M3 3l18 18" /><path stroke="currentColor" strokeWidth="3" d="M3 3l18 18" /></>);
export const Carga = sign(<path stroke="currentColor" strokeWidth="3.4" d="M12 3.3a8.7 8.7 0 1 1-8.7 8.7" />);
export const Ajuste = sign(<path fill="currentColor" fillRule="evenodd" stroke="currentColor" strokeWidth="1.7" d={`${cog(12, 12, 9.7)}M12 7.7a4.3 4.3 0 1 0 0 8.6 4.3 4.3 0 0 0 0-8.6z`} />);
/** El «Compartir» de Safari, tal como sale en el iPhone. */
export const Safari = sign(<path stroke="#0a7aff" strokeWidth="1.9" d="M8.3 9.3H7a2 2 0 0 0-2 2v8.2a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-8.2a2 2 0 0 0-2-2h-1.3M12 14.8V2.7M8.6 5.9 12 2.5l3.4 3.4" />);
