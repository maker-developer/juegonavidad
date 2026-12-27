import { SIDES } from '../../shared/cuadrado.ts';
import './lados.css';

const LADO = ['M9 4H31', 'M36 9V31', 'M31 36H9', 'M4 31V9'];
/** Cada punto dibuja un lado. Dentro va la cuenta, y debajo, los cuadrados que hay que cerrar cuando es más de uno. */
export function Lados({ n, goal }: { n: number; goal: number }) {
  const on = n && n % SIDES === 0 ? SIDES : n % SIDES, whole = Math.floor(n / SIDES), all = goal / SIDES;
  return (
    <span className={`cu-lados ${on === SIDES ? 'cu-cerrado' : ''}`}>
      <svg viewBox="0 0 40 40" aria-hidden focusable="false"><path className="cu-hueco" d={LADO.join('')} />{LADO.slice(0, on).map((d, i) => <path key={`${whole}-${i}`} d={d} pathLength={1} />)}</svg>
      <b>{n}</b>
      {all > 1 && <i>{Array.from({ length: all }, (_, i) => <u key={i} className={i < whole ? 'cu-ya' : ''} />)}</i>}
    </span>
  );
}
