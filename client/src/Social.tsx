import { useEffect, useRef, useState, type CSSProperties, type FormEvent, type ReactNode } from 'react';
import { ArrowLeft, Bell, Camera, Check, ChevronRight, Download, LogOut, Lock, MessageCircle, Search, Share2, Swords, Trophy, UserMinus, UserPlus, UserRound, Users, X } from 'lucide-react';
import QRCode from 'qrcode';
import type { Account, Card, RoomView, Session, Stats } from '../../shared/types.ts';
import { ask, canInstall, canPush, goToRoom, install, installed, invite, isIOS, openSheet, playWith, pushOn, reconnect, refresh, remember, seen, setMe, setPush, toast, useAccount } from './cuenta.ts';
import { ChatApp, ChatButton, Peek } from './Chat.tsx';
import { setMyId, show, talkTo, useChat } from './chat.ts';
import { profile, seat } from './net.ts';
import { busy as mustPlay } from './Phone.tsx';
import { shrink } from './photo.ts';

const TINTS = ['#d6293e', '#2f6fde', '#c77700', '#0b8f63', '#d94f8c', '#7a57d1', '#1390a3'];
const tint = (id: string) => TINTS[[...id].reduce((n, c) => n + c.charCodeAt(0), 0) % TINTS.length];
export const Face = ({ c }: { c: { id: string; name: string; photo: number; status?: Card['status'] } }) => (
  <span className="face"><span className="avatar" style={{ '--c': tint(c.id) } as CSSProperties}>{c.photo ? <img src={`/cara/${c.id}?v=${c.photo}`} alt="" /> : <b>{[...c.name][0]?.toUpperCase()}</b>}</span>
    {c.status && c.status !== 'fuera' && <i className={c.status} />}</span>
);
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
      else { reconnect(); toast('Ya entraste con tu cuenta'); }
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

const secs = (ms: number) => `${(ms / 1000).toFixed(2).replace('.', ',')} s`;
function StatsView({ id }: { id?: string }) {
  const [st, setSt] = useState<Stats | null>(null);
  const [error, setError] = useState('');
  useEffect(() => { void ask('cuenta:datos', { id }).then((r) => (r.ok ? setSt(r.stats) : setError(r.error!))); }, [id]);
  if (error) return <p className="empty">{error}</p>;
  if (!st) return <p className="empty">Cargando…</p>;
  const won = st.trophies.filter((t) => t.won).length;
  return (
    <>
      <div className="tiles">
        <div><b>{st.wins}</b><span>{st.wins === 1 ? 'victoria' : 'victorias'}</span></div>
        <div><b>{st.games}</b><span>{st.games === 1 ? 'partida' : 'partidas'}</span></div>
        <div><b>{st.asked ? `${Math.round((st.right / st.asked) * 100)} %` : '–'}</b><span>aciertos</span></div>
      </div>
      {st.games > 0 && (
        <ul className="facts">
          {st.fast !== null && <li>Respuesta más rápida<b>{secs(st.fast)}</b></li>}
          {st.reflex !== null && <li>Mejores reflejos<b>{secs(st.reflex)}</b></li>}
          {st.topic && <li>Mejor tema<b>{st.topic.name}</b></li>}
          {st.victim && <li>A quien más roba<b>{st.victim.name}</b></li>}
          <li>Robos<b>{st.steals}</b></li>
        </ul>
      )}
      <h3>Trofeos <small>{won} de {st.trophies.length}</small></h3>
      <ul className="trophies">{st.trophies.map((t) => <li key={t.id} className={t.won ? 'won' : ''}><i>{t.won ? <Trophy /> : <Lock />}</i><div><b>{t.name}</b><small>{t.how}</small></div></li>)}</ul>
    </>
  );
}

function Toggle({ on, set, children }: { on: boolean; set: (v: boolean) => void; children: ReactNode }) {
  return <button className="toggle" role="switch" aria-checked={on} onClick={() => set(!on)}><span>{children}</span><i /></button>;
}

export function InstallTip() {
  useAccount();
  const [help, setHelp] = useState(false);
  if (installed() || (!canInstall() && !isIOS)) return null;
  return (
    <div className="installtip">
      <button onClick={() => (canInstall() ? void install() : setHelp(!help))}><Download /><span>Instalar Sabichoso en tu teléfono</span><ChevronRight /></button>
      {help && <p>Toca <b>Compartir</b> <Share2 /> en Safari y luego <b>Añadir a pantalla de inicio</b>.</p>}
    </div>
  );
}

function Profile({ me }: { me: Account }) {
  const [edit, setEdit] = useState(false);
  const [name, setName] = useState(me.name);
  const [alias, setAlias] = useState(me.alias);
  const [error, setError] = useState('');
  const [push, setPushOn] = useState(false);
  const [blocked, setBlocked] = useState<Card[] | null>(null);
  useEffect(() => { void pushOn().then(setPushOn); }, []);
  const save = async (d: object) => {
    const r = await ask('cuenta:guardar', d);
    if (!r.ok) { setError(r.error!); return false; }
    setError(''); setMe(r.me);
    return r.me as Account;
  };
  const photo = async (f?: File) => {
    if (!f) return;
    try {
      const data = await shrink(f);
      if (await save({ photo: data })) { profile.set({ ...profile.get(), photo: data }); toast('Foto cambiada'); }
    } catch { setError('No se pudo abrir esa foto. Prueba con otra.'); }
  };
  const submit = async (e: FormEvent) => {
    e.preventDefault();
    const ok = await save({ name, alias });
    if (ok) { profile.set({ ...profile.get(), name: ok.name }); setAlias(ok.alias); setEdit(false); }
  };
  const leave = async () => {
    if (await pushOn().catch(() => false)) await setPush(false).catch(() => {});
    await fetch('/api/salir', { method: 'POST' }).catch(() => {});
    remember(null); openSheet(null); reconnect();
  };
  const erase = async () => {
    if (!confirm('¿Borrar tu cuenta? Se eliminan tu foto, tus amistades y todos tus resultados. No se puede deshacer.')) return;
    const r = await ask('cuenta:borrar');
    if (!r.ok) return toast(r.error!);
    await leave(); toast('Tu cuenta se borró');
  };
  return (
    <>
      <div className="who">
        <label className="pic"><Face c={me} /><span><Camera /></span><input type="file" accept="image/*" aria-label="Cambiar foto" onChange={(e) => photo(e.target.files?.[0])} /></label>
        <div><h2>{me.name}</h2><p>@{me.alias}</p>{!edit && <button className="textbtn" onClick={() => setEdit(true)}>Cambiar nombre o alias</button>}</div>
      </div>
      {edit && (
        <form className="edit" onSubmit={submit}>
          <label className="field">Nombre en el juego<input value={name} maxLength={14} onChange={(e) => setName(e.target.value)} /></label>
          <label className="field">Alias, para que te encuentren<input value={alias} maxLength={16} autoCapitalize="none" spellCheck={false} onChange={(e) => setAlias(e.target.value.toLowerCase())} /></label>
          {error && <p className="error" role="alert">{error}</p>}
          <div className="duo"><button type="button" className="btn plain" onClick={() => { setEdit(false); setName(me.name); setAlias(me.alias); setError(''); }}>Cancelar</button><button className="btn yes">Guardar</button></div>
        </form>
      )}
      {!edit && error && <p className="error" role="alert">{error}</p>}
      <StatsView key={me.id} />
      <h3>Ajustes</h3>
      <InstallTip />
      {canPush() ? <Toggle on={push} set={(v) => void setPush(v).then(setPushOn)}><Bell /> Avisarme cuando me inviten</Toggle>
        : isIOS && !installed() && <p className="hint left">Para recibir avisos en iPhone, primero instala Sabichoso en tu pantalla de inicio.</p>}
      <Toggle on={me.findable} set={(v) => void save({ findable: v })}><Search /> Que me encuentren al buscar</Toggle>
      <button className="row" onClick={() => (blocked ? setBlocked(null) : void ask('amigos:bloqueados').then((r) => setBlocked(r.blocked ?? [])))}><Lock /> Personas bloqueadas</button>
      {blocked && (blocked.length ? blocked.map((c) => <div key={c.id} className="friend"><Face c={c} /><div><b>{c.name}</b><small>@{c.alias}</small></div><button className="mini" onClick={() => void ask('amigos:cambiar', { op: 'desbloquear', id: c.id }).then(() => setBlocked(blocked.filter((x) => x.id !== c.id)))}>Desbloquear</button></div>) : <p className="empty">No has bloqueado a nadie</p>)}
      <button className="row" onClick={() => void leave()}><LogOut /> Cerrar sesión</button>
      <p className="fine"><a href="/privacidad.html">Privacidad</a><button className="textbtn" onClick={() => void erase()}>Borrar mi cuenta</button></p>
    </>
  );
}

const rivalry = (c: Card) => {
  const [won, lost] = c.duel ?? [0, 0];
  if (!won && !lost) return 'Todavía no han jugado';
  return won === lost ? `Van ${won} a ${lost}, empate` : won > lost ? `Le vas ganando ${won} a ${lost}` : `Te va ganando ${lost} a ${won}`;
};
const STATUS = { libre: 'En línea', jugando: 'Jugando ahora', fuera: '' };

function MyCode({ me }: { me: Account }) {
  const [qr, setQr] = useState('');
  const link = `${location.origin}/?amigo=${me.alias}`;
  useEffect(() => { QRCode.toDataURL(link, { margin: 1, width: 360, color: { dark: '#1b1540', light: '#ffffff' } }).then(setQr).catch(() => {}); }, [link]);
  const share = async () => {
    try {
      if (navigator.share) return await navigator.share({ title: 'Sabichoso', text: 'Agrégame en Sabichoso', url: link });
      await navigator.clipboard.writeText(link); toast('Enlace copiado');
    } catch { /* canceló */ }
  };
  return <div className="mycode">{qr && <img src={qr} alt={`Código QR para agregar a ${me.name}`} />}<div><b>@{me.alias}</b><p>Que apunten con la cámara, o mándales tu enlace.</p><button className="btn small" onClick={() => void share()}>Enviar mi enlace</button></div></div>;
}

function Friends({ me }: { me: Account }) {
  const { version, notice } = useAccount();
  const [list, setList] = useState<Card[] | null>(null);
  const [q, setQ] = useState('');
  const [found, setFound] = useState<Card[] | null>(null);
  const [open, setOpen] = useState<Card | null>(null);
  const [error, setError] = useState('');
  const load = () => void ask('amigos').then((r) => { if (r.ok) { setList(r.friends); setError(''); } else setError(r.error!); });
  useEffect(() => { load(); const t = setInterval(load, 15_000); return () => clearInterval(t); }, [version]);
  useEffect(() => {
    // Llegó por el enlace o el QR de alguien.
    let alias: string | null = null;
    try { alias = sessionStorage.getItem('amigo'); sessionStorage.removeItem('amigo'); } catch { /* modo privado */ }
    if (alias && alias.toLowerCase() !== me.alias) void ask('amigos:alias', { alias }).then((r) => (r.ok ? setFound([r.card]) : toast(r.error!)));
  }, []);
  useEffect(() => {
    if (!q.trim()) return;
    let live = true;
    if (q.trim().replace(/^@/, '').length < 2) return setFound(null);
    const t = setTimeout(() => void ask('amigos:buscar', { q }).then((r) => { if (live) { if (r.ok) setFound(r.found); else toast(r.error!); } }), 300);
    return () => { live = false; clearTimeout(t); };
  }, [q]);
  const change = async (c: Card, op: string, done?: string) => {
    const r = await ask('amigos:cambiar', { op, id: c.id });
    if (!r.ok) return toast(r.error!);
    if (done) toast(done);
    if (notice?.from.id === c.id) seen();
    setFound((f) => f && f.map((x) => (x.id === c.id ? { ...x, rel: r.rel } : x)));
    load(); void refresh();
  };
  if (open) {
    return (
      <>
        <button className="row back" onClick={() => setOpen(null)}><ArrowLeft /> Mis amistades</button>
        <div className="who"><Face c={open} /><div><h2>{open.name}</h2><p>@{open.alias}</p><p>{rivalry(open)}</p></div></div>
        <button className="btn" onClick={() => void playWith(open.id, open.name)}><Swords /> Invitar a jugar</button>
        <button className="btn plain" onClick={() => void talkTo(open.id)}><MessageCircle /> Chatear</button>
        <StatsView id={open.id} />
        <button className="row" onClick={() => { if (confirm(`¿Quitar a ${open.name} de tus amistades?`)) { void change(open, 'quitar'); setOpen(null); } }}><UserMinus /> Quitar de mis amistades</button>
        <button className="row" onClick={() => { if (confirm(`¿Bloquear a ${open.name}? No podrá encontrarte ni invitarte.`)) { void change(open, 'bloquear', `${open.name} quedó bloqueado`); setOpen(null); } }}><Lock /> Bloquear</button>
      </>
    );
  }
  const asks = list?.filter((c) => c.rel === 'recibida') ?? [];
  const sent = list?.filter((c) => c.rel === 'enviada') ?? [];
  const order = { libre: 0, jugando: 1, fuera: 2 };
  const friends = (list?.filter((c) => c.rel === 'amigo') ?? []).sort((a, b) => order[a.status!] - order[b.status!]);
  return (
    <>
      <label className="search"><Search /><input value={q} placeholder="Busca por nombre o alias" autoCapitalize="none" spellCheck={false} aria-label="Buscar personas" onChange={(e) => { setQ(e.target.value); if (!e.target.value.trim()) setFound(null); }} />{(q || found) && <button aria-label="Borrar la búsqueda" onClick={() => { setQ(''); setFound(null); }}><X /></button>}</label>
      {found && (
        <section className="results">
          {found.length === 0 && <p className="empty">No aparece nadie con ese nombre o alias</p>}
          {found.map((c) => (
            <div key={c.id} className="friend"><Face c={c} /><div><b>{c.name}</b><small>@{c.alias}</small></div>
              {c.rel === 'amigo' ? <span className="tag"><Check /> Ya es tu amistad</span> : c.rel === 'enviada' ? <span className="tag">Solicitud enviada</span>
                : <button className="mini go" onClick={() => void change(c, c.rel === 'recibida' ? 'aceptar' : 'pedir')}><UserPlus /> {c.rel === 'recibida' ? 'Aceptar' : 'Agregar'}</button>}
            </div>
          ))}
        </section>
      )}
      {asks.length > 0 && (
        <section><h3>Quieren agregarte</h3>
          {asks.map((c) => <div key={c.id} className="friend"><Face c={c} /><div><b>{c.name}</b><small>@{c.alias}</small></div><button className="mini" aria-label={`Rechazar a ${c.name}`} onClick={() => void change(c, 'quitar')}><X /></button><button className="mini go" onClick={() => void change(c, 'aceptar', `${c.name} ya está en tus amistades`)}>Aceptar</button></div>)}
        </section>
      )}
      <section>
        <h3>Mis amistades {friends.length > 0 && <small>{friends.length}</small>}</h3>
        {error && <p className="empty">{error}</p>}
        {list && !friends.length && <p className="empty">Aún no tienes a nadie. Busca arriba, o comparte tu código.</p>}
        {friends.map((c) => (
          <div key={c.id} className="friend"><button className="open" onClick={() => setOpen(c)}><Face c={c} /><div><b>{c.name}</b><small>{STATUS[c.status!] || rivalry(c)}</small></div></button>
            <button className="mini" aria-label={`Chatear con ${c.name}`} onClick={() => void talkTo(c.id)}><MessageCircle /></button><button className="mini go" onClick={() => void playWith(c.id, c.name)}>Jugar</button></div>
        ))}
      </section>
      {sent.length > 0 && <section><h3>Esperando respuesta</h3>{sent.map((c) => <div key={c.id} className="friend"><Face c={c} /><div><b>{c.name}</b><small>@{c.alias}</small></div><button className="mini" onClick={() => void change(c, 'quitar')}>Cancelar</button></div>)}</section>}
      <MyCode me={me} />
    </>
  );
}

function Panel({ children }: { children: ReactNode }) {
  const { session: s, sheet } = useAccount();
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => { ref.current?.showModal(); document.documentElement.classList.add('locked'); return () => document.documentElement.classList.remove('locked'); }, []);
  if (!s?.on) return null;
  return (
    <dialog ref={ref} className="sheet" onClose={() => openSheet(null)} onClick={(e) => e.target === ref.current && ref.current?.close()}>
      <div className="sheetbar">
        {s.me ? <div className="tabs" role="tablist">
          <button role="tab" aria-selected={sheet !== 'perfil'} onClick={() => openSheet('amigos')}><Users /> Amistades{s.pending > 0 && <em>{s.pending}</em>}</button>
          <button role="tab" aria-selected={sheet === 'perfil'} onClick={() => openSheet('perfil')}><UserRound /> Perfil</button>
        </div> : <span />}
        <button className="close" aria-label="Cerrar" onClick={() => ref.current?.close()}><X /></button>
      </div>
      <div className="sheetbody">{!s.me ? <Login s={s} why={sheet === 'amigos' ? 'Entra para agregar amistades e invitarlas a tu sala.' : undefined} /> : sheet === 'perfil' ? <Profile key={s.me.id} me={s.me} /> : <Friends me={s.me} />}</div>
      {children}
    </dialog>
  );
}

/** Lo que vive por encima de todas las pantallas del móvil. */
export function Social({ r }: { r: RoomView | null }) {
  const { session: s, sheet, notice, toast: text } = useAccount();
  // En plena partida, una invitación o una solicitud esperan: no se tapa el juego.
  const busy = !!r && r.phase !== 'lobby' && r.phase !== 'podium';
  useEffect(() => { if (notice && !busy) { const t = setTimeout(seen, 20_000); return () => clearTimeout(t); } }, [notice, busy]);
  const { view } = useChat();
  const myId = s?.me?.id ?? '';
  useEffect(() => { if (s) setMyId(myId); }, [!!s, myId]);
  // Cuando le toca, el chat se quita solo: lo que estaba escribiendo se queda guardado.
  const mine = !!r?.me && ['difficulty', 'answer', 'roll', 'pick'].includes(r.phase) && r.turn?.targetId === r.me;
  const urgent = !!r?.me && mustPlay(r) && (mine || ['stealAnswer', 'miniShow', 'miniAsk', 'finalAsk', 'tieAsk'].includes(r.phase));
  useEffect(() => { if (urgent) show(null); }, [urgent, r?.phase]);
  useEffect(() => { if (view?.kind === 'sala' && !r) show(null); }, [view, r]);
  if (r && !r.me) return null;
  const n = notice && !busy && !(notice.kind === 'invitacion' && notice.code === r?.code) ? notice : null;
  const over = (
    <>
      {n && !(sheet && n.kind === 'solicitud') && (
        <div className="notice" role="alert"><Face c={n.from} />
          <p>{n.kind === 'invitacion' ? <><b>{n.from.name}</b> te invita a jugar</> : n.kind === 'solicitud' ? <><b>{n.from.name}</b> quiere agregarte</> : <><b>{n.from.name}</b> ya está en tus amistades</>}</p>
          {n.kind === 'invitacion' ? <button className="mini go" onClick={() => { if (!r || confirm('¿Salir de esta sala para entrar en la otra?')) goToRoom(n.code); }}>Entrar</button>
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
  return sheet && s?.on ? <Panel key={s.me?.id ?? 'fuera'}>{over}</Panel> : over;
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
  const { session: s, version } = useAccount();
  const [list, setList] = useState<Card[] | null>(null);
  const [sent, setSent] = useState<string[]>([]);
  useEffect(() => {
    if (!s?.me) return;
    const load = () => void ask('amigos').then((x) => x.ok && setList(x.friends.filter((c: Card) => c.rel === 'amigo')));
    load();
    const t = setInterval(load, 15_000);
    return () => clearInterval(t);
  }, [s?.me?.id, version]);
  if (!s?.on || (!s.me && !s.google && !s.mail)) return null;
  if (!s.me) return <button className="invitecta" onClick={() => openSheet('amigos')}><Users /> Entra con tu cuenta para invitar a tus amistades</button>;
  const here = new Set(r.players.map((p) => p.alias));
  const free = (list ?? []).filter((c) => !here.has(c.alias)).sort((a, b) => Number(b.status === 'libre') - Number(a.status === 'libre'));
  return (
    <section className="invites">
      <h3>Invita a tus amistades</h3>
      <div>
        {free.map((c) => (
          <button key={c.id} disabled={sent.includes(c.id)} onClick={() => void invite(c.id, c.name).then((ok) => { if (ok) { setSent((x) => [...x, c.id]); setTimeout(() => setSent((x) => x.filter((y) => y !== c.id)), 20_000); } })}>
            <Face c={c} /><b>{c.name}</b><small>{sent.includes(c.id) ? 'Enviada' : 'Invitar'}</small>
          </button>
        ))}
        <button className="add" onClick={() => openSheet('amigos')}><i><UserPlus /></i><b>Agregar</b><small>gente</small></button>
      </div>
    </section>
  );
}

/** En el podio: guardar los puntos o agregar a quien jugó. */
export function AfterGame({ r }: { r: RoomView }) {
  const { session: s } = useAccount();
  const [rel, setRel] = useState<Record<string, Card>>({});
  const others = r.players.filter((p) => p.alias && p.id !== r.me);
  useEffect(() => {
    if (s?.me) for (const p of others) void ask('amigos:alias', { alias: p.alias }).then((x) => x.ok && setRel((o) => ({ ...o, [p.id]: x.card })));
  }, [s?.me?.id, others.map((p) => p.alias).join()]);
  if (!s?.on || r.robots) return null;
  const mine = r.players.find((p) => p.id === r.me);
  if (!s.me) {
    if (!s.google && !s.mail) return null;
    return <div className="after"><div><b>Quedaste en el puesto {mine?.place}. ¿Lo guardas?</b><small>Con una cuenta quedan tus partidas, tus récords y tus trofeos.</small></div><button className="btn small" onClick={() => openSheet('entrar')}>Guardar</button></div>;
  }
  const fresh = Object.entries(rel).filter(([, c]) => c.rel !== 'amigo');
  return (
    <>
      <div className="after"><div><b>Partida guardada en tu cuenta</b></div><button className="btn small" onClick={() => openSheet('perfil')}>Ver mi perfil</button></div>
      {fresh.length > 0 && <div className="after col"><b>¿Agregas a quien jugó contigo?</b>{fresh.map(([id, c]) => (
        <div key={id} className="friend"><Face c={c} /><div><b>{c.name}</b><small>@{c.alias}</small></div>
          {c.rel === 'enviada' ? <span className="tag">Solicitud enviada</span> : <button className="mini go" onClick={() => void ask('amigos:cambiar', { op: c.rel === 'recibida' ? 'aceptar' : 'pedir', id: c.id }).then((x) => (x.ok ? setRel((o) => ({ ...o, [id]: { ...c, rel: x.rel! } })) : toast(x.error!)))}><UserPlus /> {c.rel === 'recibida' ? 'Aceptar' : 'Agregar'}</button>}</div>
      ))}</div>}
    </>
  );
}
