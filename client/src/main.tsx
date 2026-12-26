import '@fontsource-variable/fredoka/index.css';
import '@fontsource-variable/nunito/index.css';
import '@fontsource/shrikhand/index.css';
import './style.css';
import './phone.css';
import './social.css';
import { report, watchScreen } from './fallos.ts';
import { Component, useEffect, useLayoutEffect, useRef, useState, type FormEvent, type ReactNode } from 'react';
import { createRoot } from 'react-dom/client';
import { Ban, Camera, Check, Crown, Flag, LogOut, Maximize, Menu as MenuIcon, Pause, Play, SkipForward, Volume2, UserMinus, VolumeX, X } from 'lucide-react';
import QRCode from 'qrcode';
import { PACKS, type Pack, type RoomView } from '../../shared/types.ts';
import { Burst, ReactionBar, Reactions, Snow, Splash } from './fx.tsx';
import { act, enter, profile, quit, useRoom } from './net.ts';
import { ask, boot, mustLogin, refresh, setMe as setAccount, useAccount } from './cuenta.ts';
import { ChatButton } from './Chat.tsx';
import { bootChat } from './chat.ts';
import { AccountButton, AfterGame, InstallTip, InviteFriends, Login, PushTip, Social, Toggle } from './Social.tsx';
import { Backdrop, Fit, Phone } from './Phone.tsx';
import { shrink } from './photo.ts';
import { ShareResult } from './Tarjeta.tsx';
import { play, setSound, soundOn } from './sound.ts';
import { ifSure, Sure } from './sure.tsx';
import { Podium, Stage } from './Stage.tsx';
import ave from './ave.svg';
import { ART } from './tiles.tsx';
import { Avatar, Board, nameOf, Pot, Ranking, Rules } from './ui.tsx';

const params = new URLSearchParams(location.search);
/** El código del enlace se guarda mientras la persona va a Google y vuelve. */
const linkCode = ((): string => {
  const c = (params.get('sala') ?? '').toUpperCase().slice(0, 4);
  try {
    if (c) sessionStorage.setItem('codigo', c);
    return c || (params.has('cuenta') && sessionStorage.getItem('codigo')) || '';
  } catch { return c; }
})();

/** El nombre y la cotorra, iguales que en la app de iPhone. */
const Brand = () => <><img className="ave" src={ave} alt="" /><span className="brand">Sabichoso</span></>;

function Home() {
  const [me, show] = useState(profile.get);
  const newPhoto = useRef(false);
  /** Se recuerda al momento, por si va a entrar con su cuenta antes de jugar. */
  const setMe = (p: typeof me) => { show(p); profile.set(p); };
  const [code, setCode] = useState(linkCode);
  const [mode, setMode] = useState<'unirse' | 'crear' | 'tv'>(params.has('tv') ? 'tv' : linkCode ? 'unirse' : 'crear');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const { session, version } = useAccount();
  useEffect(() => { if (version) show(profile.get()); }, [version]);
  // Tocó «Entrar» en una invitación: pasa directo si ya sabemos su nombre.
  useEffect(() => { if (params.has('ya')) { history.replaceState(null, '', '/'); if (me.name) void go(); } }, []);
  const submit = (e: FormEvent) => { e.preventDefault(); void go(); };
  const go = async () => {
    if (mode !== 'tv') {
      if (!me.name.trim()) return setError('Escribe tu nombre');
      // Con cuenta, el nombre y la foto son los mismos en todas partes.
      if (session?.me && (session.me.name !== me.name.trim() || newPhoto.current)) void ask('cuenta:guardar', { name: me.name, ...(newPhoto.current ? { photo: me.photo } : {}) }).then((r) => r.ok && setAccount(r.me));
    }
    if (mode !== 'crear' && code.length !== 4) return setError('El código tiene 4 letras');
    setBusy(true);
    const r = await enter(mode, { code, name: me.name, photo: me.photo });
    setBusy(false);
    if (r.login) return void refresh();
    if (!r.ok) return setError(r.error ?? 'No se pudo entrar');
    try { sessionStorage.removeItem('codigo'); } catch { /* modo privado */ }
  };
  const photo = async (f?: File) => {
    if (!f) return;
    try { setMe({ ...me, photo: await shrink(f) }); newPhoto.current = true; setError(''); } catch { setError('No se pudo abrir esa foto. Prueba con otra.'); }
  };
  // Recién registrada, la persona pone su foto y su nombre antes de nada. Si venía a una sala, entra directo.
  const [ready, setReady] = useState(() => { try { return localStorage.getItem('listo'); } catch { return null; } });
  const welcome = mode !== 'tv' && !!session?.me?.fresh && ready !== session.me.id;
  const invited = mode === 'unirse' && code.length === 4;
  const start = (e: FormEvent) => {
    e.preventDefault();
    if (!me.name.trim()) return setError('Escribe tu nombre');
    setError('');
    void ask('cuenta:guardar', { name: me.name, ...(newPhoto.current ? { photo: me.photo } : {}) }).then((r) => r.ok && setAccount(r.me));
    try { localStorage.setItem('listo', session!.me!.id); } catch { /* modo privado */ }
    setReady(session!.me!.id);
    if (invited) void go();
  };
  const face = (
    <div className="id">
      <label className="photo">
        {me.photo ? <img src={me.photo} alt="Tu foto" /> : <span><Camera /><small>Tu foto</small></span>}
        <input type="file" accept="image/*" aria-label="Tu foto" onChange={(e) => photo(e.target.files?.[0])} />
      </label>
      <label className="field">Tu nombre
        <input value={me.name} maxLength={14} autoComplete="off" onChange={(e) => setMe({ ...me, name: e.target.value })} />
      </label>
    </div>
  );
  const signup = mode !== 'tv' && !session?.me && (!session || mustLogin(session));
  // La TV se elige en la pantalla de entrada; con la cuenta abierta solo se juega. Sin cuentas en el servidor, va como pestaña.
  const open = !!session && !session.me && !mustLogin(session);
  const tabs = mode === 'tv' && !open ? <h2>Esta pantalla es la TV</h2> : (
    <div className="tabs" role="tablist">
      {([['crear', 'Crear sala'], ['unirse', 'Unirme'], ...(open ? [['tv', 'Soy la TV'] as const] : [])] as const).map(([k, t]) => (
        <button key={k} type="button" role="tab" aria-selected={mode === k} onClick={() => { setMode(k); setError(''); }}>{t}</button>
      ))}
    </div>
  );
  return (
    <main className="home">
      <Backdrop tone="mango" />
      <AccountButton />
      <header>
        <h1><Brand /></h1>
        <div className="fan" aria-hidden>{(['regalo', 'cohete', 'sorpresa', 'estrella', 'fiesta'] as const).map((k) => <span key={k} className={`cell ${k}`}>{ART[k]}</span>)}</div>
        <p className="lead">Preguntas, apuestas y dados. Cada quien desde su móvil.</p>
      </header>
      {signup ? (
        <div className="card">
          {session ? <Login s={session} title="Entra para jugar" why={mode === 'unirse' && code.length === 4 ? `Te esperan en la sala ${code}.` : ''} /> : <p className="wake"><i />Despertando el juego. Puede tardar un minuto.</p>}
          <button className="textbtn astv" onClick={() => setMode('tv')}>Esta pantalla es la TV</button>
        </div>
      ) : welcome ? (
        <form className="card welcome" onSubmit={start}>
          <h2>Ya casi juegas</h2>
          <p>Pon tu foto y tu nombre. Así te verán en la partida.</p>
          {face}
          {error && <p className="error" role="alert">{error}</p>}
          <button className="btn" disabled={busy}>{invited ? `Entrar a la sala ${code}` : 'Empezar'}</button>
        </form>
      ) : <form className="card" onSubmit={submit}>
        {tabs}
        {mode !== 'tv' && face}
        {mode !== 'crear' && (
          <label className="field">Código de la sala
            <input className="code" value={code} maxLength={4} autoCapitalize="characters" autoComplete="off" spellCheck={false}
              onChange={(e) => setCode(e.target.value.toUpperCase().replace(/[^A-Z]/g, ''))} />
          </label>
        )}
        {error && <p className="error" role="alert">{error}</p>}
        <button className="btn" disabled={busy}>{busy ? 'Entrando…' : mode === 'crear' ? 'Crear la sala' : mode === 'tv' ? 'Mostrar en la TV' : 'Entrar a jugar'}</button>
        {mode === 'tv' && !open && <button type="button" className="textbtn astv" onClick={() => { if (params.has('tv')) location.href = '/'; else { setMode(linkCode ? 'unirse' : 'crear'); setError(''); } }}>Volver al inicio</button>}
      </form>}
      {signup || welcome || (mode === 'tv' && !open) ? <p className="credit">Creado por Alejandro<small>© 2026 Alejandro. Todos los derechos reservados.</small></p> : <><PushTip /><InstallTip /><Rules /></>}
    </main>
  );
}

const leave = () => ifSure('¿Salir de la sala?', 'Salir', true, () => quit());

function Invite({ r }: { r: RoomView }) {
  const [base, setBase] = useState(location.origin);
  const [qr, setQr] = useState('');
  const [copied, setCopied] = useState(false);
  useEffect(() => {
    // En la laptop de la casa, el enlace debe llevar la dirección del wifi.
    if (['localhost', '127.0.0.1'].includes(location.hostname)) {
      fetch('/api/red').then((x) => x.json()).then((x) => x.url && setBase(x.url)).catch(() => {});
    }
  }, []);
  const link = `${base}/?sala=${r.code}`;
  useEffect(() => {
    QRCode.toDataURL(link, { margin: 1, width: 440, color: { dark: '#16243a', light: '#ffffff' } }).then(setQr).catch(() => {});
  }, [link]);
  const share = async () => {
    try {
      if (navigator.share) return await navigator.share({ title: 'Sabichoso', text: `Entra a mi sala: ${r.code}`, url: link });
      await navigator.clipboard.writeText(link);
      setCopied(true);
    } catch { /* canceló */ }
  };
  return (
    <div className="invite">
      <div><small>Código de la sala</small><strong className="bigcode">{r.code}</strong><span className="link">{base.replace(/^https?:\/\//, '')}</span>
        {r.me && <button className="btn small" onClick={share}>{copied ? 'Enlace copiado' : 'Enviar enlace'}</button>}</div>
      {qr && <img src={qr} alt="Código QR para entrar a la sala" />}
    </div>
  );
}

function Lobby({ r }: { r: RoomView }) {
  const host = r.me === r.hostId;
  const [minutes, setMinutes] = useState(r.minutes);
  const [pack, setPack] = useState<Pack>(r.pack);
  const solo = r.players.filter((p) => p.connected).length < 2;
  const crowd = (
      <section>
        <h2>{r.players.length === 1 ? 'Falta gente' : `Ya son ${r.players.length}`}</h2>
        <div className="crowd">
          {r.players.map((p) => (
            <div key={p.id} className="guest">
              <Avatar r={r} p={p} /><span>{p.name}{p.id === r.hostId && <Crown aria-label="anfitrión" />}</span>
              {host && p.id !== r.me && <button className="x" aria-label={`Sacar a ${p.name}`} onClick={() => ifSure(`¿Sacar a ${p.name} de la sala?`, 'Sacar', true, () => act({ type: 'kick', id: p.id }))}><X /></button>}
            </div>
          ))}
        </div>
      </section>
  );
  // En la TV el tablero ya se ve mientras llega la gente.
  if (!r.me) {
    return (
      <main className="tvgame">
        <Board r={r} wide><div className={`waiting ${r.players.length > 8 ? 'lleno' : ''}`}><Invite r={r} /><div><p className="marca"><Brand /></p>{crowd}<p className="wait">{nameOf(r, r.hostId)} empieza la partida cuando estén todos.</p></div><Menu r={r} /></div></Board>
        <Snow />
      </main>
    );
  }
  return (
    <main className="lobby">
      <Backdrop tone="anil" />
      <ChatButton room className="float" />
      <Invite r={r} />
      {crowd}
      <InviteFriends r={r} />
      {host ? (
        <section className="card">
          <h3>¿De qué son las preguntas?</h3>
          <div className="tabs packs">{(Object.keys(PACKS) as Pack[]).map((k) => <button key={k} type="button" aria-selected={pack === k} onClick={() => setPack(k)}>{PACKS[k].name}</button>)}</div>
          <p className="hint">{PACKS[pack].about}</p>
          <h3>¿Cuánto dura la partida?</h3>
          <div className="tabs">{[15, 30, 45, 60].map((m) => <button key={m} type="button" aria-selected={minutes === m} onClick={() => setMinutes(m)}>{m} min</button>)}</div>
          <button className="btn" disabled={!r.canStart} onClick={() => act({ type: 'start', minutes, pack })}>{!r.canStart ? 'Hacen falta 2 jugadores' : solo ? 'Probar con robots' : '¡Empezar!'}</button>
        </section>
      ) : <p className="wait">{nameOf(r, r.hostId)} empieza la partida cuando estén todos.</p>}
      <Rules />
      <button className="quit" onClick={leave}>Salir de la sala</button>
    </main>
  );
}

function Menu({ r }: { r: RoomView }) {
  const ref = useRef<HTMLDialogElement>(null);
  const [sound, set] = useState(soundOn());
  const host = r.me === r.hostId;
  const go = (fn: () => void) => () => { fn(); ref.current?.close(); };
  const annul = ['bet', 'answer', 'steal', 'stealAnswer', 'reveal', 'finalAsk', 'finalResult', 'tieAsk', 'tieResult'].includes(r.phase);
  return (
    <>
      <button className="menubtn" onClick={() => ref.current?.showModal()} aria-label="Menú"><MenuIcon /></button>
      {!r.me && <button className="menubtn tvexit" onClick={quit} aria-label="Salir de esta sala"><X /></button>}
      <dialog ref={ref} onClick={(e) => e.target === ref.current && ref.current?.close()}>
        <div className="menu">
          <h3>Sala {r.code}</h3>
          <Toggle on={sound} set={(v) => set(setSound(v))}>{sound ? <Volume2 /> : <VolumeX />} Sonido</Toggle>
          {!r.me && <button onClick={go(() => void document.documentElement.requestFullscreen?.())}><Maximize /> Pantalla completa</button>}
          {host && (
            <>
              <button onClick={go(() => act({ type: 'pause' }))}>{r.paused !== null ? <><Play /> Seguir</> : <><Pause /> Pausar</>}</button>
              <button disabled={!annul || r.paused !== null} onClick={go(() => act({ type: 'annul' }))}><Ban /> Anular pregunta y sacar otra</button>
              <button disabled={r.paused !== null} onClick={go(() => act({ type: 'skip' }))}><SkipForward /> Saltar esta espera</button>
              <button disabled={!!r.final} onClick={go(() => ifSure('¿Ir ya a la gran final?', 'Ir a la final', false, () => act({ type: 'finish' })))}><Flag /> Ir a la final</button>
              <details><summary><UserMinus /> Sacar a alguien</summary>
                {r.players.filter((p) => p.id !== r.me).map((p) => <button key={p.id} onClick={go(() => ifSure(`¿Sacar a ${p.name} de la partida?`, 'Sacar', true, () => act({ type: 'kick', id: p.id })))}>{p.name}</button>)}
              </details>
            </>
          )}
          <Rules />
          <button onClick={() => (r.me ? leave() : quit())}><LogOut /> Salir de la sala</button>
          <button className="btn small" onClick={() => ref.current?.close()}>Cerrar</button>
        </div>
      </dialog>
    </>
  );
}

function Game({ r }: { r: RoomView }) {
  const tv = !r.me;
  const key = `${r.phase}-${r.turn?.n}-${r.move?.count}-${r.mini?.round}-${r.mini?.step}-${r.tie?.round}-${r.final?.question?.text}`;
  useEffect(() => {
    play(r);
    scrollTo(0, 0);
  }, [key]);
  useEffect(() => { scrollTo(0, 0); }, []);
  const left = Math.max(0, Math.ceil(r.gameLeft / 60000));
  const status = r.tie ? 'Desempate' : r.final ? 'Gran final' : left > 0 ? <><i className="extra">Quedan </i>{left} min</> : <>Últimos<i className="extra"> turnos</i></>;
  const t = r.turn;
  const cheer = r.phase === 'reveal' && t && (t.targetRight || (t.thiefId && t.thiefAnswer === t.question?.correct)) ? <Burst key={t.n} />
    : r.phase === 'tieResult' && r.tie?.winner ? <Burst key="empate" /> : null;
  const stage = <div className={`stage ph-${r.phase}`} key={key}><Stage r={r} /></div>;

  if (r.phase === 'podium') return <main className={`end ${tv ? 'tv' : 'mine'}`}>{!tv && <Backdrop tone="mango" />}<Podium r={r}>{!tv && <><ShareResult r={r} /><AfterGame r={r} /></>}</Podium>{!tv && <ChatButton room className="float" />}<Menu r={r} />{(tv || !r.tv) && <Reactions r={r} />}{!tv && <ReactionBar />}</main>;
  if (tv) {
    return (
      <main className="tvgame">
        <Board r={r} wide>
          <Fit>{stage}</Fit>
          <aside>
            <header><span>Sala <b>{r.code}</b></span><Menu r={r} /></header>
            <p className="info"><span>{status}</span><Pot r={r} /></p>
            <Ranking r={r} tv />
          </aside>
        </Board>
        {cheer}
        <Splash r={r} />
        <Reactions r={r} />
      </main>
    );
  }
  return <Phone r={r} stage={stage} status={status} menu={<Menu r={r} />} cheer={cheer} />;
}

/** Pantalla de arranque: la misma que pinta el navegador antes de cargar nada. */
function Boot({ text, exit }: { text?: string; exit?: string }) {
  const [slow, setSlow] = useState(false);
  useEffect(() => { const t = setTimeout(() => setSlow(true), 3500); return () => clearTimeout(t); }, []);
  return (
    <main className="boot">
      <Backdrop tone="mango" />
      <img src={ave} alt="" />
      {text && <p>{text}</p>}
      {exit && slow && <button className="btn small" onClick={quit}>{exit}</button>}
    </main>
  );
}

/** Un corte de un segundo no se anuncia: solo asusta. */
function Signal({ online }: { online: boolean }) {
  const [state, set] = useState<'' | 'lost' | 'back'>('');
  useEffect(() => {
    if (!online) { const t = setTimeout(() => set('lost'), 900); return () => clearTimeout(t); }
    set((s) => (s === 'lost' ? 'back' : ''));
    const t = setTimeout(() => set(''), 1600);
    return () => clearTimeout(t);
  }, [online]);
  if (!state) return null;
  return <div className={`signal ${state}`} role="status">{state === 'lost' ? <><i />Sin señal. Volviendo a conectar…</> : <><Check /> ¡De vuelta!</>}</div>;
}

function App() {
  const { room, online, restoring } = useRoom();
  const { session } = useAccount();
  // La entrada espera un momento a saber si ya hay una cuenta abierta: así no parpadea.
  const [patient, setPatient] = useState(!params.has('tv'));
  useEffect(() => { const t = setTimeout(() => setPatient(false), 4000); return () => clearTimeout(t); }, []);
  // La pantalla no se apaga mientras se juega.
  useEffect(() => {
    if (!room) return;
    let lock: { release(): Promise<void> } | null = null;
    const ask = async () => { try { if (!document.hidden) lock = await (navigator as any).wakeLock?.request('screen'); } catch { /* no disponible */ } };
    void ask();
    document.addEventListener('visibilitychange', ask);
    return () => { document.removeEventListener('visibilitychange', ask); void lock?.release(); };
  }, [!!room]);
  return (
    <>
      <Signal online={online || (!room && (restoring || patient))} />
      {room?.paused != null && <div className="paused" role="status"><Pause /> Partida en pausa{room.me === room.hostId && <button onClick={() => act({ type: 'pause' })}>Seguir</button>}</div>}
      {restoring && !room ? <Boot text="Volviendo a la sala…" exit="Salir de esa sala" /> : !room && !session && patient ? <Boot /> : !room ? <Home /> : room.phase === 'lobby' ? <Lobby key={room.code} r={room} /> : <Game r={room} />}
      {!params.has('tv') && <Social r={room} />}
      <Sure />
    </>
  );
}

/** Si una pantalla falla, se recarga sola y vuelve a la misma partida. */
class Rescue extends Component<{ children: ReactNode }, { broken: boolean }> {
  state = { broken: false };
  static getDerivedStateFromError() { return { broken: true }; }
  componentDidCatch(err: unknown) {
    console.error(err);
    report(err, 'pantalla');
    let last = 0;
    try { last = Number(sessionStorage.getItem('rescate')); sessionStorage.setItem('rescate', String(Date.now())); } catch { return; }
    if (Date.now() - last > 15000) setTimeout(() => location.reload(), 600);
  }
  render() {
    if (!this.state.broken) return this.props.children;
    return <main className="boot"><img src={ave} alt="" /><p>Un momento, volviendo a la partida…</p><button className="btn small" onClick={() => location.reload()}>Volver ahora</button></main>;
  }
}

watchScreen(() => [params.has('tv') ? 'tv' : 'movil', document.querySelector('.stage')?.className.match(/ph-\w+/)?.[0] ?? document.querySelector('main')?.className ?? '', document.querySelector('.chatapp') ? 'chat' : document.querySelector('.sheet[open]') ? 'hoja' : '', `${innerWidth}x${innerHeight}`].filter(Boolean).join(' '));
if (!params.has('tv')) { boot(); bootChat(); }
// Sellada como una app: dejar presionado o tocar muchas veces no selecciona, no copia, no arrastra y no hace zoom.
const field = (e: Event) => e.target instanceof Element && !!e.target.closest('input, textarea');
for (const type of ['contextmenu', 'selectstart', 'copy', 'cut', 'dragstart', 'dblclick']) document.addEventListener(type, (e) => { if (!field(e)) e.preventDefault(); });
for (const type of ['gesturestart', 'gesturechange']) document.addEventListener(type, (e) => e.preventDefault(), { passive: false });
// Safari solo enseña el botón hundido si alguien escucha el toque.
document.addEventListener('touchstart', () => {}, { passive: true });
// iPhone de antes de 2022: sin ventanas nativas, se abren como una capa normal.
const box = window.HTMLDialogElement?.prototype ?? HTMLElement.prototype;
if (!('showModal' in box)) {
  Object.assign(box, {
    showModal(this: HTMLElement) { this.setAttribute('open', ''); },
    close(this: HTMLElement) { this.removeAttribute('open'); this.dispatchEvent(new Event('close')); },
  });
}
// Se espera a las letras (un segundo como mucho) para que el nombre no cambie de forma a la vista.
const letters = ['400 1em Shrikhand', '600 1em "Fredoka Variable"', '700 1em "Nunito Variable"'].map((f) => document.fonts?.load(f));
void Promise.race([Promise.all(letters).catch(() => {}), new Promise((ok) => setTimeout(ok, 1000))])
  .then(() => createRoot(document.getElementById('root')!).render(<Rescue><App /></Rescue>));
