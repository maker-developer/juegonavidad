/** Lo que se abre desde el chat: mandar una foto, la galería, el buscador y las opciones de una conversación. */
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { ArrowLeft, Bell, BellOff, CheckCheck, LoaderCircle, MessageCircle, Pin, PinOff, Search, SearchX, SendHorizontal, X } from 'lucide-react';
import type { ChatMessage, ChatRow } from '../../shared/types.ts';
import { fold, snippet } from '../../shared/buscar.ts';
import { withNames } from '../../shared/menciones.ts';
import { ask, toast } from './cuenta.ts';
import { markRead, setMuted, setPinned, show } from './chat.ts';
import { backdrop, useLayer } from './layers.ts';

const finePointer = () => matchMedia('(hover: hover) and (pointer: fine)').matches;

/** La foto antes de mandarla, con sitio para escribirle algo. */
export function PhotoSheet({ shot, to, send, close }: { shot: { data: string; w: number; h: number }; to: string; send: (text: string) => void; close: () => void }) {
  const [text, setText] = useState('');
  useLayer(true, close);
  return (
    <div className="fotohoja" role="dialog" aria-label={`Enviar una foto a ${to}`}>
      <header><button aria-label="No enviar la foto" onClick={close}><X /></button><b>Para {to}</b></header>
      <div><img src={shot.data} alt="La foto que vas a enviar" /></div>
      <form onSubmit={(e) => { e.preventDefault(); send(text.trim()); }}>
        <input value={text} maxLength={300} placeholder="Escríbele algo" aria-label="Texto de la foto" enterKeyHint="send" autoFocus={finePointer()} onChange={(e) => setText(e.target.value)} />
        <button className="sendbtn" aria-label="Enviar la foto"><SendHorizontal /></button>
      </form>
    </div>
  );
}

/** Las fotos de una conversación, de la más nueva a la más vieja. */
export function Gallery({ c }: { c: ChatRow }) {
  const [list, setList] = useState<{ id: number; w: number; h: number }[]>([]);
  const [more, setMore] = useState(false);
  const [all, setAll] = useState(false);
  const [open, setOpen] = useState(0);
  const load = async (before = 0) => {
    const r = await ask('chat:fotos', { chat: c.id, before });
    if (r.ok) { setList((l) => (before ? [...l, ...r.photos] : r.photos)); setMore(r.more); } else if (before) toast(r.error!);
  };
  useEffect(() => { void load(); }, [c.id]);
  useLayer(!!open, () => setOpen(0));
  if (!list.length) return null;
  const shown = all ? list : list.slice(0, 6);
  return (
    <section className="galeria">
      <h3>Fotos</h3>
      <div>{shown.map((p, i) => <button key={p.id} aria-label={`Ver la foto ${i + 1}`} onClick={() => setOpen(p.id)}><img src={`/chat-foto/${p.id}`} alt="" loading="lazy" /></button>)}</div>
      {!all && list.length > 6 ? <button className="textbtn" onClick={() => setAll(true)}>Ver todas</button> : all && more && <button className="textbtn" onClick={() => void load(list.at(-1)!.id)}>Ver más</button>}
      {open > 0 && (
        <div className="viewer hoja" role="dialog" aria-label="Foto" onClick={(e) => e.target === e.currentTarget && setOpen(0)}>
          <img src={`/chat-foto/${open}`} alt="Foto" />
          <button aria-label="Cerrar la foto" onClick={() => setOpen(0)}><X /></button>
          <button className="btn yes" onClick={() => show({ kind: 'chat', id: c.id, at: open })}><MessageCircle /> Ver en el chat</button>
        </div>
      )}
    </section>
  );
}

export type Found = { q: string; list: ChatMessage[]; busy: boolean; error: string };
/** Busca en lo que se ha hablado mientras se escribe. Lo que ya se ve se queda hasta que llega lo nuevo. */
export function useFound(q: string, chat?: string): Found {
  const text = fold(q);
  const [st, setSt] = useState<Omit<Found, 'busy'>>({ q: '', list: [], error: '' });
  useEffect(() => {
    if (text.length < 2) return setSt({ q: '', list: [], error: '' });
    let live = true;
    const t = setTimeout(async () => {
      const r = await ask('chat:buscar', { q: text, chat });
      if (live) setSt({ q: text, list: r.ok ? r.found : [], error: r.ok ? '' : r.error! });
    }, 240);
    return () => { live = false; clearTimeout(t); };
  }, [text, chat]);
  return { ...st, busy: text.length >= 2 && st.q !== text };
}
/** Un mensaje encontrado: quién, cuándo y el trozo donde está. */
export function Hit({ m, c, q, me, when, face }: { m: ChatMessage; c: ChatRow; q: string; me: string; when: string; face?: ReactNode }) {
  const s = snippet(withNames(m.body, c.members), q);
  const who = m.from === me ? 'Tú' : m.name;
  return (
    <button className="chatrow hallado" onClick={() => show({ kind: 'chat', id: c.id, at: m.id })}>
      {face}<span><b>{face ? c.name : who}</b><small>{face && (m.from === me || c.kind === 'grupo') && `${who}: `}{m.kind === 'foto' && '📷 '}{m.kind === 'encuesta' && '📊 '}{s.map((x, i) => (i % 2 ? <mark key={i}>{x}</mark> : x))}</small></span><i><time>{when}</time></i>
    </button>
  );
}

/** Buscar dentro de una conversación. */
export function Finder({ c, me, when }: { c: ChatRow; me: string; when: (at: number) => string }) {
  const [q, setQ] = useState('');
  const f = useFound(q, c.id);
  const input = useRef<HTMLInputElement>(null);
  const short = fold(q).length < 2;
  return (
    <>
      <header className="chathead"><button aria-label="Volver al chat" onClick={() => show({ kind: 'chat', id: c.id })}><ArrowLeft /></button><b className="grow">Buscar en {c.name}</b></header>
      <div className="listbody">
        <label className="search">{f.busy ? <LoaderCircle className="spin" /> : <Search />}<input ref={input} value={q} maxLength={60} autoFocus placeholder="Una palabra o una frase" aria-label={`Buscar en ${c.name}`} enterKeyHint="search" onChange={(e) => setQ(e.target.value)} />
          {q && <button type="button" aria-label="Borrar la búsqueda" onClick={() => { setQ(''); input.current?.focus(); }}><X /></button>}</label>
        <div aria-live="polite" className="hallados">
          {short ? <p className="empty">Escribe lo que recuerdes. No hacen falta los acentos.</p>
            : f.error ? <p className="empty">{f.error}</p>
              : f.list.map((m) => <Hit key={m.id} m={m} c={c} q={f.q} me={me} when={when(m.at)} />)}
          {!short && !f.busy && !f.error && !f.list.length && <div className="blank"><i><SearchX /></i><b>Nadie ha dicho «{q.trim()}»</b></div>}
          {f.list.length >= 40 && <p className="empty">Aquí están los 40 más recientes. Escribe algo más para afinar.</p>}
        </div>
      </div>
    </>
  );
}

/** Al dejar pulsada una conversación de la lista. */
export function RowMenu({ c, close }: { c: ChatRow; close: () => void }) {
  useLayer(true, close);
  const first = useRef<HTMLButtonElement>(null);
  useEffect(() => { const back = document.activeElement as HTMLElement | null; first.current?.focus({ preventScroll: true }); return () => back?.focus?.({ preventScroll: true }); }, []);
  const run = (f: () => void) => { close(); f(); };
  return (
    <div className="msgmenu" role="dialog" aria-label={`Opciones de ${c.name}`} {...backdrop(close)}>
      <div>
        <h3>{c.name}</h3>
        <button ref={first} onClick={() => run(() => void setPinned(c, !c.pinned))}>{c.pinned ? <><PinOff /> Quitar de arriba</> : <><Pin /> Fijar arriba</>}</button>
        <button onClick={() => run(() => setMuted(c.id, !c.muted))}>{c.muted ? <><Bell /> Activar los avisos</> : <><BellOff /> Silenciar los avisos</>}</button>
        {c.unread > 0 && <button onClick={() => run(() => markRead(c))}><CheckCheck /> Marcar como leído</button>}
        <button onClick={close}><X /> Cerrar</button>
      </div>
    </div>
  );
}
