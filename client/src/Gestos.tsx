import type { ReactNode } from 'react';
import { SIGNS } from '../../shared/cuadrado.ts';
import { Pieza } from './Horno.tsx';
import { I } from './Iconos.tsx';

/* Las caras de los gestos. Cada una de su color, para reconocerla de lejos. Si la foto no llega, el dibujo plano dice lo mismo. */
const INK = '#1b1540';
const ojo = (x: number) => <ellipse cx={x} cy="21" rx="2.800" ry="3.900" fill={INK} stroke="none" />;
const PLAN: Record<(typeof SIGNS)[number]['k'], [string, ReactNode]> = {
  guino: ['#ffbd1f', <>{ojo(17)}<path d="M27 21.500q4-4 8 0M15 31q9 7 17-1" /></>],
  cejas: ['#22c46f', <>{ojo(17)}{ojo(31)}<path d="M11.500 14q5-6 10 0M26.500 14q5-6 10 0M18 33q6 3 12 0" /></>],
  lengua: ['#fb4b61', <>{ojo(17)}{ojo(31)}<path d="M14 28h20" /><path d="M20 28h9v7a4.500 4.500 0 0 1-9 0z" fill="#ff9dbd" stroke="none" /></>],
  beso: ['#ff7fa8', <><path d="M13 21q4-4 8 0M27 21q4-4 8 0" /><ellipse cx="24" cy="32" rx="3.600" ry="4.800" fill="#e42f4b" stroke="none" /></>],
  silbido: ['#2f86ff', <>{ojo(17)}{ojo(31)}<circle cx="25" cy="33" r="3" /></>],
  bostezo: ['#7a4df0', <><path d="M12 20q4 4 8 0M28 20q4 4 8 0" /><ellipse cx="24" cy="32" rx="5.500" ry="7" fill="#4a0d28" stroke="none" /></>],
};
export const Gesto = ({ n, big }: { n: number; big?: boolean }) => {
  const s = SIGNS[n], [color, face] = PLAN[s.k];
  return <Pieza k={s.k} big={big} plan={<I><circle cx="24" cy="24" r="19" fill={color} /><g fill="none" stroke={INK} strokeWidth="3" strokeLinecap="round">{face}</g></I>} />;
};
export const GESTOS = SIGNS.flatMap((s) => [s.k, `${s.k}-g`]);
