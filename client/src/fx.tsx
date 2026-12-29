import { Fragment, useEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react';
import { REACTIONS, type RoomView } from '../../shared/types.ts';
import { Emo, reactionName } from './Emociones.tsx';
import { Trofeo } from './Iconos.tsx';
import { Crono, Espia, Pulsador } from './IconosJuego.tsx';
import { Micro, useCompany } from './Microfono.tsx';
import { react, socket } from './net.ts';
import { bop } from './sound.ts';
import { Figura } from './tiles.tsx';
import { Avatar, byId, nameOf, names } from './ui.tsx';
import { Butaca } from './Vivo.tsx';

const FEST = ['#ff5a6b', '#ffc42e', '#2cc67c', '#38a1ff', '#8f63ff', '#fff'];

/** Los momentos fuertes llenan la pantalla: el color entra desde el centro, con las fotos y el título en el eje. */
export function Splash({ r }: { r: RoomView }) {
  const target = r.turn?.targetId;
  const hit = (why: string) => r.deltas.filter((d) => d.why === why).map((d) => d.id);
  // `art` es la pieza que va con las fotos: entre las dos primeras, o al lado de la única.
  let s: { title: string; text?: string; ids: string[]; tone: string; art?: ReactNode } | null = null;
  if (r.phase === 'landed') {
    const eaten = hit('comido');
    const robbed = hit('le robaron');
    if (eaten.length) s = { title: '¡Ñam!', text: `${nameOf(r, target)} se comió a ${names(r, eaten)}`, ids: [target!, ...eaten], tone: 'coral come' };
    else if (robbed.length) s = { title: '¡Manos arriba!', text: `${nameOf(r, target)} le robó 50 a ${nameOf(r, robbed[0])}`, ids: [target!, robbed[0]], tone: 'violeta', art: <Figura k="robo" big /> };
    else if (hit('vuelta completa').length) s = { title: '¡Vuelta completa!', text: `+200${hit('bote').length ? ' y el bote' : ''}`, ids: [target!], tone: 'verde', art: <Figura k="vuelta" big /> };
    else if (r.move?.back) s = { title: '¡Tres dobles!', text: 'De vuelta a la salida', ids: [target!], tone: 'noche' };
  } else if (r.phase === 'stealAnswer' && !r.me) {
    s = { title: '¡Robo!', text: `${nameOf(r, r.turn!.thiefId)} va por ella`, ids: [r.turn!.thiefId!], tone: 'coral', art: <Figura k="robo" big /> };
  } else if (r.phase === 'miniIntro' && r.mini?.duel) {
    s = { title: '¡Duelo!', text: r.mini.duel.map((id) => nameOf(r, id)).join(' contra '), ids: r.mini.duel, tone: 'violeta', art: <Figura k="duelo" big /> };
  } else if (r.phase === 'miniIntro' && r.mini?.sudden) {
    s = { title: '¡De repente…!', ids: [], tone: 'cielo', art: r.mini.kind !== 'duelo' && <Figura k={r.mini.kind} big /> };
  } else if (r.phase === 'miniResult' && r.mini?.kind === 'bomba') {
    s = { title: '¡Bum!', ids: [r.mini.holder!], tone: 'coral pum' };
  } else if (r.phase === 'finalBet' && !r.me) {
    s = { title: '¡La gran final!', ids: [], tone: 'mango', art: <Trofeo big /> };
  } else if (r.phase === 'tieIntro') {
    s = { title: '¡Empate!', text: 'Muerte súbita', ids: r.tie!.ids.slice(0, 4), tone: 'noche' };
  }
  if (r.phase === 'stop') {
    const c = r.basta!.caller;
    s = c ? { title: '¡Basta!', text: `Lo gritó ${nameOf(r, c)}`, ids: [c], tone: 'coral', art: <Pulsador big /> } : { title: '¡Tiempo!', ids: [], tone: 'coral', art: <Crono big /> };
  } else if (r.phase === 'suddenIntro') s = { title: '¡Empate!', text: 'Muerte súbita', ids: r.basta!.sudden!.ids.slice(0, 4), tone: 'noche' };
  if (r.phase === 'unmask') {
    const { impostors, caught } = r.impostor!, who = names(r, impostors!), many = impostors!.length > 1;
    s = caught!.length ? { title: `¡${many ? 'Eran' : 'Era'} ${who}!`, text: caught!.length < impostors!.length ? `${names(r, impostors!.filter((id) => !caught!.includes(id)))} se escapó` : undefined, ids: impostors!, tone: 'coral', art: <Espia big /> }
      : { title: many ? '¡Se escaparon!' : '¡Se escapó!', text: `${many ? 'Eran' : 'Era'} ${who}`, ids: impostors!, tone: 'noche', art: <Espia big /> };
  }
  if (!s) return null;
  return (
    <div className={`golpe ${s.tone}`} key={`${r.phase}${r.turn?.n}${r.move?.count}${r.basta?.key}${s.title}`} aria-hidden>
      <u />
      <div>{(s.art || s.ids.length > 0) && <p style={{ '--k': Math.max(2, s.ids.length + (s.art ? 1 : 0)) } as CSSProperties}>{s.ids.map((id, i) => <Fragment key={id}>{i === 1 && s.art}<Avatar r={r} p={byId(r, id)} /></Fragment>)}{s.ids.length < 2 && s.art}</p>}<h2>{s.title}</h2>{s.text && <b>{s.text}</b>}</div>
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

interface Shot { key: number; id: string; emoji: string; x: number }
let count = 0;
/** Las reacciones que van llegando. Cada una dura lo que dura su vuelo. */
function useShots(life: number, each?: (s: Shot) => void) {
  const [shots, setShots] = useState<Shot[]>([]);
  const tell = useRef(each);
  tell.current = each;
  useEffect(() => {
    const add = ({ id, emoji }: { id: string; emoji: string }) => {
      // El reparto áureo abre las trayectorias sin que dos seguidas caigan juntas.
      const s = { key: ++count, id, emoji, x: ((count * 0.618034) % 1) * 2 - 1 };
      setShots((l) => [...l.slice(-15), s]);
      setTimeout(() => setShots((l) => l.filter((x) => x.key !== s.key)), life);
      tell.current?.(s);
    };
    socket.on('reaccion', add);
    return () => { socket.off('reaccion', add); };
  }, [life]);
  return shots;
}

/** Mientras alguien responde no se tapa nada: ahí no hay olas. */
const FOCUS = ['bet', 'answer', 'steal', 'stealAnswer', 'miniShow', 'miniAsk', 'finalAsk', 'tieAsk', 'write', 'check', 'sudden'];
/**
 * La grada. Cada quien tiene su asiento abajo: su foto se asoma y de ella salen disparadas sus reacciones.
 * Si varias personas mandan la misma a la vez, se arma la ola: una gigante que cuenta cuántas van.
 */
export function Grada({ r, tv }: { r: RoomView; tv?: boolean }) {
  const [up, setUp] = useState<Record<string, number>>({});
  const [wave, setWave] = useState<{ emoji: string; n: number } | null>(null);
  const recent = useRef<{ id: string; emoji: string; at: number }[]>([]);
  const end = useRef<ReturnType<typeof setTimeout>>(undefined);
  // La ola dura poco y descansa: anima la fiesta, no la tapa.
  const since = useRef(0);
  const phase = useRef(r.phase);
  phase.current = r.phase;
  const shots = useShots(2300, ({ id, emoji }) => {
    const at = Date.now();
    setUp((u) => ({ ...u, [id]: at }));
    setTimeout(() => setUp((u) => (u[id] === at ? { ...u, [id]: 0 } : u)), 2100);
    recent.current = [...recent.current.filter((x) => at - x.at < 2600), { id, emoji, at }];
    const same = recent.current.filter((x) => x.emoji === emoji);
    if (tv) bop(same.length);
    if (same.length < 4 || new Set(same.map((x) => x.id)).size < 2 || FOCUS.includes(phase.current)) return;
    if (at - since.current > 8000) since.current = at;
    if (at - since.current > 2400) return;
    setWave({ emoji, n: same.length });
    clearTimeout(end.current);
    end.current = setTimeout(() => setWave(null), 1500);
  });
  useEffect(() => () => clearTimeout(end.current), []);
  const n = r.players.length;
  return (
    <div className={`hinchada ${tv ? 'grande' : ''}`} style={{ '--n': n } as CSSProperties} aria-hidden>
      {/* En la mesa redonda la reacción sale de la foto de cada quien, en su sitio: aquí solo queda la ola. */}
      {!r.impostor && <div className="asientos">{r.players.map((p) => <span key={p.id} className={up[p.id] ? 'de-pie' : ''}><Avatar r={r} p={p} /></span>)}</div>}
      {!r.impostor && shots.map((s) => <span key={s.key} className="tiro" style={{ '--a': (r.players.findIndex((p) => p.id === s.id) + 0.5) / n, '--x': s.x.toFixed(2) } as CSSProperties}><i className="vive"><Emo e={s.emoji} borde /></i></span>)}
      {wave && <div className="ola vive" key={wave.emoji}><i key={wave.n}><Emo e={wave.emoji} borde /></i><b key={`n${wave.n}`}>×{wave.n}</b></div>}
    </div>
  );
}

/** Con las manos ocupadas no hay grada: la última reacción de cada quien sale en su foto del ranking. */
export function useFaces(on: boolean) {
  const shots = useShots(1700);
  return (id: string) => { const s = on ? shots.filter((x) => x.id === id).pop() : undefined; return s ? <i key={s.key} className="gesto vive"><Emo e={s.emoji} borde /></i> : null; };
}

/** Las seis reacciones, con el micrófono en el centro. Con TV se lanzan hacia ella; sin TV, la grada está justo encima. `solo`: con las manos ocupadas, solo el micrófono. */
export function ReactionBar({ r, solo, caras = true }: { r: RoomView; solo?: boolean; /** Sin ellas, las de los demás salen en otra parte: en el dominó, sobre cada puesto. */ caras?: boolean }) {
  const [hot, setHot] = useState<{ e: string; at: number } | null>(null);
  useEffect(() => {
    if (!hot) return;
    const t = setTimeout(() => setHot(null), 900);
    return () => clearTimeout(t);
  }, [hot]);
  const send = (e: string) => {
    // El servidor no acepta más de una cada 350 ms.
    if (hot && Date.now() - hot.at < 360) return;
    navigator.vibrate?.(8);
    react(e);
    setHot({ e, at: Date.now() });
  };
  const voz = useCompany(r) ? 'con-voz' : '';
  return (
    <div className={`palco ${voz} ${solo ? 'solo' : ''} ${r.mira ? 'vi-palco' : ''}`}>
      {!r.tv && !solo && caras && <Grada r={r} />}
      {r.mira && <Butaca />}
      <div className="emojis" role="group" aria-label="Reacciones">
        {!solo && REACTIONS.map((e) => {
          const now = hot?.e === e;
          return <button key={e} className={now ? 'va vive' : ''} aria-label={reactionName(e)} onClick={() => send(e)}><span key={now ? hot.at : 0}><Emo e={e} /></span>{now && r.tv && <i key={`v${hot.at}`} className="lanzada"><Emo e={e} borde /></i>}</button>;
        })}
      </div>
      {!r.mira && <Micro r={r} />}
    </div>
  );
}
