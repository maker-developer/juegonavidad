import { useEffect, useRef, useState } from 'react';
import { flushSync } from 'react-dom';
import { ArrowLeft, Ban, Gamepad2, MessageCircle, Share2, UserMinus, WifiOff, X } from 'lucide-react';
import QRCode from 'qrcode';
import type { Account, Card } from '../../shared/types.ts';
import { ask, loadFriends, playWith, refresh, seen, statusOf, toast, useAccount } from './cuenta.ts';
import { forgetTalks, talkTo } from './chat.ts';
import { Ghosts, People } from './Search.tsx';
import { Face, StatsView } from './Social.tsx';
import { ifSure } from './sure.tsx';

const rivalry = (c: Card) => {
  const [won, lost] = c.duel ?? [0, 0];
  if (!won && !lost) return 'Todavía no han jugado';
  return won === lost ? `Van ${won} a ${lost}, empate` : won > lost ? `Le vas ganando ${won} a ${lost}` : `Te va ganando ${lost} a ${won}`;
};
const STATUS = { libre: 'En línea', jugando: 'Jugando ahora', fuera: '' };

const linkOf = (me: Account) => `${location.origin}/?amigo=${me.alias}`;
async function shareMe(me: Account) {
  try {
    if (navigator.share) return await navigator.share({ title: 'Sabichoso', text: 'Agrégame en Sabichoso', url: linkOf(me) });
    await navigator.clipboard.writeText(linkOf(me)); toast('Enlace copiado');
  } catch { /* canceló */ }
}

function MyCode({ me }: { me: Account }) {
  const [qr, setQr] = useState('');
  const link = linkOf(me);
  useEffect(() => { QRCode.toDataURL(link, { margin: 1, width: 360, color: { dark: '#1b1540', light: '#ffffff' } }).then(setQr).catch(() => {}); }, [link]);
  return <div className="mycode">{qr ? <img src={qr} alt={`Código QR para agregar a ${me.name}`} /> : <i />}<div><b>@{me.alias}</b><p>Que apunten con la cámara, o mándales tu enlace.</p><button className="btn small" onClick={() => void shareMe(me)}><Share2 /> Enviar mi enlace</button></div></div>;
}

/** Cambia de pantalla moviendo la foto de un sitio al otro. Sin esa función del navegador, o si pidió menos movimiento, cambia y ya. */
function move(from: Element | null | undefined, change: () => void, after: () => void, to: () => Element | null | undefined) {
  const start = (document as any).startViewTransition;
  if (!start || matchMedia('(prefers-reduced-motion: reduce)').matches) { flushSync(change); return after(); }
  const name = (el: Element | null | undefined, v: string) => (el as HTMLElement | null | undefined)?.style.setProperty('view-transition-name', v);
  name(from, 'cara');
  const t = start.call(document, () => { flushSync(change); after(); name(to(), 'cara'); });
  // Si se toca otra cosa a mitad, el navegador salta al final: no es un fallo.
  t.ready.catch(() => {});
  t.finished.then(() => name(to(), ''), () => {});
}

/** La ficha de una amistad. */
function Friend({ c, back, change }: { c: Card; back: () => void; change: (c: Card, op: string, done?: string) => void }) {
  const title = useRef<HTMLHeadingElement>(null);
  const leave = useRef(back);
  leave.current = back;
  useEffect(() => {
    title.current?.focus({ preventScroll: true });
    // «Atrás» del teléfono y Escape vuelven a la lista en vez de cerrarlo todo.
    const sheet = title.current?.closest('dialog');
    const stop = (e: Event) => { if (e.target === sheet) { e.preventDefault(); leave.current(); } };
    sheet?.addEventListener('cancel', stop);
    return () => sheet?.removeEventListener('cancel', stop);
  }, []);
  const [won, lost] = c.duel ?? [0, 0];
  return (
    <>
      <button className="row back" onClick={back}><ArrowLeft /> Mis amistades</button>
      <div className="ficha"><Face c={c} /><h2 ref={title} tabIndex={-1}>{c.name}</h2><p>@{c.alias}{STATUS[c.status!] && <> · <b className={c.status}>{STATUS[c.status!]}</b></>}</p></div>
      {won + lost > 0 && (
        <div className="marcador" role="img" aria-label={rivalry(c)}>
          <span className={won > lost ? 'gana' : ''}>Tú<b>{won}</b></span><i>a</i><span className={lost > won ? 'gana' : ''}>{c.name}<b>{lost}</b></span>
        </div>
      )}
      <div className="duo"><button className="btn plain" onClick={() => void talkTo(c.id)}><MessageCircle /> Chatear</button><button className="btn yes" onClick={() => void playWith(c.id, c.name)}><Gamepad2 /> Jugar</button></div>
      <StatsView id={c.id} />
      <button className="row" onClick={() => ifSure(`¿Quitar a ${c.name} de tus amistades?`, 'Quitar', true, () => change(c, 'quitar'))}><UserMinus /> Quitar de mis amistades</button>
      <button className="row" onClick={() => ifSure(`¿Bloquear a ${c.name}? No podrá encontrarte ni invitarte.`, 'Bloquear', true, () => change(c, 'bloquear', `Bloqueaste a ${c.name}`))}><Ban /> Bloquear</button>
    </>
  );
}

export function Friends({ me }: { me: Account }) {
  const { version, notice, presence } = useAccount();
  const [list, setList] = useState<Card[] | null>(null);
  const [first, setFirst] = useState<Card | null>(null);
  const [openId, setOpen] = useState('');
  const [error, setError] = useState('');
  const top = useRef<HTMLSpanElement>(null);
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
    if (alias && alias.toLowerCase() !== me.alias) void ask('amigos:alias', { alias }).then((r) => (r.ok ? setFirst(r.card) : toast(r.error!)));
  }, []);
  /** Se ve hecho al tocar; si el servidor dice que no, vuelve a como estaba. */
  const change = async (c: Card, op: string, done?: string) => {
    const before = list;
    turn.current++;
    setList((l) => l && (op === 'aceptar' ? l.map((x) => (x.id === c.id ? { ...x, rel: 'amigo', status: x.status ?? 'fuera' } : x)) : l.filter((x) => x.id !== c.id)));
    if (openId === c.id) setOpen('');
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
  const body = () => top.current?.closest('.sheetbody');
  const rowOf = (id: string) => [...body()?.querySelectorAll<HTMLElement>('[data-id]') ?? []].find((x) => x.dataset.id === id);
  const enter = (c: Card) => {
    scrolled.current = body()?.scrollTop ?? 0;
    move(rowOf(c.id)?.querySelector('.face'), () => setOpen(c.id), () => body()?.scrollTo(0, 0), () => body()?.querySelector('.ficha .face'));
  };
  const back = () => {
    const id = openId;
    move(body()?.querySelector('.ficha .face'), () => setOpen(''), () => { body()?.scrollTo(0, scrolled.current); rowOf(id)?.focus({ preventScroll: true }); }, () => rowOf(id)?.querySelector('.face'));
  };
  const open = all.find((c) => c.id === openId && c.rel === 'amigo');
  // Si dejó de estar en la lista, su ficha queda cerrada: no se abre sola si algún día vuelve.
  const lost = !!openId && !!list && !open;
  useEffect(() => { if (lost) setOpen(''); }, [lost]);
  if (open) return <><span ref={top} hidden /><Friend key={open.id} c={open} back={back} change={(c, op, done) => void change(c, op, done)} /></>;
  const asks = all.filter((c) => c.rel === 'recibida');
  const sent = all.filter((c) => c.rel === 'enviada');
  const order = { libre: 0, jugando: 1, fuera: 2 };
  const friends = all.filter((c) => c.rel === 'amigo').sort((a, b) => order[a.status!] - order[b.status!]);
  const here = friends.filter((c) => c.status !== 'fuera').length;
  return (
    <>
      <span ref={top} hidden />
      <People me={me} first={first} share={() => void shareMe(me)}>
      {asks.length > 0 && (
        <section><h3>Quieren agregarte</h3>
          {asks.map((c) => <div key={c.id} className="friend"><Face c={c} /><div><b>{c.name}</b><small>@{c.alias}</small></div><button className="mini" aria-label={`Rechazar a ${c.name}`} onClick={() => void change(c, 'quitar')}><X /></button><button className="mini go" onClick={() => void change(c, 'aceptar', `${c.name} ya está en tus amistades`)}>Aceptar</button></div>)}
        </section>
      )}
      <section>
        <h3>Mis amistades {friends.length > 0 && <small>{friends.length}{here > 0 && <> · <b>{here} en línea</b></>}</small>}</h3>
        {!list && !error && <Ghosts />}
        {error && !list && <div className="blank"><i><WifiOff /></i><b>{error}</b><button className="mini" onClick={() => { setError(''); void load(); }}>Volver a intentar</button></div>}
        {list && !friends.length && <p className="empty">Aún no tienes a nadie. Busca arriba o manda tu enlace.</p>}
        {friends.map((c) => (
          <div key={c.id} className={`friend ${c.status === 'fuera' ? 'lejos' : ''}`}><button className="open" data-id={c.id} onClick={() => enter(c)}><Face c={c} /><div><b>{c.name}</b><small>{STATUS[c.status!] || rivalry(c)}</small></div></button>
            <button className="mini" aria-label={`Chatear con ${c.name}`} onClick={() => void talkTo(c.id)}><MessageCircle /></button><button className="mini go" onClick={() => void playWith(c.id, c.name)}>Jugar</button></div>
        ))}
      </section>
      {sent.length > 0 && <section><h3>Esperando respuesta</h3>{sent.map((c) => <div key={c.id} className="friend"><Face c={c} /><div><b>{c.name}</b><small>@{c.alias}</small></div><button className="mini" onClick={() => void change(c, 'quitar')}>Cancelar</button></div>)}</section>}
      <MyCode me={me} />
      </People>
    </>
  );
}
