import { useEffect, useState, type FormEvent, type ReactNode } from 'react';
import type { RoomView, Session } from '../../shared/types.ts';
import { badge, canPush, goToRoom, openSheet, pushOn, reconnect, seen, setPush, sheetNow, toast, useAccount } from './cuenta.ts';
import { Globito, useCharla } from './Charla.tsx';
import { useCalls } from './charla.ts';
import { ChatApp, Peek } from './Chat.tsx';
import { setMyId, show, unreadCount, useChat, viewNow } from './chat.ts';
import { Face } from './Cara.tsx';
import { Cotorra } from './Cotorra.tsx';
import { Campana, Cerrar } from './Figuras.tsx';
import { Friends } from './Friends.tsx';
import { useVoz } from './Microfono.tsx';
import { askLeave, holdEye, profile } from './net.ts';
import { Profile, Toggle } from './Perfil.tsx';
import { busy as mustPlay } from './Fondo.tsx';
import { Screen, useBrowserBack } from './Plena.tsx';
import { inApp, outside, share } from './vivo.ts';
import './piezas.css';

export { Face };
export { Toggle };
const Google = () => (
  <svg viewBox="0 0 48 48" aria-hidden><path fill="#EA4335" d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z" /><path fill="#4285F4" d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z" /><path fill="#FBBC05" d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z" /><path fill="#34A853" d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z" /></svg>
);

/** Dentro de Instagram, TikTok y otras, Google no deja entrar: se ofrece seguir en el navegador del teléfono, en esta misma página. */
function Afuera() {
  const to = outside();
  const copy = async () => { try { await navigator.clipboard.writeText(location.href); toast('Enlace copiado'); } catch { await share(location.href, 'Sabichoso'); } };
  return (
    <div className="afuera">
      <p>Para entrar, ábrelo en {to?.name ?? 'tu navegador'}</p>
      {to && <a className="btn mango" href={to.href}>Abrir en {to.name}</a>}
      <button type="button" className={to ? 'textbtn' : 'btn mango'} onClick={() => void copy()}>Copiar el enlace</button>
    </div>
  );
}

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
      {s.google && !sent && (inApp ? <Afuera /> : <a className="google" href="/entrar/google" onClick={holdEye}><Google />Entrar con Google</a>)}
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
      <i className="suena"><Campana /></i><div><b>¿Te avisamos cuando te inviten?</b></div>
      <button className="mini go" disabled={busy} onClick={() => void yes()}>Activar</button>
      <button className="shut" aria-label="Ahora no" onClick={later}><Cerrar /></button>
    </section>
  );
}

const Enter = ({ s, over }: { s: Session; over: ReactNode }) => {
  const close = () => openSheet(null);
  return <Screen label="Entrar" name="acceso" back={close} over={over}><div className="pane"><nav className="flotan"><span /><button className="redondo" aria-label="Cerrar" onClick={close}><Cerrar /></button></nav><div className="adentro"><Cotorra mood="feliz" look={[0, 1]} /><Login s={s} title="Tu cuenta" /></div></div></Screen>;
};

/** Lo que vive por encima de todas las pantallas del móvil. */
export function Social({ r }: { r: RoomView | null }) {
  const { session: s, sheet, sub, notice, toast: text } = useAccount();
  useVoz(r);
  // En plena partida, una invitación o una solicitud esperan: no se tapa el juego.
  const busy = !!r?.me && r.phase !== 'lobby' && r.phase !== 'podium';
  useEffect(() => { if (notice && !busy) { const t = setTimeout(seen, notice.kind === 'aceptada' ? 4000 : 20_000); return () => clearTimeout(t); } }, [notice, busy]);
  const chat = useChat();
  const { view } = chat;
  const myId = s?.me?.id ?? '';
  useCharla(myId, !!s);
  const { mine: talking } = useCalls();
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
  if (r && !r.me && !r.mira) return null;
  const n = notice && !busy && !(notice.kind === 'invitacion' && notice.code === r?.code) ? notice : null;
  const over = (
    <>
      {n && !(sheet === 'amigos' && !sub && n.kind === 'solicitud') && (
        <div className="notice" role="alert"><Face c={n.from} />
          <p>{n.kind === 'invitacion' ? <><b>{n.from.name}</b> te invita</> : n.kind === 'solicitud' ? <><b>{n.from.name}</b> quiere agregarte</> : <><b>{n.from.name}</b> ya está en tus amistades</>}</p>
          {n.kind === 'invitacion' ? <button className="mini go" onClick={() => void askLeave(true).then((ok) => { if (!ok) return; if (talking) show(null); void goToRoom(n.code); })}>Entrar</button>
            : n.kind === 'solicitud' && <button className="mini go" onClick={() => { seen(); show(null); openSheet('amigos'); }}>Ver</button>}
          <button className="mini" aria-label="Cerrar" onClick={seen}><Cerrar /></button>
        </div>
      )}
      {!n && (!view || (chat.peek?.kind === 'charla' && view.kind !== 'lista')) && <Peek r={r} me={myId} quiet={!!r && mustPlay(r)} />}
      {talking && !r?.me && !(view && (view.kind === 'chat' || view.kind === 'charla') && view.id === talking) && <Globito me={myId} />}
      {text && <div className="toast" role="status">{text}</div>}
    </>
  );
  // La hoja va por encima de todo: lo urgente tiene que salir dentro de ella.
  if (view) return <ChatApp r={r}>{over}</ChatApp>;
  if (!sheet || !s?.on) return over;
  if (!s.me) return <Enter s={s} over={over} />;
  return sheet === 'amigos' ? <Friends key={s.me.id} me={s.me} over={over} room={!!r?.me} /> : <Profile key={s.me.id} me={s.me} over={over} room={!!r?.me} />;
}
