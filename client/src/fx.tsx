import { useEffect, useState, type CSSProperties } from 'react';
import { REACTIONS, type RoomView } from '../../shared/types.ts';
import { react, socket } from './net.ts';
import { Avatar, byId, nameOf, names } from './ui.tsx';

const FEST = ['#ff5a6b', '#ffc42e', '#2cc67c', '#38a1ff', '#8f63ff', '#fff'];

/** Los momentos fuertes llenan la pantalla: el color entra desde el centro, con las fotos y el título en el eje. */
export function Splash({ r }: { r: RoomView }) {
  const target = r.turn?.targetId;
  const hit = (why: string) => r.deltas.filter((d) => d.why === why).map((d) => d.id);
  let s: { title: string; text?: string; ids: string[]; tone: string } | null = null;
  if (r.phase === 'landed') {
    const eaten = hit('comido');
    const robbed = hit('le robaron');
    if (eaten.length) s = { title: '¡Ñam!', text: `${nameOf(r, target)} se comió a ${names(r, eaten)}`, ids: [target!, ...eaten], tone: 'coral come' };
    else if (robbed.length) s = { title: '¡Manos arriba!', text: `${nameOf(r, target)} le robó 50 a ${nameOf(r, robbed[0])}`, ids: [target!, robbed[0]], tone: 'violeta' };
    else if (hit('vuelta completa').length) s = { title: '¡Vuelta completa!', text: `+200${hit('bote').length ? ' y el bote' : ''}`, ids: [target!], tone: 'verde' };
    else if (r.move?.back) s = { title: '¡Tres dobles!', text: 'De vuelta a la salida', ids: [target!], tone: 'noche' };
  } else if (r.phase === 'stealAnswer' && !r.me) {
    s = { title: '¡Robo!', text: `${nameOf(r, r.turn!.thiefId)} va por ella`, ids: [r.turn!.thiefId!], tone: 'coral' };
  } else if (r.phase === 'miniIntro' && r.mini?.duel) {
    s = { title: '¡Duelo!', text: r.mini.duel.map((id) => nameOf(r, id)).join(' contra '), ids: r.mini.duel, tone: 'violeta' };
  } else if (r.phase === 'miniIntro' && r.mini?.sudden) {
    s = { title: '¡De repente…!', ids: [], tone: 'cielo' };
  } else if (r.phase === 'miniResult' && r.mini?.kind === 'bomba') {
    s = { title: '¡Bum!', ids: [r.mini.holder!], tone: 'coral pum' };
  } else if (r.phase === 'finalBet' && !r.me) {
    s = { title: '¡La gran final!', ids: [], tone: 'mango' };
  } else if (r.phase === 'tieIntro') {
    s = { title: '¡Empate!', text: 'Muerte súbita', ids: r.tie!.ids.slice(0, 4), tone: 'noche' };
  }
  if (!s) return null;
  return (
    <div className={`golpe ${s.tone}`} key={`${r.phase}${r.turn?.n}${r.move?.count}${s.title}`} aria-hidden>
      <u />
      <div>{s.ids.length > 0 && <p style={{ '--k': Math.max(2, s.ids.length) } as CSSProperties}>{s.ids.map((id) => <Avatar key={id} r={r} p={byId(r, id)} />)}</p>}<h2>{s.title}</h2>{s.text && <b>{s.text}</b>}</div>
    </div>
  );
}

/** Estallido de papelillos cuando alguien acierta. */
export const Burst = () => (
  <div className="papelillos" aria-hidden>
    {Array.from({ length: 44 }, (_, i) => {
      const a = (i / 44) * Math.PI * 2;
      const d = 22 + ((i * 7) % 5) * 8;
      return <i key={i} className={i % 3 ? '' : 'bola'} style={{ '--x': `${(Math.cos(a) * d).toFixed(1)}vmin`, '--y': `${(Math.sin(a) * d).toFixed(1)}vmin`, '--r': `${i * 47}deg`, background: FEST[i % 6] } as CSSProperties} />;
    })}
  </div>
);

/** Papelillos que caen sin parar. */
export const Confetti = () => (
  <div className="lluvia" aria-hidden>
    {Array.from({ length: 40 }, (_, i) => <i key={i} className={i % 3 ? '' : 'bola'} style={{ left: `${(i * 37) % 100}%`, animationDelay: `${(i % 11) * 0.42}s`, animationDuration: `${3.4 + (i % 5) * 0.7}s`, background: FEST[i % 6] }} />)}
  </div>
);

interface Float { key: number; id: string; emoji: string; x: number }
let count = 0;
/** Las reacciones de los móviles suben flotando, en la TV o, si no hay, en cada móvil. */
export function Reactions({ r }: { r: RoomView }) {
  const [list, setList] = useState<Float[]>([]);
  useEffect(() => {
    const add = ({ id, emoji }: { id: string; emoji: string }) => {
      const f = { key: ++count, id, emoji, x: 4 + Math.random() * 84 };
      setList((l) => [...l.slice(-30), f]);
      setTimeout(() => setList((l) => l.filter((x) => x.key !== f.key)), 3200);
    };
    socket.on('reaccion', add);
    return () => { socket.off('reaccion', add); };
  }, []);
  return <div className="suben" aria-hidden>{list.map((f) => <span key={f.key} style={{ left: `${f.x}%` }}>{f.emoji}<b>{nameOf(r, f.id)}</b></span>)}</div>;
}

export function ReactionBar() {
  const [hot, setHot] = useState('');
  return (
    <div className="emojis" role="group" aria-label="Reacciones">
      {REACTIONS.map((e) => <button key={e} className={hot === e ? 'va' : ''} aria-label={`Reaccionar ${e}`} onAnimationEnd={() => setHot('')} onClick={() => { navigator.vibrate?.(8); react(e); setHot(e); }}>{e}</button>)}
    </div>
  );
}
