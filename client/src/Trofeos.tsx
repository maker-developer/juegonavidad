/** La colección y su probador: cada trofeo ganado es un marco para la foto. Tocarlo se lo pone; uno que falta se ve puesto, con lo que queda para ganarlo. */
import { useRef, useState, type ReactNode } from 'react';
import type { Account, Stats, Trophy } from '../../shared/types.ts';
import { Candado, Trofeo, Listo } from './Figuras.tsx';
import { Face } from './Cara.tsx';
import { sorted, TROPHY, wonOf } from './Logros.tsx';
import { Head, Wall } from './Plena.tsx';

const Ring = ({ t }: { t: Trophy }) => {
  const [have, need] = t.count ?? [0, 1];
  return <svg className="anillo" viewBox="0 0 100 100" aria-hidden><circle cx="50" cy="50" r="45" />{have > 0 && <circle className="va" cx="50" cy="50" r="45" pathLength={100} strokeDasharray={`${(have / need) * 100} 100`} />}</svg>;
};

export function Showcase({ st, me, wear, back }: { st: Stats; me: Account; wear: (id: string) => void; back?: () => void }) {
  const worn = me.frame ?? '';
  const [id, setId] = useState(worn);
  const list = useRef(sorted(st)).current;
  const t = st.trophies.find((x) => x.id === id);
  const locked = !!t && !t.won;
  const pick = (next: string, own: boolean) => {
    setId(next);
    if (own && next !== worn) { navigator.vibrate?.(10); wear(next); }
  };
  const tile = (key: string, name: string, own: boolean, inside: ReactNode) => (
    <li key={key}><button className={own ? 'won' : ''} aria-pressed={id === key} aria-label={`${name}${key === worn ? ', puesto' : own ? '' : ', por ganar'}`} onClick={() => pick(key, own)}>{inside}{key === worn && <em><Listo /></em>}</button></li>
  );
  return (
    <div className="probador">
      <Head title="Trofeos" back={back}><span className="cuantos"><Trofeo />{wonOf(st)} de {st.trophies.length}</span></Head>
      <div className={`tarima ${locked ? 'falta' : ''}`} aria-live="polite">
        <Wall /><div className="foto" key={id}><Face c={{ ...me, frame: id || null }} />{locked && <em><Candado /></em>}</div>
        <h2>{t?.name ?? 'Sin marco'}</h2>
        <p>{t?.how ?? '\u00a0'}</p>
        {locked && t.count ? <span className="faltan" role="progressbar" aria-valuemin={0} aria-valuemax={t.count[1]} aria-valuenow={t.count[0]}><b>{t.count[0]} de {t.count[1]}</b><i style={{ width: `${Math.max(4, (t.count[0] / t.count[1]) * 100)}%` }}><b>{t.count[0]} de {t.count[1]}</b></i></span> : <span className="faltan nada" />}
      </div>
      <ul className="estante">
        {tile('', 'Sin marco', true, <Face c={{ ...me, frame: null }} />)}
        {list.map((x) => tile(x.id, x.name, x.won, x.won ? <Face c={{ ...me, frame: x.id }} /> : <span className="porganar"><Ring t={x} />{TROPHY[x.id] ?? <Trofeo />}</span>))}
      </ul>
    </div>
  );
}
