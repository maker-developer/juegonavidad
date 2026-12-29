import { useEffect, useLayoutEffect, useRef, useState, type CSSProperties, type FormEvent, type ReactNode } from 'react';
import type React from 'react';
import { flushSync } from 'react-dom';
import { Emo, reactionName } from './Emociones.tsx';
import { CHAT_REACTIONS, EDIT_MS, STICKERS, type ChatMessage, type ChatRow, type Member, type RoomView, type StickerId } from '../../shared/types.ts';
import { fold, match } from '../../shared/buscar.ts';
import { parts, typingAt, withNames } from '../../shared/menciones.ts';
import { openSheet, toast, useAccount } from './cuenta.ts';
import { change, discard, drafts, fix, hidePeek, joinFrom, leaveTalk, loadBack, loadOlder, loadRows, OFFLINE, playHere, post, quit, sayInRoom, send, setDraft, show, talkOf, talkTo, unreadCount, useChat, walk, type Draft } from './chat.ts';
import { Avisa, EnVivo, Franja, Hablar, Llamada, Registro, shutCall } from './Charla.tsx';
import { useCalls } from './charla.ts';
import { Micro as MicroVivo } from './Microfono.tsx';
import { socket } from './net.ts';
import { MoreTray, Parrot, PollCard, PollForm, Recorder, StoryCard, VoiceNote } from './Piezas.tsx';
import { shrinkTo } from './photo.ts';
import { tap } from './sound.ts';
import { ChatFace, Face } from './Cara.tsx';
import { Cotorra } from './Cotorra.tsx';
import { Abajo, Avion, Callado, Cerrar, Contesta, Copia, Dado, Fichas, Fijo, Globo, Lapiz, Listo, Loro, Lupa, Mas, Micro, Papelera, PeonMas, Puntos, Reloj, Visto, Vistos, Volver } from './Figuras.tsx';
import { Board, GroupForm, Info, useFriends } from './Grupo.tsx';
import { Finder, Gist, grow, Hit, PhotoSheet, RowMenu, Search, useFound, Viewer, type Shot } from './Hojas.tsx';
import { heldOpen, useLayer } from './layers.ts';
import { Nav } from './Nav.tsx';
import { Act, Head, Lift, moving, steps, taps, useBarTone, useKeptFocus, useLeave, useModal, useWide } from './Plena.tsx';
import { ifSure } from './sure.tsx';
import { cutLink } from './links.ts';
import { tint } from './tint.ts';
import { busy } from './Fondo.tsx';
import { Avatar } from './ui.tsx';
import { calm, type Trip } from './viaje.ts';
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

/** Texto con enlaces que se pueden tocar y con el nombre de quienes se mencionan. */
const Text = ({ t, people = [], me = '' }: { t: string; people?: Member[]; me?: string }) => <>{t.split(/(https?:\/\/[^\s<>"]+)/g).map((x, i) => {
  if (i % 2 === 0) return people.length && x.includes('@') ? parts(x, people).map((p, k) => (typeof p === 'string' ? p : <b key={`${i}.${k}`} className={`arroba ${p.who.id === me ? 'yo' : ''}`}>@{p.who.name}</b>)) : x;
  const [url, rest] = cutLink(x);
  return <span key={i}><a href={url} target="_blank" rel="noopener noreferrer" onClick={(e) => e.stopPropagation()}>{url}</a>{rest}</span>;
})}</>;
// Un texto de varias líneas deja aire a la derecha: su globo se ajusta a la línea más larga. Se miden todos juntos, antes de pintar.
const texts = new Set<HTMLElement>(), due = new Set<HTMLElement>();
function hug(some: Iterable<HTMLElement>) {
  if (!due.size) queueMicrotask(() => {
    const all = [...due].filter((p) => p.isConnected);
    due.clear();
    for (const p of all) p.style.width = '';
    const wide = all.map((p) => {
      const meta = p.querySelector<HTMLElement>('.meta'), box = p.getBoundingClientRect(), line = document.createRange();
      line.selectNodeContents(p);
      if (meta) line.setEndBefore(meta);
      const rows = [...line.getClientRects()], end = rows.at(-1), m = meta?.getBoundingClientRect();
      if (!end || !box.width) return 0;
      const beside = !!m && m.top < end.bottom - 2;
      // En una sola línea ya se ajusta solo.
      if (end.top - rows[0].top < 4 && (beside || !m)) return 0;
      // Si la hora cabe junto a la última línea, cuenta con ella.
      const w = Math.max(m ? m.width : 0, ...rows.map((r) => r.right - box.left), beside ? end.right - box.left + m.width + 8 : 0);
      // Al entrar viene encogido: se deshace esa escala.
      return Math.ceil(w * (p.offsetWidth / box.width) + 1);
    });
    all.forEach((p, i) => { if (wide[i]) p.style.width = `${wide[i]}px`; });
  });
  for (const p of some) due.add(p);
}
addEventListener('resize', () => { if (texts.size) hug(texts); });
/** Lo que dice un globo, con la hora al final. */
function Said({ words, ...rest }: { words: string } & React.ComponentProps<'p'>) {
  const ref = useRef<HTMLParagraphElement>(null);
  useLayoutEffect(() => { const p = ref.current!; texts.add(p); hug([p]); return () => { texts.delete(p); due.delete(p); }; }, [words]);
  return <p ref={ref} {...rest} />;
}
const onlyEmoji = (t: string) => t.length <= 14 && /^(?:\p{Extended_Pictographic}|\p{Emoji_Component}|\s)+$/u.test(t) && /\p{Extended_Pictographic}/u.test(t);

/** Cuánto hay que deslizar un mensaje para responderlo. */
const PULL = 58;
interface BubbleProps { m: ChatMessage | Draft; c: ChatRow; me: string; first: boolean; last: boolean; onMenu: () => void; onPhoto: (s: Shot) => void; onQuote: (id: number) => void; onReply?: () => void }
function Bubble({ m, c, me, first, last, onMenu, onPhoto, onQuote, onReply }: BubbleProps) {
  const mine = m.from === me;
  const draft = m.id === 0 ? (m as Draft) : null;
  const hold = useRef<ReturnType<typeof setTimeout>>(undefined);
  const others = c.members.filter((x) => x.id !== me);
  const readBy = mine && !draft ? others.filter((x) => x.read >= m.id).length : 0;
  const src = draft?.photo ?? `/chat-foto/${m.id}`;
  const canMenu = !draft && !m.deleted;
  // Las reacciones que ya estaban no saltan: solo la que acaba de llegar.
  const old = useRef(new Set(m.reactions.map((r) => r.emoji)));
  const from = useRef<{ x: number; y: number; pull: number; el: HTMLElement } | null>(null);
  const drop = () => {
    clearTimeout(hold.current);
    const d = from.current;
    from.current = null;
    d?.el.classList.remove('toca');
    if (!d || d.pull <= 0) return;
    d.el.classList.remove('jala'); d.el.style.removeProperty('--x');
    if (d.pull >= PULL) { navigator.vibrate?.(12); onReply?.(); }
  };
  const press = {
    onPointerDown: (e: React.PointerEvent<HTMLElement>) => {
      if (!canMenu) return;
      const el = e.currentTarget;
      hold.current = setTimeout(() => { from.current = null; el.classList.remove('toca'); heldOpen(); navigator.vibrate?.(10); onMenu(); }, 420);
      if (e.pointerType === 'touch') el.classList.add('toca');
      // Desde el borde manda el gesto de «atrás» del teléfono.
      from.current = { x: e.clientX, y: e.clientY, pull: e.pointerType === 'touch' && e.clientX > 24 && onReply ? 0 : -1, el };
    },
    onPointerMove: (e: React.PointerEvent<HTMLElement>) => {
      const d = from.current;
      if (!d) return;
      const x = e.clientX - d.x, y = Math.abs(e.clientY - d.y);
      if (Math.abs(x) > 8 || y > 8) { clearTimeout(hold.current); d.el.classList.remove('toca'); }
      if (d.pull < 0) return;
      if (!d.pull && (x < 12 || x < y * 1.6)) { if (y > 12 || x < -12) from.current = null; return; }
      // Deslizar a la derecha es responder: se resiste al final para que se note dónde suelta.
      const ready = d.pull >= PULL;
      d.pull = Math.max(1, x < PULL ? x : PULL + (x - PULL) * .2);
      if (!ready && d.pull >= PULL) navigator.vibrate?.(6);
      d.el.classList.add('jala'); d.el.classList.toggle('lista', d.pull >= PULL); d.el.style.setProperty('--x', `${d.pull}px`);
    },
    onPointerUp: drop, onPointerCancel: () => { if (from.current) from.current.pull = Math.min(from.current.pull, 1); drop(); },
    onContextMenu: (e: { preventDefault(): void }) => { if (canMenu) { e.preventDefault(); clearTimeout(hold.current); onMenu(); } },
  };
  const subida = draft && (m.kind === 'foto' || m.kind === 'voz') && !draft.failed && <span className="subida" role="progressbar" aria-label={m.kind === 'voz' ? 'Enviando la nota de voz' : 'Enviando la foto'} aria-valuenow={Math.round((draft.sent ?? 0) * 100)}><i style={{ transform: `scaleX(${Math.max(.04, draft.sent ?? 0)})` }} /></span>;
  const loose = m.kind === 'foto' || m.kind === 'voz' || m.kind === 'encuesta' || m.kind === 'cronica';
  const kind = m.deleted ? 'borrado' : m.kind === 'texto' && !m.reply && onlyEmoji(m.body) ? 'emoji' : m.kind;
  const meta = <span className="meta">{m.edited && !m.deleted && <i>editado</i>}{clock(m.at)}{mine && !m.deleted && (draft ? !draft.failed && <Reloj aria-label="Enviando" /> : readBy ? <><Vistos aria-label="Visto" className="seen" />{c.kind === 'grupo' && readBy}</> : <Visto aria-label="Enviado" />)}</span>;
  // La hora va al final del texto, en su misma línea si cabe.
  const words = <Text t={m.body} people={c.members} me={me} />;
  const inside = !m.deleted && (kind === 'texto' || (m.kind === 'foto' && !!m.body));
  return (
    <div className={`msg ${mine ? 'mine' : ''} ${first ? 'first' : ''} ${last ? 'last' : ''} k-${kind} ${draft ? 'draft' : ''} ${draft?.failed ? 'failed' : ''}`} {...press}>
      {c.kind === 'grupo' && !mine && <span className="side">{!last ? null : m.from === '' ? <Parrot /> : <Face c={{ ...(c.members.find((x) => x.id === m.from) ?? { id: m.from, name: m.name, photo: 0 }), status: undefined }} />}</span>}
      <div className="bubble">
        {c.kind === 'grupo' && !mine && first && <b className="by" style={{ color: m.kind === 'invitacion' || !m.from ? undefined : tint(m.from)[2] }}>{m.name}</b>}
        {m.reply && !m.deleted && <button className="quote" aria-label={`Ir al mensaje de ${m.reply.from === me ? 'ti' : m.reply.name}`} onClick={() => onQuote(m.reply!.id)}><b>{m.reply.from === me ? 'Tú' : m.reply.name}</b><Gist m={m.reply} people={c.members} /></button>}
        {m.deleted ? <em>Mensaje borrado</em>
          : m.kind === 'foto' ? <><button className="shot" aria-label="Ver la foto" onClick={(e) => onPhoto({ src, el: e.currentTarget.firstElementChild })}><img src={src} alt={`Foto de ${mine ? 'ti' : m.name}`} loading="lazy" style={{ aspectRatio: `${m.w ?? 4} / ${m.h ?? 3}` }} />{subida}</button>{m.body && <p>{words}{meta}</p>}</>
            : m.kind === 'voz' && m.voice ? <span className="vozbox"><VoiceNote id={m.key ?? String(m.id)} src={draft?.src ?? `/chat-voz/${m.id}`} voice={m.voice} />{subida}</span>
            : m.kind === 'encuesta' && m.poll ? <PollCard m={m as ChatMessage} c={c} me={me} vote={(option) => void change('chat:votar', { id: m.id, option })} />
            : m.kind === 'cronica' && m.story ? <StoryCard story={m.story} c={c} table={() => walk({ kind: 'tabla', id: c.id, by: 'chat' })} play={() => void playHere(c.id)} />
            : m.kind === 'sticker' ? <button aria-label="Opciones del mensaje" onClick={onMenu} disabled={!canMenu}><Sticker id={m.body} /></button>
              : m.kind === 'invitacion' ? (
                <div className="invcard"><img src={feliz} alt="" /><b>{mine ? 'Vamos a jugar' : `${m.name} te invita`}</b><span className="letras" role="img" aria-label={`Sala ${m.body}`}>{[...m.body].map((x, i) => <i key={i}>{x}</i>)}</span>
                  {!m.open ? <small>Ya terminó</small> : !mine && <button className="btn" onClick={() => joinFrom(m.body)}>Entrar</button>}</div>
              ) : <Said words={kind === 'emoji' ? '' : `${m.body}|${m.edited}|${m.id && readBy}`} role={canMenu ? 'button' : undefined} tabIndex={canMenu ? 0 : undefined} onClick={() => { if (canMenu && !String(getSelection())) onMenu(); }} onKeyDown={(e) => { if (canMenu && e.key === 'Enter') onMenu(); }}>{words}{inside && meta}</Said>}
        {!inside && meta}
        {m.reactions.length > 0 && <button className="hearts" aria-label="Reacciones" onClick={onMenu}>{m.reactions.map((r) => <span key={r.emoji} className={`${r.by.includes(me) ? 'on' : ''} ${old.current.has(r.emoji) ? '' : 'nace vive'}`}><Emo e={r.emoji} />{r.by.length > 1 && <small>{r.by.length}</small>}</span>)}</button>}
      </div>
      {loose && canMenu && <button className="dots" aria-label="Opciones del mensaje" onClick={onMenu}><Puntos /></button>}
      {draft?.failed && <p className="retry"><span>{draft.failed === OFFLINE ? 'Sin conexión' : draft.failed}</span><button className="mini" onClick={() => void post(draft)}>Reintentar</button><button className="mini" aria-label="Quitar" onClick={() => discard(draft)}><Cerrar /></button></p>}
    </div>
  );
}

/** Lo que se puede hacer con un mensaje, y quién lo vio, votó o reaccionó. */
function MessageMenu({ m, c, me, reply, edit }: { m: ChatMessage; c: ChatRow; me: string; reply?: () => void; edit?: () => void }) {
  const leave = useLeave();
  const who = (id: string) => (id === me ? 'Tú' : c.members.find((x) => x.id === id)?.name ?? 'Alguien');
  const line = (key: string, icon: ReactNode, ids: string[]) => ids.length > 0 && <li key={key}><i>{icon}</i><span>{ids.map(who).join(', ')}</span></li>;
  const others = c.members.filter((x) => x.id !== me);
  const facts = [
    ...m.reactions.map((r) => line(r.emoji, <Emo e={r.emoji} />, r.by)),
    ...(m.poll?.options ?? []).map((o, i) => m.poll!.votes[i].length > 0 && <li key={`v${i}`}><b>{o}</b><span>{m.poll!.votes[i].map(who).join(', ')}</span></li>),
    ...(c.kind === 'grupo' && m.from === me ? [line('visto', <Vistos aria-label="Visto por" className="seen" />, others.filter((x) => x.read >= m.id).map((x) => x.id)), line('falta', <Visto aria-label="Sin ver" />, others.filter((x) => x.read < m.id).map((x) => x.id))] : []),
  ].filter(Boolean);
  return (
    <>
      <div className="pickr">{CHAT_REACTIONS.map((e) => {
        const on = m.reactions.some((r) => r.emoji === e && r.by.includes(me));
        return <button key={e} className={on ? 'on vive' : ''} aria-label={reactionName(e)} aria-pressed={on} onClick={() => leave(() => void change('chat:reaccion', { id: m.id, emoji: on ? null : e }))}><Emo e={e} /></button>;
      })}</div>
      {facts.length > 0 && <ul className="quienes">{facts}</ul>}
      {reply && <Act icon={<Contesta />} onClick={reply}>Responder</Act>}
      {edit && <Act icon={<Lapiz />} onClick={edit}>Corregir</Act>}
      {(m.kind === 'texto' || m.kind === 'foto') && m.body && <Act icon={<Copia />} onClick={() => void navigator.clipboard?.writeText(withNames(m.body, c.members)).then(() => toast('Copiado'), () => {})}>Copiar</Act>}
      {m.from === me && <Act icon={<Papelera />} bad onClick={() => ifSure('¿Borrar este mensaje para todos?', 'Borrar', true, () => change('chat:borrar', { id: m.id }))}>Borrar para todos</Act>}
    </>
  );
}

/** No es un mensaje de nadie: un aviso del grupo, o que se habló. */
const mark = (m: { kind: ChatMessage['kind'] }) => m.kind === 'nota' || m.kind === 'charla';
/** Una conversación sin estrenar: el saludo se manda tocándolo. */
const Hello = ({ text, say }: { text: string; say: () => void }) => <div className="hello"><button aria-label={text} onClick={say}><Sticker id="bola" /></button><b>{text}</b></div>;
function Stickers({ pick }: { pick: (id: string) => void }) {
  return <div className="stickers">{Object.keys(STICKERS).map((id) => <button key={id} type="button" onClick={() => pick(id)}><Sticker id={id} /></button>)}</div>;
}

/**
 * Un botón que no baja el teclado. En el iPhone, tocar fuera de donde se escribe lo baja, la pantalla se mueve y ese primer toque se pierde:
 * aquí cuenta al levantar el dedo encima, y no llega ni el clic ni el cambio de foco. Con ratón y con teclado va por `onSubmit`, como siempre.
 */
const firm = (press: () => void) => ({
  onPointerDown: (e: React.PointerEvent) => e.preventDefault(),
  onMouseDown: (e: React.MouseEvent) => e.preventDefault(),
  onTouchEnd: (e: React.TouchEvent) => {
    if (!e.cancelable) return;
    e.preventDefault();
    const t = e.changedTouches[0], b = e.currentTarget.getBoundingClientRect();
    if (t.clientX > b.left - 10 && t.clientX < b.right + 10 && t.clientY > b.top - 10 && t.clientY < b.bottom + 10) { tap(.09); press(); }
  },
});
type Fixing = { m: ChatMessage; text: string };
/** Donde se escribe. Sirve para las conversaciones y para la sala. */
function Composer({ id, onText, onSticker, onPhoto, onPoll, onVoice, reply, noReply, edit, onEdit, noEdit, onUp, people, onType, disabled, max }: {
  id: string; onText: (t: string) => void; onSticker: (id: string) => void; onPhoto?: (f: File) => void; onPoll?: () => void; onVoice?: (c: Clip) => void; reply?: ChatMessage | null; noReply?: () => void; onType?: () => void; disabled?: string; max: number;
  /** Corregir un mensaje ya mandado. Lo que estaba a medias espera y vuelve al terminar. */
  edit?: Fixing | null; onEdit?: (t: string) => void; noEdit?: () => void; onUp?: () => boolean;
  /** A quiénes se puede mencionar con @. */
  people?: Member[];
}) {
  const [text, setText] = useState(drafts[id] ?? '');
  const [tray, setTray] = useState<'' | 'stickers' | 'mas'>('');
  const [taping, setTaping] = useState(false);
  useLayer(!!reply, () => noReply?.());
  useLayer(!!edit, () => noEdit?.());
  useLayer(!!tray, () => setTray(''));
  useLayer(taping, () => setTaping(false));
  const swap = (t: 'stickers' | 'mas') => { setTray(tray === t ? '' : t); if (tray !== t) ref.current?.blur(); };
  const ref = useRef<HTMLTextAreaElement>(null);
  const typed = useRef(0);
  // Al abrirse, la hoja todavía no se ve y la caja mide cero: se vuelve a medir cuando ya está en pantalla.
  const fit = () => { const t = ref.current; if (t) { t.style.height = 'auto'; t.style.height = t.scrollHeight ? `${Math.min(t.scrollHeight, 130)}px` : ''; } };
  useLayoutEffect(fit, [text]);
  useEffect(() => { const f = requestAnimationFrame(fit); return () => cancelAnimationFrame(f); }, []);
  useEffect(() => { if (reply) ref.current?.focus(); }, [reply]);
  // Con teclado de verdad se abre listo para escribir; en el móvil taparía media conversación.
  useEffect(() => { if (matchMedia('(hover: hover) and (pointer: fine)').matches) ref.current?.focus(); }, []);
  useEffect(() => {
    if (!edit) return;
    setText(edit.text); setTray('');
    ref.current?.focus();
    goTo.current = edit.text.length;
    return () => setText(drafts[id] ?? '');
  }, [edit]);
  // El cursor se pone junto con el texto: un instante después, ya caería delante de lo que se está escribiendo.
  const goTo = useRef(-1);
  useLayoutEffect(() => { if (goTo.current >= 0) { ref.current?.setSelectionRange(goTo.current, goTo.current); goTo.current = -1; } });
  const [caret, setCaret] = useState(0);
  const [on, setOn] = useState(0);
  const [shut, setShut] = useState(-1);
  const at = people?.length ? typingAt(text, caret) : null;
  const names = !at || at.from === shut || people!.some((p) => p.alias === at.q.toLowerCase()) ? [] : people!.filter((p) => !at.q || match(at.q, p) >= 0).slice(0, 5);
  const now = Math.min(on, names.length - 1);
  useLayer(names.length > 0, () => setShut(at?.from ?? -1));
  const change2 = (v: string) => { setText(v); if (!edit) setDraft(id, v); };
  const name = (p: Member) => {
    const head = `${text.slice(0, at!.from)}@${p.alias} `;
    change2(head + text.slice(caret).replace(/^ /, '')); setCaret(head.length); setOn(0);
    goTo.current = head.length;
    ref.current?.focus();
  };
  const empty = !text.trim() && edit?.m.kind !== 'foto';
  const go = (e?: FormEvent) => {
    e?.preventDefault();
    if (empty) return;
    if (edit) return onEdit?.(text.trim());
    onText(text.trim());
    setText(''); setDraft(id, ''); typed.current = 0;
    ref.current?.focus();
  };
  // Las flechas escogen a quién; Enter o Tab la ponen.
  const keys = (e: React.KeyboardEvent) => {
    if (e.nativeEvent.isComposing) return;
    if (names.length && ['ArrowDown', 'ArrowUp', 'Enter', 'Tab'].includes(e.key)) {
      e.preventDefault();
      if (e.key === 'Enter' || e.key === 'Tab') name(names[now]); else setOn((now + (e.key === 'ArrowDown' ? 1 : names.length - 1)) % names.length);
    } else if (e.key === 'Enter' && !e.shiftKey) go(e);
    else if (e.key === 'ArrowUp' && !text && !edit && onUp?.()) e.preventDefault();
  };
  if (disabled) return <p className="closed">{disabled}</p>;
  const talk = !!onVoice && canRecord() && !edit && !text.trim();
  return (
    <div className="composer">
      {names.length > 0 && <div className="nombres" role="listbox" id="nombres" aria-label="A quién mencionas">{names.map((p, i) => (
        <button key={p.id} type="button" role="option" id={`nombre-${i}`} aria-selected={i === now} tabIndex={-1} onPointerDown={(e) => e.preventDefault()} onClick={() => name(p)}><Face c={{ ...p, status: undefined }} /><b>{p.name}</b><small>@{p.alias}</small></button>
      ))}</div>}
      {edit && <div className="replying"><i><Lapiz /></i><span><b>Corregir</b>{withNames(edit.m.body, people ?? []) || 'Foto'}</span><button aria-label="No corregir" onClick={noEdit}><Cerrar /></button></div>}
      {reply && !edit && <div className="replying"><i><Contesta /></i><span><b>{reply.name}</b><Gist m={reply} people={people} /></span><button aria-label="No responder" onClick={noReply}><Cerrar /></button></div>}
      {taping ? <Recorder close={() => setTaping(false)} done={(c) => { setTaping(false); onVoice?.(c); }} /> : <form onSubmit={go}>
        {onPhoto && !edit && <button type="button" className={`redondo plus ${tray === 'mas' ? 'on' : ''}`} aria-label="Foto o encuesta" aria-expanded={tray === 'mas'} onClick={() => swap('mas')}><Mas /></button>}
        <div className="campo">
          <textarea ref={ref} rows={1} value={text} maxLength={max} placeholder="Mensaje" aria-label="Mensaje" enterKeyHint="send" onFocus={() => setTray('')}
            aria-autocomplete={people ? 'list' : undefined} aria-controls={names.length ? 'nombres' : undefined} aria-activedescendant={names.length ? `nombre-${now}` : undefined}
            onSelect={(e) => setCaret(e.currentTarget.selectionStart)}
            onPaste={(e) => { const f = [...e.clipboardData.files].find((x) => x.type.startsWith('image/')); if (f && onPhoto && !edit) { e.preventDefault(); onPhoto(f); } }}
            onChange={(e) => { change2(e.target.value); setCaret(e.target.selectionStart); setOn(0); setShut(-1); if (onType && !edit && e.target.value && Date.now() - typed.current > 3000) { typed.current = Date.now(); onType(); } }}
            onKeyDown={keys} />
          {!edit && <button type="button" aria-label="Stickers" aria-expanded={tray === 'stickers'} onClick={() => swap('stickers')}>{tray === 'stickers' ? <Cerrar /> : <Loro />}</button>}
        </div>
        {talk ? <button type="button" key="voz" className="sendbtn mic" aria-label="Grabar una nota de voz" onClick={() => { setTray(''); ref.current?.blur(); setTaping(true); }}><Micro /></button>
          : <button key="manda" className="sendbtn" aria-label={edit ? 'Guardar' : 'Enviar'} disabled={empty} {...firm(go)}>{edit ? <Listo /> : <Avion />}</button>}
      </form>}
      {tray === 'stickers' && <Stickers pick={(s) => { onSticker(s); setTray(''); }} />}
      {tray === 'mas' && <MoreTray photo={(f) => { setTray(''); onPhoto!(f); }} poll={onPoll && (() => { setTray(''); onPoll(); })} />}
    </div>
  );
}

/** Chrome sujeta solo lo que se está leyendo cuando algo crece debajo. Safari no. */
const HOLDS = typeof CSS !== 'undefined' && CSS.supports('overflow-anchor: auto');
/** `first` y `last`: el primer mensaje cargado y el último, para saber por qué lado ha crecido. */
function Scroller({ children, first, last, own, onTop }: { children: ReactNode; first: string | number; last: string | number; own: boolean; onTop?: () => void }) {
  const ref = useRef<HTMLDivElement>(null);
  const size = useRef({ first, tall: 0 });
  const [away, setAway] = useState(false);
  const [news, setNews] = useState(0);
  // Con la columna invertida, cero es el fondo: lo nuevo siempre queda a la vista y lo viejo entra sin saltos.
  const down = (smooth = true) => ref.current?.scrollTo({ top: 0, behavior: smooth && !calm() ? 'smooth' : 'auto' });
  useEffect(() => { if (own || !away) down(!!last); else setNews((n) => n + 1); }, [last]);
  useEffect(() => { if (!away) setNews(0); }, [away]);
  useLayoutEffect(() => {
    // Se mide la lista y no lo que se desplaza: el globo que entra asoma un instante por debajo.
    const el = ref.current!, was = size.current, tall = (el.firstElementChild as HTMLElement).offsetHeight;
    size.current = { first, tall };
    if (!HOLDS && away && was.first === first && tall !== was.tall) el.scrollTop -= tall - was.tall;
  });
  return (
    <div className="flow">
      <div className="scroller" ref={ref} onScroll={(e) => {
        const el = e.currentTarget;
        setAway(el.scrollTop < -220);
        if (onTop && el.scrollHeight + el.scrollTop - el.clientHeight < 300) onTop();
      }}><div role="log" aria-label="Mensajes">{children}</div></div>
      {away && <button className="down" aria-label={news ? `Ir a lo último, ${news} sin leer` : 'Ir a lo último'} onClick={() => down()}><Abajo />{news > 0 && <em>{news}</em>}</button>}
    </div>
  );
}

/** La foto que está en la cabecera de la conversación, y la de su renglón en la lista: viaja de una a otra. */
const headFace = () => document.querySelector('.chatapp[open] .who2 > :first-child');
const rowFace = (id: string) => [...document.querySelectorAll<HTMLElement>('.chatapp[open] .chatrow[data-id]')].find((x) => x.dataset.id === id)?.firstElementChild;

function Conversation({ id, me, back }: { id: string; me: string; back: () => void }) {
  const st = useChat();
  const c = st.rows?.find((r) => r.id === id);
  const t = talkOf(id);
  const [menu, setMenu] = useState<ChatMessage | null>(null);
  const [reply, setReply] = useState<ChatMessage | null>(null);
  const [photo, setPhoto] = useState<Shot | null>(null);
  const box = useRef<HTMLDivElement>(null);
  const [hit, setHit] = useState(0);
  // Lo que estaba sin leer al abrir: ahí va la línea de «mensajes nuevos». Lo que llega mientras se mira no cuenta.
  const [gap, setGap] = useState<{ from: number; to: number } | null>(null);
  if (!gap && c && t.ready) setGap({ from: c.members.find((m) => m.id === me)?.read ?? 0, to: t.list.at(-1)?.id ?? 0 });
  // Mientras falte por cargar lo primero sin leer, todavía no se sabe dónde va.
  const whole = !t.more || (t.list[0]?.id ?? 0) <= (gap?.from ?? 0);
  const fresh1 = !gap || !whole || t.list.some((m) => m.id > gap.from && m.from === me) ? undefined
    : t.list.find((m) => m.id > gap.from && m.id <= gap.to && m.from !== me && !mark(m))?.id;
  const at = (mid: number) => box.current?.querySelector<HTMLElement>(`[data-m="${mid}"]`);
  useEffect(() => {
    if (!gap) return;
    let live = true;
    void (async () => { for (let i = 0; live && i < 8 && talkOf(id).more && talkOf(id).list[0]?.id > gap.from; i++) await loadOlder(id); })();
    return () => { live = false; };
  }, [gap]);
  // Si lo nuevo no cabe en la pantalla, se empieza por lo primero sin leer. Va después de que la lista baje al final.
  useEffect(() => {
    const el = !target && fresh1 && at(fresh1), flow = box.current?.querySelector('.scroller');
    if (el && flow && el.getBoundingClientRect().top < flow.getBoundingClientRect().top) el.scrollIntoView({ block: 'start' });
  }, [fresh1]);
  useEffect(() => { if (hit) { const x = setTimeout(() => setHit(0), 1700); return () => clearTimeout(x); } }, [hit]);
  const jump = async (mid: number) => {
    await loadBack(id, mid);
    requestAnimationFrame(() => {
      const el = at(mid);
      if (!el) return toast('Ese mensaje queda muy atrás');
      // De lejos se llega de un salto: un recorrido largo marea y tarda.
      const far = Math.abs(el.getBoundingClientRect().top) > innerHeight * 2;
      el.scrollIntoView({ block: 'center', behavior: far || calm() ? 'auto' : 'smooth' });
      setHit(mid);
    });
  };
  // Se llegó desde el buscador o la galería: va directo a ese mensaje.
  const target = st.view?.kind === 'chat' && st.view.id === id && st.view.at ? st.view : null;
  const reached = useRef<object | null>(null);
  useEffect(() => { if (target && t.ready && reached.current !== target) { reached.current = target; void jump(target.at!); } }, [target, t.ready]);
  const [fixing, setFixing] = useState<Fixing | null>(null);
  const [shot, setShot] = useState<{ data: string; w: number; h: number } | null>(null);
  const [over, setOver] = useState(false);
  const canFix = (m: ChatMessage) => !!c?.can && m.from === me && !m.deleted && (m.kind === 'texto' || m.kind === 'foto') && Date.now() - m.at < EDIT_MS;
  const [polling, setPolling] = useState(false);
  useEffect(() => hushVoice, []);
  const others = c?.members.filter((m) => m.id !== me) ?? [];
  const writing = others.filter((m) => (st.typing[id]?.[m.id] ?? 0) > Date.now());
  const status = !c ? '' : writing.length ? (c.kind === 'dm' ? 'escribiendo…' : `${writing.map((m) => m.name).join(' y ')} escribiendo…`)
    : c.kind === 'grupo' ? `${c.members.length} personas` : others[0]?.status === 'libre' ? 'En línea' : others[0]?.status === 'jugando' ? 'Jugando' : `@${others[0]?.alias ?? ''}`;
  const waiting = unreadCount(st);
  const top = (
    <header className="chathead">
      <button className="redondo atras" aria-label={waiting ? `Volver a los chats, ${waiting} sin leer` : 'Volver a los chats'} onClick={back}><Volver />{waiting > 0 && <em>{waiting > 99 ? '99+' : waiting}</em>}</button>
      {c ? <button className="who2" onClick={() => walk({ kind: 'info', id }, 'va', { from: headFace(), to: () => document.querySelector('.chatapp[open] .foto > :first-child') })}><ChatFace c={c} me={me} /><span><b>{c.name}</b><small className={writing.length ? 'typing' : ''}>{status}</small></span></button> : <span className="who2" />}
      {c && <button className="redondo lupa" aria-label="Buscar en el chat" onClick={() => walk({ kind: 'buscar', id, by: 'chat' })}><Lupa /></button>}
      {c?.can && <Hablar c={c} me={me} />}
      {c?.can && <button className="mini oro ch-jugar" aria-label="Jugar" onClick={() => void playHere(id)}><Dado /><span>Jugar</span></button>}
    </header>
  );
  if (!c || !t.ready) return <>{top}<div className="vienen ghost" aria-label="Cargando">{[46, 62, 34, 54, 40].map((w, i) => <i key={i} style={{ width: `${w}%` }} />)}</div><div className="composer"><form><div className="campo" /></form></div></>;
  const all: (ChatMessage | Draft)[] = [...t.list, ...t.mine];
  const last = all.at(-1);
  const openPhoto = async (f: File) => {
    try { const p = await shrinkTo(f, 1280, 380_000); setShot(p); } catch { toast('No se pudo abrir esa foto. Prueba con otra.'); }
  };
  const tied = (a: ChatMessage | Draft | undefined, b: ChatMessage | Draft | undefined) => !!a && !!b && a.from === b.from && !mark(a) && !mark(b) && dayOf(a.at) === dayOf(b.at) && b.id !== fresh1 && b.at - a.at <= 5 * 60_000;
  return (
    <>
      {top}
      <Franja c={c} me={me} />
      <div className="flujo" ref={box} onDragOver={(e) => { if (c.can && e.dataTransfer.types.includes('Files')) { e.preventDefault(); setOver(true); } }} onDragLeave={(e) => { if (!e.currentTarget.contains(e.relatedTarget as Node | null)) setOver(false); }}
        onDrop={(e) => { setOver(false); if (!c.can) return; e.preventDefault(); const f = [...e.dataTransfer.files].find((x) => x.type.startsWith('image/')); if (f) void openPhoto(f); else toast('Solo se pueden mandar fotos'); }}>{over && <p className="suelta">Suelta la foto</p>}<Scroller first={t.list[0]?.id ?? 0} last={last ? last.id || (last as Draft).key : 0} own={last?.from === me} onTop={() => void loadOlder(id)}>
        {t.more && <p className="nota viene" aria-label="Cargando lo anterior"><i /><i /><i /></p>}
        {all.map((m, i) => {
          const fresh = !all[i - 1] || dayOf(all[i - 1].at) !== dayOf(m.at);
          return (
            <div key={m.key ?? m.id} data-m={m.id} className={`renglon ${m.reactions.length ? 'liked' : ''} ${m.id && m.id === hit ? 'aqui' : ''} ${gap && (!m.id || m.id > gap.to) ? 'recien' : ''}`}>
              {fresh && <p className="day"><span>{day(m.at)}</span></p>}
              {!!m.id && m.id === fresh1 && <p className="nuevos" role="separator"><span>Nuevos</span></p>}
              {m.kind === 'nota' ? <p className="nota">{m.body}</p> : m.kind === 'charla' ? <Registro m={m as ChatMessage} c={c} me={me} at={clock(m.at)} /> : <Bubble m={m} c={c} me={me} first={!tied(all[i - 1], m)} last={!tied(m, all[i + 1])} onMenu={() => m.id && setMenu(m as ChatMessage)} onPhoto={(s) => grow(s, setPhoto)} onQuote={(x) => void jump(x)} onReply={c.can ? () => { setFixing(null); setReply(m as ChatMessage); } : undefined} />}
            </div>
          );
        })}
        {!t.more && all.every(mark) && <Hello text={c.kind === 'dm' ? `Saluda a ${c.name}` : 'Estrenen el grupo'} say={() => void send(id, { kind: 'sticker', body: 'bola' })} />}
        {writing.length > 0 && <div className="renglon recien"><div className="msg first last">{c.kind === 'grupo' && <span className="side"><Face c={{ ...writing[0], status: undefined }} /></span>}<div className="bubble dotsy" aria-hidden><i /><i /><i /></div></div></div>}
      </Scroller></div>
      <Composer key={id} id={id} max={fixing?.m.kind === 'foto' ? 300 : 1000} reply={reply} noReply={() => setReply(null)} people={c.kind === 'grupo' ? others.filter((m) => !m.blocked) : undefined}
        edit={fixing} noEdit={() => setFixing(null)} onEdit={(text) => { const f = fixing!; setFixing(null); void fix(f.m, text).then((ok) => { if (!ok) setFixing({ m: f.m, text }); }); }}
        onUp={() => { const m = [...t.list].reverse().find((x) => x.from === me && x.kind === 'texto' && !x.deleted); if (!m || !canFix(m)) return false; setFixing({ m, text: m.body }); return true; }} disabled={c.can ? undefined : 'Para escribirle tienen que estar en sus amistades'}
        onType={() => socket.emit('chat:escribe', { chat: id }, () => {})}
        onText={(body) => { void send(id, { kind: 'texto', body, reply }); setReply(null); }}
        onSticker={(body) => { void send(id, { kind: 'sticker', body, reply }); setReply(null); }} onPhoto={(f) => void openPhoto(f)}
        onPoll={() => setPolling(true)} onVoice={(clip) => { void send(id, { kind: 'voz', body: '', clip, reply }); setReply(null); }} />
      {shot && <PhotoSheet shot={shot} to={c.name} close={() => setShot(null)} send={(body) => { setShot(null); void send(id, { kind: 'foto', body, photo: shot.data, w: shot.w, h: shot.h, reply }); setReply(null); }} />}
      {polling && <PollForm close={() => setPolling(false)} send={(q, options) => { void send(id, { kind: 'encuesta', body: q, options, reply }); setReply(null); }} />}
      {menu && <Lift label="Opciones del mensaje" close={() => setMenu(null)}><MessageMenu m={menu} c={c} me={me} reply={c.can ? () => { setFixing(null); setReply(menu); } : undefined} edit={canFix(menu) ? () => { setReply(null); setFixing({ m: menu, text: menu.body }); } : undefined} /></Lift>}
      {photo && <Viewer shot={photo} close={() => setPhoto(null)} />}
    </>
  );
}

function List({ me, r }: { me: string; r: RoomView | null }) {
  const { rows, typing, roomNew, room, view } = useChat();
  const { lives } = useCalls();
  const now = view && 'id' in view ? view.id : '';
  const friends = useFriends() ?? [];
  const [q, setQ] = useState('');
  const like = fold(q);
  const said = useFound(q);
  const [pick, setPick] = useState('');
  const [still] = useState(moving);
  const held = useRef<ReturnType<typeof setTimeout> | 0>(undefined);
  const free = () => { if (held.current) clearTimeout(held.current); };
  const picked = rows?.find((c) => c.id === pick);
  const shown = (rows ?? []).filter((c) => (c.last || c.kind === 'grupo') && (!like || fold(c.name).includes(like)));
  const known = new Set((rows ?? []).filter((c) => c.kind === 'dm' && c.last).flatMap((c) => c.members.map((m) => m.id)));
  const rest = friends.filter((f) => !known.has(f.id) && (!like || match(like, f) >= 0));
  const none = rows && !shown.length && !rest.length && !said.list.length && !said.busy;
  return (
    <>
      <Head title="Chats" close={r ? quit : undefined}><button className="mini oro" aria-label="Grupo nuevo" onClick={() => walk({ kind: 'grupo' })}><Fichas /><span>Grupo</span></button></Head>
      <div className={`adentro bandeja ${still ? 'quieto' : ''}`}>
        {(!none || !!q) && <Search q={q} set={setQ} busy={said.busy} placeholder="Personas o mensajes" label="Buscar personas o mensajes" />}
        {r && <button className="chatrow roomrow" onClick={() => walk({ kind: 'sala' })}><img src={ave} alt="" /><span><b>Sala {r.code}</b><small>{room.length ? <Gist m={room.at(-1)!} head={`${room.at(-1)!.name}: `} /> : `${r.players.length} jugando`}</small></span>{roomNew > 0 && <em>{roomNew}</em>}</button>}
        {!rows && <ul className="esperan" aria-label="Cargando">{[0, 1, 2, 3].map((i) => <li key={i} className="chatrow ghost"><i /><span><b /><small /></span></li>)}</ul>}
        {shown.length > 0 && <ul>{shown.map((c) => {
          const w = c.members.filter((m) => m.id !== me && (typing[c.id]?.[m.id] ?? 0) > Date.now());
          return (
            <li key={c.id}><button data-id={c.id} className={`chatrow ${c.unread ? 'new' : ''} ${c.id === now ? 'now' : ''}`} aria-current={c.id === now || undefined}
              onPointerDown={() => { free(); held.current = setTimeout(() => { held.current = 0; heldOpen(); navigator.vibrate?.(10); setPick(c.id); }, 450); }} onPointerUp={free} onPointerCancel={free} onPointerLeave={free}
              onContextMenu={(e) => { e.preventDefault(); free(); setPick(c.id); }}
              onClick={(e) => { if (held.current === 0) { held.current = undefined; return; } walk({ kind: 'chat', id: c.id }, 'va', { from: e.currentTarget.firstElementChild, to: headFace }); }}>
              <ChatFace c={c} me={me} />
              <span><b>{c.name}</b><small className={w.length ? 'typing' : ''}>{w.length ? 'escribiendo…' : lives[c.id] ? <EnVivo g={lives[c.id]} c={c} me={me} /> : c.last ? <Gist m={c.last} people={c.members} head={mark(c.last) || c.last.kind === 'cronica' ? '' : c.last.from === me ? 'Tú: ' : c.kind === 'grupo' ? `${c.last.name}: ` : ''} /> : 'Grupo nuevo'}</small></span>
              <i>{c.last && <time>{when(c.last.at)}</time>}<span className="marcas">{c.pinned && <Fijo aria-label="Fijado arriba" />}{c.muted && <Callado aria-label="Silenciado" />}{c.mention && <em aria-label="Te mencionaron">@</em>}{c.unread > 0 && <em className={c.muted ? 'quiet' : ''}>{c.unread > 99 ? '99+' : c.unread}</em>}</span></i>
            </button></li>
          );
        })}</ul>}
        {rest.length > 0 && <section><h3>Tus amistades</h3><ul>{rest.map((f) => <li key={f.id}><button className="chatrow" onClick={() => void talkTo(f.id)}><Face c={f} /><span><b>{f.name}</b><small>@{f.alias}</small></span></button></li>)}</ul></section>}
        {said.list.length > 0 && <section><h3>Mensajes</h3>{said.list.map((m) => { const c = rows?.find((x) => x.id === m.chat); return c && <Hit key={m.id} m={m} c={c} q={said.q} me={me} when={when(m.at)} face={<ChatFace c={c} me={me} />} />; })}</section>}
        {none && (like ? <div className="blank"><img src={mal} alt="" /><b>Nada con «{q.trim()}»</b></div> : <div className="nadie"><Cotorra mood="feliz" look={[0, 1]} /><b>Aquí van tus chats</b><button className="btn" onClick={() => { show(null); openSheet('amigos', 'agregar'); }}><PeonMas /> Agregar</button></div>)}
      </div>
      {picked && <RowMenu c={picked} close={() => setPick('')} />}
    </>
  );
}

function RoomChat({ r, account, dock }: { r: RoomView; account: boolean; dock: boolean }) {
  const { room } = useChat();
  const since = useRef(room.at(-1)?.id ?? 0).current;
  const say = async (kind: 'texto' | 'sticker', body: string) => { const e = await sayInRoom(kind, body); if (e) { toast(e); if (kind === 'texto') setDraft('sala', body); } };
  return (
    <>
      <header className="chathead">{account && <button className="redondo atras" aria-label="Todos los chats" onClick={() => walk({ kind: 'lista' }, 'vuelve')}><Volver /></button>}<span className="who2"><span><b>Sala {r.code}</b>{!dock && <small>{r.players.length} jugando</small>}</span></span><MicroVivo r={r} como="chico" /><button className="redondo cierra" aria-label="Cerrar" onClick={() => show(null)}><Cerrar /></button></header>
      <Scroller first={room[0]?.id ?? 0} last={room.at(-1)?.id ?? 0} own={room.at(-1)?.from === r.me}>
        {!room.length && <Hello text="Saluda a la sala" say={() => void say('sticker', 'bola')} />}
        {room.map((m, i) => {
          const mine = m.from === r.me, first = room[i - 1]?.from !== m.from, last = room[i + 1]?.from !== m.from;
          const p = r.players.find((x) => x.id === m.from);
          const kind = m.kind === 'texto' && onlyEmoji(m.body) ? 'emoji' : m.kind;
          const meta = <span className="meta">{clock(m.at)}</span>;
          return (
            <div key={m.id} className={`renglon ${m.id > since ? 'recien' : ''}`}><div className={`msg ${mine ? 'mine' : ''} ${first ? 'first' : ''} ${last ? 'last' : ''} k-${kind}`}>
              {!mine && <span className="side">{last && p && <Avatar r={r} p={p} />}</span>}
              <div className="bubble">{!mine && first && <b className="by">{m.name}</b>}{m.kind === 'sticker' ? <Sticker id={m.body} /> : <Said words={m.body}><Text t={m.body} />{kind === 'texto' && meta}</Said>}{kind !== 'texto' && meta}</div>
            </div></div>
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
  const wide = useWide();
  const me = session?.me?.id ?? '';
  // Jugando, el chat ocupa solo la parte de abajo y la partida se sigue viendo.
  const dock = view?.kind === 'sala' && playing(r);
  const two = wide && !dock && !!me;
  const nav = !r && !!me && (two || view?.kind === 'lista');
  const [still] = useState(nav);
  useModal(ref, still);
  useKeptFocus(ref);
  // Mientras se ve el chat, la pantalla de abajo no entra en la transición.
  useLayoutEffect(() => { document.documentElement.classList.add('conchat'); return () => document.documentElement.classList.remove('conchat'); }, []);
  const c = view && 'id' in view ? rows?.find((x) => x.id === view.id) : view?.kind === 'grupo' ? rows?.find((x) => x.id === view.chat) : undefined;
  const pal = c?.kind === 'dm' ? c.members.find((m) => m.id !== me) : undefined;
  useBarTone(dock ? null : (view?.kind === 'info' || view?.kind === 'charla') && c && !two ? tint(pal?.id ?? c.id)[0] : '#2b2a8c');
  // Las amistades entran y salen: su estado se pone al día mientras el chat está abierto.
  useEffect(() => { if (me) { const t = setInterval(() => { if (!document.hidden) void loadRows(); }, 60_000); return () => clearInterval(t); } }, [me]);
  /** Un paso atrás: de la ficha a la conversación, de ahí a la lista y al final se cierra. */
  const back = () => {
    if (!view || view.kind === 'lista' || view.kind === 'sala') return show(null);
    if (view.kind === 'grupo') return walk(view.chat ? { kind: 'info', id: view.chat } : { kind: 'lista' }, 'vuelve');
    if (view.kind === 'charla') return shutCall(view.id);
    if (view.kind === 'chat') return leaveTalk({ from: headFace(), to: () => rowFace(view.id) } satisfies Trip);
    if (view.kind === 'info') return walk({ kind: 'chat', id: view.id }, 'vuelve', { from: document.querySelector('.chatapp[open] .foto > :first-child'), to: headFace });
    walk({ kind: view.by ?? 'info', id: view.id }, 'vuelve');
  };
  useLayer(true, back, true);
  const { lives, mine } = useCalls();
  if (!view) return null;
  // Con la franja de la charla puesta, los avisos cortos salen por debajo de ella.
  const strip = view.kind === 'chat' && (!!lives[view.id] || mine === view.id);
  const waiting = !!r && r.paused === null && busy(r);
  return (
    <dialog ref={ref} tabIndex={-1} className={`chatapp piel v-${view.kind} ${dock ? 'dock' : 'plena'} ${two ? 'dos' : ''} ${nav ? 'con' : ''} ${still ? 'quieta' : ''} ${strip ? 'ch-baja' : ''}`} aria-label="Chats" onClick={(e) => { if (dock && e.target === e.currentTarget) show(null); }} {...steps(ref)} {...taps}>
      {two && <nav className="lado" aria-label="Chats"><List me={me} r={r} /></nav>}
      <div className="pane">
      {waiting && <button className="backgame" onClick={quit}>El juego te espera <b>Volver</b></button>}
      {view.kind === 'sala' ? r && <RoomChat r={r} account={!!me} dock={dock} />
        : !me ? null
          : view.kind === 'lista' ? (two ? <div className="nadie elige"><Cotorra mood="feliz" look={[-1, 0]} /><b>Escoge un chat</b></div> : <List me={me} r={r} />)
            : view.kind === 'chat' ? <Conversation key={view.id} id={view.id} me={me} back={back} />
              : view.kind === 'grupo' ? <GroupForm key={view.chat ?? 'nuevo'} c={c} back={back} />
                : !c ? null
                  : view.kind === 'info' ? <Info c={c} me={me} back={back} />
                    : view.kind === 'charla' ? <Llamada key={c.id} c={c} me={me} />
                    : view.kind === 'buscar' ? <Finder key={c.id} c={c} me={me} when={when} back={back} />
                      : <Board key={view.kind} c={c} me={me} part={view.kind} back={back} />}
      </div>
      {nav && <Nav at="chats" />}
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
  }}><Globo />{n > 0 && <em>{n > 99 ? '99+' : n}</em>}</button>;
}

/** Lo último que llegó, por encima de lo que se está haciendo. Se va solo. */
export function Peek({ r, me, quiet }: { r: RoomView | null; me: string; quiet: boolean }) {
  const { peek, rows } = useChat();
  const live = playing(r);
  // Alguien quiere hablar: se queda más, que hay que decidirse.
  const calls = peek?.kind === 'charla';
  useEffect(() => { if (peek) { const t = setTimeout(hidePeek, calls ? 15_000 : live ? 3200 : 4500); return () => clearTimeout(t); } }, [peek?.key]);
  if (!peek) return null;
  const inRoom = peek.id === 'sala';
  // En plena partida solo asoma lo que se dice en la sala; lo privado espera en el botón.
  if (live && (quiet || !inRoom)) return null;
  if (calls) return <Avisa key={peek.key} id={peek.id} from={peek.from} me={me} />;
  const p = inRoom ? r?.players.find((x) => x.id === peek.from) : undefined;
  const c = rows?.find((x) => x.id === peek.id)?.members.find((m) => m.id === peek.from);
  return (
    <button key={peek.key} className={`peek ${live ? 'low' : ''}`} onClick={() => show(inRoom ? { kind: 'sala' } : { kind: 'chat', id: peek.id })}>
      {p && r ? <Avatar r={r} p={p} /> : c ? <Face c={{ ...c, status: undefined }} /> : null}<span><b>{peek.name}</b><Gist m={{ kind: peek.kind, body: '' }} text={peek.text} /></span>
    </button>
  );
}
