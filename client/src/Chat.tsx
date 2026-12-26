import { useEffect, useLayoutEffect, useRef, useState, type CSSProperties, type FormEvent, type ReactNode } from 'react';
import { flushSync } from 'react-dom';
import { ArrowDown, ArrowLeft, Bell, BellOff, Check, CheckCheck, Clock, Copy, Ellipsis, Gamepad2, LogOut, MessageCircle, Mic, Pencil, Plus, Reply, Search, SendHorizontal, Smile, Trash2, UserMinus, Users, X } from 'lucide-react';
import { CHAT_REACTIONS, STICKERS, type Card, type ChatMessage, type ChatRow, type Member, type RoomView, type StickerId } from '../../shared/types.ts';
import { fold, match } from '../../shared/buscar.ts';
import { ask, toast, useAccount } from './cuenta.ts';
import { change, discard, drafts, hidePeek, joinFrom, loadOlder, loadRows, playHere, post, preview, sayInRoom, send, setMuted, show, talkOf, talkTo, unreadCount, useChat, type Draft } from './chat.ts';
import { socket } from './net.ts';
import { GroupBoard, MoreTray, Parrot, PollCard, PollForm, Recorder, StoryCard, VoiceNote } from './Piezas.tsx';
import { shrinkTo } from './photo.ts';
import { Face } from './Social.tsx';
import { ifSure } from './sure.tsx';
import { busy } from './Phone.tsx';
import { Avatar } from './ui.tsx';
import { canRecord, hushVoice, type Clip } from './voz.ts';
import './chat.css';
import ave from './ave.svg';
import feliz from './ave-feliz.svg';
import mal from './ave-mal.svg';

const POSE = { normal: ave, feliz, mal };
export function Sticker({ id }: { id: string }) {
  const s = STICKERS[id as StickerId];
  if (!s) return null;
  return <span className="sticker" style={{ '--c': s.color } as CSSProperties} role="img" aria-label={`Sticker: ${s.text}`}><img src={POSE[s.pose]} alt="" /><b>{s.text}</b></span>;
}
const clock = (at: number) => new Date(at).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
const dayOf = (at: number) => new Date(at).toDateString();
function day(at: number) {
  const now = Date.now();
  if (dayOf(at) === dayOf(now)) return 'Hoy';
  if (dayOf(at) === dayOf(now - 86_400_000)) return 'Ayer';
  return new Date(at).toLocaleDateString('es', now - at < 6 * 86_400_000 ? { weekday: 'long' } : { day: 'numeric', month: 'long' });
}
const when = (at: number) => (dayOf(at) === dayOf(Date.now()) ? clock(at) : dayOf(at) === dayOf(Date.now() - 86_400_000) ? 'Ayer' : new Date(at).toLocaleDateString('es', { day: 'numeric', month: 'numeric' }));

/** Cara de la conversación: la persona, o hasta tres del grupo. */
function ChatFace({ c, me }: { c: ChatRow; me: string }) {
  const others = c.members.filter((m) => m.id !== me);
  if (c.kind === 'dm') return others[0] ? <Face c={others[0]} /> : <span className="face"><span className="avatar"><b>?</b></span></span>;
  return <span className={`pile n${Math.min(3, others.length)}`}>{others.length ? others.slice(0, 3).map((m) => <Face key={m.id} c={{ ...m, status: undefined }} />) : <i><Users /></i>}</span>;
}

/** Texto con enlaces que se pueden tocar. */
const Text = ({ t }: { t: string }) => <>{t.split(/(https?:\/\/[^\s<>"]+)/g).map((x, i) => (i % 2 ? <a key={i} href={x} target="_blank" rel="noopener noreferrer" onClick={(e) => e.stopPropagation()}>{x}</a> : x))}</>;
const onlyEmoji = (t: string) => t.length <= 14 && /^(?:\p{Extended_Pictographic}|\p{Emoji_Component}|\s)+$/u.test(t) && /\p{Extended_Pictographic}/u.test(t);

function Bubble({ m, c, me, first, onMenu, onPhoto }: { m: ChatMessage | Draft; c: ChatRow; me: string; first: boolean; onMenu: () => void; onPhoto: (src: string) => void }) {
  const mine = m.from === me;
  const draft = m.id === 0 ? (m as Draft) : null;
  const hold = useRef<ReturnType<typeof setTimeout>>(undefined);
  const others = c.members.filter((x) => x.id !== me);
  const readBy = mine && !draft ? others.filter((x) => x.read >= m.id).length : 0;
  const src = draft?.photo ?? `/chat-foto/${m.id}`;
  const canMenu = !draft && !m.deleted;
  const press = {
    onPointerDown: () => { if (canMenu) hold.current = setTimeout(onMenu, 420); },
    onPointerUp: () => clearTimeout(hold.current), onPointerMove: () => clearTimeout(hold.current), onPointerCancel: () => clearTimeout(hold.current),
    onContextMenu: (e: { preventDefault(): void }) => { if (canMenu) { e.preventDefault(); clearTimeout(hold.current); onMenu(); } },
  };
  const loose = m.kind === 'foto' || m.kind === 'voz' || m.kind === 'encuesta' || m.kind === 'cronica';
  const kind = m.deleted ? 'borrado' : m.kind === 'texto' && !m.reply && onlyEmoji(m.body) ? 'emoji' : m.kind;
  return (
    <div className={`msg ${mine ? 'mine' : ''} ${first ? 'first' : ''} k-${kind} ${draft ? 'draft' : ''} ${draft?.failed ? 'failed' : ''}`} {...press}>
      {c.kind === 'grupo' && !mine && <span className="side">{!first ? null : m.from === '' ? <Parrot /> : <Face c={{ ...(c.members.find((x) => x.id === m.from) ?? { id: m.from, name: m.name, photo: 0 }), status: undefined }} />}</span>}
      <div className="bubble">
        {c.kind === 'grupo' && !mine && first && <b className="by">{m.name}</b>}
        {m.reply && !m.deleted && <span className="quote"><b>{m.reply.from === me ? 'Tú' : m.reply.name}</b>{preview(m.reply)}</span>}
        {m.deleted ? <em>Mensaje borrado</em>
          : m.kind === 'foto' ? <button className="shot" aria-label="Ver la foto" onClick={() => onPhoto(src)}><img src={src} alt={`Foto de ${mine ? 'ti' : m.name}`} loading="lazy" style={{ aspectRatio: `${m.w ?? 4} / ${m.h ?? 3}` }} /></button>
            : m.kind === 'voz' && m.voice ? <VoiceNote id={m.key ?? String(m.id)} src={draft?.src ?? `/chat-voz/${m.id}`} voice={m.voice} />
            : m.kind === 'encuesta' && m.poll ? <PollCard m={m as ChatMessage} c={c} me={me} vote={(option) => void change('chat:votar', { id: m.id, option })} />
            : m.kind === 'cronica' && m.story ? <StoryCard story={m.story} c={c} table={() => show({ kind: 'info', id: c.id })} play={() => void playHere(c.id)} />
            : m.kind === 'sticker' ? <button aria-label="Opciones del mensaje" onClick={onMenu} disabled={!canMenu}><Sticker id={m.body} /></button>
              : m.kind === 'invitacion' ? (
                <div className="invcard"><img src={feliz} alt="" /><div><b>{mine ? 'Invitaste a jugar' : `${m.name} invita a jugar`}</b><span>Sala {m.body}</span>
                  {mine ? null : m.open ? <button className="btn yes" onClick={() => joinFrom(m.body)}>Entrar</button> : <small>Esa sala ya cerró</small>}</div></div>
              ) : <p role={canMenu ? 'button' : undefined} tabIndex={canMenu ? 0 : undefined} onClick={() => { if (canMenu && !String(getSelection())) onMenu(); }} onKeyDown={(e) => { if (canMenu && e.key === 'Enter') onMenu(); }}><Text t={m.body} /></p>}
        <span className="meta">{clock(m.at)}{mine && !m.deleted && (draft ? <Clock aria-label="Enviando" /> : readBy ? <><CheckCheck aria-label="Visto" className="seen" />{c.kind === 'grupo' && readBy}</> : <Check aria-label="Enviado" />)}</span>
        {m.reactions.length > 0 && <button className="hearts" aria-label="Reacciones" onClick={onMenu}>{m.reactions.map((r) => <span key={r.emoji} className={r.by.includes(me) ? 'on' : ''}>{r.emoji}{r.by.length > 1 && <small>{r.by.length}</small>}</span>)}</button>}
      </div>
      {loose && canMenu && <button className="dots" aria-label="Opciones del mensaje" onClick={onMenu}><Ellipsis /></button>}
      {draft?.failed && <p className="retry">{draft.failed} <button onClick={() => void post(draft)}>Reintentar</button><button onClick={() => discard(draft)}>Quitar</button></p>}
    </div>
  );
}

function Stickers({ pick }: { pick: (id: string) => void }) {
  return <div className="stickers">{Object.keys(STICKERS).map((id) => <button key={id} onClick={() => pick(id)}><Sticker id={id} /></button>)}</div>;
}

/** Donde se escribe. Sirve para las conversaciones y para la sala. */
function Composer({ id, onText, onSticker, onPhoto, onPoll, onVoice, reply, noReply, onType, disabled, max }: {
  id: string; onText: (t: string) => void; onSticker: (id: string) => void; onPhoto?: (f: File) => void; onPoll?: () => void; onVoice?: (c: Clip) => void; reply?: ChatMessage | null; noReply?: () => void; onType?: () => void; disabled?: string; max: number;
}) {
  const [text, setText] = useState(drafts[id] ?? '');
  const [tray, setTray] = useState<'' | 'stickers' | 'mas'>('');
  const [taping, setTaping] = useState(false);
  const swap = (t: 'stickers' | 'mas') => { setTray(tray === t ? '' : t); if (tray !== t) ref.current?.blur(); };
  const ref = useRef<HTMLTextAreaElement>(null);
  const typed = useRef(0);
  // Al abrirse, la hoja todavía no se ve y la caja mide cero: se vuelve a medir cuando ya está en pantalla.
  const grow = () => { const t = ref.current; if (t) { t.style.height = 'auto'; t.style.height = t.scrollHeight ? `${Math.min(t.scrollHeight, 130)}px` : ''; } };
  useLayoutEffect(grow, [text]);
  useEffect(() => { const f = requestAnimationFrame(grow); return () => cancelAnimationFrame(f); }, []);
  useEffect(() => { if (reply) ref.current?.focus(); }, [reply]);
  const go = (e?: FormEvent) => {
    e?.preventDefault();
    if (!text.trim()) return;
    onText(text.trim());
    setText(''); drafts[id] = ''; typed.current = 0;
    ref.current?.focus();
  };
  if (disabled) return <p className="closed">{disabled}</p>;
  return (
    <div className="composer">
      {reply && <div className="replying"><span><b>Respondes a {reply.name}</b>{preview(reply)}</span><button aria-label="No responder" onClick={noReply}><X /></button></div>}
      {taping ? <Recorder close={() => setTaping(false)} done={(c) => { setTaping(false); onVoice?.(c); }} /> : <form onSubmit={go}>
        {onPhoto && <button type="button" className={`tool plus ${tray === 'mas' ? 'on' : ''}`} aria-label="Foto o encuesta" aria-expanded={tray === 'mas'} onClick={() => swap('mas')}><Plus /></button>}
        <button type="button" className="tool" aria-label="Stickers" aria-expanded={tray === 'stickers'} onClick={() => swap('stickers')}>{tray === 'stickers' ? <X /> : <Smile />}</button>
        <textarea ref={ref} rows={1} value={text} maxLength={max} placeholder="Mensaje" aria-label="Mensaje" enterKeyHint="send" onFocus={() => setTray('')}
          onChange={(e) => { setText(e.target.value); drafts[id] = e.target.value; if (onType && e.target.value && Date.now() - typed.current > 3000) { typed.current = Date.now(); onType(); } }}
          onKeyDown={(e) => { if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) go(e); }} />
        {onVoice && canRecord() && !text.trim() ? <button type="button" className="sendbtn mic" aria-label="Grabar una nota de voz" onClick={() => { setTray(''); ref.current?.blur(); setTaping(true); }}><Mic /></button>
          : <button className="sendbtn" aria-label="Enviar" disabled={!text.trim()} onPointerDown={(e) => e.preventDefault()}><SendHorizontal /></button>}
      </form>}
      {tray === 'stickers' && <Stickers pick={(s) => { onSticker(s); setTray(''); }} />}
      {tray === 'mas' && <MoreTray photo={(f) => { setTray(''); onPhoto!(f); }} poll={onPoll && (() => { setTray(''); onPoll(); })} />}
    </div>
  );
}

function Scroller({ children, last, own, onTop }: { children: ReactNode; last: string | number; own: boolean; onTop?: () => void }) {
  const ref = useRef<HTMLDivElement>(null);
  const [away, setAway] = useState(false);
  // Con la columna invertida, cero es el fondo: lo nuevo siempre queda a la vista y lo viejo entra sin saltos.
  const down = (smooth = true) => ref.current?.scrollTo({ top: 0, behavior: smooth ? 'smooth' : 'auto' });
  useEffect(() => { if (own || !away) down(!!last); }, [last]);
  return (
    <div className="flow">
      <div className="scroller" ref={ref} onScroll={(e) => {
        const el = e.currentTarget;
        setAway(el.scrollTop < -220);
        if (onTop && el.scrollHeight + el.scrollTop - el.clientHeight < 300) onTop();
      }}><div role="log" aria-label="Mensajes">{children}</div></div>
      {away && <button className="down" aria-label="Ir a lo último" onClick={() => down()}><ArrowDown /></button>}
    </div>
  );
}

function Conversation({ id, me }: { id: string; me: string }) {
  const st = useChat();
  const c = st.rows?.find((r) => r.id === id);
  const t = talkOf(id);
  const [menu, setMenu] = useState<ChatMessage | null>(null);
  const [reply, setReply] = useState<ChatMessage | null>(null);
  const [photo, setPhoto] = useState('');
  const [polling, setPolling] = useState(false);
  useEffect(() => hushVoice, []);
  const top = (body: ReactNode) => <header className="chathead"><button aria-label="Volver a los chats" onClick={() => show({ kind: 'lista' })}><ArrowLeft /></button>{body}</header>;
  if (!c || !t.ready) return <>{top(<b className="grow">{c?.name ?? ''}</b>)}<p className="empty mid">Cargando…</p></>;
  const others = c.members.filter((m) => m.id !== me);
  const writing = others.filter((m) => (st.typing[id]?.[m.id] ?? 0) > Date.now());
  const status = writing.length ? (c.kind === 'dm' ? 'escribiendo…' : `${writing.map((m) => m.name).join(' y ')} escribiendo…`)
    : c.kind === 'grupo' ? `${c.members.length} personas` : others[0]?.status === 'libre' ? 'En línea' : others[0]?.status === 'jugando' ? 'Jugando ahora' : `@${others[0]?.alias ?? ''}`;
  const all: (ChatMessage | Draft)[] = [...t.list, ...t.mine];
  const last = all.at(-1);
  const sendPhoto = async (f: File) => {
    try { const p = await shrinkTo(f, 1280, 380_000); void send(id, { kind: 'foto', body: '', photo: p.data, w: p.w, h: p.h, reply }); setReply(null); } catch { toast('No se pudo abrir esa foto. Prueba con otra.'); }
  };
  return (
    <>
      {top(<>
        <button className="who2" onClick={() => show({ kind: 'info', id })}><ChatFace c={c} me={me} /><span><b>{c.name}</b><small className={writing.length ? 'typing' : ''}>{status}</small></span></button>
        {c.can && <button className="playbtn" onClick={() => void playHere(id)}><Gamepad2 /> Jugar</button>}
      </>)}
      <Scroller last={last ? last.id || (last as Draft).key : 0} own={last?.from === me} onTop={() => void loadOlder(id)}>
        {t.more && <p className="nota">Cargando lo anterior…</p>}
        {!all.length && <div className="hello"><img src={feliz} alt="" /><p>{c.kind === 'dm' ? `Salúdale a ${c.name}.` : 'Escriban lo primero.'}</p><button onClick={() => void send(id, { kind: 'sticker', body: 'bola' })}><Sticker id="bola" /></button></div>}
        {all.map((m, i) => {
          const prev = all[i - 1];
          const fresh = !prev || dayOf(prev.at) !== dayOf(m.at);
          const first = fresh || prev.from !== m.from || prev.kind === 'nota' || m.at - prev.at > 5 * 60_000;
          return (
            <div key={m.key ?? m.id} className={`turno ${m.reactions.length ? 'liked' : ''}`}>
              {fresh && <p className="day"><span>{day(m.at)}</span></p>}
              {m.kind === 'nota' ? <p className="nota">{m.body}</p> : <Bubble m={m} c={c} me={me} first={first} onMenu={() => m.id && setMenu(m as ChatMessage)} onPhoto={setPhoto} />}
            </div>
          );
        })}
        {writing.length > 0 && <div className="msg first"><div className="bubble dotsy" aria-hidden><i /><i /><i /></div></div>}
      </Scroller>
      <Composer key={id} id={id} max={1000} reply={reply} noReply={() => setReply(null)} disabled={c.can ? undefined : 'Para escribirle tienen que estar en sus amistades'}
        onType={() => socket.emit('chat:escribe', { chat: id }, () => {})}
        onText={(body) => { void send(id, { kind: 'texto', body, reply }); setReply(null); }}
        onSticker={(body) => { void send(id, { kind: 'sticker', body, reply }); setReply(null); }} onPhoto={(f) => void sendPhoto(f)}
        onPoll={() => setPolling(true)} onVoice={(clip) => { void send(id, { kind: 'voz', body: '', clip, reply }); setReply(null); }} />
      {polling && <PollForm close={() => setPolling(false)} send={(q, options) => { setPolling(false); void send(id, { kind: 'encuesta', body: q, options, reply }); setReply(null); }} />}
      {menu && (
        <div className="msgmenu" role="dialog" aria-label="Opciones del mensaje" onClick={(e) => e.target === e.currentTarget && setMenu(null)}>
          <div>
            <div className="pickr">{CHAT_REACTIONS.map((e) => {
              const on = menu.reactions.some((r) => r.emoji === e && r.by.includes(me));
              return <button key={e} className={on ? 'on' : ''} onClick={() => { void change('chat:reaccion', { id: menu.id, emoji: on ? null : e }); setMenu(null); }}>{e}</button>;
            })}</div>
            {menu.reactions.length > 0 && <p className="whor">{menu.reactions.map((r) => `${r.emoji} ${r.by.map((x) => (x === me ? 'Tú' : c.members.find((m) => m.id === x)?.name ?? 'Alguien')).join(', ')}`).join('   ')}</p>}
            {menu.poll?.votes.some((v) => v.length > 0) && <p className="whor">{menu.poll.options.map((o, i) => menu.poll!.votes[i].length > 0 && <span key={i}><b>{o}:</b> {menu.poll!.votes[i].map((x) => (x === me ? 'Tú' : c.members.find((m) => m.id === x)?.name ?? 'Alguien')).join(', ')}</span>)}</p>}
            {c.can && <button onClick={() => { setReply(menu); setMenu(null); }}><Reply /> Responder</button>}
            {menu.kind === 'texto' && <button onClick={() => { void navigator.clipboard?.writeText(menu.body).then(() => toast('Copiado'), () => {}); setMenu(null); }}><Copy /> Copiar</button>}
            {menu.from === me && <button className="bad" onClick={() => { const { id } = menu; ifSure('¿Borrar este mensaje para todos?', 'Borrar', true, () => change('chat:borrar', { id })); setMenu(null); }}><Trash2 /> Borrar para todos</button>}
            <button onClick={() => setMenu(null)}><X /> Cerrar</button>
          </div>
        </div>
      )}
      {photo && <button className="viewer" aria-label="Cerrar la foto" onClick={() => setPhoto('')}><img src={photo} alt="Foto" /><X /></button>}
    </>
  );
}

function List({ me, r }: { me: string; r: RoomView | null }) {
  const { rows, typing, roomNew, room } = useChat();
  const [friends, setFriends] = useState<Card[]>([]);
  const [q, setQ] = useState('');
  useEffect(() => { void ask('amigos').then((x) => x.ok && setFriends(x.friends.filter((f: Card) => f.rel === 'amigo'))); }, []);
  const like = fold(q);
  const shown = (rows ?? []).filter((c) => (c.last || c.kind === 'grupo') && (!like || fold(c.name).includes(like)));
  const known = new Set((rows ?? []).filter((c) => c.kind === 'dm' && c.last).flatMap((c) => c.members.map((m) => m.id)));
  const rest = friends.filter((f) => !known.has(f.id) && (!like || match(like, f) >= 0));
  return (
    <>
      <header className="chathead huge"><h2>Chats</h2><button className="mini go" onClick={() => show({ kind: 'grupo' })}><Plus /> Grupo</button><button aria-label="Cerrar" onClick={() => show(null)}><X /></button></header>
      <div className="listbody">
        <label className="search"><Search /><input value={q} placeholder="Buscar" aria-label="Buscar chats" onChange={(e) => setQ(e.target.value)} /></label>
        {r && <button className="chatrow roomrow" onClick={() => show({ kind: 'sala' })}><img src={ave} alt="" /><span><b>Sala {r.code}</b><small>{room.at(-1) ? `${room.at(-1)!.name}: ${preview(room.at(-1)!)}` : 'Con todos los que están jugando'}</small></span>{roomNew > 0 && <em>{roomNew}</em>}</button>}
        {!rows && <p className="empty">Cargando…</p>}
        {shown.map((c) => {
          const w = c.members.filter((m) => m.id !== me && (typing[c.id]?.[m.id] ?? 0) > Date.now());
          return (
            <button key={c.id} className={`chatrow ${c.unread ? 'new' : ''}`} onClick={() => show({ kind: 'chat', id: c.id })}>
              <ChatFace c={c} me={me} />
              <span><b>{c.name}{c.muted && <BellOff aria-label="Silenciado" />}</b><small className={w.length ? 'typing' : ''}>{w.length ? 'escribiendo…' : c.last ? `${c.last.kind === 'nota' || c.last.kind === 'cronica' ? '' : c.last.from === me ? 'Tú: ' : c.kind === 'grupo' ? `${c.last.name}: ` : ''}${preview(c.last)}` : 'Sin mensajes'}</small></span>
              <i>{c.last && <time>{when(c.last.at)}</time>}{c.unread > 0 && <em className={c.muted ? 'quiet' : ''}>{c.unread > 99 ? '99+' : c.unread}</em>}</i>
            </button>
          );
        })}
        {rest.length > 0 && <><h3>Tus amistades</h3>{rest.map((f) => <button key={f.id} className="chatrow" onClick={() => void talkTo(f.id)}><Face c={f} /><span><b>{f.name}</b><small>@{f.alias}</small></span></button>)}</>}
        {rows && !shown.length && !rest.length && <div className="hello"><img src={like ? mal : feliz} alt="" /><p>{like ? 'No aparece nadie con ese nombre.' : 'Agrega amistades para empezar a chatear.'}</p></div>}
      </div>
    </>
  );
}

/** Para crear un grupo, o para agregar gente a uno. */
function GroupForm({ c }: { c?: ChatRow }) {
  const [friends, setFriends] = useState<Card[] | null>(null);
  const [name, setName] = useState('');
  const [picked, setPicked] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  useEffect(() => { void ask('amigos').then((x) => setFriends(x.ok ? x.friends.filter((f: Card) => f.rel === 'amigo' && !c?.members.some((m) => m.id === f.id)) : [])); }, []);
  const save = async (e: FormEvent) => {
    e.preventDefault();
    setBusy(true);
    const r = c ? await ask('chat:editar', { chat: c.id, add: picked }) : await ask('chat:grupo', { name, people: picked });
    setBusy(false);
    if (!r.ok) return toast(r.error!);
    await loadRows();
    show({ kind: 'chat', id: c?.id ?? r.chat });
  };
  return (
    <>
      <header className="chathead"><button aria-label="Volver" onClick={() => show(c ? { kind: 'info', id: c.id } : { kind: 'lista' })}><ArrowLeft /></button><b className="grow">{c ? `Agregar a ${c.name}` : 'Grupo nuevo'}</b></header>
      <form className="listbody" onSubmit={save}>
        {!c && <label className="field">Nombre del grupo<input value={name} maxLength={30} onChange={(e) => setName(e.target.value)} /></label>}
        <h3>¿A quién agregas?</h3>
        {friends?.map((f) => { const on = picked.includes(f.id); return <button type="button" key={f.id} className="chatrow pickrow" role="checkbox" aria-checked={on} onClick={() => setPicked(on ? picked.filter((x) => x !== f.id) : [...picked, f.id])}><Face c={{ ...f, status: undefined }} /><span><b>{f.name}</b><small>@{f.alias}</small></span><u>{on && <Check />}</u></button>; })}
        {friends && !friends.length && <p className="empty">{c ? 'Todas tus amistades ya están en el grupo.' : 'Primero agrega amistades.'}</p>}
        <button className="btn yes" disabled={busy || !picked.length || (!c && !name.trim())}>{c ? 'Agregar' : 'Crear el grupo'}{picked.length > 0 && ` (${picked.length})`}</button>
      </form>
    </>
  );
}

function Info({ c, me }: { c: ChatRow; me: string }) {
  const [name, setName] = useState(c.name);
  const [edit, setEdit] = useState(false);
  const group = c.kind === 'grupo';
  const run = async (event: string, data: object, done?: () => void) => { const r = await ask(event, { chat: c.id, ...data }); if (!r.ok) return toast(r.error!); await loadRows(); done?.(); };
  return (
    <>
      <header className="chathead"><button aria-label="Volver al chat" onClick={() => show({ kind: 'chat', id: c.id })}><ArrowLeft /></button><b className="grow">{group ? 'Grupo' : 'Conversación'}</b></header>
      <div className="listbody">
        <div className="infotop"><ChatFace c={c} me={me} />
          {edit ? <form onSubmit={(e) => { e.preventDefault(); void run('chat:editar', { name }, () => setEdit(false)); }}><input value={name} maxLength={30} aria-label="Nombre del grupo" autoFocus onChange={(e) => setName(e.target.value)} /><button className="mini go">Guardar</button></form>
            : <h2>{c.name}{group && <button aria-label="Cambiar el nombre" onClick={() => { setName(c.name); setEdit(true); }}><Pencil /></button>}</h2>}
        </div>
        {group && <GroupBoard c={c} me={me} />}
        <h3>Ajustes</h3>
        <button className="row" onClick={() => setMuted(c.id, !c.muted)}>{c.muted ? <><Bell /> Activar los avisos</> : <><BellOff /> Silenciar los avisos</>}</button>
        {group && <>
          <button className="row" onClick={() => show({ kind: 'grupo', chat: c.id })}><Plus /> Agregar gente</button>
          <h3>{c.members.length} {c.members.length === 1 ? 'persona' : 'personas'}</h3>
          {c.members.map((m: Member) => <div key={m.id} className="friend"><Face c={m} /><div><b>{m.id === me ? 'Tú' : m.name}</b><small>{m.id === c.owner ? 'Administra el grupo' : `@${m.alias}`}</small></div>{c.owner === me && m.id !== me && <button className="mini" aria-label={`Sacar a ${m.name}`} onClick={() => ifSure(`¿Sacar a ${m.name} del grupo?`, 'Sacar', true, () => run('chat:editar', { remove: m.id }))}><UserMinus /></button>}</div>)}
          <button className="row" onClick={() => ifSure(`¿Salir de ${c.name}?`, 'Salir', true, () => run('chat:salir', {}, () => show({ kind: 'lista' })))}><LogOut /> Salir del grupo</button>
        </>}
      </div>
    </>
  );
}

function RoomChat({ r, account, dock }: { r: RoomView; account: boolean; dock: boolean }) {
  const { room } = useChat();
  const say = async (kind: 'texto' | 'sticker', body: string) => { const e = await sayInRoom(kind, body); if (e) { toast(e); if (kind === 'texto') drafts.sala = body; } };
  return (
    <>
      <header className="chathead">{account ? <button aria-label="Todos los chats" onClick={() => show({ kind: 'lista' })}><ArrowLeft /></button> : <span />}<span className="who2"><span><b>Sala {r.code}</b>{!dock && <small>{r.players.length} jugando. Se borra al cerrar la sala.</small>}</span></span><button aria-label="Cerrar" onClick={() => show(null)}><X /></button></header>
      <Scroller last={room.at(-1)?.id ?? 0} own={room.at(-1)?.from === r.me}>
        {!room.length && <div className="hello"><img src={feliz} alt="" /><p>Aquí hablan todos los de la sala.</p></div>}
        {room.map((m, i) => {
          const mine = m.from === r.me, first = room[i - 1]?.from !== m.from;
          const p = r.players.find((x) => x.id === m.from);
          return (
            <div key={m.id} className={`msg ${mine ? 'mine' : ''} ${first ? 'first' : ''} k-${m.kind === 'texto' && onlyEmoji(m.body) ? 'emoji' : m.kind}`}>
              {!mine && <span className="side">{first && p && <Avatar r={r} p={p} />}</span>}
              <div className="bubble">{!mine && first && <b className="by">{m.name}</b>}{m.kind === 'sticker' ? <Sticker id={m.body} /> : <p><Text t={m.body} /></p>}<span className="meta">{clock(m.at)}</span></div>
            </div>
          );
        })}
      </Scroller>
      <Composer id="sala" max={200} onText={(t) => void say('texto', t)} onSticker={(t) => void say('sticker', t)} />
    </>
  );
}

/** Todo el messenger, a pantalla completa en el móvil. */
export function ChatApp({ r, children }: { r: RoomView | null; children: ReactNode }) {
  const { session } = useAccount();
  const { view, rows } = useChat();
  const ref = useRef<HTMLDialogElement>(null);
  const me = session?.me?.id ?? '';
  useEffect(() => {
    const d = ref.current!;
    d.showModal();
    document.documentElement.classList.add('locked');
    // Con el teclado abierto, el chat ocupa solo lo que se ve.
    const v = window.visualViewport;
    const fit = () => { if (v) { d.classList.toggle('kb', innerHeight - v.height > 120 || v.height < 480); d.style.setProperty('--h', `${v.height}px`); d.style.setProperty('--y', `${v.offsetTop}px`); } };
    fit();
    v?.addEventListener('resize', fit); v?.addEventListener('scroll', fit);
    return () => { document.documentElement.classList.remove('locked'); v?.removeEventListener('resize', fit); v?.removeEventListener('scroll', fit); };
  }, []);
  // Las amistades entran y salen: su estado se pone al día mientras el chat está abierto.
  useEffect(() => { if (me) { const t = setInterval(() => { if (!document.hidden) void loadRows(); }, 25_000); return () => clearInterval(t); } }, [me]);
  if (!view) return null;
  // Jugando, el chat ocupa solo la parte de abajo y la partida se sigue viendo.
  const dock = view.kind === 'sala' && playing(r);
  const waiting = !!r && r.paused === null && busy(r);
  const c = 'id' in view ? rows?.find((x) => x.id === view.id) : view.kind === 'grupo' ? rows?.find((x) => x.id === view.chat) : undefined;
  return (
    <dialog ref={ref} className={`chatapp v-${view.kind} ${dock ? 'dock' : ''}`} onClick={(e) => { if (dock && e.target === e.currentTarget) show(null); }} onClose={() => show(null)} onCancel={(e) => { if (e.target === e.currentTarget && view.kind !== 'lista' && view.kind !== 'sala') { e.preventDefault(); show(view.kind === 'info' ? { kind: 'chat', id: view.id } : { kind: 'lista' }); } }}>
      <div className="pane">
      {waiting && <button className="backgame" onClick={() => show(null)}>El juego te espera <b>Volver</b></button>}
      {view.kind === 'sala' ? r && <RoomChat r={r} account={!!me} dock={dock} />
        : !me ? null
          : view.kind === 'lista' ? <List me={me} r={r} />
            : view.kind === 'grupo' ? <GroupForm key={view.chat ?? 'nuevo'} c={c} />
              : view.kind === 'info' ? (c ? <Info c={c} me={me} /> : null)
                : <Conversation key={view.id} id={view.id} me={me} />}
      </div>
      {children}
    </dialog>
  );
}

const playing = (r: RoomView | null) => !!r && r.phase !== 'lobby' && r.phase !== 'podium';

/** El botón de chat: en el inicio abre las conversaciones; en una sala, la charla de la sala. */
export function ChatButton({ room, write, className = '' }: { room?: boolean; write?: boolean; className?: string }) {
  const st = useChat();
  const n = (room ? st.roomNew : 0) + unreadCount(st);
  return <button className={`chatbtn ${className}`} aria-label={n ? `Chat, ${n} sin leer` : 'Chat'} onClick={() => {
    // En la partida se abre listo para escribir. iPhone solo saca el teclado si se pide dentro del mismo toque.
    flushSync(() => show({ kind: room ? 'sala' : 'lista' }));
    if (write) document.querySelector<HTMLTextAreaElement>('.chatapp textarea')?.focus();
  }}><MessageCircle />{n > 0 && <em>{n > 99 ? '99+' : n}</em>}</button>;
}

/** Lo último que llegó, por encima de lo que se está haciendo. Se va solo. */
export function Peek({ r, quiet }: { r: RoomView | null; quiet: boolean }) {
  const { peek, rows } = useChat();
  const live = playing(r);
  useEffect(() => { if (peek) { const t = setTimeout(hidePeek, live ? 3200 : 4500); return () => clearTimeout(t); } }, [peek?.key]);
  if (!peek) return null;
  const inRoom = peek.id === 'sala';
  // En plena partida solo asoma lo que se dice en la sala; lo privado espera en el botón.
  if (live && (quiet || !inRoom)) return null;
  const p = inRoom ? r?.players.find((x) => x.id === peek.from) : undefined;
  const c = rows?.find((x) => x.id === peek.id)?.members.find((m) => m.id === peek.from);
  return (
    <button key={peek.key} className={`peek ${live ? 'low' : ''}`} onClick={() => show(inRoom ? { kind: 'sala' } : { kind: 'chat', id: peek.id })}>
      {p && r ? <Avatar r={r} p={p} /> : c ? <Face c={{ ...c, status: undefined }} /> : null}<span><b>{peek.name}</b>{peek.text}</span>
    </button>
  );
}
