import { useEffect, useMemo, useState } from 'react';
import { START } from '../../shared/ajedrez.ts';
import { start } from '../../shared/damas.ts';
import type { PlayerView, RoomView } from '../../shared/types.ts';
import { Figura3, Tablero, warmBoard, type Board } from './Escaque.tsx';
import { Cerrar, Corona, Mas } from './Iconos.tsx';
import { Oido } from './Microfono.tsx';
import { act } from './net.ts';
import { tap } from './sound.ts';
import { ifSure } from './sure.tsx';
import { Avatar, brief, byId, nameOf } from './ui.tsx';
import './frente.css';

/** La mesa de las damas y el ajedrez antes de empezar: las piezas puestas y las dos personas a los lados, que el color se sortea después. */
export function Frente({ r, invite }: { r: RoomView; invite?: () => void }) {
  const v = r.duelo!, game = r.game as Board, n = v.size, host = !!r.me && r.me === r.hostId, [sel, setSel] = useState<string | null>(null);
  const seats = v.seats.join(), bench = v.bench.map((id) => byId(r, id)).filter((p): p is PlayerView => !!p);
  useEffect(() => { const t = setTimeout(() => warmBoard(game, n), 700); return () => clearTimeout(t); }, [game, n]);
  useEffect(() => setSel(null), [seats]);
  // Las de arriba primero: las de abajo, que están más cerca, las tapan.
  const set = useMemo(() => [...(game === 'ajedrez' ? START : start(n)).board].map((p, s) => [s % n, n - 1 - Math.floor(s / n), p] as const).filter(([, , p]) => p !== '.').sort((a, b) => a[1] - b[1] || a[0] - b[0]), [game, n]);
  const put = (id: string, at: number) => { tap(); setSel(null); act({ type: 'seat', id, at }); };
  const touch = (p: PlayerView | undefined, at: number) => {
    if (host) {
      if (sel && sel === p?.id) { tap(); return setSel(null); }
      if (sel && at >= 0) return put(sel, at);
      // De la banca a la mesa: quien estaba elegido le deja el sitio.
      if (sel && p && v.seats.includes(sel)) return put(p.id, v.seats.indexOf(sel));
      if (p) { tap(); return setSel(p.id); }
    } else if (!p && r.me && !v.seats.includes(r.me)) return put(r.me, at);
    if (!p) invite?.();
  };
  const [a, b] = v.tally;
  return (
    <div className="fr-sala">
      <div className="fr-sitio"><div className="fr-mesa" style={{ '--n': n } as object}>
        <div className="fr-tabla" key={`${game}${n}`}>
          <Tablero game={game} n={n} />
          <div className="es-campo">{set.map(([x, y, p], i) => <i key={`${x}-${y}`} style={{ transform: `translate(${x}em, ${y}em)`, animationDelay: `${120 + i * 14}ms` }}><span style={{ animationDelay: `${120 + i * 14}ms` }}><Figura3 game={game} p={p} /></span></i>)}</div>
        </div>
        {(a > 0 || b > 0) && <p className="fr-cuenta" aria-label={`${nameOf(r, v.seats[0])}, ${a}. ${nameOf(r, v.seats[1])}, ${b}.`}><b>{a}</b><i /><b>{b}</b></p>}
        {[0, 1].map((at) => {
          const p = byId(r, v.seats[at]);
          return (
            <div key={at} className={`fr-puesto ${at ? 'fr-der' : 'fr-izq'} ${p ? (p.connected ? '' : 'lejos') : 'fr-libre'} ${sel && sel === v.seats[at] ? 'elegido' : ''} ${sel && sel !== v.seats[at] ? 'cambia' : ''}`}>
              <button className="fr-toca" disabled={!r.me || (!!p && (!host || !bench.length))} aria-pressed={!!sel && sel === v.seats[at]} aria-label={p ? p.name : 'Sitio libre'} onClick={() => touch(p, at)} />
              <span className="fr-foto" key={v.seats[at] ?? 'libre'}>{p ? <><Avatar r={r} p={p} />{p.id === r.hostId && <Corona className="corona" />}<Oido r={r} p={p} /></> : <i className="fr-hueco">{!r.mira && <Mas />}</i>}</span>
              <b>{p ? brief(r, p, 10) : 'Libre'}</b>
              {p && !sel && host && p.id !== r.me && <button className="fuera" aria-label={`Sacar a ${p.name}`} onClick={() => ifSure(`¿Sacar a ${p.name} de la sala?`, 'Sacar', true, () => act({ type: 'kick', id: p.id }))}><Cerrar /></button>}
            </div>
          );
        })}
      </div></div>
      {bench.length > 0 && <div className="banca"><small>Esperan</small><div>{bench.map((p) => <button key={p.id} disabled={!host} className={`${sel === p.id ? 'elegido' : ''} ${p.connected ? '' : 'lejos'}`} aria-label={p.name} aria-pressed={sel === p.id} onClick={() => touch(p, -1)}><Avatar r={r} p={p} /><b>{brief(r, p, 8)}</b></button>)}</div></div>}
    </div>
  );
}
