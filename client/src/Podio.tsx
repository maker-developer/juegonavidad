import { useEffect, useState, type CSSProperties, type ReactNode } from 'react';
import { sideOf } from '../../shared/cuadrado.ts';
import { team } from '../../shared/domino.ts';
import { listed } from '../../shared/texto.ts';
import type { Award, Card, PlayerView, RoomView } from '../../shared/types.ts';
import { ChatButton } from './Chat.tsx';
import { openSheet, ask, praised, setMe, toast, useAccount } from './cuenta.ts';
import { TROPHY } from './Logros.tsx';
import { Casa } from './Figuras.tsx';
import { Backdrop } from './Fondo.tsx';
import { Confetti, Grada, ReactionBar } from './fx.tsx';
import { photo, Pieza } from './Horno.tsx';
import { Avion, Corona, Fichas, Listo, Mas, Trofeo } from './Iconos.tsx';
import { AWARD, Crono, Medalla, Posiciones, Puerta } from './IconosJuego.tsx';
import { Clasif } from './Marcador.tsx';
import { useOpenMic } from './Microfono.tsx';
import { act, quit } from './net.ts';
import { Face } from './Cara.tsx';
import { isChess, whyOf } from './duelo.ts';
import { Figura3, type Board } from './Escaque.tsx';
import { tap } from './sound.ts';
import { Tarjeta } from './Tarjeta.tsx';
import { calm } from './transicion.ts';
import { Avatar, brief, byId, fmt, leavers, nameOf, outcome, secs, table } from './ui.tsx';
import { Comparte, Piden } from './Vivo.tsx';
import './podio.css';

/** El pedestal, en 3D: la tapa y el pie guardan su proporción y el cuerpo se estira hasta donde haga falta. Si no hay fotos, queda la columna plana. */
function Peana({ n, children }: { n: number; children: ReactNode }) {
  const [bad, setBad] = useState(() => !photo(`peana${n}-tapa`));
  return <div className={bad ? 'bloque' : 'peana'}>{!bad && <span aria-hidden>{['tapa', 'cuerpo', 'pie'].map((x) => <img key={x} src={photo(`peana${n}-${x}`)} alt="" draggable={false} decoding="sync" onError={() => setBad(true)} />)}</span>}{children}</div>;
}

/** Un escalón: una persona o, por parejas, un lado entero. */
interface Rung { place: number; people: PlayerView[]; /** Dejaron la partida a la mitad. */ left?: boolean }
const paired = (r: RoomView) => !!(r.domino ?? r.cuadrado ?? r.parchis)?.pairs;
/** Los lados de una partida por parejas, del primero al último, con la gente de cada uno. */
function sides(r: RoomView): Rung[] {
  const { seats } = (r.domino ?? r.cuadrado ?? r.parchis)!, all = new Map<number, PlayerView[]>();
  seats.forEach((id, i) => {
    const p = r.players.find((x) => x.id === id), side = r.cuadrado ? sideOf(true, i, seats.length) : team(i);
    // En el parchís, quien se queda sin pareja lleva los dos colores.
    if (p && !all.get(side)?.includes(p)) all.set(side, [...(all.get(side) ?? []), p]);
  });
  return [...all.values()].map((people) => ({ place: people[0].place, people })).sort((x, y) => x.place - y.place);
}
/** Quién va en cada escalón. Los que quedan vacíos son para quienes se fueron, que también jugaron. */
function rungs(r: RoomView): Rung[] {
  const left = leavers(r), gone = (people: PlayerView[]): Rung => ({ place: 0, people, left: true });
  if (!paired(r)) return table(r).slice(0, 3).map((p) => (p.place && !left.some((x) => x.id === p.id) ? { place: p.place, people: [p] } : gone([p])));
  const all = sides(r).slice(0, 3);
  return all.length < 2 && left.length ? [...all, gone(left.slice(0, 3))] : all;
}
/** Con qué se anuncia el final. */
function headline(r: RoomView, max?: number): string {
  if (r.duelo?.end && r.duelo.won === null) return '¡Tablas!';
  const first = rungs(r).filter((x) => x.place === 1), won = first[0]?.people ?? [];
  // Solo pasa si se acaba antes de tiempo un juego que no desempata.
  if (first.length > 1) return '¡Empate!';
  if (won.some((p) => p.id === r.me)) return won.length > 1 ? '¡Ganamos!' : '¡Ganaste!';
  // Tres nombres no caben en el título.
  return won.length > 2 ? '¡Ganó el trío!' : `¡${won.length > 1 ? 'Ganaron' : 'Ganó'} ${listed(won.map((p) => (max ? brief(r, p, max) : p.name)))}!`;
}

/** Con cuánto quedó. Los puntos se entienden solos; lo demás dice qué es. */
const Tanto = ({ r, p }: { r: RoomView; p: PlayerView }) => { const { n, unit } = outcome(r, p); return <><strong>{fmt(n)}</strong>{(r.parchis || r.cuadrado) && <small>{unit}</small>}</>; };

/** Los escalones, uno por persona o por pareja. Se descubren del tercero al primero. */
function Steps({ r }: { r: RoomView }) {
  const all = rungs(r), d = r.duelo, duo = paired(r) || !!d, even = !!d && d.won === null, wins = !!d && d.tally.some(Boolean), noted = all.some((x) => x.people.length < 2 && x.people[0].edge);
  return (
    <div className={`escalones ${duo ? 'duo' : ''} ${noted ? 'con-razon' : ''} ${duo && all.length > 2 ? 'trio' : ''} ${even ? 'tablas' : ''}`}>
      {(duo && all.length < 3 ? [0, 1] : [1, 0, 2]).map((at) => {
        const x = all[at];
        if (!x) return <i key={at} />;
        const n = even ? 2 : x.place || at + 1, seat = d ? d.seats.indexOf(x.people[0].id) : -1, many = x.people.length > 1, long = Math.max(...x.people.map((p) => brief(r, p).length));
        return (
          <div key={at} className={`escalon e${n} ${x.left ? 'dejo' : ''} ${x.people.length > 2 ? 'tres' : ''}`}>
            <span className="retrato">{x.people.map((p) => <Avatar key={p.id} r={r} p={p} />)}{x.place === 1 && !even && <Corona />}</span>
            <Peana n={n}>
              {x.left ? <Puerta /> : even ? <i className="trebejo"><Figura3 game={r.game as Board} p={seat ? (isChess(r) ? 'k' : 'N') : isChess(r) ? 'K' : 'B'} /></i> : <Pieza k={`medalla${n}`} big label={`Puesto ${n}`} plan={<em>{n}</em>} />}
              {x.people.map((p) => <b key={p.id} style={{ '--l': long } as CSSProperties}>{brief(r, p)}</b>)}
              {x.left ? <small>{many ? 'Se fueron' : 'Se fue'}</small> : !d ? <Tanto r={r} p={x.people[0]} /> : wins && seat >= 0 && <><strong>{d.tally[seat]}</strong><small>{d.tally[seat] === 1 ? 'ganada' : 'ganadas'}</small></>}
              {!many && x.people[0].edge && <small>{x.people[0].edge}</small>}
            </Peana>
          </div>
        );
      })}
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
  const list = awards(r), up = rungs(r).flatMap((x) => x.people.map((p) => p.id)), more = table(r).length > up.length;
  return (
    <main className={`fin-tv piel clara ${!more && !list.length ? 'solo' : ''}`}>
      <Backdrop tone="mango" rays />
      <Confetti />
      <div className="botones">{menu}</div>
      <h1 className={paired(r) ? 'largo' : undefined}>{headline(r)}{r.duelo && <small>{whyOf(r, r.duelo)}</small>}</h1>
      <Steps r={r} />
      <section>{more && <Clasif r={r} up={up} />}<Rows list={list} /></section>
      <Grada r={r} tv />
    </main>
  );
}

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
    if (s?.me && r.me) for (const p of others) void ask('amigos:alias', { alias: p.alias }).then((x) => { if (x.ok) setRel((o) => ({ ...o, [p.id]: x.card })); });
  }, [s?.me?.id, others.map((p) => p.alias).join()]);
  const people = Object.entries(rel).filter(([, c]) => c.rel !== 'amigo' || c.fresh);
  const add = (id: string, c: Card) => { tap(); void ask('amigos:cambiar', { op: c.rel === 'recibida' ? 'aceptar' : 'pedir', id: c.id }).then((x) => (x.ok ? setRel((o) => ({ ...o, [id]: { ...c, rel: x.rel!, fresh: true } })) : toast(x.error!))); };
  const host = r.me === r.hostId;
  const wear = (id: string) => { tap(); void ask('cuenta:guardar', { frame: id }).then((x) => (x.ok ? setMe(x.me) : toast(x.error!))); };
  const news = earned.filter((t) => s?.me && s.me.frame !== t.id).length;
  // Los trofeos recién ganados van primero: se tocan para ponérselos.
  const prizes: Row[] = s?.me ? earned.slice(0, 3).map((t) => ({ key: t.id, icon: TROPHY[t.id] ?? <Medalla />, color: '#fb4b61', title: t.name, text: s.me!.frame === t.id ? 'Lo llevas puesto' : 'Trofeo nuevo. Toca y póntelo', face: <Face c={{ ...s.me!, frame: t.id }} />, worn: s.me!.frame === t.id, wear: () => wear(t.id) })) : [];
  const mine = byId(r, r.me), rows = [...prizes, ...awards(r)];
  const parts: [Part, string, ReactNode][] = [['podio', 'Podio', <Trofeo />]];
  // Quien solo miraba no tiene resultado que contar.
  if (mine?.place) parts.push(['tarjeta', 'Compartir', <Avion />]);
  if (people.length) parts.push(['gente', 'Agregar', <Fichas />]);
  if (rows.length) parts.splice(1, 0, ['premios', 'Premios', <Medalla />]);
  // La tabla hace falta si alguien se queda sin escalón.
  if (table(r).length > rungs(r).reduce((n, x) => n + x.people.length, 0)) parts.splice(1, 0, ['tabla', 'Tabla', <Posiciones />]);
  const at = Math.max(0, parts.findIndex(([k]) => k === part));
  const title = part === 'podio' ? headline(r, 9) : { tabla: 'La tabla', premios: 'Los premios', tarjeta: 'Tu tarjeta', gente: '¿Los agregas?' }[part];
  return (
    <main className={`fin piel clara en-${part} ${done ? 'listo' : ''}`}>
      <Backdrop tone="mango" rays={part === 'podio'} />
      {part === 'podio' && <Confetti />}
      <header>{menu}<div><h1 key={part} style={{ '--l': title.length } as CSSProperties}>{title}</h1>{part === 'podio' && (r.duelo ? <small>{whyOf(r, r.duelo)}</small> : mine && mine.place > 1 && !paired(r) && <small>Quedaste en el {mine.place}.º lugar</small>)}</div>{r.mira ? <Comparte r={r} /> : <ChatButton room />}</header>
      <section key={part}>
        {part === 'podio' && <Steps r={r} />}
        {part === 'tabla' && <Clasif r={r} />}
        {part === 'premios' && <Rows list={rows} />}
        {part === 'tarjeta' && <Tarjeta r={r} />}
        {part === 'gente' && (
          <div className="conocidos">
            {people.map(([id, c]) => <button key={id} disabled={c.rel === 'enviada' || c.rel === 'amigo'} onClick={() => add(id, c)} aria-label={`Agregar a ${c.name}`}><span className="retrato"><Avatar r={r} p={byId(r, id)} /><i>{c.rel === 'enviada' || c.rel === 'amigo' ? <Listo /> : <Mas />}</i></span><b>{c.name}</b></button>)}
          </div>
        )}
      </section>
      {part === 'podio' && done && <Piden r={r} />}
      {(part === 'podio' || live) && <ReactionBar r={r} solo={part !== 'podio'} />}
      {part === 'podio' && !r.mira && s?.on && !s.me && (s.google || s.mail) && <button className="btn noche" onClick={() => openSheet('entrar')}>Guardar mi resultado</button>}
      {part === 'podio' && !r.mira && (
        <footer>
          <button className="btn blanco" onClick={() => { tap(); void quit(); }}><Casa />Inicio</button>
          {host ? <button className="btn grande brilla" onClick={() => { tap(); act({ type: 'again' }); }}>Otra partida</button> : <p className="espera"><i /><i /><i /><span>{brief(r, byId(r, r.hostId), 12)} puede empezar otra</span></p>}
        </footer>
      )}
      {parts.length > 1 && <nav className="nav" aria-label="Final" style={{ '--i': at, '--c': parts.length } as CSSProperties}>
        <div><span className="luz" />{parts.map(([k, name, icon]) => <button key={k} aria-current={k === parts[at][0] ? 'page' : undefined} onClick={() => { if (k !== part) tap(); setPart(k); }}><i>{icon}{k === 'premios' && news > 0 && <em>{news}</em>}</i>{name}</button>)}</div>
      </nav>}
    </main>
  );
}
