import type { ReactNode, SVGProps } from 'react';
import { Pieza, pieza } from './Horno.tsx';

/*
 * Los iconos de Sabichoso. Los objetos son piezas en 3D (`Horno.tsx`); debajo de cada una queda su dibujo plano, para
 * los teléfonos que no abren la foto: rejilla de 48, formas llenas, sin contornos, la luz arriba a la izquierda.
 * Los que son un signo van en `currentColor`.
 */
export const I = ({ children, ...p }: SVGProps<SVGSVGElement> & { children: ReactNode }) => <svg className="ico" viewBox="0 0 48 48" aria-hidden focusable="false" {...p}>{children}</svg>;

const INK = '#1b1540';

/** Jugar: un dado de verdad, con sus tres caras. */
export const Dado = pieza('dado', (
  <I>
    <g className="rodillo">
      <path d="M24 23.500 41.500 14v18.500L24 42.500z" fill="#aea7e6" stroke="#aea7e6" strokeWidth="4" strokeLinejoin="round" />
      <path d="M6.500 14 24 23.500v19L6.500 32.500z" fill="#dedaf8" stroke="#dedaf8" strokeWidth="4" strokeLinejoin="round" />
      <path d="M24 5 41.500 14 24 23.500 6.500 14z" fill="#fff" stroke="#fff" strokeWidth="4" strokeLinejoin="round" />
      <circle cx=".5" cy=".5" r=".2" fill="#ff4f64" transform="matrix(17.500 9 -17.500 9.500 24 5)" />
      <g fill={INK}><g transform="matrix(17.500 9.500 0 18.700 6.500 14)"><circle cx=".28" cy=".27" r=".135" /><circle cx=".72" cy=".73" r=".135" /></g>
        <g transform="matrix(17.500 -9.500 0 18.700 24 23.500)"><circle cx=".24" cy=".77" r=".125" /><circle cx=".5" cy=".5" r=".125" /><circle cx=".76" cy=".23" r=".125" /></g></g>
    </g>
  </I>
), 'rueda');

const pawn = (base: string, dark: string, light: string) => (
  <>
    <path d="M0-3.500C-3.200 5-8.700 9.500-9.700 16.200-10.300 20.600-5.500 22 0 22s10.300-1.400 9.700-5.800C8.700 9.500 3.200 5 0-3.500z" fill={base} />
    <path d="M0-3.500C3.200 5 8.700 9.500 9.700 16.200 10.300 20.600 5.500 22 0 22c5-3.500 3.500-15 0-25.500z" fill={dark} />
    <ellipse cy="1.300" rx="6" ry="2.500" fill={dark} />
    <circle cy="-7.500" r="8.300" fill={base} /><path d="M3.200-15.150A8.300 8.300 0 0 1-2.500.420 10.500 10.500 0 0 0 3.200-15.150z" fill={dark} />
    <ellipse cx="-3" cy="-10.300" rx="2.700" ry="1.900" fill={light} transform="rotate(-32 -3 -10.300)" />
  </>
);
/** Amistades: dos fichas del tablero, codo con codo. */
export const Fichas = pieza('fichas', (
  <I><g transform="translate(33.500 21.500) scale(.86)"><g className="f2">{pawn('#38a1ff', '#1c74dd', '#c4e4ff')}</g></g><g transform="translate(16.500 20.500)"><g className="f1">{pawn('#ff6675', '#dc3a55', '#ffd2d6')}</g></g></I>
), 'salto');

/** Chats. */
export const Globo = pieza('globo', (
  <I>
    <g className="habla">
      <path d="M18 9.500h12c8.800 0 15 5.700 15 13.700S38.800 37 30 37h-7.600l-9.200 7.200c-1.400 1.100-3.200 0-2.900-1.700l1.300-6.900C6.200 33.400 3 29 3 23.200 3 15.200 9.200 9.500 18 9.500z" fill="#139257" />
      <path d="M18 5h12c8.800 0 15 5.700 15 13.700S38.800 32.500 30 32.500h-7.600l-9.200 7.200c-1.400 1.100-3.200 0-2.900-1.700l1.300-6.900C6.200 28.900 3 24.500 3 18.700 3 10.700 9.200 5 18 5z" fill="#2cc67c" />
      <path d="M8.500 15.500C10 11.500 13.500 9.300 18.500 9.200" fill="none" stroke="#a6f0c9" strokeWidth="3" strokeLinecap="round" />
      <g fill="#fff"><circle className="p1" cx="14.500" cy="19" r="3.200" /><circle className="p2" cx="24" cy="19" r="3.200" /><circle className="p3" cx="33.500" cy="19" r="3.200" /></g>
    </g>
  </I>
), 'charla');

/** Entrar con un código: el boleto de la sala. */
export const Boleto = pieza('boleto', (
  <I>
    <g transform="rotate(-13 24 24)">
      <path d="M8.500 14h31a5 5 0 0 1 5 5v3a4.600 4.600 0 0 0 0 9.200v3a5 5 0 0 1-5 5h-31a5 5 0 0 1-5-5v-3a4.600 4.600 0 0 0 0-9.200v-3a5 5 0 0 1 5-5z" fill="#d98a0b" />
      <path d="M8.500 10.500h31a5 5 0 0 1 5 5v3a4.600 4.600 0 0 0 0 9.200v3a5 5 0 0 1-5 5h-31a5 5 0 0 1-5-5v-3a4.600 4.600 0 0 0 0-9.200v-3a5 5 0 0 1 5-5z" fill="#ffc42e" />
      <path d="M8.500 13.200h22" stroke="#ffe59a" strokeWidth="2.400" strokeLinecap="round" />
      <path d="M33.500 13.500v19.500" stroke={INK} strokeWidth="2.800" strokeLinecap="round" strokeDasharray=".1 4.850" />
      <path d="M19 15.300l2.500 5.200 5.700.700-4.200 3.900 1.100 5.700-5.100-2.800-5.100 2.800 1.100-5.700-4.200-3.900 5.700-.700z" fill="#ff4f64" stroke="#ff4f64" strokeWidth="1.600" strokeLinejoin="round" />
    </g>
  </I>
));

/** Quien manda en la sala, y quien va delante: oro labrado, para que no desentone sobre un marco. */
export const Corona = ({ className = 'corona', big }: { className?: string; big?: boolean }) => <Pieza k="corona" className={className} big={big} plan={(
  <svg className="ico corona" viewBox="0 0 48 48" aria-hidden focusable="false">
    <defs>
      <linearGradient id="oro-corona" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#fff3bf" /><stop offset=".34" stopColor="#ffd257" /><stop offset=".74" stopColor="#f0a01c" /><stop offset="1" stopColor="#c47409" /></linearGradient>
      <linearGradient id="oro-cinta"><stop offset="0" stopColor="#b96a08" /><stop offset=".2" stopColor="#ffd75f" /><stop offset=".36" stopColor="#fff6cf" /><stop offset=".56" stopColor="#f5ab25" /><stop offset="1" stopColor="#a35a06" /></linearGradient>
      <radialGradient id="oro-bola" cx=".5" cy=".5" r=".52" fx=".34" fy=".27"><stop offset="0" stopColor="#fff" /><stop offset=".22" stopColor="#ffe795" /><stop offset=".6" stopColor="#f5ab25" /><stop offset="1" stopColor="#a35a06" /></radialGradient>
      <radialGradient id="oro-rubi" cx=".62" cy=".7" r=".72"><stop offset="0" stopColor="#ffa3ae" /><stop offset=".45" stopColor="#e6284a" /><stop offset="1" stopColor="#7d0a22" /></radialGradient>
    </defs>
    <path d="M6 17.500l9.500 7L24 10l8.500 14.500 9.500-7-3.300 21.300A3.500 3.500 0 0 1 35.200 42H12.800a3.500 3.500 0 0 1-3.500-3.200z" fill={INK} stroke={INK} strokeWidth="6.400" strokeLinejoin="round" /><g fill={INK}><circle cx="6" cy="15" r="6.300" /><circle cx="24" cy="8" r="6.900" /><circle cx="42" cy="15" r="6.300" /></g>
    <path d="M6 17.500l9.500 7L24 10l8.500 14.500 9.500-7-3.300 21.300A3.500 3.500 0 0 1 35.200 42H12.800a3.500 3.500 0 0 1-3.500-3.200z" fill="url(#oro-corona)" stroke="url(#oro-corona)" strokeWidth="2" strokeLinejoin="round" />
    <path d="M6 17.500l9.500 7-4.300 9.500-2.700-.300zM24 10l8.500 14.500-3.500 8.500H24zM42 17.500l-2.500 16.200h-4.700z" fill="#a35a06" opacity=".3" />
    <path d="M8.700 33.400q15.300 3 30.600 0l-.8 5.900A3.300 3.300 0 0 1 35.200 42H12.800a3.300 3.300 0 0 1-3.300-2.700z" fill="url(#oro-cinta)" stroke="#7a4303" strokeWidth=".9" strokeLinejoin="round" />
    <circle cx="6" cy="15" r="3.500" fill="url(#oro-bola)" /><circle cx="24" cy="8" r="4.100" fill="url(#oro-bola)" /><circle cx="42" cy="15" r="3.500" fill="url(#oro-bola)" />
    <circle cx="24" cy="37" r="4" fill="url(#oro-bola)" /><circle cx="24" cy="37" r="2.900" fill="url(#oro-rubi)" /><circle cx="23" cy="35.900" r=".8" fill="#fff" opacity=".9" />
    <circle cx="14.300" cy="37.300" r="1.900" fill="#17a868" stroke="#7a4303" strokeWidth=".7" /><circle cx="33.700" cy="37.300" r="1.900" fill="#17a868" stroke="#7a4303" strokeWidth=".7" />
  </svg>
)} />;

/** Mandar. */
export const Avion = pieza('avion', (
  <I><path d="M44 5 4.500 19.500a1.500 1.500 0 0 0 0 2.800L17 27.500z" fill="#fff" stroke="#fff" strokeWidth="3" strokeLinejoin="round" /><path d="M44 5 17 27.500l3 13.200c.300 1.300 2 1.600 2.700.500L44 5z" fill="#cfcaf3" stroke="#cfcaf3" strokeWidth="3" strokeLinejoin="round" /><path d="M44 5 23.500 30.500l9.700 5.200c.800.400 1.800 0 2.100-.900L44 5z" fill="#fff" stroke="#fff" strokeWidth="3" strokeLinejoin="round" /></I>
));

/** Esta pantalla es la TV. */
export const Tele = pieza('tele', (
  <I><path d="M16 4.500 24 13l8-8.500" fill="none" stroke="#cfcaf3" strokeWidth="4" strokeLinecap="round" strokeLinejoin="round" /><rect x="3" y="13" width="42" height="30" rx="8" fill="#cfcaf3" /><rect x="3" y="11" width="42" height="29.500" rx="8" fill="#fff" /><rect x="8" y="16" width="25" height="19.500" rx="5" fill="#2f6bff" /><path d="M8 27 19.500 16H28L9.500 34.500A5 5 0 0 1 8 31z" fill="#7fb0ff" /><circle cx="39" cy="20.500" r="2.800" fill="#ff4f64" /><circle cx="39" cy="28.500" r="2.800" fill="#ffc42e" /></I>
));

export const Camara = pieza('camara', (
  <I><path d="M16.500 10.500 19 7a3 3 0 0 1 2.500-1.300h5A3 3 0 0 1 29 7l2.500 3.500H38a6.500 6.500 0 0 1 6.500 6.500v18.500A6.500 6.500 0 0 1 38 42H10a6.500 6.500 0 0 1-6.500-6.500V17a6.500 6.500 0 0 1 6.500-6.500z" fill="#2b2a8c" /><path d="M3.500 17A6.500 6.500 0 0 1 10 10.500h28a6.500 6.500 0 0 1 6.500 6.500v2h-41z" fill="#4644b4" /><circle cx="24" cy="26" r="11" fill="#fff" /><circle cx="24" cy="26" r="7.500" fill="#38a1ff" /><path d="M24 18.500a7.500 7.500 0 0 1 0 15z" fill="#1c74dd" /><circle cx="21" cy="23" r="2.200" fill="#fff" /><circle cx="38" cy="16" r="2.300" fill="#ffc42e" /></I>
));

/** Cambiar algo. */
export const Lapiz = pieza('lapiz', (
  <I><g transform="rotate(45 24 24)"><path d="M18 2.500h12a3 3 0 0 1 3 3V11H15V5.500a3 3 0 0 1 3-3z" fill="#ff6675" /><path d="M24 2.500h6a3 3 0 0 1 3 3V11h-9z" fill="#dc3a55" /><path d="M15 9.500h18V15H15z" fill="#fff" /><path d="M15 14h9v20h-9z" fill="#ffc42e" /><path d="M24 14h9v20h-9z" fill="#eda312" /><path d="M15 34h18l-9 13.500z" fill="#ffe9b5" /><path d="M20.200 41.800h7.600L24 47.500z" fill={INK} stroke={INK} strokeWidth="1.500" strokeLinejoin="round" /></g></I>
));

export const Campana = pieza('campana', (
  <I><path d="M17 38h14a7 7 0 0 1-14 0z" fill="#d98a0b" /><circle cx="24" cy="6.500" r="3.500" fill="#eda312" /><path d="M24 6c8.500 0 13 6 13 14 0 8.500 2 11.500 5 14.500 1.500 1.600.500 4.500-2 4.500H8c-2.500 0-3.500-2.900-2-4.500 3-3 5-6 5-14.500C11 12 15.500 6 24 6z" fill="#ffc42e" /><path d="M24 6c8.500 0 13 6 13 14 0 8.500 2 11.500 5 14.500 1.500 1.600.500 4.500-2 4.500H27c4-7 5-22-3-33z" fill="#eda312" /><path d="M17 14.500c1.200-2.400 3-3.700 5.500-4" fill="none" stroke="#fff0bd" strokeWidth="3" strokeLinecap="round" /></I>
));

/** La ruleta que elige a quién le toca. */
export const Ruleta = pieza('ruleta', (
  <I>
    <circle cx="24" cy="27" r="19.500" fill="#120d30" /><circle cx="24" cy="25" r="19.500" fill="#fff" />
    <g className="gira">{['#ff6675', '#ffc42e', '#2cc67c', '#38a1ff', '#7a4df0', '#ff9a3d'].map((c, i) => <path key={c} d="M24 25V9A16 16 0 0 1 37.860 17z" fill={c} transform={`rotate(${i * 60} 24 25)`} />)}</g>
    <circle cx="24" cy="25" r="5.500" fill={INK} /><circle cx="24" cy="25" r="2.500" fill="#fff" /><path d="M24 14.500 18.500 3.500h11z" fill={INK} stroke={INK} strokeWidth="3" strokeLinejoin="round" />
  </I>
), 'giro');
/** Fichas de apostar. */
export const Apuesta = pieza('apuesta', (
  <I>
    {[[25, 33, '#1c74dd', '#38a1ff'], [22, 25, '#dc3a55', '#ff6675'], [25, 17, '#d98a0b', '#ffc42e']].map(([x, y, d, c]) => (
      <g key={y} transform={`translate(${x} ${y})`}><path d="M-19 0a19 8.500 0 0 0 38 0v5.500a19 8.500 0 0 1-38 0z" fill={d as string} /><ellipse rx="19" ry="8.500" fill={c as string} /><ellipse rx="19" ry="8.500" fill="none" stroke="#fff" strokeWidth="3.500" strokeDasharray="8 9.900" transform="scale(.9 .88)" /><ellipse rx="10" ry="4.200" fill="#fff" opacity=".92" /></g>
    ))}
  </I>
));
/** El bote. */
export const Bote = pieza('bote', (
  <I>
    <g><circle cx="16" cy="13" r="7.500" fill="#d98a0b" /><circle cx="16" cy="12" r="7.500" fill="#ffc42e" /><circle cx="33" cy="12" r="7" fill="#d98a0b" /><circle cx="33" cy="11" r="7" fill="#ffd65c" /><circle cx="24.500" cy="8.500" r="6.500" fill="#ffc42e" /><circle cx="24.500" cy="8.500" r="3" fill="#fff0bd" /></g>
    <path d="M9 18h30c5 6 6 12 3.500 18C40.500 41 36 44 24 44S7.500 41 5.500 36C3 30 4 24 9 18z" fill="#7a4df0" /><path d="M39 18c5 6 6 12 3.500 18C40.500 41 36 44 24 44c10-4 14-15 9-26z" fill="#5a30c9" />
    <rect x="6" y="14.500" width="36" height="8" rx="4" fill="#a988ff" /><path d="M24 27.500l1.900 3.900 4.300.600-3.100 3 .700 4.300-3.800-2-3.800 2 .700-4.300-3.100-3 4.300-.600z" fill="#ffc42e" stroke="#ffc42e" strokeWidth="1.500" strokeLinejoin="round" />
  </I>
));
export const Trofeo = pieza('trofeo', (
  <I>
    <path d="M12 9H5.500c-1 9 3 14.500 10 15.500M36 9h6.500c1 9-3 14.500-10 15.500" fill="none" stroke="#eda312" strokeWidth="4.500" strokeLinecap="round" strokeLinejoin="round" />
    <path d="M20 28h8v9h-8z" fill="#d98a0b" /><path d="M11 5h26v11c0 9-5.500 15-13 15S11 25 11 16z" fill="#ffc42e" /><path d="M37 5v11c0 9-5.500 15-13 15 6-6 7.500-16 5.500-26z" fill="#eda312" />
    <path d="M16 10v6.500c0 2.500.700 4.700 1.800 6.500" fill="none" stroke="#fff0bd" strokeWidth="3" strokeLinecap="round" /><rect x="12" y="36" width="24" height="8.500" rx="3.500" fill={INK} /><rect x="12" y="36" width="24" height="4" rx="2" fill="#4b4391" />
  </I>
));

// ── Signos: van del color del texto ──
export const Sign = ({ d, w = 6.500 }: { d: string; w?: number }) => <I><path d={d} fill="none" stroke="currentColor" strokeWidth={w} strokeLinecap="round" strokeLinejoin="round" /></I>;
export const Volver = () => <Sign d="M40 24H10M22.500 10.500 9 24l13.500 13.500" />;
export const Cerrar = () => <Sign d="M12.500 12.500l23 23M35.500 12.500l-23 23" w={7} />;
export const Mas = () => <Sign d="M24 10v28M10 24h28" w={7} />;
export const Listo = () => <Sign d="M9 25.500 19.500 36 39.500 13" w={7.500} />;
export const Ayuda = () => <I><path d="M15.500 17.500c0-5 3.600-8.500 8.700-8.500 5 0 8.800 3.200 8.800 7.700 0 6.300-8.500 6.800-8.500 13.300" fill="none" stroke="currentColor" strokeWidth="7" strokeLinecap="round" strokeLinejoin="round" /><circle cx="24.500" cy="40.500" r="4.300" fill="currentColor" /></I>;
export const Jugar = () => <I><path d="M16 11.500v25L37.500 24z" fill="currentColor" stroke="currentColor" strokeWidth="7" strokeLinejoin="round" /></I>;
