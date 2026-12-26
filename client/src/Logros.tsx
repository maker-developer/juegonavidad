/** Números, récords y trofeos de una persona: los usan el perfil y la ficha de cada amistad. */
import { useEffect, useState, type ReactNode } from 'react';
import type { Stats, Trophy } from '../../shared/types.ts';
import { ask } from './cuenta.ts';
import { Antifaz, Birrete, Casa, Corona, Cristal, Crono, Dado, Diana, Fiesta, Gato, Libro, Medalla, Fichas, Rayo, Sigue, Trofeo } from './Figuras.tsx';
import { Num } from './Plena.tsx';

/** El dibujo de cada trofeo. */
export const TROPHY: Record<string, ReactNode> = {
  estreno: <Fiesta />, corona: <Corona />, fijo: <Casa />, leyenda: <Medalla />, perfecto: <Diana />, sabio: <Birrete />,
  mano: <Antifaz />, adivino: <Cristal />, rayo: <Rayo />, gato: <Gato />, pandilla: <Fichas />,
};
export const secs = (ms: number) => `${(ms / 1000).toFixed(2).replace('.', ',')} s`;
export const aim = (s: Stats) => (s.asked ? Math.round((s.right / s.asked) * 100) : null);
export const wonOf = (s: Stats) => s.trophies.filter((t) => t.won).length;
/** Primero lo ganado, y de lo que falta, lo que está más cerca. */
const near = (t: Trophy) => (t.won ? 2 : t.count ? t.count[0] / t.count[1] : 0);
export const sorted = (s: Stats) => [...s.trophies].sort((a, b) => near(b) - near(a));

/** Los números de alguien. Lo último que se vio sale al momento, y se pone al día por detrás. */
const kept: Record<string, Stats> = {};
export function useStats(id: string): { st: Stats | null; error: string } {
  const [st, setSt] = useState<Stats | null>(kept[id] ?? null);
  const [error, setError] = useState('');
  useEffect(() => {
    let live = true;
    setSt(kept[id] ?? null); setError('');
    void ask('cuenta:datos', { id }).then((r) => { if (r.ok) kept[id] = r.stats; if (live) { if (r.ok) setSt(r.stats); else setError(r.error!); } });
    return () => { live = false; };
  }, [id]);
  return { st, error };
}
export const forgetStats = () => { for (const k of Object.keys(kept)) delete kept[k]; };

/** Tres números grandes. Mientras llegan, su sitio ya está. */
export function Figures({ st, id }: { st: Stats | null; id: string }) {
  const pct = st && aim(st);
  const box = (icon: ReactNode, value: ReactNode, name: string) => <li>{icon}<b>{st ? value : '·'}</b><small>{name}</small></li>;
  return (
    <ul className="cifras" aria-busy={!st}>
      {box(<Trofeo />, <Num id={`${id}.g`} n={st?.wins ?? 0} />, st?.wins === 1 ? 'victoria' : 'victorias')}
      {box(<Dado />, <Num id={`${id}.p`} n={st?.games ?? 0} />, st?.games === 1 ? 'partida' : 'partidas')}
      {box(<Diana />, pct === null ? '–' : <><Num id={`${id}.a`} n={pct} /><i>%</i></>, 'aciertos')}
    </ul>
  );
}

/** Sus mejores marcas. Solo salen las que tiene. */
export function Bests({ st }: { st: Stats }) {
  const all: [ReactNode, string, string][] = [];
  if (st.fast !== null) all.push([<Crono />, secs(st.fast), 'Más rápida']);
  if (st.reflex !== null) all.push([<Rayo />, secs(st.reflex), 'Reflejos']);
  if (st.steals) all.push(st.victim ? [<Antifaz />, `${st.steals} ${st.steals === 1 ? 'robo' : 'robos'}`, `Más a ${st.victim.name}`] : [<Antifaz />, String(st.steals), st.steals === 1 ? 'Robo' : 'Robos']);
  if (st.topic) all.push([<Libro />, st.topic.name, 'Mejor tema']);
  if (!all.length) return null;
  return <ul className="mejores" aria-label="Récords">{all.map(([icon, value, name]) => <li key={name}>{icon}<b>{value}</b><small>{name}</small></li>)}</ul>;
}

/** Los trofeos en una fila: a color los ganados y en sombra los que faltan. Con `open`, lleva a la colección. */
export function Trophies({ st, open }: { st: Stats; open?: () => void }) {
  const inner = (
    <>
      <span className="cabo"><b>Trofeos</b><small>{wonOf(st)} de {st.trophies.length}</small>{open && <Sigue />}</span>
      <span className="tira">{(open ? sorted(st).slice(0, 7) : st.trophies.filter((t) => t.won)).map((t) => <i key={t.id} className={t.won ? 'won' : ''} title={t.name}>{TROPHY[t.id] ?? <Trofeo />}</i>)}</span>
    </>
  );
  return open ? <button className="coleccion" onClick={open}>{inner}</button> : <div className="coleccion">{inner}</div>;
}
