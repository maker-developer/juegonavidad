/** Amistades: la lista, la ficha de cada persona y el sitio para agregar. Con espacio, la lista y lo abierto van juntos. */
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { ArrowLeft, Ban, Ellipsis, Flame, Gamepad2, MessageCircle, Search, UserMinus, UserPlus, Users, WifiOff, X } from 'lucide-react';
import { fold, match } from '../../shared/buscar.ts';
import type { Account, Card, Rivalry, Stats } from '../../shared/types.ts';
import { ask, loadFriends, openSheet, playWith, refresh, seen, statusOf, toast, useAccount } from './cuenta.ts';
import { forgetTalks, show, talkTo, useChat } from './chat.ts';
import { Face } from './Cara.tsx';
import { aim, secs, useStats, Won, wonOf } from './Logros.tsx';
import { Bar, Head, Lift, Screen, travel, useWide } from './Plena.tsx';
import { Add, Ghosts } from './Search.tsx';
import { ifSure } from './sure.tsx';
import { tint } from './tint.ts';
import { fmt } from './ui.tsx';
import feliz from './ave-feliz.svg';

const CORAL = ['#ff6675', '#1b1540'] as const;
const STATUS = { libre: 'En línea', jugando: 'Jugando', fuera: '' };
const played = (c: Card) => (c.duel?.[0] ?? 0) + (c.duel?.[1] ?? 0);
const date = (at: number) => new Date(at).toLocaleDateString('es', { day: 'numeric', month: 'short' });

/** El marcador entre las dos, y quién lleva la racha. */
function Duel({ me, c, r }: { me: Account; c: Card; r: Rivalry | null }) {
  const [won, lost] = c.duel ?? [0, 0];
  if (!won && !lost) return null;
  const n = r ? Math.abs(r.streak) : 0;
  const run = n > 1 && <em><Flame /> {n} seguidas</em>;
  return (
    <div className="marcador">
      <span className={won > lost ? 'gana' : ''}><Face c={me} />Tú{r && r.streak > 0 && run}</span>
      <strong role="img" aria-label={`${won} a ${lost}`}><b className={won > lost ? 'gana' : ''}>{won}</b><i /><b className={lost > won ? 'gana' : ''}>{lost}</b></strong>
      <span className={lost > won ? 'gana' : ''}><Face c={{ ...c, status: undefined }} />{c.name}{r && r.streak < 0 && run}</span>
    </div>
  );
}

/** Tus números frente a los suyos. En cada fila resalta quien va mejor. */
function Facing({ mine, theirs, name, quiet }: { mine: Stats | null; theirs: Stats | null; name: string; quiet: boolean }) {
  if (!theirs) return null;
  const rows: [string, number | null, number | null, (n: number) => string, ('menos' | 'igual')?][] = [
    ['Victorias', mine?.wins ?? null, theirs.wins, String], ['Partidas', mine?.games ?? null, theirs.games, String, 'igual'],
    ['Aciertos', mine && aim(mine), aim(theirs), (n) => `${n} %`], ['Más rápida', mine?.fast ?? null, theirs.fast, secs, 'menos'],
    ['Reflejos', mine?.reflex ?? null, theirs.reflex, secs, 'menos'], ['Robos', mine?.steals ?? null, theirs.steals, String], ['Trofeos', mine && wonOf(mine), wonOf(theirs), String],
  ];
  const some = rows.filter(([, a, b]) => a || b);
  if (!some.length) return null;
  // En los tiempos gana el más corto; haber jugado más no es ganar.
  const best = (a: number | null, b: number | null, how?: string) => how !== 'igual' && a !== null && (b === null || (how === 'menos' ? a < b : a > b));
  return (
    <table className="frente">
      <thead className={quiet ? 'oculto' : ''}><tr><th scope="col">Tú</th><td /><th scope="col">{name}</th></tr></thead>
      <tbody>{some.map(([label, a, b, say, how]) => (
        <tr key={label}><td className={best(a, b, how) ? 'gana' : ''}>{a === null ? '–' : say(a)}</td><th scope="row">{label}</th><td className={best(b, a, how) ? 'gana' : ''}>{b === null ? '–' : say(b)}</td></tr>
      ))}</tbody>
    </table>
  );
}

const Past = ({ r }: { r: Rivalry | null }) => !r?.games ? null : (
  <section>
    <h3>Últimas partidas</h3>
    <ul className="pasado">{r.last.map((g) => {
      const how = g.place < g.theirPlace ? 'gano' : g.place > g.theirPlace ? 'pierdo' : 'igual';
      return <li key={g.at}><i className={how} /><b>{{ gano: 'Ganaste', pierdo: 'Perdiste', igual: 'Empate' }[how]}</b><span>{fmt(g.score)} a {fmt(g.theirScore)}</span><time>{date(g.at)}</time></li>;
    })}</ul>
  </section>
);

type Change = (c: Card, op: string, done?: string) => void;
/** La ficha de una amistad. */
function Friend({ c, me, back, change }: { c: Card; me: Account; back?: () => void; change: Change }) {
  const [menu, setMenu] = useState(false);
  const [r, setR] = useState<Rivalry | null>(null);
  const title = useRef<HTMLHeadingElement>(null);
  const body = useRef<HTMLDivElement>(null);
  const mine = useStats(me.id), theirs = useStats(c.id);
  const groups = (useChat().rows ?? []).filter((g) => g.kind === 'grupo' && g.members.some((m) => m.id === c.id));
  useEffect(() => title.current?.focus({ preventScroll: true }), []);
  // Al terminar otra partida cambia el marcador, y con él lo que han jugado.
  useEffect(() => { let live = true; void ask('amigos:historia', { id: c.id }).then((x) => { if (live && x.ok) setR(x.rivalry); }); return () => { live = false; }; }, [c.id, played(c)]);
  const [tone, letter] = tint(c.id);
  return (
    <div className="pane suya" style={{ '--tono': tone, '--letra': letter } as React.CSSProperties}>
      <Bar title={c.name} scroll={body} left={back && <button aria-label="Volver" onClick={back}><ArrowLeft /></button>} right={<button aria-label={`Opciones de ${c.name}`} onClick={() => setMenu(true)}><Ellipsis /></button>} />
      <div className="rueda" ref={body}>
        <header className="heroe"><div className="aros"><Face c={c} /></div><h2 ref={title} tabIndex={-1}>{c.name}</h2><p>{STATUS[c.status!] || `@${c.alias}`}</p></header>
        <div className="adentro">
          <div className="duo"><button className="btn yes" onClick={() => void playWith(c.id, c.name)}><Gamepad2 /> Jugar</button><button className="btn plain" onClick={() => void talkTo(c.id)}><MessageCircle /> Chatear</button></div>
          <Duel me={me} c={c} r={r} />
          <Facing mine={mine.st} theirs={theirs.st} name={c.name} quiet={played(c) > 0} />
          <Past r={r} />
          {theirs.st && <Won st={theirs.st} />}
          {groups.length > 0 && <section><h3>Grupos en común</h3>{groups.map((g) => <button key={g.id} className="row" onClick={() => show({ kind: 'chat', id: g.id })}><Users /><span>{g.name}</span></button>)}</section>}
        </div>
      </div>
      {menu && (
        <Lift label={`Opciones de ${c.name}`} close={() => setMenu(false)}>
          <h3>{c.name} <small>@{c.alias}</small></h3>
          <button onClick={() => { setMenu(false); ifSure(`¿Quitar a ${c.name} de tus amistades?`, 'Quitar', true, () => change(c, 'quitar')); }}><UserMinus /> Quitar de mis amistades</button>
          <button className="bad" onClick={() => { setMenu(false); ifSure(`¿Bloquear a ${c.name}? No podrá encontrarte ni invitarte.`, 'Bloquear', true, () => change(c, 'bloquear', `Bloqueaste a ${c.name}`)); }}><Ban /> Bloquear</button>
          <button onClick={() => setMenu(false)}><X /> Cerrar</button>
        </Lift>
      )}
    </div>
  );
}

function Row({ c, now, enter }: { c: Card; now: boolean; enter: (c: Card) => void }) {
  const [won, lost] = c.duel ?? [0, 0];
  return (
    <li className={`amistad ${c.status}`}>
      <button data-id={c.id} aria-current={now || undefined} aria-label={`${c.name}${STATUS[c.status!] && `, ${STATUS[c.status!].toLowerCase()}`}${won + lost > 0 ? `, van ${won} a ${lost}` : ''}`} onClick={() => enter(c)}><Face c={c} /><span><b>{c.name}</b>{c.status === 'jugando' && <small>{STATUS.jugando}</small>}</span>
        {won + lost > 0 && <i className={won > lost ? 'gana' : won < lost ? 'pierde' : ''}>{won}–{lost}</i>}</button>
      {c.status === 'libre' ? <button className="mini go" aria-label={`Jugar con ${c.name}`} onClick={() => void playWith(c.id, c.name)}><Gamepad2 /></button> : <button className="mini" aria-label={`Chatear con ${c.name}`} onClick={() => void talkTo(c.id)}><MessageCircle /></button>}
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
      <Head title="Amistades" close={room ? close : undefined}>{(!wide || open) && <button className="mini" aria-label="Agregar" onClick={add}><UserPlus /><span>Agregar</span></button>}</Head>
      <div className="adentro lista" ref={body}>
        {mine.length > 9 && <label className="search"><Search /><input type="search" value={q} maxLength={24} placeholder="Buscar" aria-label="Buscar en tus amistades" autoComplete="off" onChange={(e) => setQ(e.target.value)} />{q && <button type="button" aria-label="Borrar la búsqueda" onClick={() => setQ('')}><X /></button>}</label>}
        {asks.length > 0 && <section className="piden"><h3>Quieren agregarte</h3>{asks.map((c) => (
          <div key={c.id} className="friend"><Face c={c} /><div><b>{c.name}</b><small>@{c.alias}</small></div><button className="mini" aria-label={`Rechazar a ${c.name}`} onClick={() => void change(c, 'quitar')}><X /></button><button className="mini go" onClick={() => void change(c, 'aceptar')}>Aceptar</button></div>
        ))}</section>}
        {!list && !error && <Ghosts />}
        {error && !list && <div className="blank"><i><WifiOff /></i><b>{error}</b><button className="mini" onClick={() => { setError(''); void load(); }}>Volver a intentar</button></div>}
        {here.length > 0 && <section><h3>En línea <small>{here.length}</small></h3>{rows(here)}</section>}
        {away.length > 0 && <section>{here.length > 0 && <h3>Desconectadas <small>{away.length}</small></h3>}{rows(away)}</section>}
        {list && !mine.length && !asks.length && <div className="nadie"><img src={feliz} alt="" /><b>Juega con tu gente</b>{!wide && <button className="btn yes" onClick={add}><UserPlus /> Agregar</button>}</div>}
        {like && !friends.length && <p className="empty">Nadie con ese nombre</p>}
      </div>
    </>
  );
  const cancel = (c: Card) => void change(c, 'quitar');
  const pane = open ? <Friend key={open.id} c={open} me={me} back={wide ? undefined : home} change={(c, op, done) => void change(c, op, done)} />
    : wide || sub === 'agregar' ? <div className="pane"><Add me={me} first={first} sent={sent} cancel={cancel} changed={() => void load()} back={wide ? undefined : home} /></div> : null;
  return (
    <Screen label="Amistades" name="amistades" tone={CORAL} bar={!wide && open ? tint(open.id)[0] : undefined} two={wide} nav={!room && (wide || !sub) && 'amigos'} back={() => (sub ? home() : close())} over={over}>
      {wide ? <><nav className="lado" aria-label="Tus amistades">{lista}</nav>{pane}</> : pane ?? <div className="pane">{lista}</div>}
    </Screen>
  );
}
