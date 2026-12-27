/** Lo que se abre desde el chat: mandar una foto, verla entera, la galería, el buscador y las opciones de una conversación. */
import { useEffect, useLayoutEffect, useRef, useState, type MouseEvent, type PointerEvent, type ReactNode } from 'react';
import type { ChatMessage, ChatRow, Member } from '../../shared/types.ts';
import { fold, snippet } from '../../shared/buscar.ts';
import { withNames } from '../../shared/menciones.ts';
import { ask, toast } from './cuenta.ts';
import { markRead, preview, setMuted, setPinned, walk } from './chat.ts';
import { Avion, Barras, Camara, Campana, CampanaNo, Carga, Cerrar, Chincheta, ChinchetaNo, Dado, Globo, Leido, Loro, Lupa, Micro, Trofeo } from './Figuras.tsx';
import { useLayer } from './layers.ts';
import { Act, Head, Lift } from './Plena.tsx';
import { calm, travel } from './viaje.ts';
import mal from './ave-mal.svg';

const finePointer = () => matchMedia('(hover: hover) and (pointer: fine)').matches;

const MARK: Partial<Record<ChatMessage['kind'], ReactNode>> = { foto: <Camara />, voz: <Micro />, charla: <Micro />, encuesta: <Barras />, sticker: <Loro />, cronica: <Trofeo />, invitacion: <Dado /> };
/** Lo que dice un mensaje, en una línea: su dibujo y su texto. */
export const Gist = ({ m, people = [], head, text }: { m: Parameters<typeof preview>[0]; people?: Member[]; /** Quién lo dijo. */ head?: string; /** Si ya viene escrito. */ text?: string }) => <span className="gist">{head}{!m.deleted && MARK[m.kind]}{text ?? withNames(preview(m), people)}</span>;

/** La foto antes de mandarla, con sitio para escribirle algo. */
export function PhotoSheet({ shot, to, send, close }: { shot: { data: string; w: number; h: number }; to: string; send: (text: string) => void; close: () => void }) {
  const [text, setText] = useState('');
  useLayer(true, close);
  return (
    <div className="fotohoja" role="dialog" aria-label={`Enviar una foto a ${to}`}>
      <Head title={to} left={<button className="redondo" aria-label="No enviar la foto" onClick={close}><Cerrar /></button>} />
      <div><img src={shot.data} alt="La foto que vas a enviar" /></div>
      <form className="composer" onSubmit={(e) => { e.preventDefault(); send(text.trim()); }}>
        <div className="campo"><input value={text} maxLength={300} placeholder="Escríbele algo" aria-label="Texto de la foto" enterKeyHint="send" autoFocus={finePointer()} onChange={(e) => setText(e.target.value)} /></div>
        <button className="sendbtn" aria-label="Enviar la foto"><Avion /></button>
      </form>
    </div>
  );
}

/** Una foto que se está viendo, y de dónde salió: al cerrarla vuelve a su sitio. */
export interface Shot { src: string; el?: Element | null; id?: number }
const full = () => document.querySelector('.visor img');
export const grow = (s: Shot, set: (s: Shot | null) => void) => travel('foto', () => set(s), { from: s.el, to: full });
/** Una foto a pantalla completa. Dos toques la acercan; arrastrarla la cierra. */
export function Viewer({ shot, close, seen }: { shot: Shot; close: () => void; seen?: () => void }) {
  const [near, setNear] = useState(false);
  const box = useRef<HTMLDivElement>(null), img = useRef<HTMLImageElement>(null);
  const spot = useRef({ x: .5, y: .5, t: 0 });
  const from = useRef<{ y: number; t: number; on: boolean } | null>(null);
  const shut = () => { if (near) return close(); travel('foto', close, { from: img.current, to: () => (shot.el?.isConnected ? shot.el : null) }); };
  useLayer(true, shut);
  useLayoutEffect(() => {
    const b = box.current!;
    if (near) b.scrollTo(spot.current.x * b.scrollWidth - b.clientWidth / 2, spot.current.y * b.scrollHeight - b.clientHeight / 2);
  }, [near]);
  const touch = (e: MouseEvent) => {
    if (e.target !== img.current) return near ? undefined : shut();
    const r = img.current!.getBoundingClientRect(), twice = e.timeStamp - spot.current.t < 320;
    spot.current = { x: (e.clientX - r.left) / r.width, y: (e.clientY - r.top) / r.height, t: twice ? 0 : e.timeStamp };
    if (twice) setNear(!near);
  };
  const move = (y: number) => { img.current!.style.transform = y ? `translateY(${y}px) scale(${1 - Math.min(.16, Math.abs(y) / 1800)})` : ''; box.current!.parentElement!.style.setProperty('--velo', String(1 - Math.min(.65, Math.abs(y) / 460))); };
  const drop = (e: PointerEvent) => {
    const d = from.current, y = e.clientY - (d?.y ?? 0);
    from.current = null;
    if (!d?.on) return;
    spot.current.t = 0;
    if (e.type === 'pointerup' && (Math.abs(y) > 120 || (Math.abs(y) > 40 && Math.abs(y) / (e.timeStamp - d.t) > .5))) return shut();
    if (!calm()) img.current!.animate?.([{ transform: img.current!.style.transform }, { transform: 'none' }], { duration: 280, easing: 'cubic-bezier(.2, 1.2, .4, 1)' });
    move(0);
  };
  return (
    <div className={`visor ${near ? 'cerca' : ''}`} role="dialog" aria-label="Foto">
      <div ref={box} onClick={touch} onPointerDown={(e) => { from.current = near || e.button ? null : { y: e.clientY, t: e.timeStamp, on: false }; }}
        onPointerMove={(e) => { const d = from.current; if (!d) return; const y = e.clientY - d.y; if (!d.on) { if (Math.abs(y) < 8) return; d.on = true; e.currentTarget.setPointerCapture(e.pointerId); } move(y); }} onPointerUp={drop} onPointerCancel={drop}>
        <img ref={img} src={shot.src} alt="Foto" draggable={false} />
      </div>
      <button className="redondo" aria-label="Cerrar la foto" onClick={shut}><Cerrar /></button>
      {seen && <button className="mini" onClick={seen}><Globo /> Ver en el chat</button>}
    </div>
  );
}

/** Las fotos de una conversación, de la más nueva a la más vieja. */
export function Gallery({ c }: { c: ChatRow }) {
  const [list, setList] = useState<{ id: number; w: number; h: number }[]>([]);
  const [more, setMore] = useState(false);
  const [all, setAll] = useState(false);
  const [open, setOpen] = useState<Shot | null>(null);
  const load = async (before = 0) => {
    const r = await ask('chat:fotos', { chat: c.id, before });
    if (r.ok) { setList((l) => (before ? [...l, ...r.photos] : r.photos)); setMore(r.more); } else if (before) toast(r.error!);
  };
  useEffect(() => { void load(); }, [c.id]);
  if (!list.length) return null;
  const shown = all ? list : list.slice(0, 6);
  return (
    <section className="galeria">
      <h3><Camara />Fotos</h3>
      <div>{shown.map((p, i) => <button key={p.id} aria-label={`Ver la foto ${i + 1}`} onClick={(e) => grow({ src: `/chat-foto/${p.id}`, id: p.id, el: e.currentTarget.firstElementChild }, setOpen)}><img src={`/chat-foto/${p.id}`} alt="" loading="lazy" /></button>)}</div>
      {!all && list.length > 6 ? <button className="mini" onClick={() => setAll(true)}>Ver todas</button> : all && more && <button className="mini" onClick={() => void load(list.at(-1)!.id)}>Ver más</button>}
      {open && <Viewer shot={open} close={() => setOpen(null)} seen={() => walk({ kind: 'chat', id: c.id, at: open.id })} />}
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
    <button className="chatrow hallado" onClick={() => walk({ kind: 'chat', id: c.id, at: m.id })}>
      {face}<span><b>{face ? c.name : who}</b><small className="gist">{face && (m.from === me || c.kind === 'grupo') && `${who}: `}{MARK[m.kind]}{s.map((x, i) => (i % 2 ? <mark key={i}>{x}</mark> : x))}</small></span><i><time>{when}</time></i>
    </button>
  );
}

/** El buscador de estas pantallas. */
export function Search({ q, set, placeholder, label, busy, auto }: { q: string; set: (q: string) => void; placeholder: string; label: string; busy?: boolean; auto?: boolean }) {
  const input = useRef<HTMLInputElement>(null);
  return (
    <label className="search">{busy ? <Carga className="spin" /> : <Lupa />}<input ref={input} type="search" value={q} maxLength={60} autoFocus={auto} autoComplete="off" placeholder={placeholder} aria-label={label} enterKeyHint="search" onChange={(e) => set(e.target.value)} />
      {q && <button type="button" aria-label="Borrar la búsqueda" onClick={(e) => { e.preventDefault(); set(''); input.current?.focus(); }}><Cerrar /></button>}</label>
  );
}

/** Buscar dentro de una conversación. */
export function Finder({ c, me, when, back }: { c: ChatRow; me: string; when: (at: number) => string; back: () => void }) {
  const [q, setQ] = useState('');
  const f = useFound(q, c.id);
  const short = fold(q).length < 2;
  return (
    <>
      <Head title="Buscar" back={back} />
      <div className="adentro">
        <Search q={q} set={setQ} busy={f.busy} auto placeholder={`En ${c.name}`} label={`Buscar en ${c.name}`} />
        <div aria-live="polite" className="hallados">
          {short ? null
            : f.error ? <p className="empty">{f.error}</p>
              : f.list.map((m) => <Hit key={m.id} m={m} c={c} q={f.q} me={me} when={when(m.at)} />)}
          {!short && !f.busy && !f.error && !f.list.length && <div className="blank"><img src={mal} alt="" /><b>Nadie ha dicho «{q.trim()}»</b></div>}
        </div>
      </div>
    </>
  );
}

/** Al dejar pulsada una conversación de la lista. */
export const RowMenu = ({ c, close }: { c: ChatRow; close: () => void }) => (
  <Lift label={`Opciones de ${c.name}`} close={close}>
    <h3>{c.name}</h3>
    {c.unread > 0 && <Act icon={<Leido />} onClick={() => markRead(c)}>Marcar como leído</Act>}
    <Act icon={c.pinned ? <ChinchetaNo /> : <Chincheta />} onClick={() => void setPinned(c, !c.pinned)}>{c.pinned ? 'Quitar de arriba' : 'Fijar arriba'}</Act>
    <Act icon={c.muted ? <Campana /> : <CampanaNo />} onClick={() => setMuted(c.id, !c.muted)}>{c.muted ? 'Activar los avisos' : 'Silenciar los avisos'}</Act>
  </Lift>
);
