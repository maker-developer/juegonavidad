import { useEffect, useState } from 'react';
import { COLORS } from '../../shared/parchis.ts';
import type { PlayerView, RoomView } from '../../shared/types.ts';
import { Cerrar, Corona, Mas } from './Iconos.tsx';
import { Oido } from './Microfono.tsx';
import { act } from './net.ts';
import { Peon, Tabla, warmPieces } from './Peon.tsx';
import { tap } from './sound.ts';
import { ifSure } from './sure.tsx';
import { FULL, homeAt, layout } from './tablon.ts';
import { Figura } from './tiles.tsx';
import { Avatar, brief, byId } from './ui.tsx';
import './rincones.css';

const NAMES = ['amarillo', 'azul', 'rojo', 'verde'];

/** El tablero antes de empezar, con cada quien en su casa. Quien manda toca a dos personas y se cambian; los demás, la casa libre del color que quieran. */
export function Rincones({ r, invite }: { r: RoomView; invite?: () => void }) {
  const v = r.parchis!, host = !!r.me && r.me === r.hostId, mine = r.me ? v.seats.indexOf(r.me) : -1, seat = mine < 0 ? 0 : mine;
  const [sel, setSel] = useState<string | null>(null);
  useEffect(() => { const t = setTimeout(() => warmPieces(seat), 700); return () => clearTimeout(t); }, [seat]);
  const seats = v.seats.join();
  useEffect(() => setSel(null), [seats]);
  const put = (id: string, at: number) => { tap(); setSel(null); act({ type: 'seat', id, at }); };
  const touch = (p: PlayerView | undefined, at: number) => {
    if (host) {
      if (sel && sel === p?.id) { tap(); return setSel(null); }
      if (sel && at >= 0) return put(sel, at);
      // De la banca al tablero: quien estaba elegido le deja la casa.
      if (sel && p && v.seats.includes(sel)) return put(p.id, v.seats.indexOf(sel));
      if (p) { tap(); return setSel(p.id); }
      // Con la casa libre, quien manda también puede cambiar de color; si ya están todos, invita.
      if (at >= 0 && r.me && r.players.length > 1) return put(r.me, at);
    } else if (!p && r.me && at >= 0) return put(r.me, at);
    if (!p) invite?.();
  };
  const bench = v.bench.map((id) => byId(r, id)).filter((p): p is PlayerView => !!p), spots = layout(v.at, v.since, seat, v.tokens);
  return (
    <div className={`rincones ${bench.length ? 'con-banca' : ''}`}>
      <div className="ri-sitio"><div className="pa-tablon ri-tablon">
        <Tabla seat={seat} />
        <div className="pa-centro">{v.at.map((row, c) => row.map((_, i) => <i key={`${c}-${i}`} className="pa-ficha" style={{ transform: `translate3d(${spots[c][i][0]}em, ${spots[c][i][1]}em, 0)`, animationDelay: `${i * 60}ms` }}><span><u /><Peon c={c} /></span></i>))}</div>
        {COLORS.map((_, c) => {
          const p = byId(r, v.seats[c]), h = homeAt(c, seat), pal = v.pairs ? byId(r, v.seats[(c + 2) % 4]) : undefined;
          return (
            <div key={c} className={`pa-casa ri-casa ${p ? (p.connected ? '' : 'lejos') : 'ri-libre'} ${sel && sel === v.seats[c] ? 'elegido' : ''} ${sel && sel !== v.seats[c] ? 'cambia' : ''}`} style={{ left: `${h.x + FULL / 2}em`, top: `${6.5 * h.out + FULL / 2}em` }}>
              <button className="ri-toca" disabled={!r.me} aria-pressed={!!sel && sel === v.seats[c]} aria-label={p ? `${p.name}, ${NAMES[c]}${pal ? `, con ${pal.name}` : ''}` : `Casa libre, ${NAMES[c]}`} onClick={() => touch(p, c)} />
              <span className="pa-foto" key={v.seats[c] ?? 'libre'} style={{ top: `${-0.68 * h.out}em` }}>{p ? <><Avatar r={r} p={p} />{p.id === r.hostId && <Corona className="corona" />}<Oido r={r} p={p} /></> : <i className="ri-hueco">{!r.mira && <Mas />}</i>}</span>
              <b className="pa-nombre" style={{ top: `${2.66 * h.out}em` }}><span>{p ? brief(r, p, 11) : 'Libre'}</span>{pal && <Peon c={(c + 2) % 4} />}</b>
              {p && !sel && host && p.id !== r.me && <button className="fuera" style={{ top: `${-0.68 * h.out}em` }} aria-label={`Sacar a ${p.name}`} onClick={() => ifSure(`¿Sacar a ${p.name} de la sala?`, 'Sacar', true, () => act({ type: 'kick', id: p.id }))}><Cerrar /></button>}
            </div>
          );
        })}
        {host && v.pairs && <button className="ri-parejas" aria-label="Cambiar parejas" onClick={() => { tap(); setSel(null); act({ type: 'pairs' }); }}><Figura k="cambio" /></button>}
      </div></div>
      {bench.length > 0 && <div className="banca"><small>Esperan</small><div>{bench.map((p) => <button key={p.id} disabled={!host} className={`${sel === p.id ? 'elegido' : ''} ${p.connected ? '' : 'lejos'}`} aria-label={p.name} aria-pressed={sel === p.id} onClick={() => touch(p, -1)}><Avatar r={r} p={p} /><b>{brief(r, p, 8)}</b></button>)}</div></div>}
    </div>
  );
}
