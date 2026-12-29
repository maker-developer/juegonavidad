import { useEffect, useLayoutEffect, useRef, useState, type CSSProperties } from 'react';
import { inGoal } from '../../shared/parchis.ts';
import { listed } from '../../shared/texto.ts';
import type { PlayerView, RoomView } from '../../shared/types.ts';
import { FRAMES, TINTS } from './marcos.ts';
// El aro de quien está hablando se pinta sobre su foto, también en la TV.
import './hablan.ts';

/** También quien ya se fue de la partida: su cara sigue saliendo donde jugó. */
export const byId = (r: RoomView, id: string | null | undefined): PlayerView | undefined => r.players.find((p) => p.id === id) ?? r.gone.find((p) => p.id === id);
export const nameOf = (r: RoomView, id: string | null | undefined) => byId(r, id)?.name ?? 'Alguien';
export const names = (r: RoomView, ids: string[]) => listed(ids.map((id) => nameOf(r, id)));
/** En la tira del móvil solo cabe el primer nombre, si con él basta para saber quién es. */
export function brief(r: RoomView, p: PlayerView | undefined, max = 9): string {
  if (!p) return 'Alguien';
  const first = p.name.split(' ')[0];
  if (p.name.length <= max || first.length < 4) return p.name;
  return r.players.some((q) => q !== p && q.name.split(' ')[0] === first) ? p.name : first;
}
/** Cambia cuando entra alguien, se va o cambia de cara. */
export const crew = (r: RoomView) => r.players.map((p) => `${p.id}${p.photo}${p.color}${p.frame ?? ''}`).join();
export const ranked = (r: RoomView) => [...r.players].sort((a, b) => (a.place || 99) - (b.place || 99));
/** Quienes dejaron la partida. A quien sacaron no se le cuenta, y quien volvió a entrar ya sale con los demás. */
export const leavers = (r: RoomView) => r.gone.filter((p) => p.why !== 'sacado' && !r.players.some((q) => q.place > 0 && (p.alias ? q.alias === p.alias : q.name === p.name)));
/** Todo el mundo, de mejor a peor, y al final quienes se fueron. En el podio no sale quien solo miraba. */
export const table = (r: RoomView): PlayerView[] => [...ranked(r).filter((p) => p.place > 0 || r.phase !== 'podium'), ...leavers(r)];
/** De quién es el momento: el turno, quien tiene la bomba o quien tira la letra. */
export const onTurn = (r: RoomView) => (r.duelo ? (r.phase === 'fists' ? r.duelo.picker : r.duelo.turn === null ? null : r.duelo.seats[r.duelo.turn]) : r.parchis ? (r.parchis.turn === null ? null : r.parchis.seats[r.parchis.turn]) : r.domino ? (r.domino.turn === null ? null : r.domino.seats[r.domino.turn]) : r.impostor ? r.impostor.speaker ?? (r.phase === 'guess' ? r.impostor.caught![0] : null) : r.basta ? (r.phase === 'toss' || r.phase === 'letter' ? r.basta.thrower : r.phase === 'round' ? r.basta.caller : null) : r.mini ? r.mini.holder : r.turn?.targetId);
export const fmt = (n: number) => String(n).replace('-', '−');
/** Con cuánto acaba alguien. Casi siempre son puntos; en el cuadrado, lados, y en el parchís, las fichas que llevó a la meta. */
export function outcome(r: RoomView, p: PlayerView): { n: number; unit: string } {
  const n = r.parchis ? inGoal(r.parchis.at, r.parchis.pairs, r.parchis.seats.indexOf(p.id)) : p.score;
  return { n, unit: `${r.parchis ? 'ficha' : r.cuadrado ? 'lado' : 'punto'}${n === 1 ? '' : 's'}` };
}

/** Número que sube o baja contando hasta el nuevo valor. */
export function Num({ value }: { value: number }) {
  const [shown, setShown] = useState(value);
  const from = useRef(value);
  useEffect(() => {
    const start = from.current;
    if (start === value) return;
    const t0 = performance.now();
    let raf = 0;
    const step = (t: number) => {
      const k = Math.min(1, Math.max(0, (t - t0) / 900));
      from.current = Math.round(start + (value - start) * (1 - (1 - k) ** 3));
      setShown(from.current);
      if (k < 1) raf = requestAnimationFrame(step);
    };
    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
  }, [value]);
  return <>{fmt(shown)}</>;
}

/** Los degradados de los marcos entran en la página la primera vez que se ve uno. */
let tinted = false;
const paints = () => {
  if (tinted) return;
  tinted = true;
  document.body.insertAdjacentHTML('beforeend', `<svg width="0" height="0" style="position:absolute" aria-hidden="true"><defs>${TINTS}</defs></svg>`);
};
/** El borde de la foto, según la insignia que lleva. */
export function Frame({ id }: { id: string | null | undefined }) {
  const art = id ? FRAMES[id] : undefined;
  useLayoutEffect(() => { if (art) paints(); }, [art]);
  return art ? <svg className="marco" viewBox="0 0 120 120" aria-hidden dangerouslySetInnerHTML={{ __html: art }} /> : null;
}

/** Se ve en un teléfono: el de quien juega o el de quien mira. Lo demás es una TV. */
export const enMano = (r: RoomView) => !!r.me || !!r.mira;

export function Avatar({ r, p, className = '' }: { r: RoomView; p: PlayerView | undefined; className?: string }) {
  if (!p) return <span className={`avatar ${className}`}><b>?</b></span>;
  // Al acabar, a quien ya se fue a su casa no se le apaga la cara: solo a quien dejó la partida a la mitad.
  const off = !p.connected && (r.phase !== 'podium' || r.gone.some((x) => x.id === p.id));
  return (
    <span className={`avatar ${className} ${off ? 'off' : ''} ${p.frame ? 'framed' : ''}`} data-quien={p.id} style={{ '--c': p.color } as CSSProperties}>
      {p.photo ? <img src={`/foto/${r.code}/${p.id}?v=${p.photo}`} alt="" /> : <b>{[...p.name][0]?.toUpperCase()}</b>}
      <Frame id={p.frame} />
    </span>
  );
}

/** El código de la sala, letra por letra, en teclas. */
export const Clave = ({ code }: { code: string }) => <strong className="clavesala" aria-label={`Código de la sala: ${[...code].join(' ')}`}>{[...code].map((c, i) => <b key={i}>{c}</b>)}</strong>;
export const secs = (ms: number) => `${(ms / 1000).toFixed(2).replace('.', ',')} s`;
