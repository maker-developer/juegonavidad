import { useEffect, useState, type FormEvent, type ReactNode } from 'react';
import { BellRing, Check, ChevronRight, Download, Share2, UserPlus, Users, X } from 'lucide-react';
import type { Card, RoomView, Session } from '../../shared/types.ts';
import { ask, badge, canInstall, canPush, goToRoom, install, installed, invite, isIOS, loadFriends, openSheet, praised, pushOn, reconnect, seen, setMe, setPush, sheetNow, statusOf, toast, useAccount } from './cuenta.ts';
import { ChatApp, ChatButton, Peek } from './Chat.tsx';
import { setMyId, show, unreadCount, useChat, viewNow } from './chat.ts';
import { Face } from './Cara.tsx';
import { Friends } from './Friends.tsx';
import { profile } from './net.ts';
import { Profile, Toggle } from './Perfil.tsx';
import { busy as mustPlay } from './Phone.tsx';
import { Screen, useBrowserBack } from './Plena.tsx';
import { sure } from './sure.tsx';
import './piezas.css';

export { Face };
export { Toggle };
const Google = () => (
  <svg viewBox="0 0 48 48" aria-hidden><path fill="#EA4335" d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z" /><path fill="#4285F4" d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z" /><path fill="#FBBC05" d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z" /><path fill="#34A853" d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z" /></svg>
);

export function Login({ s, why, title = 'Tu cuenta' }: { s: Session; why?: string; title?: string }) {
  const [email, setEmail] = useState('');
  const [code, setCode] = useState('');
  const [sent, setSent] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const send = async (e: FormEvent) => {
    e.preventDefault();
    setBusy(true); setError('');
    try {
      const r = await fetch(sent ? '/api/entrar' : '/api/codigo', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ email, code, name: profile.get().name }) });
      const body = await r.json();
      if (!r.ok) setError(body.error);
      else if (!sent) setSent(true);
      else reconnect();
    } catch { setError('No hay conexión. Prueba otra vez.'); }
    setBusy(false);
  };
  return (
    <div className="login">
      <h2>{title}</h2>
      {why && <p>{why}</p>}
      {s.google && !sent && <a className="google" href="/entrar/google"><Google />Entrar con Google</a>}
      {s.google && s.mail && !sent && <p className="or"><span>o</span></p>}
      {s.mail && (
        <form onSubmit={send}>
          {sent ? (
            <label className="field">Escribe el código que mandamos a {email}
              <input className="code" value={code} inputMode="numeric" autoComplete="one-time-code" maxLength={6} autoFocus onChange={(e) => setCode(e.target.value.replace(/\D/g, ''))} />
            </label>
          ) : (
            <label className="field">Tu correo
              <input type="email" value={email} autoComplete="email" required onChange={(e) => setEmail(e.target.value)} />
            </label>
          )}
          {error && <p className="error" role="alert">{error}</p>}
          <button className="btn" disabled={busy || (sent && code.length < 6)}>{busy ? 'Un momento…' : sent ? 'Entrar' : 'Mandarme un código'}</button>
          {sent && <button type="button" className="textbtn" onClick={() => { setSent(false); setCode(''); setError(''); }}>Cambiar el correo o pedir otro código</button>}
        </form>
      )}
      <small>Al entrar aceptas la <a href="/privacidad.html">política de privacidad</a> y confirmas que tienes 13 años o más.</small>
    </div>
  );
}

export function InstallTip() {
  useAccount();
  const [help, setHelp] = useState(false);
  if (installed() || (!canInstall() && !isIOS)) return null;
  return (
    <div className="installtip">
      <button onClick={() => (canInstall() ? void install() : setHelp(!help))}><Download /><span>Instalar Sabichoso</span><ChevronRight /></button>
      {help && <p>Toca <b>Compartir</b> <Share2 /> en Safari y luego <b>Añadir a pantalla de inicio</b>.</p>}
    </div>
  );
}

/** Se ofrece una vez, y si dice que no, no se insiste en dos semanas. */
export function PushTip() {
  const { session: s } = useAccount();
  const [show, setShow] = useState(false);
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    if (!s?.me || !canPush() || Notification.permission === 'denied') return;
    let when = 0;
    try { when = Number(localStorage.getItem('avisosluego') ?? 0); } catch { /* modo privado */ }
    if (Date.now() > when) void pushOn().then((on) => setShow(!on), () => {});
  }, [s?.me?.id]);
  if (!show) return null;
  const later = () => { try { localStorage.setItem('avisosluego', String(Date.now() + 14 * 86_400_000)); } catch { /* modo privado */ } setShow(false); };
  const yes = async () => { setBusy(true); const ok = await setPush(true); setBusy(false); if (ok) setShow(false); else if (Notification.permission === 'denied') later(); };
  return (
    <section className="pushtip">
      <i><BellRing /></i><div><b>¿Te avisamos cuando te inviten?</b></div>
      <button className="mini go" disabled={busy} onClick={() => void yes()}>Activar</button>
      <button className="shut" aria-label="Ahora no" onClick={later}><X /></button>
    </section>
  );
}

const MANGO = ['#ffc42e', '#1b1540'] as const;
const Enter = ({ s, over }: { s: Session; over: ReactNode }) => {
  const close = () => openSheet(null);
  return <Screen label="Entrar" name="entrada" tone={MANGO} back={close} over={over}><div className="pane"><nav className="flotan"><span /><button aria-label="Cerrar" onClick={close}><X /></button></nav><div className="adentro"><Login s={s} title="Tu cuenta" /></div></div></Screen>;
};

/** Lo que vive por encima de todas las pantallas del móvil. */
export function Social({ r }: { r: RoomView | null }) {
  const { session: s, sheet, sub, notice, toast: text } = useAccount();
  // En plena partida, una invitación o una solicitud esperan: no se tapa el juego.
  const busy = !!r && r.phase !== 'lobby' && r.phase !== 'podium';
  useEffect(() => { if (notice && !busy) { const t = setTimeout(seen, notice.kind === 'aceptada' ? 4000 : 20_000); return () => clearTimeout(t); } }, [notice, busy]);
  const chat = useChat();
  const { view } = chat;
  const myId = s?.me?.id ?? '';
  const waiting = myId ? unreadCount(chat) + (s?.pending ?? 0) : 0;
  useEffect(() => badge(waiting), [waiting]);
  useEffect(() => { if (s) setMyId(myId); }, [!!s, myId]);
  // Cuando le toca, el chat se quita solo: lo que estaba escribiendo se queda guardado.
  const mine = !!r?.me && ['difficulty', 'answer', 'roll', 'pick'].includes(r.phase) && r.turn?.targetId === r.me;
  const urgent = !!r?.me && mustPlay(r) && (mine || ['stealAnswer', 'miniShow', 'miniAsk', 'finalAsk', 'tieAsk'].includes(r.phase));
  useEffect(() => { if (urgent) show(null); }, [urgent, r?.phase]);
  // Al empezar la partida, lo que tapa la pantalla se quita.
  useEffect(() => { if (busy) openSheet(null); }, [busy]);
  useEffect(() => { if (view?.kind === 'sala' && !r) show(null); }, [view, r]);
  const covers = !!view || (!!sheet && !!s?.on);
  useBrowserBack(covers, () => !!viewNow() || !!sheetNow());
  if (r && !r.me) return null;
  const n = notice && !busy && !(notice.kind === 'invitacion' && notice.code === r?.code) ? notice : null;
  const over = (
    <>
      {n && !(sheet === 'amigos' && !sub && n.kind === 'solicitud') && (
        <div className="notice" role="alert"><Face c={n.from} />
          <p>{n.kind === 'invitacion' ? <><b>{n.from.name}</b> te invita a jugar</> : n.kind === 'solicitud' ? <><b>{n.from.name}</b> quiere agregarte</> : <><b>{n.from.name}</b> ya está en tus amistades</>}</p>
          {n.kind === 'invitacion' ? <button className="mini go" onClick={() => void (r ? sure('¿Salir de esta sala para entrar en la otra?', 'Cambiar de sala') : Promise.resolve(true)).then((ok) => ok && goToRoom(n.code))}>Entrar</button>
            : n.kind === 'solicitud' && <button className="mini go" onClick={() => { seen(); show(null); openSheet('amigos'); }}>Ver</button>}
          <button className="mini" aria-label="Cerrar" onClick={seen}><X /></button>
        </div>
      )}
      {!n && !view && <Peek r={r} quiet={!!r && mustPlay(r)} />}
      {text && <div className="toast" role="status">{text}</div>}
    </>
  );
  // La hoja va por encima de todo: lo urgente tiene que salir dentro de ella.
  if (view) return <ChatApp r={r}>{over}</ChatApp>;
  if (!sheet || !s?.on) return over;
  if (!s.me) return <Enter s={s} over={over} />;
  return sheet === 'amigos' ? <Friends key={s.me.id} me={s.me} over={over} /> : <Profile key={s.me.id} me={s.me} over={over} />;
}

export function AccountButton() {
  const { session: s } = useAccount();
  if (!s?.me) return null;
  return (
    <div className="acct">
      <ChatButton />
      <button onClick={() => openSheet('amigos')}><Users /> Amistades{s.pending > 0 && <em>{s.pending}</em>}</button>
      <button className="facebtn" aria-label="Tu perfil" onClick={() => openSheet('perfil')}><Face c={s.me} /></button>
    </div>
  );
}

export function InviteFriends({ r }: { r: RoomView }) {
  const { session: s, version, presence } = useAccount();
  const [list, setList] = useState<Card[] | null>(null);
  const [sent, setSent] = useState<string[]>([]);
  useEffect(() => {
    if (!s?.me) return;
    const load = () => void loadFriends().then((x) => x.ok && setList(x.friends.filter((c: Card) => c.rel === 'amigo')));
    load();
    const t = setInterval(() => { if (!document.hidden) load(); }, 60_000);
    return () => clearInterval(t);
  }, [s?.me?.id, version]);
  if (!s?.on || (!s.me && !s.google && !s.mail)) return null;
  if (!s.me) return <button className="invitecta" onClick={() => openSheet('amigos')}><Users /> Invita a tus amistades</button>;
  const here = new Set(r.players.map((p) => p.alias));
  const free = (list ?? []).filter((c) => !here.has(c.alias)).map((c) => ({ ...c, status: statusOf(presence, c) })).sort((a, b) => Number(b.status === 'libre') - Number(a.status === 'libre'));
  return (
    <section className="invites">
      <h3>Invita a tus amistades</h3>
      <div>
        {free.map((c) => (
          <button key={c.id} disabled={sent.includes(c.id)} onClick={() => void invite(c.id, c.name).then((ok) => { if (ok) { setSent((x) => [...x, c.id]); setTimeout(() => setSent((x) => x.filter((y) => y !== c.id)), 20_000); } })}>
            <Face c={c} /><b>{c.name}</b><small>{sent.includes(c.id) ? 'Enviada' : 'Invitar'}</small>
          </button>
        ))}
        <button className="add" onClick={() => openSheet('amigos', 'agregar')}><i><UserPlus /></i><b>Agregar</b><small>gente</small></button>
      </div>
    </section>
  );
}

/** En el podio: guardar los puntos o agregar a quien jugó. */
export function AfterGame({ r }: { r: RoomView }) {
  const { session: s, earned } = useAccount();
  useEffect(() => praised, []);
  const [rel, setRel] = useState<Record<string, Card>>({});
  const others = r.players.filter((p) => p.alias && p.id !== r.me);
  useEffect(() => {
    if (s?.me) for (const p of others) void ask('amigos:alias', { alias: p.alias }).then((x) => x.ok && setRel((o) => ({ ...o, [p.id]: x.card })));
  }, [s?.me?.id, others.map((p) => p.alias).join()]);
  if (!s?.on || r.robots) return null;
  const mine = r.players.find((p) => p.id === r.me);
  if (!s.me) {
    if (!s.google && !s.mail) return null;
    return <div className="after"><div><b>Puesto {mine?.place}. ¿Lo guardas?</b></div><button className="btn small" onClick={() => openSheet('entrar')}>Guardar</button></div>;
  }
  const fresh = Object.entries(rel).filter(([, c]) => c.rel !== 'amigo');
  return (
    <>
      {earned.map((t) => (
        <div key={t.id} className="earned"><Face c={{ ...s.me!, frame: t.id }} /><div><small>Insignia nueva</small><b>{t.name}</b><small>{t.how}</small></div>
          {s.me!.frame === t.id ? <span className="worn"><Check /> Puesta</span> : <button className="btn yes small" onClick={() => void ask('cuenta:guardar', { frame: t.id }).then((x) => (x.ok ? setMe(x.me) : toast(x.error!)))}>Ponérmela</button>}</div>
      ))}
      <div className="after"><div><b>Guardada en tu perfil</b></div><button className="btn small" onClick={() => openSheet('perfil')}>Ver</button></div>
      {fresh.length > 0 && <div className="after col"><b>¿Agregas a quien jugó contigo?</b>{fresh.map(([id, c]) => (
        <div key={id} className="friend"><Face c={c} /><div><b>{c.name}</b><small>@{c.alias}</small></div>
          {c.rel === 'enviada' ? <span className="tag">Solicitud enviada</span> : <button className="mini go" onClick={() => void ask('amigos:cambiar', { op: c.rel === 'recibida' ? 'aceptar' : 'pedir', id: c.id }).then((x) => (x.ok ? setRel((o) => ({ ...o, [id]: { ...c, rel: x.rel! } })) : toast(x.error!)))}><UserPlus /> {c.rel === 'recibida' ? 'Aceptar' : 'Agregar'}</button>}</div>
      ))}</div>}
    </>
  );
}
