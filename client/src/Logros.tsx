/** Números y trofeos de una persona: los usan el perfil y la ficha de cada amistad. */
import { useEffect, useState, type ReactNode } from 'react';
import { Brain, Cat, Check, Crown, Hand, House, Lock, Medal, PartyPopper, Sparkles, Target, Timer, Trophy as Cup, Users, VenetianMask, Zap } from 'lucide-react';
import type { Account, Stats, Trophy } from '../../shared/types.ts';
import { ask } from './cuenta.ts';
import { Face } from './Cara.tsx';
import { Lift } from './Plena.tsx';

export const TROPHY: Record<string, ReactNode> = {
  estreno: <PartyPopper />, corona: <Crown />, fijo: <House />, leyenda: <Medal />, perfecto: <Target />, sabio: <Brain />,
  mano: <VenetianMask />, adivino: <Sparkles />, rayo: <Zap />, gato: <Cat />, pandilla: <Users />,
};
export const secs = (ms: number) => `${(ms / 1000).toFixed(2).replace('.', ',')} s`;
export const aim = (s: Stats) => (s.asked ? Math.round((s.right / s.asked) * 100) : null);
export const wonOf = (s: Stats) => s.trophies.filter((t) => t.won).length;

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
export function Figures({ st }: { st: Stats | null }) {
  const pct = st && aim(st);
  return (
    <dl className="cifras" aria-busy={!st}>
      <div><dd>{st?.wins ?? '·'}</dd><dt>{st?.wins === 1 ? 'victoria' : 'victorias'}</dt></div>
      <div><dd>{st?.games ?? '·'}</dd><dt>{st?.games === 1 ? 'partida' : 'partidas'}</dt></div>
      <div><dd>{!st ? '·' : pct === null ? '–' : <>{pct}<small>%</small></>}</dd><dt>aciertos</dt></div>
    </dl>
  );
}

/** Sus mejores marcas. Solo salen las que tiene. */
export function Bests({ st }: { st: Stats }) {
  const all: [ReactNode, string, string][] = [];
  if (st.fast !== null) all.push([<Timer />, secs(st.fast), 'Más rápida']);
  if (st.reflex !== null) all.push([<Zap />, secs(st.reflex), 'Reflejos']);
  if (st.topic) all.push([<Brain />, st.topic.name, 'Mejor tema']);
  if (st.steals) all.push([<Hand />, String(st.steals), st.steals === 1 ? 'Robo' : 'Robos']);
  if (st.victim) all.push([<VenetianMask />, st.victim.name, 'A quien más robas']);
  if (!all.length) return null;
  return <section><h3>Récords</h3><ul className="mejores">{all.map(([icon, value, name]) => <li key={name}><i>{icon}</i><div><b>{value}</b><small>{name}</small></div></li>)}</ul></section>;
}

const Ring = ({ t }: { t: Trophy }) => {
  const [have, need] = t.count ?? [0, 1];
  return <svg viewBox="0 0 100 100" aria-hidden><circle cx="50" cy="50" r="46" />{have > 0 && <circle className="va" cx="50" cy="50" r="46" pathLength={100} strokeDasharray={`${(have / need) * 100} 100`} />}</svg>;
};

/** La colección: cada trofeo ganado es un marco para la foto. Los que faltan enseñan cuánto lleva. */
export function Shelf({ st, me, wear }: { st: Stats; me: Account; wear: (id: string) => void }) {
  const [id, setId] = useState('');
  const open = st.trophies.find((t) => t.id === id);
  // Primero lo ganado, y de lo que falta, lo que está más cerca.
  const near = (t: Trophy) => (t.won ? 2 : t.count ? t.count[0] / t.count[1] : 0);
  const all = [...st.trophies].sort((a, b) => near(b) - near(a));
  const worn = me.frame === open?.id;
  return (
    <section>
      <h3>Marcos <small>{wonOf(st)} de {st.trophies.length}</small>{wonOf(st) > 0 && <button className="automa" aria-pressed={me.autoFrame} onClick={() => wear(me.autoFrame ? me.frame ?? '' : 'auto')}><Sparkles /> Automático</button>}</h3>
      <ul className="vitrina">{all.map((t) => (
        <li key={t.id}><button className={t.won ? 'won' : ''} aria-label={`${t.name}${t.won ? me.frame === t.id ? ', puesto' : ', ganado' : ', por ganar'}`} onClick={() => setId(t.id)}>
          {t.won ? <Face c={{ ...me, frame: t.id }} /> : <span className="porganar"><Ring t={t} />{TROPHY[t.id] ?? <Cup />}</span>}
          {me.frame === t.id && t.won && <em><Check /></em>}<b>{t.name}</b></button></li>
      ))}</ul>
      {open && (
        <Lift label={open.name} close={() => setId('')}>
          <div className={`trofeo ${open.won ? 'won' : ''}`}>
            {open.won ? <Face c={{ ...me, frame: open.id }} /> : <span className="porganar"><Ring t={open} />{TROPHY[open.id] ?? <Cup />}</span>}
            <h2>{open.name}</h2>
            <p>{open.how}</p>
            {!open.won && open.count && <strong>{open.count[0]} de {open.count[1]}</strong>}
            {open.won ? <button className="btn yes" onClick={() => { wear(worn ? '' : open.id); setId(''); }}>{worn ? 'Quitármelo' : 'Ponérmelo'}</button>
              : <button className="btn plain" onClick={() => setId('')}>{!open.count && <Lock />} Cerrar</button>}
          </div>
        </Lift>
      )}
    </section>
  );
}

/** Los trofeos que ya ganó otra persona. */
export function Won({ st }: { st: Stats }) {
  const won = st.trophies.filter((t) => t.won);
  if (!won.length) return null;
  return <section><h3>Trofeos <small>{won.length} de {st.trophies.length}</small></h3><ul className="medallas">{won.map((t) => <li key={t.id}><i>{TROPHY[t.id] ?? <Cup />}</i>{t.name}</li>)}</ul></section>;
}
