import { useEffect, useRef } from 'react';
import type { RoomView } from '../../shared/types.ts';
import { act } from './net.ts';
import { tap } from './sound.ts';
import { Figura } from './tiles.tsx';
import './ultima.css';

/**
 * Al cerrar cada ronda. Sin límite, quien manda dice cuándo viene la última y a partir de ahí lo ve todo el mundo.
 * `at` es la ronda que se cierra y `of`, cuántas son: el cero es sin límite.
 */
export function Ultima({ r, at, of }: { r: RoomView; at: number; of: number }) {
  const born = useRef(0);
  useEffect(() => { born.current = performance.now(); }, []);
  if (of) return of === at + 1 ? <p className="ficha ul-viene"><i className="cell doble"><Figura k="doble" /></i>Viene la última</p> : null;
  if (!r.me || r.me !== r.hostId) return null;
  // Sale donde un instante antes había otro botón: quien lo tocó dos veces no quería tocar este.
  return <button className="btn blanco ul-boton" onClick={() => { if (performance.now() - born.current < 600) return; tap(); act({ type: 'last' }); }}><i className="cell doble"><Figura k="doble" /></i>¡La última!</button>;
}
