/** Amistades: la lista, la ficha de cada persona y el sitio para agregar. Con espacio, la lista y lo abierto van juntos. */
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { fold, match } from '../../shared/buscar.ts';
import { marksOf } from '../../shared/marcas.ts';
import { LEFT, type Account, type Card, type GameStats, type Rivalry, type Stats } from '../../shared/types.ts';
import { ask, loadFriends, openSheet, playWith, refresh, seen, statusOf, toast, useAccount } from './cuenta.ts';
import { forgetTalks, show, talkTo, useChat } from './chat.ts';
import { Face } from './Cara.tsx';
import { Cotorra } from './Cotorra.tsx';
import { Cerrar, Corona, CoronaPuesta, Dado, Globo, Listo, Llama, Lupa, PeonMas, PeonMenos, Fichas, Prohibido, Puntos, Sigue, Trofeo, Volver } from './Figuras.tsx';
import { GameArt } from './Laminas.tsx';
import { Trophies, useStats, wonOf } from './Logros.tsx';
import { better, ENDED, Games, lookOf, sayMark, shared, useGame } from './Palmares.tsx';
import { Act, Bar, colors, Head, Lift, moving, Num, Screen, travel, useWide, Wall } from './Plena.tsx';
import { Add, Ghosts } from './Search.tsx';
import { ifSure } from './sure.tsx';
import { tint } from './tint.ts';
import { fmt } from './ui.tsx';
import mal from './ave-mal.svg';

const STATUS = { libre: 'En línea', jugando: 'Jugando', fuera: '' };
export const played = (c: Card) => (c.duel?.[0] ?? 0) + (c.duel?.[1] ?? 0);
const date = (at: number) => new Date(at).toLocaleDateString('es', { day: 'numeric', month: 'short' });

/** Lo que han jugado juntos. Al terminar otra partida cambia el marcador, y con él su historia. */
export function useRivalry(c?: Card): Rivalry | null {
  const [r, setR] = useState<Rivalry | null>(null);
  useEffect(() => { if (!c) return; let live = true; void ask('amigos:historia', { id: c.id }).then((x) => { if (live && x.ok) setR(x.rivalry); }); return () => { live = false; }; }, [c?.id, c && played(c)]);
  return r;
}

/** El marcador entre las dos: la corona es de quien va ganando, y el fuego de quien lleva la racha. */
export function Duel({ me, c, r }: { me: Account; c: Card; r: Rivalry | null }) {
  const [won, lost] = c.duel ?? [0, 0];
  if (!won && !lost) return null;
  const n = r ? Math.abs(r.streak) : 0;
  const side = (who: Account | Card, name: string, ahead: boolean, hot: boolean) => (
    <span className={ahead ? 'gana' : ''}><i>{ahead && <CoronaPuesta />}<Face c={{ ...who, frame: ahead ? null : who.frame, status: undefined }} /></i>{name}{hot && n > 1 && <em aria-label={`${n} seguidas`}><Llama />{n}</em>}</span>
  );
  return (
    <div className="marcador">
      {side(me, 'Tú', won > lost, !!r && r.streak > 0)}
      <strong role="img" aria-label={`${won} a ${lost}`}><b className={won > lost ? 'gana' : ''}><Num id={`${c.id}.w`} n={won} /></b><i /><b className={lost > won ? 'gana' : ''}><Num id={`${c.id}.l`} n={lost} /></b></strong>
      {side(c, c.name, lost > won, !!r && r.streak < 0)}
    </div>
  );
}

type Row = [icon: ReactNode, name: string, mine: number | null, theirs: number | null, say: (n: number) => string, how?: 'menos' | 'igual'];
/** Tus números frente a los suyos, de todo junto o de un juego. En cada fila resalta quien va mejor. */
function Facing({ mine, theirs, id, name, quiet }: { mine: Stats | null; theirs: Stats | null; id: string; name: string; quiet: boolean }) {
  const games = shared(mine?.by, theirs?.by), [on, pick] = useGame(`frente ${id}`, games, true);
  if (!theirs || !games.length) return null;
  // Quienes solo han jugado a una cosa la ven entera, sin escoger nada.
  const game = on || (games.length === 1 ? games[0] : null), of = (s: Stats): Pick<GameStats, 'games' | 'wins' | 'marks'> => (game ? s.by.find((x) => x.game === game) ?? { games: 0, wins: 0, marks: {} } : { games: s.games, wins: s.wins, marks: {} });
  const [me, them] = [mine && of(mine), of(theirs)];
  const rows: Row[] = [
    [<Trofeo />, 'Victorias', me && me.wins, them.wins, String], [<Dado />, 'Partidas', me && me.games, them.games, String, 'igual'],
    ...(on ? [] : [[<Llama />, 'Mejor racha', mine && mine.streak, theirs.streak, String] as Row]),
    ...(game ? marksOf(game).map(([k, how]): Row => [lookOf(k).icon, lookOf(k).name, me?.marks[k] || null, them.marks[k] || null, (n) => sayMark(k, n), better(k, how)]) : []),
  ];
  const some = rows.filter(([, , a, b]) => a || b);
  // En los tiempos gana el más corto; haber jugado más no es ganar.
  const best = (a: number | null, b: number | null, how?: string) => how !== 'igual' && a !== null && (b === null || (how === 'menos' ? a < b : a > b));
  const cell = (a: number | null, b: number | null, say: (n: number) => string, how?: string) => <td className={best(a, b, how) ? 'gana' : ''}><b>{a === null ? '–' : say(a)}</b></td>;
  return (
    <section className="pl-juego">
      <Games games={games} on={on} pick={pick} all />
      <table className="frente">
        <colgroup><col /><col /><col /></colgroup>
        <thead className={quiet ? 'oculto' : ''}><tr><th scope="col">Tú</th><td /><th scope="col">{name}</th></tr></thead>
        <tbody>{some.map(([icon, label, a, b, say, how]) => <tr key={label}>{cell(a, b, say, how)}<th scope="row"><span>{icon}{label}</span></th>{cell(b, a, say, how)}</tr>)}</tbody>
      </table>
    </section>
  );
}

const Past = ({ r }: { r: Rivalry | null }) => !r?.games ? null : (
  <section>
    <h3>Últimas partidas</h3>
    <ul className="pasado">{r.last.map((g) => {
      const how = (g.together ? g.place === 1 : g.place < g.theirPlace) ? 'gano' : g.together || g.place > g.theirPlace ? 'pierdo' : 'igual';
      // Si alguien dejó la partida, los puntos ya no dicen nada. En un tablero se dice cómo acabó.
      const [me, them] = [g.place >= LEFT, g.theirPlace >= LEFT], said = g.end ? how !== 'igual' && ENDED[g.end] : g.count !== null && `${fmt(g.count)} a ${fmt(g.theirCount!)}`;
      return (
        <li key={g.at} className={how}><GameArt k={g.game} chico /><b>{me && them ? 'Abandonaron' : g.together ? (how === 'gano' ? 'Ganaron' : 'Perdieron') : { gano: 'Ganaste', pierdo: 'Perdiste', igual: g.end ? 'Tablas' : 'Empate' }[how]}</b>
          <span>{me && them ? '' : me ? 'Abandonaste' : them ? 'Abandonó' : g.together ? 'En equipo' : said || ''}</span><time>{date(g.at)}</time></li>
      );
    })}</ul>
  </section>
);

type Change = (c: Card, op: string, done?: string) => void;
/** La ficha de una amistad. Que está en línea lo dice el punto de su foto; si juega, se lee debajo, al centro. */
function Friend({ c, me, back, change }: { c: Card; me: Account; back?: () => void; change: Change }) {
  const [menu, setMenu] = useState(false);
  const r = useRivalry(c);
  const title = useRef<HTMLHeadingElement>(null);
  const body = useRef<HTMLDivElement>(null);
  const mine = useStats(me.id), theirs = useStats(c.id);
  const groups = (useChat().rows ?? []).filter((g) => g.kind === 'grupo' && g.members.some((m) => m.id === c.id));
  useEffect(() => title.current?.focus({ preventScroll: true }), []);
  return (
    <div className="pane suya" style={colors(tint(c.id))}>
      <Bar title={c.name} scroll={body} left={back && <button className="redondo" aria-label="Volver" onClick={back}><Volver /></button>} right={<button className="redondo" aria-label={`Opciones de ${c.name}`} onClick={() => setMenu(true)}><Puntos /></button>} />
      <div className="rollo" ref={body}>
        <header className="heroe"><Wall /><div className="foto"><Face c={c} /></div><h2 ref={title} tabIndex={-1}>{c.name}</h2><p>@{c.alias}{c.status === 'jugando' ? <em>{STATUS.jugando}</em> : c.status === 'libre' && <span className="oculto">{STATUS.libre}</span>}</p></header>
        <div className="adentro">
          <div className="duo"><button className="btn" onClick={() => void playWith(c.id, c.name)}><Dado /> Jugar</button><button className="btn blanco" onClick={() => void talkTo(c.id)}><Globo /> Chatear</button></div>
          <Duel me={me} c={c} r={r} />
          <Facing key={c.id} mine={mine.st} theirs={theirs.st} id={c.id} name={c.name} quiet={played(c) > 0} />
          {theirs.st && wonOf(theirs.st) > 0 && <Trophies st={theirs.st} />}
          <Past r={r} />
          {groups.length > 0 && <section><h3>Grupos en común</h3>{groups.map((g) => <button key={g.id} className="row" onClick={() => show({ kind: 'chat', id: g.id })}><Fichas /><span>{g.name}</span><Sigue /></button>)}</section>}
        </div>
      </div>
      {menu && (
        <Lift label={`Opciones de ${c.name}`} close={() => setMenu(false)}>
          <h3>{c.name} <small>@{c.alias}</small></h3>
          <Act icon={<PeonMenos />} onClick={() => ifSure(`¿Quitar a ${c.name} de tus amistades?`, 'Quitar', true, () => change(c, 'quitar'))}>Quitar de mis amistades</Act>
          <Act icon={<Prohibido />} bad onClick={() => ifSure(`¿Bloquear a ${c.name}? No podrá encontrarte ni invitarte.`, 'Bloquear', true, () => change(c, 'bloquear', `Bloqueaste a ${c.name}`))}>Bloquear</Act>
        </Lift>
      )}
    </div>
  );
}

function Row({ c, now, enter }: { c: Card; now: boolean; enter: (c: Card) => void }) {
  const [won, lost] = c.duel ?? [0, 0];
  const [still] = useState(moving);
  return (
    <li className={`amistad ${c.status} ${still ? 'quieto' : ''}`}>
      <button data-id={c.id} aria-current={now || undefined} aria-label={`${c.name}${STATUS[c.status!] && `, ${STATUS[c.status!].toLowerCase()}`}${won + lost > 0 ? `, van ${won} a ${lost}` : ''}`} onClick={() => enter(c)}><Face c={c} /><span><b>{c.name}</b>{c.status === 'jugando' && <small>{STATUS.jugando}</small>}</span>
        {won + lost > 0 && <i className={won > lost ? 'gana' : won < lost ? 'pierde' : ''}>{won > lost && <Corona />}{won}–{lost}</i>}</button>
      {c.status === 'libre' ? <button className="mini go" aria-label={`Jugar con ${c.name}`} onClick={() => void playWith(c.id, c.name)}><Dado /></button> : <button className="mini" aria-label={`Chatear con ${c.name}`} onClick={() => void talkTo(c.id)}><Globo /></button>}
    </li>
  );
}

export function Friends({ me, over, room }: { me: Account; over: ReactNode; room: boolean }) {
  const { version, notice, presence, sub } = useAccount();
  const wide = useWide();
  const [list, setList] = useState<Card[] | null>(null);
  const [first, setFirst] = useState<Card | null>(null);
  const [q, setQ] = useState('');
  const [error, setError] = useState('');
  const body = useRef<HTMLDivElement>(null);
  const scrolled = useRef(0);
  // Solo vale la última petición: una respuesta lenta no deshace lo que se acaba de tocar.
  const turn = useRef(0);
  const load = async () => {
    const mine = ++turn.current;
    const r = await loadFriends();
    if (mine !== turn.current) return;
    if (r.ok) { setList(r.friends); setError(''); } else setError(r.error!);
  };
  // El servidor avisa de cada cambio. La vuelta lenta es solo por si se perdió alguno.
  useEffect(() => { void load(); const t = setInterval(() => { if (!document.hidden) void load(); }, 60_000); return () => { clearInterval(t); turn.current++; }; }, [version]);
  useEffect(() => {
    // Llegó por el enlace o el QR de alguien.
    let alias: string | null = null;
    try { alias = sessionStorage.getItem('amigo'); sessionStorage.removeItem('amigo'); } catch { /* modo privado */ }
    if (alias && alias.toLowerCase() !== me.alias) void ask('amigos:alias', { alias }).then((r) => { if (!r.ok) return toast(r.error!); if (r.card.rel === 'amigo') openSheet('amigos', r.card.id); else setFirst(r.card); });
  }, []);
  /** Se ve hecho al tocar; si el servidor dice que no, vuelve a como estaba. */
  const change = async (c: Card, op: string, done?: string) => {
    const before = list;
    turn.current++;
    setList((l) => l && (op === 'aceptar' ? l.map((x) => (x.id === c.id ? { ...x, rel: 'amigo', status: x.status ?? 'fuera' } : x)) : l.filter((x) => x.id !== c.id)));
    if (sub === c.id) openSheet('amigos');
    const r = await ask('amigos:cambiar', { op, id: c.id });
    if (!r.ok) { setList(before); toast(r.error!); } else {
      if (done) toast(done);
      if (op === 'bloquear') forgetTalks();
      if (notice?.from.id === c.id) seen();
      void refresh();
    }
    void load();
  };
  const all = (list ?? []).map((c) => (c.rel === 'amigo' ? { ...c, status: statusOf(presence, c) } : c));
  const root = () => body.current?.closest('dialog');
  const faceOf = (id: string) => [...root()?.querySelectorAll<HTMLElement>('[data-id]') ?? []].find((x) => x.dataset.id === id)?.querySelector('.face');
  const keep = () => { if (!sub) scrolled.current = body.current?.scrollTop ?? 0; };
  const enter = (c: Card) => { keep(); travel('va', () => openSheet('amigos', c.id), { from: faceOf(c.id), to: () => root()?.querySelector('.heroe .face') }); };
  const add = () => { keep(); travel('va', () => openSheet('amigos', 'agregar')); };
  const home = () => {
    const id = sub;
    travel('vuelve', () => openSheet('amigos'), { after: () => { body.current?.scrollTo(0, scrolled.current); faceOf(id)?.closest('button')?.focus({ preventScroll: true }); }, from: root()?.querySelector('.heroe .face'), to: () => faceOf(id) });
  };
  const close = () => openSheet(null);
  const open = all.find((c) => c.id === sub && c.rel === 'amigo');
  // Si dejó de estar en la lista, su ficha queda cerrada: no se abre sola si algún día vuelve.
  const lost = !!sub && sub !== 'agregar' && !!list && !open;
  useEffect(() => { if (lost) openSheet('amigos'); }, [lost]);
  const asks = all.filter((c) => c.rel === 'recibida');
  const sent = all.filter((c) => c.rel === 'enviada');
  const order = { libre: 0, jugando: 1, fuera: 2 };
  const mine = all.filter((c) => c.rel === 'amigo').sort((a, b) => order[a.status!] - order[b.status!] || played(b) - played(a));
  const like = fold(q);
  const friends = like ? mine.filter((c) => match(like, c) >= 0) : mine;
  const here = friends.filter((c) => c.status !== 'fuera'), away = friends.filter((c) => c.status === 'fuera');
  const rows = (l: Card[]) => <ul>{l.map((c) => <Row key={c.id} c={c} now={wide && c.id === sub} enter={enter} />)}</ul>;
  const lista = (
    <>
      <Head title="Amistades" close={room ? close : undefined}>{(!wide || open) && <button className="mini oro" aria-label="Agregar" onClick={add}><PeonMas /><span>Agregar</span></button>}</Head>
      <div className="adentro lista" ref={body}>
        {mine.length > 9 && <label className="search"><Lupa /><input type="search" value={q} maxLength={24} placeholder="Buscar" aria-label="Buscar en tus amistades" autoComplete="off" onChange={(e) => setQ(e.target.value)} />{q && <button type="button" aria-label="Borrar la búsqueda" onClick={() => setQ('')}><Cerrar /></button>}</label>}
        {asks.length > 0 && <section className="piden"><h3><PeonMas />Quieren agregarte</h3>{asks.map((c) => (
          <div key={c.id} className="friend"><Face c={c} /><div><b>{c.name}</b><small>@{c.alias}</small></div><button className="mini" aria-label={`Rechazar a ${c.name}`} onClick={() => void change(c, 'quitar')}><Cerrar /></button><button className="mini go" aria-label={`Aceptar a ${c.name}`} onClick={() => void change(c, 'aceptar')}><Listo /><span>Aceptar</span></button></div>
        ))}</section>}
        {!list && !error && <Ghosts />}
        {error && !list && <div className="blank"><img src={mal} alt="" /><b>{error}</b><button className="mini" onClick={() => { setError(''); void load(); }}>Volver a intentar</button></div>}
        {here.length > 0 && <section><h3>En línea <small>{here.length}</small></h3>{rows(here)}</section>}
        {away.length > 0 && <section>{here.length > 0 && <h3>Desconectadas <small>{away.length}</small></h3>}{rows(away)}</section>}
        {list && !mine.length && !asks.length && <div className="nadie"><Cotorra mood="feliz" look={[0, 1]} /><b>Agrega a tu gente</b>{!wide && <button className="btn" onClick={add}><PeonMas /> Agregar</button>}</div>}
        {like && !friends.length && <p className="empty">Nadie con ese nombre</p>}
      </div>
    </>
  );
  const cancel = (c: Card) => void change(c, 'quitar');
  const pane = open ? <Friend key={open.id} c={open} me={me} back={wide ? undefined : home} change={(c, op, done) => void change(c, op, done)} />
    : wide || sub === 'agregar' ? <div className="pane"><Add me={me} first={first} sent={sent} cancel={cancel} changed={() => void load()} back={wide ? undefined : home} /></div> : null;
  return (
    <Screen label="Amistades" name="amistades" bar={!wide && open ? tint(open.id)[0] : undefined} two={wide} nav={!room && (wide || !sub) && 'amigos'} back={() => (sub ? home() : close())} over={over}>
      {wide ? <><nav className="lado" aria-label="Tus amistades">{lista}</nav>{pane}</> : pane ?? <div className="pane">{lista}</div>}
    </Screen>
  );
}
