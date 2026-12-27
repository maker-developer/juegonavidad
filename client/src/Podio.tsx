import { useEffect, useState, type CSSProperties, type ReactNode } from 'react';
import type { Award, Card, PlayerView, RoomView } from '../../shared/types.ts';
import { ChatButton } from './Chat.tsx';
import { openSheet, ask, praised, setMe, toast, useAccount } from './cuenta.ts';
import { TROPHY } from './Logros.tsx';
import { Backdrop } from './Fondo.tsx';
import { Confetti, Grada, ReactionBar } from './fx.tsx';
import { photo, Pieza } from './Horno.tsx';
import { Avion, Corona, Fichas, Listo, Mas, Trofeo } from './Iconos.tsx';
import { AWARD, Crono, Medalla, Posiciones } from './IconosJuego.tsx';
import { Clasif } from './Marcador.tsx';
import { useOpenMic } from './Microfono.tsx';
import { act } from './net.ts';
import { Face } from './Cara.tsx';
import { tap } from './sound.ts';
import { Tarjeta } from './Tarjeta.tsx';
import { calm } from './transicion.ts';
import { Avatar, brief, byId, fmt, nameOf, ranked, secs } from './ui.tsx';
import './podio.css';

/** El pedestal, en 3D: la tapa y el pie guardan su proporción y el cuerpo se estira hasta donde haga falta. Si no hay fotos, queda la columna plana. */
function Peana({ n, children }: { n: number; children: ReactNode }) {
  const [bad, setBad] = useState(() => !photo(`peana${n}-tapa`));
  return <div className={bad ? 'bloque' : 'peana'}>{!bad && <span aria-hidden>{['tapa', 'cuerpo', 'pie'].map((x) => <img key={x} src={photo(`peana${n}-${x}`)} alt="" draggable={false} decoding="sync" onError={() => setBad(true)} />)}</span>}{children}</div>;
}

/** Los tres escalones. Se descubren del tercero al primero. */
function Steps({ r }: { r: RoomView }) {
  const list = ranked(r).filter((p) => p.place > 0);
  return (
    <div className="escalones">
      {[list[1], list[0], list[2]].map((p, i) => (p ? (
        <div key={p.id} className={`escalon e${[2, 1, 3][i]}`}>
          <span className="retrato"><Avatar r={r} p={p} />{i === 1 && <Corona />}</span>
          <Peana n={[2, 1, 3][i]}><Pieza k={`medalla${p.place}`} big label={`Puesto ${p.place}`} plan={<em>{p.place}</em>} /><b style={{ '--l': brief(r, p).length } as CSSProperties}>{brief(r, p)}</b><strong>{fmt(p.score)}</strong>{p.edge && <small>{p.edge}</small>}</Peana>
        </div>
      ) : <i key={i} />))}
    </div>
  );
}

/** Por parejas ganan dos: un escalón para cada pareja, con dos personas en cada uno. */
const paired = (r: RoomView) => !!(r.domino ?? r.cuadrado)?.pairs;
const couple = (r: RoomView, n: number) => r.players.filter((p) => p.place === n);
const both = (r: RoomView, n: number, max?: number) => couple(r, n).map((p) => brief(r, p, max)).join(' y ');
function Duo({ r }: { r: RoomView }) {
  // Dos parejas pueden compartir escalón si se terminó antes de tiempo: van las dos en el suyo.
  const rungs = couple(r, 3).length ? [2, 1, 3] : [1, 2];
  return (
    <div className={`escalones duo ${rungs.length > 2 ? 'trio' : ''}`}>
      {rungs.map((n) => { const two = couple(r, n); return two.length ? (
        <div key={n} className={`escalon e${n}`}>
          <span className="retrato">{two.map((p) => <Avatar key={p.id} r={r} p={p} />)}{n === 1 && <Corona />}</span>
          <Peana n={n}><Pieza k={`medalla${n}`} big label={`Puesto ${n}`} plan={<em>{n}</em>} />{two.map((p) => <b key={p.id} style={{ '--l': Math.max(...two.map((x) => brief(r, x).length)) } as CSSProperties}>{brief(r, p)}</b>)}<strong>{fmt(two[0].score)}</strong></Peana>
        </div>
      ) : <i key={n} />; })}
    </div>
  );
}

type Row = { key: string; icon: ReactNode; color: string; title: string; text: string; face: ReactNode; wear?: () => void; worn?: boolean };
/** Un premio por renglón: qué es, a quién le tocó y su foto. */
const Rows = ({ list }: { list: Row[] }) => (
  <ol className="premios" style={{ '--f': list.length } as CSSProperties}>
    {list.map((x) => {
      const body = <><i style={{ '--t': x.color } as CSSProperties}>{x.icon}</i><span><b>{x.title}</b><small>{x.text}</small></span><span className="retrato">{x.face}{x.worn && <i className="ok"><Listo /></i>}</span></>;
      return <li key={x.key} className={x.wear ? 'nueva' : ''}>{x.wear ? <button disabled={x.worn} onClick={x.wear}>{body}</button> : body}</li>;
    })}
  </ol>
);
function awards(r: RoomView): Row[] {
  const list: Row[] = (r.awards ?? []).map((x: Award) => ({ key: x.title, icon: AWARD[x.icon][0], color: AWARD[x.icon][1], title: x.title, text: `${brief(r, byId(r, x.id)!, x.detail.length > 9 ? 7 : 9)}, ${x.detail}`, face: <Avatar r={r} p={byId(r, x.id)} /> }));
  const { answer: a, reflex: b } = r.best;
  if (a && byId(r, a.id)) list.push({ key: 'rapida', icon: <Crono />, color: '#4a47c0', title: 'Como un rayo', text: `${nameOf(r, a.id)}, ${secs(a.ms)}`, face: <Avatar r={r} p={byId(r, a.id)} /> });
  if (b && byId(r, b.id)) list.push({ key: 'reflejos', icon: <Crono />, color: '#139257', title: 'Mejores reflejos', text: `${nameOf(r, b.id)}, ${secs(b.ms)}`, face: <Avatar r={r} p={byId(r, b.id)} /> });
  return list;
}

export function PodioTv({ r, menu }: { r: RoomView; menu: ReactNode }) {
  const list = awards(r), duo = paired(r), played = ranked(r).filter((p) => p.place > 0);
  return (
    <main className={`fin-tv piel clara ${r.players.length < 4 && !list.length ? 'solo' : ''}`}>
      <Backdrop tone="mango" rays />
      <Confetti />
      <div className="botones">{menu}</div>
      <h1 className={duo ? 'largo' : undefined}>{duo ? `¡Ganaron ${both(r, 1)}!` : tied(played) ? '¡Empate!' : `¡Ganó ${played[0]?.name}!`}</h1>
      {duo ? <Duo r={r} /> : <Steps r={r} />}
      <section>{played.length > (duo ? 6 : 3) && <Clasif r={r} from={duo ? 6 : 3} />}<Rows list={list} /></section>
      <Grada r={r} tv />
    </main>
  );
}

/** Solo pasa si se acaba antes de tiempo un juego que no desempata. */
const tied = (list: PlayerView[]) => list.length > 1 && list[1].place === 1;

type Part = 'podio' | 'tabla' | 'premios' | 'tarjeta' | 'gente';

/** El final en el móvil: una cosa por pantalla, y la barra de siempre para pasar de una a otra. */
export function Podio({ r, menu }: { r: RoomView; menu: ReactNode }) {
  const { session: s, earned } = useAccount();
  const [part, setPart] = useState<Part>('podio');
  const live = useOpenMic();
  const [rel, setRel] = useState<Record<string, Card & { fresh?: boolean }>>({});
  // Hasta que sale quien ganó no hay nada más que mirar.
  const [done, setDone] = useState(calm());
  useEffect(() => { const t = setTimeout(() => setDone(true), 4200); return () => clearTimeout(t); }, []);
  useEffect(() => praised, []);
  const others = r.players.filter((p) => p.alias && p.id !== r.me);
  useEffect(() => {
    if (s?.me && !r.robots) for (const p of others) void ask('amigos:alias', { alias: p.alias }).then((x) => { if (x.ok) setRel((o) => ({ ...o, [p.id]: x.card })); });
  }, [s?.me?.id, others.map((p) => p.alias).join()]);
  const people = Object.entries(rel).filter(([, c]) => c.rel !== 'amigo' || c.fresh);
  const add = (id: string, c: Card) => { tap(); void ask('amigos:cambiar', { op: c.rel === 'recibida' ? 'aceptar' : 'pedir', id: c.id }).then((x) => (x.ok ? setRel((o) => ({ ...o, [id]: { ...c, rel: x.rel!, fresh: true } })) : toast(x.error!))); };
  const host = r.me === r.hostId;
  const wear = (id: string) => { tap(); void ask('cuenta:guardar', { frame: id }).then((x) => (x.ok ? setMe(x.me) : toast(x.error!))); };
  const news = earned.filter((t) => s?.me && s.me.frame !== t.id).length;
  // Los trofeos recién ganados van primero: se tocan para ponérselos.
  const prizes: Row[] = s?.me ? earned.slice(0, 3).map((t) => ({ key: t.id, icon: TROPHY[t.id] ?? <Medalla />, color: '#fb4b61', title: t.name, text: s.me!.frame === t.id ? 'Lo llevas puesto' : 'Trofeo nuevo. Toca y póntelo', face: <Face c={{ ...s.me!, frame: t.id }} />, worn: s.me!.frame === t.id, wear: () => wear(t.id) })) : [];
  const list = ranked(r).filter((p) => p.place > 0), mine = byId(r, r.me)!, rows = [...prizes, ...awards(r)];
  const parts: [Part, string, ReactNode][] = [['podio', 'Podio', <Trofeo />], ['tarjeta', 'Compartir', <Avion />]];
  if (people.length) parts.push(['gente', 'Agregar', <Fichas />]);
  if (rows.length) parts.splice(1, 0, ['premios', 'Premios', <Medalla />]);
  const duo = paired(r);
  if (list.length > (duo ? 6 : 3)) parts.splice(1, 0, ['tabla', 'Tabla', <Posiciones />]);
  const at = Math.max(0, parts.findIndex(([k]) => k === part));
  const title = part === 'podio' ? (duo ? (mine.place === 1 ? '¡Ganamos!' : `¡Ganaron ${both(r, 1, 9)}!`) : tied(list) ? '¡Empate!' : list[0]?.id === r.me ? '¡Ganaste!' : `¡Ganó ${brief(r, list[0])}!`) : { tabla: 'La tabla', premios: 'Los premios', tarjeta: 'Tu tarjeta', gente: '¿Los agregas?' }[part];
  return (
    <main className={`fin piel clara en-${part} ${done ? 'listo' : ''}`}>
      <Backdrop tone="mango" rays={part === 'podio'} />
      {part === 'podio' && <Confetti />}
      <header>{menu}<div><h1 key={part} style={{ '--l': title.length } as CSSProperties}>{title}</h1>{part === 'podio' && mine.place > 1 && !duo && <small>Quedaste en el {mine.place}.º lugar</small>}</div><ChatButton room /></header>
      <section key={part}>
        {part === 'podio' && (duo ? <Duo r={r} /> : <Steps r={r} />)}
        {part === 'tabla' && <Clasif r={r} />}
        {part === 'premios' && <Rows list={rows} />}
        {part === 'tarjeta' && <Tarjeta r={r} />}
        {part === 'gente' && (
          <div className="conocidos">
            {people.map(([id, c]) => <button key={id} disabled={c.rel === 'enviada' || c.rel === 'amigo'} onClick={() => add(id, c)} aria-label={`Agregar a ${c.name}`}><span className="retrato"><Avatar r={r} p={byId(r, id)} /><i>{c.rel === 'enviada' || c.rel === 'amigo' ? <Listo /> : <Mas />}</i></span><b>{c.name}</b></button>)}
          </div>
        )}
      </section>
      {(part === 'podio' || live) && <ReactionBar r={r} solo={part !== 'podio'} />}
      {part === 'podio' && s?.on && !s.me && (s.google || s.mail) && <button className="btn noche" onClick={() => openSheet('entrar')}>Guardar mi resultado</button>}
      {part === 'podio' && (host ? <button className="btn grande brilla" onClick={() => { tap(); act({ type: 'again' }); }}>Otra partida</button> : <p className="espera"><i /><i /><i />{nameOf(r, r.hostId)} puede empezar otra</p>)}
      <nav className="nav" aria-label="Final" style={{ '--i': at, '--c': parts.length } as CSSProperties}>
        <div><span className="luz" />{parts.map(([k, name, icon]) => <button key={k} aria-current={k === parts[at][0] ? 'page' : undefined} onClick={() => { if (k !== part) tap(); setPart(k); }}><i>{icon}{k === 'premios' && news > 0 && <em>{news}</em>}</i>{name}</button>)}</div>
      </nav>
    </main>
  );
}
