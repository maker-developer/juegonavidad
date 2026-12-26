import { useEffect, useState, type CSSProperties } from 'react';
import { REACTIONS, type RoomView } from '../../shared/types.ts';
import { react, socket } from './net.ts';
import { Avatar, byId, nameOf, names, Num } from './ui.tsx';

const FEST = ['#d6293e', '#f2b01e', '#0b8f63', '#2f6fde'];

/** Banda que cruza la pantalla en los momentos fuertes. */
export function Splash({ r }: { r: RoomView }) {
  const target = r.turn?.targetId;
  const hit = (why: string) => r.deltas.filter((d) => d.why === why).map((d) => d.id);
  let s: { title: string; text: string; ids: string[]; tone: string } | null = null;
  if (r.phase === 'landed') {
    const eaten = hit('comido');
    const robbed = hit('le robaron');
    if (eaten.length) s = { title: '¡Ñam!', text: `${nameOf(r, target)} se comió a ${names(r, eaten)}`, ids: [target!, ...eaten], tone: 'red eat' };
    else if (robbed.length) s = { title: '¡Manos arriba!', text: `${nameOf(r, target)} le robó 50 a ${nameOf(r, robbed[0])}`, ids: [target!, robbed[0]], tone: 'red' };
    else if (hit('vuelta completa').length) s = { title: '¡Vuelta completa!', text: `+200${hit('bote').length ? ' y el bote' : ''} para ${nameOf(r, target)}`, ids: [target!], tone: 'green' };
    else if (r.move?.back) s = { title: '¡Tres dobles!', text: `${nameOf(r, target)} vuelve a la salida`, ids: [target!], tone: 'dark' };
  } else if (r.phase === 'stealAnswer' && !r.me) {
    s = { title: '¡Robo!', text: `${nameOf(r, r.turn!.thiefId)} va por ella`, ids: [r.turn!.thiefId!], tone: 'dark' };
  } else if (r.phase === 'miniIntro' && r.mini?.duel) {
    s = { title: '¡Duelo!', text: r.mini.duel.map((id) => nameOf(r, id)).join(' contra '), ids: r.mini.duel, tone: 'dark' };
  } else if (r.phase === 'miniIntro' && r.mini?.sudden) {
    s = { title: '¡De repente…!', text: 'Minijuego para todos', ids: [], tone: 'violet' };
  } else if (r.phase === 'miniResult' && r.mini?.kind === 'bomba') {
    s = { title: '¡Bum!', text: `Le explotó a ${nameOf(r, r.mini.holder)}`, ids: [r.mini.holder!], tone: 'red boom' };
  } else if (r.phase === 'finalBet' && !r.me) {
    s = { title: '¡La gran final!', text: 'Todo puede cambiar', ids: [], tone: 'red' };
  } else if (r.phase === 'tieIntro') {
    s = { title: '¡Empate!', text: 'Muerte súbita', ids: r.tie!.ids.slice(0, 4), tone: 'dark' };
  }
  if (!s) return null;
  return (
    <div className={`splash ${s.tone}`} key={`${r.phase}${r.turn?.n}${r.move?.count}${s.title}`} aria-hidden>
      <div>
        <span>{s.ids.map((id) => <Avatar key={id} r={r} p={byId(r, id)} />)}</span>
        <p><b>{s.title}</b>{s.text}</p>
      </div>
    </div>
  );
}

/** Estallido de papelillos cuando alguien acierta. */
export const Burst = () => (
  <div className="burst" aria-hidden>
    {Array.from({ length: 40 }, (_, i) => {
      const a = (i / 40) * Math.PI * 2;
      const d = 24 + ((i * 7) % 5) * 7;
      return <i key={i} style={{ '--x': `${Math.cos(a) * d}vmin`, '--y': `${Math.sin(a) * d}vmin`, '--r': `${i * 47}deg`, background: FEST[i % 4] } as CSSProperties} />;
    })}
  </div>
);

export const Snow = () => (
  <div className="snow" aria-hidden>
    {Array.from({ length: 26 }, (_, i) => (
      <i key={i} style={{ left: `${(i * 41) % 100}%`, width: 8 + ((i * 5) % 4) * 5, animationDuration: `${9 + (i % 6) * 2}s`, animationDelay: `${-(i * 1.7) % 16}s` }} />
    ))}
  </div>
);

interface Float { key: number; id: string; emoji: string; x: number }
let count = 0;
/** Las reacciones de los móviles suben flotando, en la TV o, si no hay, en cada móvil. */
export function Reactions({ r }: { r: RoomView }) {
  const [list, setList] = useState<Float[]>([]);
  useEffect(() => {
    const add = ({ id, emoji }: { id: string; emoji: string }) => {
      const f = { key: ++count, id, emoji, x: 4 + Math.random() * 86 };
      setList((l) => [...l.slice(-30), f]);
      setTimeout(() => setList((l) => l.filter((x) => x.key !== f.key)), 3200);
    };
    socket.on('reaccion', add);
    return () => { socket.off('reaccion', add); };
  }, []);
  return <div className="floats" aria-hidden>{list.map((f) => <span key={f.key} style={{ left: `${f.x}%` }}>{f.emoji}<b>{nameOf(r, f.id)}</b></span>)}</div>;
}

export function ReactionBar() {
  const [hot, setHot] = useState('');
  return (
    <div className="reactions" role="group" aria-label="Reacciones">
      {REACTIONS.map((e) => (
        <button key={e} className={hot === e ? 'sent' : ''} onAnimationEnd={() => setHot('')} onClick={() => { react(e); setHot(e); }}>{e}</button>
      ))}
    </div>
  );
}

/** Con la TV puesta, el móvil solo enseña tu puesto y tus puntos. */
export function MyBar({ r }: { r: RoomView }) {
  const me = byId(r, r.me)!;
  const gain = r.deltas.filter((d) => d.id === me.id).reduce((n, d) => n + d.amount, 0);
  return (
    <div className="mybar">
      <em>{me.place}.º</em>
      <Avatar r={r} p={me} />
      <span>{me.name}{me.shield && <small>Escudo</small>}{me.jail && <small>Cárcel</small>}{me.double && <small>×2</small>}</span>
      {gain !== 0 && <i key={`${r.phase}${r.turn?.n}${gain}`} className={gain < 0 ? 'neg' : ''}>{gain > 0 ? '+' : '−'}{Math.abs(gain)}</i>}
      <strong className={me.score < 0 ? 'neg' : ''}><Num value={me.score} /></strong>
    </div>
  );
}
