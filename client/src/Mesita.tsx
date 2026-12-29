import { useEffect, useState, type ReactNode } from 'react';
import { team } from '../../shared/domino.ts';
import type { PlayerView, RoomView } from '../../shared/types.ts';
import { Dorso, Ficha, warmTiles } from './Ficha.tsx';
import { Cerrar, Corona, Mas } from './Iconos.tsx';
import { Oido } from './Microfono.tsx';
import { act } from './net.ts';
import { tap } from './sound.ts';
import { ifSure } from './sure.tsx';
import { Figura } from './tiles.tsx';
import { Avatar, brief, byId } from './ui.tsx';
import './mesita.css';

const WHERE = ['abajo', 'derecha', 'arriba', 'izquierda'];

/** La mesa antes de empezar: quién se sienta dónde y, de cuatro, con quién va. Quien manda toca a dos personas y se cambian; los demás, un puesto libre. */
export function Mesita({ r, invite }: { r: RoomView; invite?: () => void }) {
  const v = r.domino!, host = !!r.me && r.me === r.hostId, me = r.me ? v.seats.indexOf(r.me) : -1, bottom = me < 0 ? 0 : me;
  const [sel, setSel] = useState<string | null>(null);
  useEffect(() => { const t = setTimeout(warmTiles, 700); return () => clearTimeout(t); }, []);
  const seats = v.seats.join();
  useEffect(() => setSel(null), [seats]);
  const put = (id: string, at: number) => { tap(); setSel(null); act({ type: 'seat', id, at }); };
  const touch = (p: PlayerView | undefined, at: number) => {
    if (host) {
      if (sel === p?.id && p) { tap(); return setSel(null); }
      if (sel && at >= 0) return put(sel, at);
      // De la banca a la mesa: quien estaba elegido le deja el puesto.
      if (sel && p && v.seats.includes(sel)) return put(p.id, v.seats.indexOf(sel));
      if (p) { tap(); return setSel(p.id); }
    } else if (!p && r.me && at >= 0) return put(r.me, at);
    if (!p) invite?.();
  };
  const face = (p: PlayerView) => <><Avatar r={r} p={p} />{p.id === r.hostId && <Corona className="corona" />}<Oido r={r} p={p} /></>;
  const out = (p: PlayerView): ReactNode => host && p.id !== r.me && <button className="fuera" aria-label={`Sacar a ${p.name}`} onClick={() => ifSure(`¿Sacar a ${p.name} de la sala?`, 'Sacar', true, () => act({ type: 'kick', id: p.id }))}><Cerrar /></button>;
  const bench = v.bench.map((id) => byId(r, id)).filter((p): p is PlayerView => !!p);
  return (
    <div className={`mesita ${bench.length ? 'con-banca' : ''} ${v.pairs ? '' : 'sueltos'}`}>
      <div className="mesita-pano">
        {v.seats.map((id, i) => {
          const p = byId(r, id), at = WHERE[(i - bottom + 4) % 4];
          return (
            <div key={at} className={`silla en-${at} par-${team(i)} ${p ? (p.connected ? '' : 'lejos') : 'vacio'} ${sel && sel === id ? 'elegido' : ''} ${sel && sel !== id ? 'cambia' : ''}`}>
              <button onClick={() => touch(p, i)} disabled={!r.me} aria-pressed={!!sel && sel === id} aria-label={p ? p.name : 'Puesto libre'}><span key={id ?? 'libre'}>{p ? face(p) : <i className="hueco-libre"><Mas /></i>}</span><b>{p ? brief(r, p, 9) : 'Libre'}</b></button>
              {p && !sel && out(p)}
            </div>
          );
        })}
        <div className="mesita-centro">
          {host && v.pairs && r.players.length > 1 ? <button className="parejas" aria-label="Cambiar parejas" onClick={() => { tap(); setSel(null); act({ type: 'pairs' }); }}><Figura k="cambio" /><b>Cambiar parejas</b></button> : <i aria-hidden><Ficha a={6} b={4} /><Ficha a={6} b={6} /><Dorso /></i>}
        </div>
      </div>
      {bench.length > 0 && <div className="banca"><small>Esperan</small><div>{bench.map((p) => <button key={p.id} disabled={!host} className={`${sel === p.id ? 'elegido' : ''} ${p.connected ? '' : 'lejos'}`} aria-label={p.name} aria-pressed={sel === p.id} onClick={() => touch(p, -1)}><Avatar r={r} p={p} /><b>{brief(r, p, 8)}</b></button>)}</div></div>}
    </div>
  );
}
