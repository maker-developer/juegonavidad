import { createContext, memo, useContext, type ReactNode } from 'react';
import { Pieza } from './Horno.tsx';
import { Dado, I } from './Iconos.tsx';
import './emociones.css';

/*
 * Las reacciones y los dibujos de Ojo vivo. Por la red viaja el emoji de siempre y aquí se le pone nuestra cara,
 * así se ven igual en todos los teléfonos y en la TV. Quietas por defecto; dentro de `.vive` se mueven.
 */
const INK = '#1b1540';
const VINO = '#7a1836';
/** Al volar pasan por encima de cualquier color: llevan un borde blanco, como una pegatina. */
const Borde = createContext(false);
const E = ({ children, className }: { children: ReactNode; className: string }) => (
  <I className={className}>{useContext(Borde) && <g stroke="#fff" strokeWidth="6.500" strokeLinejoin="round">{children}</g>}{children}</I>
);
const espejo = 'matrix(-1 0 0 1 48 0)';
/** Lo mismo a los dos lados: todo es simétrico. */
const Par = ({ children }: { children: ReactNode }) => <>{children}<g transform={espejo}>{children}</g></>;
const Cara = ({ base = '#ffc42e', borde = '#e58a0a', luz = '#ffeaa3' }: { base?: string; borde?: string; luz?: string }) => (
  <><circle cx="24" cy="26" r="19.500" fill={borde} /><circle cx="24" cy="24" r="19.500" fill={base} /><path d="M9 18.500C11.200 12.600 15.800 8.900 21.500 8" fill="none" stroke={luz} strokeWidth="3.600" strokeLinecap="round" /></>
);
const trazo = { fill: 'none', stroke: INK, strokeWidth: 3.6, strokeLinecap: 'round' as const, strokeLinejoin: 'round' as const };

const Risa = () => (
  <E className="emo risa">
    <g className="todo">
      <Cara />
      <Par><ellipse cx="10.800" cy="28.500" rx="3.600" ry="2.500" fill="#ff9a3d" /><path d="M11 21.500c1.300-4.600 7.700-4.600 9 0" {...trazo} /></Par>
      <g className="boca"><path d="M13.400 26.500h21.200c1 0 1.700.900 1.600 1.900C35.400 34.900 30.400 39.600 24 39.600S12.600 34.900 11.800 28.400c-.100-1 .600-1.900 1.600-1.900z" fill={VINO} /><path d="M14.600 26.500h18.800v1.500a2.500 2.500 0 0 1-2.500 2.500H17.100a2.500 2.500 0 0 1-2.500-2.500z" fill="#fff" /><path d="M16.700 36.100c2.200-3 12.400-3 14.600 0-1.900 2.200-4.400 3.500-7.300 3.500s-5.400-1.300-7.300-3.500z" fill="#ff5a6b" /></g>
    </g>
    <Par><g className="lagrima"><path d="M9.800 21.200C5 22.600.400 26.700 1.200 31.500c.700 4 6.200 4.800 8.400 1.400 1.900-2.900 1.300-7.800.200-11.700z" fill="#38a8ff" /><path d="M4.300 30.800c-.200-1.700.700-3.200 2.100-4.500" fill="none" stroke="#c9ecff" strokeWidth="2" strokeLinecap="round" /></g></Par>
  </E>
);

const Palmas = () => (
  <E className="emo palmas">
    <Par>
      <g className="mano"><g transform="rotate(7 12 46)">
        <rect x="4.500" y="13.500" width="8.500" height="22" rx="4.250" fill="#d97f08" /><rect x="7.200" y="10.800" width="8.500" height="24" rx="4.250" fill="#f0a01a" /><rect x="10.200" y="8.500" width="9" height="26" rx="4.500" fill="#ffc42e" />
        <path d="M7 24h12.200v9.500a5 5 0 0 1-5 5H12a5 5 0 0 1-5-5z" fill="#ffc42e" /><rect x="14" y="19.500" width="7.400" height="14.500" rx="3.700" fill="#ffe08a" transform="rotate(-16 17.700 27)" />
        <rect x="4.300" y="35.500" width="16.400" height="10" rx="4" fill="#c42848" /><rect x="4.300" y="34" width="16.400" height="9.500" rx="4" fill="#ff5a6b" />
      </g></g>
    </Par>
    <path className="chispas" d="M24 1.800v4.400M15.300 3.400l2 3.900M32.700 3.400l-2 3.900" fill="none" stroke="#ffe08a" strokeWidth="3" strokeLinecap="round" />
  </E>
);

const Fuego = () => (
  <E className="emo fuego">
    <g className="llama">
      <path d="M25 1.500C26 10 37.500 14.500 39.700 26 42 37.500 34 46.500 24 46.500S6.500 38.500 8.300 27.500c.900-5.300 4.300-8 5.200-12.700 3 1.700 5 4 5.500 7C22.700 17.500 26 10.500 25 1.500z" fill="#ff5a3c" />
      <path d="M25 1.500C26 10 37.500 14.500 39.700 26 42 37.500 34 46.500 24 46.500c9-3.500 11.500-12 8.500-20C30 19.500 25.500 16 25 1.500z" fill="#d93440" />
      <g className="llama2"><path d="M25 19.500c.800 6 8.300 8.300 8.300 16.200 0 6-4.100 9.800-9.300 9.800s-9.300-3.800-9.300-9.500c0-4.700 3.300-6.500 3.900-10.200 2 1 3.200 2.300 3.700 4 1.900-2.600 2.800-6.200 2.700-10.300z" fill="#ffb822" /><path d="M24.200 32c2.700 3.200 4.500 5.300 4.500 8a4.700 4.700 0 0 1-9.400 0c0-2.700 2.200-4.800 4.900-8z" fill="#fff3bf" /></g>
    </g>
  </E>
);

const Susto = () => (
  <E className="emo susto">
    <g className="todo">
      <ellipse cx="24" cy="25.500" rx="17" ry="21" fill="#3f78d8" /><ellipse cx="24" cy="23.500" rx="17" ry="21" fill="#8cc0ff" /><path d="M11 17.500C12.600 11 16.600 6.600 21.700 5.500" fill="none" stroke="#dbecff" strokeWidth="3.400" strokeLinecap="round" />
      <Par><path d="M12.600 11.700c1.900-1.700 4.400-2.300 6.700-1.700" fill="none" stroke="#2c5cb5" strokeWidth="3" strokeLinecap="round" /><g className="ojo"><circle cx="16.600" cy="18.700" r="5.500" fill="#fff" /><circle cx="17" cy="19" r="2.300" fill={INK} /></g></Par>
      <g className="boca"><ellipse cx="24" cy="33.500" rx="5.200" ry="7.200" fill={VINO} /><path d="M19.900 37.900c1.700-2.300 6.500-2.300 8.200 0-.900 1.800-2.400 2.800-4.100 2.800s-3.200-1-4.100-2.800z" fill="#ff5a6b" /></g>
    </g>
    <Par><g className="mejilla"><path d="M3.600 28.200c-.600-2.500 2.800-3.700 4-1.300l.500 1.100.600-3.400c.500-2.800 4.500-2.300 4.300.500l-.100 2.600c1.900-1.900 4.600-.200 3.700 2.200l-3.300 9.500C12 43.500 9.500 46 6.200 46c-2.600 0-4.400-1.700-4.200-4.300.300-4.500 2.800-7.800 1.600-13.500z" fill="#d3e7ff" /><path d="M3.300 37.500C2.600 39 2.100 40.300 2 41.700 1.800 44.300 3.600 46 6.200 46c3.300 0 5.800-2.500 7.100-6.300l.700-2c-2.600 3.700-7.400 4.400-10.700-.200z" fill="#9cc4f7" /></g></Par>
  </E>
);

const Payaso = () => (
  <E className="emo payaso">
    <g className="todo">
      <Par><g className="pelo"><circle cx="7.500" cy="26.500" r="6" fill="#c42848" /><circle cx="6.500" cy="19.500" r="5.800" fill="#e23a58" /><circle cx="10.500" cy="13.500" r="5.600" fill="#ff5a6b" /></g></Par>
      <path d="M17 11.500 24 .8l7 10.700c-4.300 2.600-9.700 2.600-14 0z" fill="#7a4df0" /><path d="M24 .8l7 10.700c-2 1.200-4.300 1.900-6.600 2z" fill="#5a30c8" /><circle cx="24" cy="2.300" r="2.700" fill="#ffc42e" />
      <circle cx="24" cy="28" r="17" fill="#dcb9a0" /><circle cx="24" cy="26.300" r="17" fill="#fff5e8" />
      <Par><path d="M16.700 13.800l3.500 7.400-3.500 7.400-3.500-7.400z" fill="#38a1ff" /><circle cx="16.700" cy="21.200" r="2.900" fill={INK} /><circle cx="17.700" cy="20.100" r="1" fill="#fff" /><circle cx="11.200" cy="29" r="2.500" fill="#ffb3ba" /></Par>
      <path d="M12.200 31.200c-1.400-.700-2.600.600-1.900 2 2.300 4.900 7.500 8 13.700 8s11.400-3.100 13.700-8c.700-1.400-.500-2.700-1.900-2-7.300 3.500-16.300 3.500-23.600 0z" fill="#ff3b52" /><path d="M15.500 35.600c5.200 2.500 11.800 2.500 17 0" fill="none" stroke={VINO} strokeWidth="2.200" strokeLinecap="round" />
      <g className="nariz"><circle cx="24" cy="27.700" r="4.900" fill="#c42040" /><circle cx="24" cy="26.900" r="4.900" fill="#ff3b52" /><circle cx="22.300" cy="25.200" r="1.500" fill="#ffc9ce" /></g>
    </g>
  </E>
);

const pecho = 'M24 43C10.500 34 3 26 3 16.700 3 9.800 8 5 14.200 5 18.300 5 21.900 7 24 10.500 26.100 7 29.700 5 33.800 5 40 5 45 9.800 45 16.700 45 26 37.500 34 24 43z';
const Amor = () => (
  <E className="emo amor">
    <g className="todo"><path d={pecho} fill="#b3203c" transform="translate(0 2.500)" /><path d={pecho} fill="#ff4b60" /><path d="M24 43C37.500 34 45 26 45 16.700 45 12 42.600 8.200 39.100 6.300 42.500 17.500 36.500 31 24 43z" fill="#e2314c" /><path d="M9.500 17c-.200-3.600 2.200-6 5.500-6" fill="none" stroke="#ffc9ce" strokeWidth="4" strokeLinecap="round" /></g>
  </E>
);

const Pena = () => (
  <E className="emo pena">
    <g className="todo">
      <Cara />
      <Par><path d="M11 17.200c1.800-2.800 4.700-4.200 7.900-4" fill="none" stroke="#c26a00" strokeWidth="3.200" strokeLinecap="round" /><ellipse cx="16.500" cy="22.800" rx="3.200" ry="4" fill={INK} /><circle cx="17.700" cy="21.200" r="1.300" fill="#fff" /></Par>
      <path d="M17.300 36c1.700-4.300 11.700-4.300 13.400 0" {...trazo} />
    </g>
    <g className="gotea"><path d="M12.300 26.500c3.300 4.300 5 6.500 5 9.500a5 5 0 0 1-10 0c0-3 1.700-5.200 5-9.500z" fill="#38a8ff" /><path d="M10.300 36c0-1.500.500-2.700 1.400-4" fill="none" stroke="#c9ecff" strokeWidth="2" strokeLinecap="round" /></g>
  </E>
);

// ── Los dibujos de Ojo vivo: cada uno con su color, para que se distingan de lejos ──
const Manzana = () => (
  <E className="emo">
    <path d="M24 14.500C17.500 9 5.500 12 5.500 25.500c0 11 8 20 13.800 20 2 0 3-.900 4.700-.900s2.700.900 4.700.900c5.800 0 13.800-9 13.800-20C42.500 12 30.500 9 24 14.500z" fill="#f0405a" /><path d="M35.500 13.200C38 25 34 38 25.300 44.700c1.100.200 2 .800 3.400.800 5.800 0 13.800-9 13.800-20 0-6.500-2.800-10.600-7-12.300z" fill="#c42848" />
    <path d="M11 24c.2-3.800 2-6 5-6.700" fill="none" stroke="#ffc2c8" strokeWidth="3.600" strokeLinecap="round" /><path d="M24 15.500c-.200-4.500 1-7.500 3.300-10.500" fill="none" stroke="#7a4a1e" strokeWidth="3.600" strokeLinecap="round" /><path d="M27.500 10.500C30 3.500 36.500 1.500 41.500 3 40.500 10 34 13.500 27.500 10.500z" fill="#2cc67c" />
  </E>
);
const estrella = 'M24 6.500l5.300 11 12 1.600-8.800 8.300 2.200 12L24 33.500l-10.700 5.900 2.200-12-8.800-8.300 12-1.600z';
const Estrella = () => <E className="emo"><path d={estrella} fill="#d98a0b" stroke="#d98a0b" strokeWidth="6" strokeLinejoin="round" transform="translate(0 2.500)" /><path d={estrella} fill="#ffc42e" stroke="#ffc42e" strokeWidth="6" strokeLinejoin="round" /><path d="M13.500 20.500l7-1.200 3-6" fill="none" stroke="#fff0b8" strokeWidth="3.200" strokeLinecap="round" strokeLinejoin="round" /></E>;
const Pez = () => (
  <E className="emo">
    <path d="M17 14C20 6.500 27 4.500 33 6.500c-1.700 3-2.500 6-3 9.500z" fill="#ff9a3d" /><path d="M20 35c1.500 4.500 5 7 9.500 7-.800-2.800-1-5.500-.500-8z" fill="#e87a18" />
    <path d="M3 25c5-11 15.500-14.500 24-13 5.200 1 9 4.500 11.200 8L45 14.200c1.300 6.500 1.300 15.100 0 21.600L38.200 30c-2.700 4.500-7 8-12.200 8.500C17.500 39.500 7.500 36 3 25z" fill="#38a1ff" /><path d="M3 25c4.500 11 14.500 14.500 23 13.500 5.200-.500 9.500-4 12.200-8.500l6.800 5.800c.7-3.500 1-7.200 1-10.800H38C31 31.500 14 32 3 25z" fill="#1c74dd" />
    <path d="M20.500 16.500c3.500 4.500 3.500 12.500 0 17" fill="none" stroke="#c4e4ff" strokeWidth="3" strokeLinecap="round" /><circle cx="12.800" cy="22" r="3.900" fill="#fff" /><circle cx="12.500" cy="22.300" r="2.200" fill={INK} />
  </E>
);
const Luna = () => (
  <E className="emo">
    <path d="M28.500 4C16.500 5.500 7.500 14.500 7.500 26c0 11.500 9.500 20 21 19.500 5.500-.300 10-2.700 13-6.500-11 1-19.500-6.500-19.500-17C22 15 24.500 8.700 28.500 4z" fill="#8f63ff" /><path d="M8.500 32.500C11 40.300 19 45.900 28.500 45.500c5.500-.300 10-2.700 13-6.500-4.600.400-8.800-.600-12.100-2.800-7.900 3.300-16 1.800-20.900-3.700z" fill="#6236d1" />
    <path d="M13.500 23c.600-4 2.700-7.300 5.700-9.700" fill="none" stroke="#dccfff" strokeWidth="3.400" strokeLinecap="round" /><path d="M36.500 10.500l1.700 4.300 4.300 1.700-4.300 1.700-1.700 4.300-1.700-4.300-4.300-1.700 4.300-1.700z" fill="#ffc42e" stroke="#ffc42e" strokeWidth="2.400" strokeLinejoin="round" />
  </E>
);
const llave = 'M16 26.500A10.500 10.500 0 1 0 16 5.500a10.500 10.500 0 0 0 0 21zM23.500 23.500 40.500 40.500M31.500 31.500l5.500-5.500M38 38l5-5';
const Llave = () => <E className="emo"><path d={llave} fill="none" stroke="#c2480c" strokeWidth="7.500" strokeLinecap="round" strokeLinejoin="round" transform="translate(0 2)" /><path d={llave} fill="none" stroke="#ff7a2f" strokeWidth="7.500" strokeLinecap="round" strokeLinejoin="round" /><path d="M7.500 14.500c.500-3.300 2.900-6 6.200-7" fill="none" stroke="#ffd3b3" strokeWidth="2.600" strokeLinecap="round" /></E>;
const Inflable = () => (
  <E className="emo">
    <path d="M24 39.500c-4.500 2.800 4.500 4.200 0 7.500" fill="none" stroke="#a39cd6" strokeWidth="2.600" strokeLinecap="round" /><path d="M20 40.500 24 34l4 6.500z" fill="#c4307a" stroke="#c4307a" strokeWidth="2.400" strokeLinejoin="round" />
    <path d="M24 2c10.500 0 17.500 7.500 17.500 17 0 10-9 18-17.500 18S6.500 29 6.500 19C6.500 9.500 13.500 2 24 2z" fill="#ff62ad" /><path d="M34.500 5C38.500 18 31 31.500 20 36.500c1.300.300 2.700.500 4 .500 8.500 0 17.500-8 17.500-18 0-6-2.700-11-7-14z" fill="#db3d8a" /><path d="M12.500 18.500c.200-5 3-8.700 7.500-10" fill="none" stroke="#ffd0e6" strokeWidth="3.800" strokeLinecap="round" />
  </E>
);
const Limon = () => (
  <E className="emo">
    <g transform="rotate(-34 24 25)"><path d="M1.500 25c1.500-2.500 3.500-3 5-4.500C11 15 17 12 24 12s13 3 17.500 8.500c1.500 1.500 3.500 2 5 4.500-1.500 2.500-3.500 3-5 4.500C37 35 31 38 24 38s-13-3-17.500-8.500c-1.500-1.500-3.500-2-5-4.500z" fill="#cfe02f" /><path d="M6.500 29.500C11 35 17 38 24 38s13-3 17.500-8.500c1.500-1.500 3.500-2 5-4.500-3 1-5 .5-7 1C31 32.500 16 33 6.500 29.500z" fill="#97ab14" /><path d="M12 22.500c2.500-3 5.500-4.700 9.500-5.200" fill="none" stroke="#f7fbbf" strokeWidth="3.600" strokeLinecap="round" /></g>
    <path d="M36 11.500C37 4.500 42 2 46.500 2.500c.500 5-2.500 9.700-10.500 9z" fill="#2cc67c" />
  </E>
);

/** Son piezas en 3D, como los iconos. El dibujo plano queda para quien no pueda abrir la foto. */
const pieza = (k: string, Plano: () => ReactNode) => () => <Pieza k={k} plan={<Plano />} big className="emo" />;

const DRAW: Record<string, () => ReactNode> = {
  '😂': Risa, '👏': Palmas, '🔥': Fuego, '😱': Susto, '🤡': Payaso, '❤️': Amor, '😢': Pena,
  '🍎': pieza('manzana', Manzana), '⭐': pieza('lucero', Estrella), '🎲': () => <Dado big className="emo" />, '🐟': pieza('pez', Pez), '🌙': pieza('luna', Luna), '🔑': pieza('llave', Llave), '🎈': pieza('inflable', Inflable), '🍋': pieza('limon', Limon),
};
const NAME: Record<string, string> = { '😂': 'Risa', '👏': 'Aplauso', '🔥': 'Fuego', '😱': 'Susto', '🤡': 'Payaso', '❤️': 'Corazón', '😢': 'Pena' };
export const reactionName = (e: string) => NAME[e] ?? e;

/** El dibujo que le toca a un emoji. Si no lo tenemos, sale tal cual. */
export const Emo = memo(({ e, borde }: { e: string; borde?: boolean }) => { const D = DRAW[e]; return D ? <Borde.Provider value={!!borde}><D /></Borde.Provider> : <>{e}</>; });

const PART = new RegExp(`(${Object.keys(DRAW).join('|')})`);
/** Un texto que puede llevar dibujos dentro. */
export const Rico = ({ children }: { children: string }) => (PART.test(children) ? <>{children.split(PART).map((x, i) => (DRAW[x] ? <i key={i} className="dibu"><Emo e={x} /></i> : x))}</> : <>{children}</>);

