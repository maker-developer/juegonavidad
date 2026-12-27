import { useEffect, useState } from 'react';
import { crew, sideOf } from '../../shared/cuadrado.ts';
import type { PlayerView, RoomView } from '../../shared/types.ts';
import { Cerrar, Corona, Mas } from './Iconos.tsx';
import { Oido } from './Microfono.tsx';
import { act } from './net.ts';
import { tap } from './sound.ts';
import { ifSure } from './sure.tsx';
import { Avatar, brief, byId } from './ui.tsx';
import './mesita.css';
import './duplas.css';

/** El cuadrado antes de empezar: quién va con quién. Quien manda toca a dos personas y se cambian; los demás, un puesto libre. */
export function Duplas({ r, invite }: { r: RoomView; invite?: () => void }) {
  const v = r.cuadrado!, host = !!r.me && r.me === r.hostId, alone = r.players.length < 2;
  const [sel, setSel] = useState<string | null>(null);
  const seats = v.seats.join();
  useEffect(() => setSel(null), [seats, v.pairs]);
  const touch = (p: PlayerView | undefined, at: number) => {
    const go = (id: string) => { tap(); setSel(null); act({ type: 'seat', id, at }); };
    if (host && sel) { if (sel === p?.id) { tap(); return setSel(null); } return go(sel); }
    if (host && p && v.pairs && !alone) { tap(); return setSel(p.id); }
    if (!p && !host && r.me) return go(r.me);
    if (!p) invite?.();
  };
  // Con gente impar, la última pareja es de tres.
  const n = v.seats.length, sides = [...new Set(v.seats.map((_, i) => sideOf(v.pairs, i, n)))], odd = v.pairs && n % 2 > 0;
  return (
    <div className="mesita">
      <div className={`duplas n${sides.length} ${v.pairs ? '' : 'sueltas'} ${odd ? 'con-trio' : ''}`}>
        {sides.map((side) => (
          <div key={side} className={`du-lado par-${side} ${odd && side === sides.length - 1 ? 'du-tres' : ''}`}>
            {crew(v.pairs, side, n).map((i) => {
              const id = v.seats[i], p = byId(r, id);
              return (
                <div key={i} className={`du-uno ${p ? (p.connected ? '' : 'lejos') : 'vacio'} ${sel && sel === id ? 'elegido' : sel ? 'cambia' : ''}`}>
                  <button disabled={!r.me} aria-pressed={!!sel && sel === id} aria-label={p ? p.name : 'Puesto libre'} onClick={() => touch(p, i)}>
                    <span key={id ?? 'libre'}>{p ? <><Avatar r={r} p={p} />{p.id === r.hostId && <Corona className="corona" />}<Oido r={r} p={p} /></> : <i className="hueco-libre"><Mas /></i>}</span>
                    <b>{p ? brief(r, p, sides.length > 2 && v.pairs ? 6 : 9) : 'Libre'}</b>
                  </button>
                  {p && !sel && host && p.id !== r.me && <button className="fuera" aria-label={`Sacar a ${p.name}`} onClick={() => ifSure(`¿Sacar a ${p.name} de la sala?`, 'Sacar', true, () => act({ type: 'kick', id: p.id }))}><Cerrar /></button>}
                </div>
              );
            })}
          </div>
        ))}
      </div>
    </div>
  );
}
