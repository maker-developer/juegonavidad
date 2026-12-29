/** Números y trofeos de una persona: los usan el perfil y la ficha de cada amistad. Las marcas de cada juego, en `Palmares.tsx`. */
import { useEffect, useState, type ReactNode } from 'react';
import type { Stats, Trophy } from '../../shared/types.ts';
import { ask } from './cuenta.ts';
import { Antifaz, Birrete, Casa, Corona, Cristal, Dado, Diana, Fiesta, Gato, Libro, Llama, Medalla, Fichas, Rayo, Sigue, Trofeo } from './Figuras.tsx';
import { AWARD } from './IconosJuego.tsx';
import { Num } from './Plena.tsx';

/** El dibujo de cada trofeo. */
export const TROPHY: Record<string, ReactNode> = {
  estreno: <Fiesta />, corona: <Corona />, fijo: <Casa />, leyenda: <Medalla />, perfecto: <Diana />, sabio: <Birrete />,
  mano: <Antifaz />, adivino: <Cristal />, rayo: <Rayo />, gato: <Gato />, pandilla: <Fichas />,
  diccionario: <Libro />, angel: AWARD.angel[0], capicua: AWARD.remate[0], cuarteto: AWARD.cuadro[0], diente: AWARD.comer[0], cadena: AWARD.cadena[0], mate: AWARD.jaque[0],
};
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
  const box = (icon: ReactNode, value: ReactNode, name: string) => <li>{icon}<b>{st ? value : '·'}</b><small>{name}</small></li>;
  return (
    <ul className="cifras" aria-busy={!st}>
      {box(<Trofeo />, <Num id={`${id}.g`} n={st?.wins ?? 0} />, st?.wins === 1 ? 'victoria' : 'victorias')}
      {box(<Dado />, <Num id={`${id}.p`} n={st?.games ?? 0} />, st?.games === 1 ? 'partida' : 'partidas')}
      {box(<Llama />, <Num id={`${id}.r`} n={st?.streak ?? 0} />, 'mejor racha')}
    </ul>
  );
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
