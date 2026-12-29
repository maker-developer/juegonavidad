import type { ReactNode } from 'react';
import type { Award, CardId } from '../../shared/types.ts';
import { Bote, I, Sign } from './Iconos.tsx';
import { Pieza, pieza } from './Horno.tsx';
import { Figura } from './tiles.tsx';

/* Los iconos de dentro de la partida. La misma familia que `Iconos.tsx`: rejilla de 48, formas llenas, luz arriba a la izquierda. */
const INK = '#1b1540';
const W = '#fff';
const LILA = '#cfcaf3';
const MANGO = '#ffc42e';
const CORAL = '#ff5a6b';

// ── Signos: van del color del texto ──
export const Rayas = () => <Sign d="M9 13.500h30M9 24h30M9 34.500h30" w={6} />;
export const Menos = () => <Sign d="M10 24h28" w={7} />;
export const Bajar = () => <Sign d="M24 8v21M14 20.500l10 10 10-10M9.500 39.500h29" w={6} />;
export const Esquinas = () => <Sign d="M17.500 8H8v9.500M30.500 8H40v9.500M17.500 40H8v-9.500M30.500 40H40v-9.500" w={6} />;

// ── Lo que se cuenta ──
export const Crono = pieza('crono', (
  <I>
    <path d="M20 3h8v7h-8z" fill={LILA} stroke={LILA} strokeWidth="2" strokeLinejoin="round" /><path d="M36.500 11.500 40 8" stroke={LILA} strokeWidth="5" strokeLinecap="round" />
    <circle cx="24" cy="28" r="17.500" fill="#a39cd6" /><circle cx="24" cy="26.500" r="17.500" fill={W} /><circle cx="24" cy="26.500" r="12.500" fill="#e2defa" />
    <path d="M24 26.500V18M24 26.500l6 3.500" stroke="#fb4b61" strokeWidth="4.200" strokeLinecap="round" /><circle cx="24" cy="26.500" r="2.800" fill={INK} />
  </I>
));

// ── El menú de la partida ──
export const Altavoz = ({ on }: { on: boolean }) => <Pieza k={on ? 'altavoz' : 'altavoz_no'} plan={(
  <I>
    <path d="M5.500 17.500H13L24 8.300c1.200-1 3-.1 3 1.400v28.600c0 1.500-1.800 2.400-3 1.400L13 30.500H5.500a3 3 0 0 1-3-3v-7a3 3 0 0 1 3-3z" fill={W} /><path d="M2.500 24H27v14.300c0 1.500-1.800 2.400-3 1.400L13 30.500H5.500a3 3 0 0 1-3-3z" fill={LILA} />
    {on ? <path d="M33.500 18a8.500 8.500 0 0 1 0 12M38.500 12a17 17 0 0 1 0 24" fill="none" stroke={MANGO} strokeWidth="4.800" strokeLinecap="round" />
      : <path d="M34 19l10 10M44 19 34 29" stroke={CORAL} strokeWidth="5.200" strokeLinecap="round" />}
  </I>
)} />;
export const Pausa = pieza('pausa', <I><rect x="9" y="7" width="11.500" height="34" rx="4.500" fill={LILA} /><rect x="9" y="5" width="11.500" height="34" rx="4.500" fill={W} /><rect x="27.500" y="7" width="11.500" height="34" rx="4.500" fill={LILA} /><rect x="27.500" y="5" width="11.500" height="34" rx="4.500" fill={W} /></I>);
export const Seguir = pieza('seguir', <I><path d="M14 10v28l24-14z" fill="#0c7444" stroke="#0c7444" strokeWidth="7" strokeLinejoin="round" transform="translate(0 2)" /><path d="M14 9.500v28l24-14z" fill={W} stroke={W} strokeWidth="7" strokeLinejoin="round" /></I>);
/** Fuera esta pregunta, venga otra. */
export const Otra = pieza('otra', (
  <I>
    <rect x="5" y="8" width="25" height="33" rx="5.500" fill={CORAL} transform="rotate(-12 17 24)" /><rect x="15" y="6" width="26" height="35" rx="5.500" fill={LILA} transform="rotate(7 28 24)" /><rect x="15" y="4.500" width="26" height="35" rx="5.500" fill={W} transform="rotate(7 28 24)" />
    <g transform="rotate(7 28 24)"><path d="M23.200 16.800c0-3 2.200-5 5.200-5s5.200 1.900 5.200 4.700c0 3.900-5.200 4.200-5.200 8.300" fill="none" stroke="#4a47c0" strokeWidth="4.400" strokeLinecap="round" /><circle cx="28.300" cy="31.400" r="2.700" fill="#4a47c0" /></g>
  </I>
));
export const Saltar = pieza('saltar', (
  <I><path d="M7.500 12.500v24L23 24.500zM22.500 12.500v24L38 24.500z" fill="#d98a0b" stroke="#d98a0b" strokeWidth="5" strokeLinejoin="round" /><path d="M7.500 11v24L23 23zM22.500 11v24L38 23z" fill={MANGO} stroke={MANGO} strokeWidth="5" strokeLinejoin="round" /><rect x="38.500" y="7.500" width="6.500" height="33" rx="3.200" fill={W} /></I>
));
export const Sacar = pieza('peon_menos', (
  <I>
    <circle cx="20" cy="15" r="9.500" fill={W} /><path d="M20 27.500c9.500 0 16 5.500 16 13.500 0 1.700-1.100 2.500-2.700 2.500H6.700C5.100 43.500 4 42.700 4 41c0-8 6.500-13.500 16-13.500z" fill={W} /><path d="M20 27.500c9.500 0 16 5.500 16 13.500 0 1.700-1.100 2.500-2.700 2.500H20z" fill={LILA} />
    <circle cx="36" cy="30" r="10" fill="#b0233d" /><circle cx="36" cy="28.500" r="10" fill={CORAL} /><path d="M31 28.500h10" stroke={W} strokeWidth="4.600" strokeLinecap="round" />
  </I>
));
export const Libro = pieza('libro', (
  <I>
    <path d="M24 13c-5-4-12-5.200-19-5a2.500 2.500 0 0 0-2.500 2.500v27A2.500 2.500 0 0 0 5 40c7 0 14 1 19 5 5-4 12-5 19-5a2.500 2.500 0 0 0 2.500-2.500v-27A2.500 2.500 0 0 0 43 8c-7-.200-14 1-19 5z" fill={CORAL} />
    <path d="M24 11.500C19 7 13 5.500 7.500 5.500v29.500C13 35 19 36.500 24 41z" fill={W} /><path d="M24 11.500C29 7 35 5.500 40.500 5.500v29.500C35 35 29 36.500 24 41z" fill={LILA} />
    <path d="M12.500 14c2.500.300 4.800 1 7 2M12.500 21c2.500.300 4.800 1 7 2M12.500 28c2.500.300 4.800 1 7 2" stroke="#a39cd6" strokeWidth="2.800" strokeLinecap="round" /><path d="M35.500 14c-2.500.300-4.800 1-7 2M35.500 21c-2.500.300-4.800 1-7 2" stroke="#8a83c9" strokeWidth="2.800" strokeLinecap="round" />
  </I>
));
export const Puerta = pieza('puerta', (
  <I>
    <path d="M7 5h18a3.500 3.500 0 0 1 3.500 3.500v31A3.500 3.500 0 0 1 25 43H7z" fill="#a39cd6" /><path d="M7.500 4.500 20 9.800a2.500 2.500 0 0 1 1.500 2.300v31.600a1.800 1.800 0 0 1-2.500 1.700L6 40.200A2.500 2.500 0 0 1 4.500 38V6.500a2.100 2.100 0 0 1 3-2z" fill={W} /><circle cx="16.500" cy="27" r="2.400" fill={INK} />
    <path d="M32.500 24.500H44M38.500 18l6.500 6.500-6.500 6.500" fill="none" stroke={MANGO} strokeWidth="5.200" strokeLinecap="round" strokeLinejoin="round" />
  </I>
));
export const Medalla = pieza('medalla', (
  <I>
    <path d="M12 3h9l6 15-8 5z" fill="#2f6bff" /><path d="M36 3h-9l-6 15 8 5z" fill="#6aa0ff" /><circle cx="24" cy="32" r="13.500" fill="#d98a0b" /><circle cx="24" cy="30.500" r="13.500" fill={MANGO} /><circle cx="24" cy="30.500" r="9.300" fill="#ffe08a" />
    <path d="M24 23.800l2 4.200 4.600.600-3.400 3.200.900 4.500-4.100-2.200-4.100 2.200.900-4.500-3.400-3.200 4.600-.600z" fill="#e08a00" stroke="#e08a00" strokeWidth="1.400" strokeLinejoin="round" />
  </I>
));

/** La tabla de posiciones: tres renglones que se acortan. */
export const Posiciones = pieza('podio', (
  <I>
    <rect x="17" y="5.500" width="28" height="11" rx="5.500" fill={MANGO} /><rect x="17" y="18.500" width="22" height="11" rx="5.500" fill={W} /><rect x="17" y="31.500" width="16" height="11" rx="5.500" fill={LILA} />
    <circle cx="8.500" cy="11" r="5.800" fill={CORAL} /><circle cx="8.500" cy="24" r="5.800" fill="#2f9bff" /><circle cx="8.500" cy="37" r="5.800" fill="#2cc67c" />
  </I>
));

// ── Premios ──
const Cerebro = pieza('cerebro', (
  <I>
    <path d="M23.500 8.500C20 3.800 12.500 5 12 11 6.500 11 3.500 17 6 21.500c-4 3.500-3 10.500 2 12.500.500 6.500 9 9.500 15.500 5z" fill="#ff9fb0" /><path d="M24.500 8.500C28 3.800 35.500 5 36 11c5.500 0 8.500 6 6 10.500 4 3.500 3 10.500-2 12.500-.500 6.500-9 9.500-15.500 5z" fill="#ff6f88" />
    <path d="M17 13c-2 0-3.500 1.500-3.500 3.500M17.500 25c-3 .200-5-1-6-3.500M18 34c-2.500 0-4-1.200-4.500-3" fill="none" stroke="#e24a6a" strokeWidth="3" strokeLinecap="round" /><path d="M31 13c2 0 3.500 1.500 3.500 3.500M30.500 25c3 .200 5-1 6-3.500M30 34c2.500 0 4-1.200 4.500-3" fill="none" stroke="#c42f52" strokeWidth="3" strokeLinecap="round" />
  </I>
));
const Bola = pieza('cristal', (
  <I>
    <path d="M11 34h26l4 8.500a1.500 1.500 0 0 1-1.400 2H8.400A1.500 1.500 0 0 1 7 42.500z" fill="#d98a0b" /><path d="M12.500 32h23l2.500 6H10z" fill={MANGO} /><circle cx="24" cy="19.500" r="16.500" fill="#5a30c9" /><circle cx="24" cy="18.500" r="16.500" fill="#8f63ff" />
    <path d="M13 17a11.500 11.500 0 0 1 8.500-9" fill="none" stroke="#dccfff" strokeWidth="3.600" strokeLinecap="round" /><path d="M27 13l1.700 5.300 5.300 1.700-5.300 1.700L27 27l-1.700-5.300L20 20l5.300-1.700z" fill={W} stroke={W} strokeWidth="1.200" strokeLinejoin="round" />
  </I>
));
const Curita = pieza('curita', (
  <I>
    <g transform="rotate(-40 24 24)"><rect x="2" y="16" width="44" height="18" rx="9" fill="#d9843f" /><rect x="2" y="14" width="44" height="18" rx="9" fill="#ffb87f" /><rect x="15.500" y="14" width="17" height="18" fill="#ffdcbd" />
      <g fill="#d9843f"><circle cx="21" cy="20" r="1.500" /><circle cx="27" cy="20" r="1.500" /><circle cx="24" cy="23" r="1.500" /><circle cx="21" cy="26" r="1.500" /><circle cx="27" cy="26" r="1.500" /></g></g>
  </I>
));
// ── ¡Basta! ──
const INDIGO = '#3b38b6';
export const DadoLetra = pieza('letra', <I><rect x="6" y="9" width="36" height="35" rx="9" fill="#a39cd6" /><rect x="6" y="5" width="36" height="35" rx="9" fill={W} /><path d="M15 33l7.500-21h4L33 33M18.500 26h11" fill="none" stroke="#fb4b61" strokeWidth="5" strokeLinecap="round" strokeLinejoin="round" /></I>);
export const Pulsador = pieza('basta', <I><rect x="4" y="29" width="40" height="13" rx="6.500" fill={LILA} /><rect x="4" y="26" width="40" height="13" rx="6.500" fill={W} /><path d="M9 28C9 17 15 10 24 10s15 7 15 18z" fill="#fb4b61" /><path d="M9 28h30v2.500H9z" fill={MANGO} /><path d="M16 19c1.500-3 4-4.500 7-4.500" stroke="#ffffffb3" strokeWidth="3.500" strokeLinecap="round" fill="none" /></I>);
/** El dibujo de cada casilla. */
const RUBRO: Record<string, [string, ReactNode]> = {
  nombre: ['etiqueta', <I><rect x="4" y="12" width="40" height="30" rx="6" fill={W} /><path d="M10 12h28a6 6 0 0 1 6 6v3H4v-3a6 6 0 0 1 6-6z" fill="#2f6bff" /><circle cx="15" cy="28" r="4" fill="#2f6bff" /><path d="M8 38c0-4 3-6 7-6s7 2 7 6zM27 27h12M27 34h7" fill="#2f6bff" stroke={INDIGO} strokeWidth="3.500" strokeLinecap="round" /></I>],
  animal: ['huella', <I><path d="M24 23c7 0 12 7 12 12 0 6-6 6-12 6s-12 0-12-6c0-5 5-12 12-12z" fill="#ff7410" /><g fill="#ff7410"><ellipse cx="9" cy="22" rx="4.500" ry="6" /><ellipse cx="18.500" cy="13" rx="4.500" ry="6.500" /><ellipse cx="29.500" cy="13" rx="4.500" ry="6.500" /><ellipse cx="39" cy="22" rx="4.500" ry="6" /></g></I>],
  lugar: ['lugar', <I><path d="M24 44C15 32 10 26 10 18a14 14 0 0 1 28 0c0 8-5 14-14 26z" fill="#fb4b61" /><circle cx="24" cy="18" r="6.500" fill={W} /></I>],
  comida: ['pizza', <I><path d="M6 14h36L24 44z" fill={MANGO} /><rect x="4" y="7" width="40" height="9" rx="4.500" fill="#d9780a" /><g fill="#fb4b61"><circle cx="17" cy="22" r="3.600" /><circle cx="30" cy="22" r="3.600" /><circle cx="24" cy="32" r="3.600" /></g></I>],
  cosa: ['paraguas', <I><path d="M4 25a20 18 0 0 1 40 0z" fill="#7a4df0" /><path d="M17 25C17 14 20 8 24 7c4 1 7 7 7 18z" fill={LILA} /><path d="M24 25v13a4.500 4.500 0 0 1-9 0" fill="none" stroke={MANGO} strokeWidth="4" strokeLinecap="round" /></I>],
};
export const Rubro = ({ k, big }: { k: string; big?: boolean }) => { const x = RUBRO[k]; return x ? <Pieza k={x[0]} plan={x[1]} big={big} /> : <Figura k="sorpresa" big={big} />; };

// ── El impostor ──
export const Espia = pieza('impostor', <I><path d="M24 25c8 0 13 8 14 19H10c1-11 6-19 14-19z" fill="#7a4df0" /><circle cx="24" cy="21" r="9" fill={W} /><path d="M14 18h20v4c0 3-7 4-10 1-3 3-10 2-10-1z" fill={INK} /><path d="M15 14c0-7 3-9 9-9s9 2 9 9z" fill="#2a2368" /><rect x="6" y="12.500" width="36" height="5" rx="2.500" fill="#2a2368" /><path d="M15 10h18v3.500H15z" fill={MANGO} /></I>);
// ── El dominó ──
export const DobleSeis = pieza('domino', <I><g transform="rotate(20 32 22)"><rect x="24" y="8" width="16" height="30" rx="3.500" fill="#d9d4ee" /><circle cx="32" cy="15" r="2" fill={INK} /><path d="M27 23h10" stroke={INK} strokeWidth="1.800" /></g><g transform="rotate(-12 18 25)"><rect x="8" y="9" width="20" height="34" rx="4" fill={W} /><path d="M11 26h14" stroke={INK} strokeWidth="2" /><g fill={INK}>{[13.5, 18, 22.5, 30, 34.5, 39].map((y) => <g key={y}><circle cx="13.500" cy={y} r="1.900" /><circle cx="22.500" cy={y} r="1.900" /></g>)}</g></g></I>);
// ── El cuadrado ──
/** Las cuatro fichas del parchís, cada una con su color y su dibujo. */
export const CuatroFichas = pieza('parchis', <I>{([[13.5, 13.5, '#ff3f58', 'M0 6C-5 2-6.500-.500-6.500-2.500A3.300 3.300 0 0 1 0-4 3.300 3.300 0 0 1 6.500-2.500C6.500-.500 5 2 0 6z'], [35, 14, '#2f86ff', 'M0-7C3-2.500 4.800-.300 4.800 2A4.800 4.800 0 0 1-4.800 2C-4.800-.300-3-2.500 0-7z'], [13, 35, '#1fa860', 'M0-6a3 3 0 0 1 3 3 3 3 0 1 1 0 6 3 3 0 1 1-6 0 3 3 0 1 1 0-6 3 3 0 0 1 3-3z'], [34.5, 35.5, MANGO, 'M0-6.500 2-2.200 6.600-1.700 3.200 1.500 4.100 6.100 0 3.800-4.100 6.100-3.200 1.500-6.600-1.700-2-2.200z']] as const).map(([x, y, c, d]) => <g key={c} transform={`translate(${x} ${y})`}><circle r="10.200" fill={c} /><circle r="7.700" fill="none" stroke="#ffe08a" strokeWidth="1" /><path d={d} fill={W} transform="scale(.82)" /></g>)}</I>);
export const CuatroCartas = pieza('cuadrado', <I>{([[-24, '#fb4b61', 'M0 4.500C-4 1.500-5.500-.500-5.500-2.500A2.900 2.900 0 0 1 0-3.500 2.900 2.900 0 0 1 5.500-2.500C5.500-.500 4 1.500 0 4.500z'], [-8, INK, 'M0-5C2-2 5-.500 5 2a2.500 2.500 0 0 1-3.800 1.800L2 6h-4l.800-2.200A2.500 2.500 0 0 1-5 2C-5-.500-2-2 0-5z'], [8, '#fb4b61', 'M0-5.500 4.500 0 0 5.500-4.500 0z'], [24, INK, 'M0-5C2-2 5-.500 5 2a2.500 2.500 0 0 1-3.800 1.800L2 6h-4l.800-2.200A2.500 2.500 0 0 1-5 2C-5-.500-2-2 0-5z']] as const).map(([a, c, d]) => <g key={a} transform={`rotate(${a} 24 46)`}><rect x="13" y="8" width="22" height="31" rx="4" fill="#fff" stroke="#c9bfe2" strokeWidth="1.500" /><path d={d} fill={c} transform="translate(24 22) scale(1.200)" /></g>)}</I>);
// ── Damas y ajedrez ──
export const CaballoRey = pieza('ajedrez', <I><path d="M30 6h4v3h3v4h-3v3c5-1 8 1 8 5 0 5-5 8-6 13h-9z" fill={INK} /><path d="M25 40h19v4H25z" fill={INK} /><path d="M9 38c0-9 8-11 7-18-3 3-7 3-9 6-2 2-5 0-4-3 1-4 4-7 6-11 2-3 5-5 9-6l1-4 4 4c8 2 11 11 9 18-1 5 1 9 2 14z" fill={W} /><circle cx="15" cy="14" r="1.900" fill={INK} /><path d="M6 38h29v6H6z" fill={W} /></I>);
export const DosDamas = pieza('damas', <I><circle cx="29" cy="18" r="14.500" fill="#cfc4a4" /><circle cx="29" cy="17" r="14.500" fill="#fff6df" /><circle cx="29" cy="17" r="9" fill="none" stroke="#d9c794" strokeWidth="2.500" /><circle cx="19" cy="31" r="15" fill="#a3122e" /><circle cx="19" cy="29.500" r="15" fill="#fb4b61" /><path d="m10 34-2-10 6 4 5-7 5 7 6-4-2 10z" fill={MANGO} /></I>);
/** El reloj de la mesa, con los minutos que tiene cada quien. */
export const DobleEsfera = ({ m, big }: { m: number; big?: boolean }) => <Pieza k={`reloj${m}`} big={big} plan={<I><rect x="2" y="13" width="44" height="28" rx="10" fill={LILA} /><rect x="2" y="11" width="44" height="28" rx="10" fill={W} /><rect x="9" y="6" width="9" height="6" rx="2" fill="#fb4b61" /><rect x="30" y="8" width="9" height="4" rx="2" fill={MANGO} />{[14, 34].map((x) => <g key={x}><circle cx={x} cy="25" r="9" fill={MANGO} /><circle cx={x} cy="25" r="7" fill={W} /><path d={`M${x} 25v-6M${x} 25l-2.500-5`} stroke={INK} strokeWidth="1.800" strokeLinecap="round" /></g>)}</I>} />;
export const Bandera = () => <I><path d="M13 42V7" fill="none" stroke="currentColor" strokeWidth="5" strokeLinecap="round" /><path d="M15 8.500c6-3.500 11 2.500 21.500-.500 1.300-.4 2.500.600 2 2-1.300 3.500-3 5.500-3 8s1.700 4.500 3 8c.500 1.300-.500 2.300-1.700 2.500C28 30 22 24.500 15 28z" fill="currentColor" stroke="currentColor" strokeWidth="2.500" strokeLinejoin="round" /></I>;
export const Iguales = () => <Sign d="M10 17.500h28M10 30.500h28" w={7} />;
export const Devolver = () => <Sign d="M17.500 9 8.500 18l9 9M9.500 18H28a10.500 10.500 0 0 1 0 21H17" w={6} />;
export const Soplo = () => <Sign d="M6 18h21a6 6 0 1 0-6-6M6 26.500h31a5.500 5.500 0 1 1-5.500 5.500M6 35h15.500a4.500 4.500 0 1 1-4.500 4.500" w={4.800} />;
export const SinFin = () => <Sign d="M24 24c-3.700-5.700-7.200-8.500-11-8.500a8.500 8.500 0 0 0 0 17c3.800 0 7.300-2.800 11-8.500s7.200-8.500 11-8.500a8.500 8.500 0 0 1 0 17c-3.800 0-7.300-2.800-11-8.500z" w={6.500} />;
export const Tijeras = pieza('tijera', <I><path d="M12 5l15 25M36 5 21 30" stroke="#b9bfe6" strokeWidth="6" strokeLinecap="round" /><g fill="none" stroke="#fb4b61" strokeWidth="5"><circle cx="14" cy="36" r="6.500" /><circle cx="34" cy="36" r="6.500" /></g><circle cx="24" cy="25" r="2.600" fill={MANGO} /></I>);
export const Mirilla = pieza('lupa', <I><circle cx="20" cy="20" r="13" fill={W} stroke={MANGO} strokeWidth="6" /><path d="m30 30 11 11" stroke={MANGO} strokeWidth="7" strokeLinecap="round" /></I>);

/** Sin foto, un punto del color del premio basta. */
const premio = (k: string, c: string) => <Pieza k={k} plan={<I><circle cx="24" cy="24" r="17" fill={c} /><path d="M24 13.500l3.200 6.800 7.400.900-5.500 5.100 1.500 7.300-6.600-3.700-6.600 3.700 1.500-7.300-5.500-5.100 7.400-.900z" fill="#fff" /></I>} />;
export const AWARD: Record<Award['icon'], [icon: ReactNode, color: string]> = {
  unicas: [premio('libro', '#2f6bff'), '#2f6bff'], dedo: [premio('basta', CORAL), '#dc2a41'], sola: [premio('lucero', MANGO), '#6a43cf'], letra: [premio('letra', CORAL), '#139257'], inventor: [premio('bombilla', MANGO), '#d0328a'], colmena: [premio('abeja', MANGO), '#2f6bff'],
  lince: [premio('lupa', MANGO), '#2f6bff'], angel: [premio('antifaz_claro', INDIGO), '#6a43cf'], golpe: [premio('impostor', CORAL), '#dc2a41'], corazonada: [premio('rayo', MANGO), '#139257'], sospecha: [premio('prohibido', CORAL), '#d9780a'],
  remate: [premio('domino', INDIGO), '#139257'], muro: [premio('candado', INDIGO), '#dc2a41'], capicua: [premio('lucero', MANGO), '#d9780a'], toctoc: [premio('puerta', CORAL), '#6a43cf'], pesada: [premio('carbon', INK), '#d0328a'],
  dobles: [premio('dado', INDIGO), '#2f6bff'], cuadro: [premio('cuadrado', INDIGO), '#5a2cc9'], grito: [premio('altavoz', MANGO), '#d9780a'], tijera: [premio('tijera', CORAL), '#2f6bff'], nervios: [premio('curita', CORAL), '#139257'], manos: [premio('rayo', MANGO), '#d0328a'], jaque: [premio('ajedrez', CORAL), '#a1264f'], corona: [premio('corona', MANGO), '#d9780a'], cadena: [premio('damas', CORAL), '#2f6bff'],
  acierto: [<Cerebro />, '#2f6bff'], robo: [<Figura k="robo" />, '#6a43cf'], adivino: [<Bola />, '#d0328a'], comer: [<Figura k="comer" />, '#dc2a41'], comido: [<Curita />, '#139257'], fiesta: [<Figura k="fiesta" />, '#d9780a'],
};

// ── Cartas ──
const moneda = (x: number, y: number, r: number) => <g key={`${x}${y}`}><circle cx={x} cy={y + 1.800} r={r} fill="#d98a0b" /><circle cx={x} cy={y} r={r} fill={MANGO} /><circle cx={x} cy={y} r={r * 0.62} fill="#ffe08a" /></g>;
const PLANO: Partial<Record<CardId, ReactNode>> = {
  lluvia: <I><path d="M13 3v8M35 5v6M24 17v7" stroke={LILA} strokeWidth="3.400" strokeLinecap="round" />{moneda(13, 20, 8)}{moneda(35, 19, 7.500)}{moneda(24, 35, 9)}</I>,
  robin: <I><path d="M14 40V14M4.500 21.500 14 11l9.500 10.500" fill="none" stroke="#2cc67c" strokeWidth="7" strokeLinecap="round" strokeLinejoin="round" /><path d="M34 8v26M24.500 26.500 34 37l9.500-10.500" fill="none" stroke={CORAL} strokeWidth="7" strokeLinecap="round" strokeLinejoin="round" /></I>,
  terremoto: (
    <I>
      <path d="M8 9h17l-5 9 7 6-8 8 5 9H8a4 4 0 0 1-4-4V13a4 4 0 0 1 4-4z" fill="#8f8cf5" transform="rotate(-5 14 24)" /><path d="M29 7h11a4 4 0 0 1 4 4v24a4 4 0 0 1-4 4H28l-5-9 8-8-7-6z" fill="#5a56dd" transform="rotate(5 34 24)" />
      <path d="M26 4l-4 13 7 6-8 8 4 13" fill="none" stroke={MANGO} strokeWidth="3.600" strokeLinecap="round" strokeLinejoin="round" />
    </I>
  ),
  marea: <I><path d="M2.500 33C6 14 18 5 30 6.500c9 1.200 13.500 9 10 15.500-2.500-4.500-8.500-5-11-1-3 5 .500 11.500 17 12V40a4 4 0 0 1-4 4h-36a4 4 0 0 1-3.500-4z" fill="#2f8fff" /><path d="M2.500 37c5-3.500 9-3.500 14 0s9 3.500 14 0 10-3.500 15 0v3a4 4 0 0 1-4 4H6a4 4 0 0 1-3.500-4z" fill="#1560c9" /><path d="M8 24c4-8 11-13 20-12.500" fill="none" stroke="#bfe0ff" strokeWidth="3.600" strokeLinecap="round" /></I>,
  taxi: (
    <I>
      <rect x="18" y="4" width="12" height="7" rx="2.500" fill={W} /><path d="M13 10h22a4 4 0 0 1 3.800 2.700L42 22c2 .600 3.500 2.300 3.500 4.500V36a2.500 2.500 0 0 1-2.500 2.500H5A2.500 2.500 0 0 1 2.500 36v-9.500C2.500 24.300 4 22.600 6 22l3.200-9.300A4 4 0 0 1 13 10z" fill={MANGO} />
      <path d="M14 14h20l2.700 8H11.300z" fill="#2b2a8c" /><path d="M14 14h9l-4 8h-7.700z" fill="#6f9dff" /><path d="M2.500 28.500h43v4h-43z" fill={INK} /><path d="M6 28.500h5v4H6zM16 28.500h5v4h-5zM27 28.500h5v4h-5zM37 28.500h5v4h-5z" fill={W} />
      <rect x="6" y="37" width="8.500" height="8" rx="3" fill={INK} /><rect x="33.500" y="37" width="8.500" height="8" rx="3" fill={INK} />
    </I>
  ),
  cumple: (
    <I>
      <path d="M13 11v8M24 9v10M35 11v8" stroke="#8fd3ff" strokeWidth="4" strokeLinecap="round" /><g fill={MANGO}><ellipse cx="13" cy="6" rx="2.600" ry="3.600" /><ellipse cx="24" cy="4" rx="2.600" ry="3.600" /><ellipse cx="35" cy="6" rx="2.600" ry="3.600" /></g>
      <path d="M9 18h30a4 4 0 0 1 4 4v20H5V22a4 4 0 0 1 4-4z" fill="#ff8fb0" /><path d="M5 28c3.200 4.500 6.300 4.500 9.500 0 3.200 4.500 6.300 4.500 9.500 0 3.200 4.500 6.300 4.500 9.500 0 3.200 4.500 6.300 4.500 9.500 0v-6a4 4 0 0 0-4-4H9a4 4 0 0 0-4 4z" fill={W} /><rect x="2" y="40" width="44" height="5" rx="2.500" fill={LILA} />
    </I>
  ),
  invita: (
    <I>
      {moneda(33, 11, 7.500)}{moneda(20, 8.500, 6.500)}
      <path d="M8 16h31a4.500 4.500 0 0 1 4.500 4.500V39a4.500 4.500 0 0 1-4.500 4.500H8A4.500 4.500 0 0 1 3.500 39V20.500A4.500 4.500 0 0 1 8 16z" fill="#7a4df0" /><path d="M3.500 27h40v12a4.500 4.500 0 0 1-4.500 4.500H8A4.500 4.500 0 0 1 3.500 39z" fill="#5a30c9" /><path d="M46 24H34a5.500 5.500 0 0 0 0 11h12z" fill="#a988ff" /><circle cx="35" cy="29.500" r="2.600" fill={INK} />
    </I>
  ),
};
/** El dibujo de cada carta. */
export const CardArt = ({ id }: { id: CardId }) => (id === 'escudos' ? <Figura k="escudo" big /> : id === 'fiesta' ? <Figura k="fiesta" big /> : id === 'bote' ? <Bote big /> : <Pieza k={id} big plan={PLANO[id]} />);
