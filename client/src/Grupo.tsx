/** La ficha de una conversación, crear un grupo y lo que el grupo ha jugado: su tabla, sus rivalidades y sus récords. */
import { useEffect, useMemo, useRef, useState, type FormEvent, type ReactNode } from 'react';
import type { Card, ChatRow, Game, GroupTable, Member, TableRow } from '../../shared/types.ts';
import { fold, match } from '../../shared/buscar.ts';
import { listed } from '../../shared/texto.ts';
import { ask, loadFriends, openSheet, statusOf, toast, useAccount } from './cuenta.ts';
import { forgetTalks, loadRows, playHere, setMuted, setPinned, show, talkTo, walk } from './chat.ts';
import { ChatFace, Face, Pile } from './Cara.tsx';
import { Cotorra } from './Cotorra.tsx';
import { Campana, CampanaNo, Cerrar, Chincheta, Corona, CoronaPuesta, Dado, Espadas, Fichas, Globo, Lapiz, Listo, Llama, LupaColor, PeonMas, Podio, Prohibido, Puerta, Puntos, Sigue, Trofeo, Volver } from './Figuras.tsx';
import { Duel, played, useRivalry } from './Friends.tsx';
import { Gallery, Search } from './Hojas.tsx';
import { GameArt } from './Laminas.tsx';
import { useLayer } from './layers.ts';
import { Amount, ENDED, Games, lookOf, shared, Tile, tiles, useGame } from './Palmares.tsx';
import { Cajon, type Spot } from './Piezas.tsx';
import { Act, Bar, colors, Head, Lift, travel, useLeave, Wall } from './Plena.tsx';
import { ifSure } from './sure.tsx';
import { tint } from './tint.ts';
import { fmt } from './ui.tsx';
import ave from './ave.svg';

/** Las amistades al momento: se vuelven a pedir cuando cambia alguna, y quién está en línea se mueve solo. */
export function useFriends(): Card[] | null {
  const { version, presence } = useAccount();
  const [list, setList] = useState<Card[] | null>(null);
  useEffect(() => {
    let live = true;
    void loadFriends().then((x) => { if (live) setList((was) => (x.ok ? x.friends.filter((f: Card) => f.rel === 'amigo') : was ?? [])); });
    return () => { live = false; };
  }, [version]);
  return list && list.map((f) => ({ ...f, status: statusOf(presence, f) }));
}

/** Para crear un grupo, o para agregar gente a uno. Primero la gente; el nombre, en su propia pantalla. */
export function GroupForm({ c, back }: { c?: ChatRow; back: () => void }) {
  const friends = useFriends()?.filter((f) => !c?.members.some((m) => m.id === f.id));
  const [naming, setNaming] = useState(false);
  const [name, setName] = useState('');
  const [q, setQ] = useState('');
  const [picked, setPicked] = useState<Card[]>([]);
  const [busy, setBusy] = useState(false);
  const people = () => travel('vuelve', () => setNaming(false));
  useLayer(naming, people);
  const save = async (e?: FormEvent) => {
    e?.preventDefault();
    if (busy) return;
    setBusy(true);
    const ids = picked.map((f) => f.id);
    const r = c ? await ask('chat:editar', { chat: c.id, add: ids }) : await ask('chat:grupo', { name, people: ids });
    setBusy(false);
    if (!r.ok) return toast(r.error!);
    await loadRows();
    walk({ kind: 'chat', id: c?.id ?? r.chat });
  };
  const flip = (f: Card) => setPicked((l) => (l.some((x) => x.id === f.id) ? l.filter((x) => x.id !== f.id) : [...l, f]));
  if (naming) {
    return (
      <form className="entera" onSubmit={(e) => void save(e)}>
        <Head title="Grupo nuevo" back={people} />
        <div className="adentro nombrar"><Pile people={picked} /><label className="field">Nombre<input value={name} maxLength={30} autoFocus autoComplete="off" onChange={(e) => setName(e.target.value)} /></label></div>
        <footer className="pie"><button className="btn" disabled={busy || !name.trim()}>Crear</button></footer>
      </form>
    );
  }
  const like = fold(q);
  const shown = friends?.filter((f) => !like || match(like, f) >= 0);
  return (
    <>
      <Head title={c ? 'Agregar gente' : 'Grupo nuevo'} back={back} />
      {picked.length > 0 && <div className="elegidos" role="group" aria-label="Escogidas">{picked.map((f) => <button key={f.id} aria-label={`Quitar a ${f.name}`} onClick={() => flip(f)}><Face c={{ ...f, status: undefined }} /><i><Cerrar /></i></button>)}</div>}
      <div className="adentro escoge">
        {(friends?.length ?? 0) > 9 && <Search q={q} set={setQ} placeholder="Buscar" label="Buscar en tus amistades" />}
        <ul>{shown?.map((f) => { const on = picked.some((x) => x.id === f.id); return <li key={f.id}><button type="button" className="chatrow" role="checkbox" aria-checked={on} onClick={() => flip(f)}><Face c={{ ...f, status: undefined }} /><span><b>{f.name}</b><small>@{f.alias}</small></span><u>{on && <Listo />}</u></button></li>; })}</ul>
        {friends && !friends.length && <div className="nadie"><Cotorra mood="feliz" look={[0, 1]} /><b>{c ? 'Ya está tu gente' : 'Agrega a tu gente'}</b>{!c && <button className="btn" onClick={() => { show(null); openSheet('amigos', 'agregar'); }}><PeonMas /> Agregar</button>}</div>}
      </div>
      {!!friends?.length && <footer className="pie"><button className="btn" disabled={busy || !picked.length} onClick={() => (c ? void save() : travel('va', () => setNaming(true)))}>{c ? 'Agregar' : 'Seguir'}{picked.length > 0 && <em>{picked.length}</em>}</button></footer>}
    </>
  );
}

function Rename({ c, save }: { c: ChatRow; save: (name: string) => void }) {
  const leave = useLeave();
  const [name, setName] = useState(c.name);
  return <form onSubmit={(e) => { e.preventDefault(); if (name.trim()) leave(() => save(name)); }}><label className="field">Nombre del grupo<input value={name} maxLength={30} autoFocus autoComplete="off" onChange={(e) => setName(e.target.value)} /></label><button className="btn" disabled={!name.trim()}>Guardar</button></form>;
}

const First = ({ chat }: { chat: string }) => <div className="estrena"><img src={ave} alt="" /><b>Jueguen la primera</b><button className="btn" onClick={() => void playHere(chat)}><Dado /> Jugar</button></div>;
/** Cómo van entre ustedes. */
function Rival({ id, chat }: { id: string; chat: string }) {
  const me = useAccount().session?.me;
  const c = useFriends()?.find((f) => f.id === id);
  const r = useRivalry(c);
  if (!me || !c) return <div className="hueso ghost" aria-hidden><i /></div>;
  return played(c) ? <Duel me={me} c={c} r={r} /> : <First chat={chat} />;
}

const count = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;
/** La ficha de la conversación: de quién es, lo que se puede hacer y, en un grupo, cómo van. */
export function Info({ c, me, back }: { c: ChatRow; me: string; back: () => void }) {
  const [sheet, setSheet] = useState('');
  const body = useRef<HTMLDivElement>(null);
  const group = c.kind === 'grupo';
  const pal = group ? undefined : c.members.find((m) => m.id !== me);
  const who = c.members.find((m) => m.id === sheet);
  const friend = async (m: Member, op: string, done: string) => {
    const r = await ask('amigos:cambiar', { op, id: m.id });
    if (!r.ok) return toast(r.error!);
    toast(done);
    if (op === 'bloquear' || op === 'desbloquear') forgetTalks();
    await loadRows();
  };
  const run = async (event: string, data: object, done?: () => void) => { const r = await ask(event, { chat: c.id, ...data }); if (!r.ok) return toast(r.error!); await loadRows(); done?.(); };
  const quick = (icon: ReactNode, name: string, onClick: () => void, on?: boolean) => <button aria-pressed={on} onClick={onClick}>{icon}{name}</button>;
  return (
    <div className="entera" style={colors(tint(pal?.id ?? c.id))}>
      <Bar title={c.name} scroll={body} left={<button className="redondo atras" aria-label="Volver al chat" onClick={back}><Volver /></button>} />
      <div className="rollo" ref={body}>
        <header className="heroe"><Wall /><div className="foto"><ChatFace c={c} me={me} /></div>
          <h2>{group ? <button className="minombre" aria-label={`${c.name}, cambiar el nombre`} onClick={() => setSheet('nombre')}>{c.name}<i><Lapiz /></i></button> : c.name}</h2>
          <p>{group ? count(c.members.length, 'persona', 'personas') : pal && `@${pal.alias}`}</p></header>
        <div className="adentro">
          <div className="accesos">
            {group ? quick(<PeonMas />, 'Agregar', () => walk({ kind: 'grupo', chat: c.id })) : pal?.rel === 'amigo' && quick(<Fichas />, 'Ficha', () => { show(null); openSheet('amigos', pal.id); })}
            {quick(<LupaColor />, 'Buscar', () => walk({ kind: 'buscar', id: c.id }))}
            {quick(<Chincheta />, c.pinned ? 'Fijado' : 'Fijar', () => void setPinned(c, !c.pinned), c.pinned)}
            {quick(c.muted ? <CampanaNo /> : <Campana />, c.muted ? 'Silencio' : 'Avisos', () => setMuted(c.id, !c.muted), c.muted)}
          </div>
          {group ? <BoardCard c={c} me={me} /> : pal?.rel === 'amigo' && <Rival id={pal.id} chat={c.id} />}
          <Gallery c={c} />
          {group && <section><h3>Personas <small>{c.members.length}</small></h3><ul>{c.members.map((m) => (
            <li key={m.id} className="friend"><Face c={m} /><div><b>{m.id === me ? 'Tú' : m.name}</b><small>{m.id === c.owner ? 'Administra' : m.blocked ? 'Con bloqueo' : `@${m.alias}`}</small></div>
              {m.id !== me && <button className="mini" aria-label={`Opciones de ${m.name}`} onClick={() => setSheet(m.id)}><Puntos /></button>}</li>
          ))}</ul></section>}
          {group && <div className="prefs"><div><button className="row malo" onClick={() => ifSure(`¿Salir de ${c.name}?`, 'Salir', true, () => run('chat:salir', {}, () => walk({ kind: 'lista' }, 'vuelve')))}><Puerta /><span>Salir del grupo</span></button></div></div>}
        </div>
      </div>
      {sheet === 'nombre' && <Lift label="Nombre del grupo" grip close={() => setSheet('')}><Rename c={c} save={(name) => void run('chat:editar', { name })} /></Lift>}
      {who && (
        <Lift label={`Opciones de ${who.name}`} close={() => setSheet('')}>
          <h3>{who.name} <small>@{who.alias}</small></h3>
          {who.rel === 'amigo' && <Act icon={<Globo />} onClick={() => void talkTo(who.id)}>Chatear</Act>}
          {!who.rel && !who.blocked && <Act icon={<PeonMas />} onClick={() => void friend(who, 'pedir', 'Solicitud enviada')}>Agregar a mis amistades</Act>}
          {who.rel === 'recibida' && <Act icon={<PeonMas />} onClick={() => void friend(who, 'aceptar', `${who.name} ya está en tus amistades`)}>Aceptar su solicitud</Act>}
          {c.owner === me && <Act icon={<Puerta />} onClick={() => ifSure(`¿Sacar a ${who.name} del grupo?`, 'Sacar', true, () => run('chat:editar', { remove: who.id }))}>Sacar del grupo</Act>}
          {who.blocked ? <Act icon={<Prohibido />} onClick={() => void friend(who, 'desbloquear', `Desbloqueaste a ${who.name}`)}>Desbloquear</Act>
            : <Act icon={<Prohibido />} bad onClick={() => ifSure(`¿Bloquear a ${who.name}? No verás lo que escriba aquí ni podrá invitarte.`, 'Bloquear', true, () => friend(who, 'bloquear', `Bloqueaste a ${who.name}`))}>Bloquear</Act>}
        </Lift>
      )}
    </div>
  );
}

// ───────── Lo que el grupo ha jugado ─────────

/** Lo último que se vio sale al momento, y se pone al día por detrás. */
const kept: Record<string, GroupTable> = {};
function useTable(c: ChatRow, me: string) {
  const key = `${me}|${c.id}`;
  const [t, setT] = useState<GroupTable | null>(kept[key] ?? null);
  const [error, setError] = useState('');
  const load = () => { setError(''); void ask('chat:tabla', { chat: c.id }).then((r) => { if (r.ok) { kept[key] = r.table; setT(r.table); } else setError(r.error!); }); };
  // Una partida nueva trae su crónica: la tabla se pone al día sola.
  useEffect(load, [`${key}|${c.members.length}|${c.last?.kind === 'cronica' ? c.last.id : 0}`]);
  const who = useMemo(() => new Map(c.members.map((m) => [m.id, { ...m, status: undefined }])), [c.members]);
  return { t, error, load, who, name: (id: string) => (id === me ? 'Tú' : who.get(id)?.name ?? 'Alguien') };
}
type Table = ReturnType<typeof useTable>;
type Line = Pick<TableRow, 'id' | 'games' | 'wins'>;
const spots = ({ who, name }: Table, rows: Line[], tap?: (id: string) => void): Spot[] => rows.slice(0, 3).map((x, i) => ({ key: x.id, place: i + 1, faces: [who.get(x.id)!], name: name(x.id), n: String(x.wins), tap: tap && (() => tap(x.id)) }));
/** La tabla de un solo juego. Con las mismas victorias va delante quien ha necesitado menos partidas, y si no, quien va delante en la de todos. */
const lines = (t: GroupTable, game: Game | ''): Line[] => (game ? t.rows.flatMap((r) => { const x = r.by.find((y) => y.game === game); return x ? [{ id: r.id, games: x.games, wins: x.wins }] : []; }).sort((a, b) => b.wins - a.wins || a.games - b.games) : t.rows);

/** En la ficha del grupo: cómo van, y la puerta a lo demás. */
function BoardCard({ c, me }: { c: ChatRow; me: string }) {
  const b = useTable(c, me);
  const { t } = b;
  if (!t) return b.error ? <p className="empty">{b.error} <button className="mini" onClick={b.load}>Reintentar</button></p> : <div className="hueso ghost" aria-hidden><i /></div>;
  if (!t.games) return <First chat={c.id} />;
  return (
    <section className="resumen">
      <button className="coleccion" onClick={() => walk({ kind: 'tabla', id: c.id })}><span className="cabo"><b>Tabla</b><small>{count(t.games, 'partida', 'partidas')}</small><Sigue /></span><Cajon spots={spots(b, t.rows)} /></button>
      <div className="accesos">
        <button onClick={() => walk({ kind: 'duelos', id: c.id })}><Espadas />Rivalidades</button>
        <button onClick={() => walk({ kind: 'records', id: c.id })}><Podio />Récords</button>
      </div>
    </section>
  );
}

/** Los números de alguien dentro del grupo, de todo junto o de un juego, y cómo le va con cada quien. */
function Someone({ x, b, at }: { x: TableRow; b: Table; at: Game | '' }) {
  const games = shared(x.by), [on, setOn] = useState(at);
  const g = x.by.find((y) => y.game === (on || (games.length === 1 && games[0]))), { wins, games: n } = g ?? x;
  const versus = b.t!.duels.filter((d) => d.a === x.id || d.b === x.id).map((d) => (d.a === x.id ? { id: d.b, won: d.won, lost: d.lost } : { id: d.a, won: d.lost, lost: d.won })).sort((p, q) => q.won + q.lost - (p.won + p.lost)).slice(0, 5);
  return (
    <>
      <h3 className="suyo"><Face c={b.who.get(x.id)!} />{b.name(x.id)}{x.streak > 1 && <em aria-label={`${x.streak} seguidas`}><Llama />{x.streak}</em>}</h3>
      <Games games={games} on={on} pick={setOn} all />
      <ul className="mejores seis">
        <Tile icon={<Trofeo />} name={wins === 1 ? 'Victoria' : 'Victorias'}>{wins}</Tile><Tile icon={<Dado />} name={n === 1 ? 'Partida' : 'Partidas'}>{n}</Tile>
        {g && tiles(g.game, g.marks, { letter: g.letter })}
      </ul>
      {!on && versus.length > 0 && <ul className="pasado">{versus.map((v) => <li key={v.id} className="frentea"><Face c={{ ...b.who.get(v.id)!, frame: null }} /><b>{b.name(v.id)}</b><span className={v.won > v.lost ? 'favor' : v.won < v.lost ? 'contra' : ''}>{v.won} a {v.lost}</span></li>)}</ul>}
    </>
  );
}

const date = (at: number) => new Date(at).toLocaleDateString('es', { day: 'numeric', month: 'short' });
const TITLE = { tabla: 'Tabla', duelos: 'Rivalidades', records: 'Récords' };
/** Cada parte, en su pantalla. */
export function Board({ c, me, part, back }: { c: ChatRow; me: string; part: keyof typeof TITLE; back: () => void }) {
  const b = useTable(c, me);
  const { t, who, name } = b;
  const [open, setOpen] = useState('');
  const x = t?.rows.find((r) => r.id === open);
  const games = shared(...t?.rows.map((r) => r.by) ?? []), best = games.filter((g) => t!.records.some((r) => r.game === g));
  const [on, pick] = useGame(`${part} ${c.id}`, part === 'records' ? best : games, part !== 'records');
  const rows = t ? lines(t, on) : [];
  const duels = [...t?.duels ?? []].sort((p, q) => q.won + q.lost - (p.won + p.lost) || p.won - p.lost - (q.won - q.lost));
  return (
    <>
      <Head title={TITLE[part]} back={back} />
      <div className="adentro">
        {!t && (b.error ? <div className="blank"><b>{b.error}</b><button className="mini" onClick={b.load}>Reintentar</button></div> : <div className="hueso ghost" aria-hidden><i /><i /><i /></div>)}
        {t && part === 'tabla' && <>
          <Games games={games} on={on} pick={pick} all />
          <Cajon spots={spots(b, rows, setOpen)} />
          <ul>{rows.map((r, i) => <li key={r.id}><button className="chatrow lugar" onClick={() => setOpen(r.id)}><em>{i + 1}</em><Face c={who.get(r.id)!} /><span><b>{name(r.id)}</b><small>{count(r.games, 'partida', 'partidas')}</small></span><strong><Corona />{r.wins}</strong></button></li>)}</ul>
        </>}
        {t && part === 'duelos' && (duels.length ? <ul>{duels.map((d) => (
          <li key={d.a + d.b} className="rival"><span><Face c={who.get(d.a)!} />{name(d.a)}</span><strong role="img" aria-label={`${d.won} a ${d.lost}`}><b className={d.won > d.lost ? 'gana' : ''}>{d.won}</b><i /><b>{d.lost}</b></strong><span><Face c={who.get(d.b)!} />{name(d.b)}</span></li>
        ))}</ul> : <div className="nadie"><Cotorra look={[0, 1]} /><b>Todavía no hay</b></div>)}
        {t && part === 'records' && <>
          <Games games={best} on={on} pick={pick} />
          {on && <ul className="cifras cuatro" key={on}>{t.records.filter((r) => r.game === on).map((r) => <li key={r.kind}>{lookOf(r.kind).icon}<b><Amount k={r.kind} n={r.value} letter={r.letter} /></b><small>{lookOf(r.kind).name}</small><span><Face c={{ ...who.get(r.id)!, frame: null }} />{name(r.id)}</span></li>)}</ul>}
          {t.last.length > 0 && <section><h3>Últimas partidas</h3><ul className="pasado">{t.last.map((n) => <li key={n.at} className={n.place === 1 ? 'gano' : ''}><GameArt k={n.game} chico /><b>{n.place === 1 && <CoronaPuesta />}{listed([n.id, ...n.with].sort((a, b) => +(b === me) - +(a === me)).map(name))}</b><span>{n.even ? 'Tablas' : n.place > 1 ? `${n.place}.º lugar` : n.end ? ENDED[n.end] : n.count !== null && fmt(n.count)}</span><time>{date(n.at)}</time></li>)}</ul></section>}
        </>}
      </div>
      {x && <Lift label={name(x.id)} close={() => setOpen('')}><Someone x={x} b={b} at={part === 'tabla' ? on : ''} /></Lift>}
    </>
  );
}
