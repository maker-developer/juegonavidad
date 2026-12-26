import '@fontsource-variable/fredoka/index.css';
import '@fontsource-variable/nunito/index.css';
import '@fontsource/lobster/index.css';
import './style.css';
import './tree.css';
import { Component, useEffect, useLayoutEffect, useRef, useState, type FormEvent, type ReactNode } from 'react';
import { createRoot } from 'react-dom/client';
import { Ban, Camera, Crown, Flag, Gift, LogOut, Maximize, Menu as MenuIcon, Pause, Play, SkipForward, Volume2, VolumeX, X } from 'lucide-react';
import QRCode from 'qrcode';
import { PACKS, type Pack, type RoomView } from '../../shared/types.ts';
import { Burst, MyBar, ReactionBar, Reactions, Snow, Splash } from './fx.tsx';
import { act, enter, profile, quit, useRoom } from './net.ts';
import { shrink } from './photo.ts';
import { play, setSound, soundOn } from './sound.ts';
import { Podium, Stage } from './Stage.tsx';
import { TreeControl } from './TreeControl.tsx';
import { TreeScreen } from './TreeScene.tsx';
import { ART } from './tiles.tsx';
import { Avatar, Board, nameOf, Pot, Ranking, Rules } from './ui.tsx';

const params = new URLSearchParams(location.search);
const linkCode = (params.get('sala') ?? '').toUpperCase().slice(0, 4);

function Home() {
  const [me, setMe] = useState(profile.get);
  const [code, setCode] = useState(linkCode);
  const [mode, setMode] = useState<'unirse' | 'crear' | 'tv'>(params.has('tv') ? 'tv' : linkCode ? 'unirse' : 'crear');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (mode !== 'tv') {
      if (!me.name.trim()) return setError('Escribe tu nombre');
      profile.set(me);
    }
    if (mode !== 'crear' && code.length !== 4) return setError('El código tiene 4 letras');
    setBusy(true);
    const r = await enter(mode, { code, name: me.name, photo: me.photo });
    setBusy(false);
    if (!r.ok) setError(r.error ?? 'No se pudo entrar');
  };
  const photo = async (f?: File) => {
    if (!f) return;
    try { setMe({ ...me, photo: await shrink(f) }); setError(''); } catch { setError('No se pudo abrir esa foto. Prueba con otra.'); }
  };
  return (
    <main className="home">
      <header>
        <div className="fan" aria-hidden>{(['regalo', 'cohete', 'sorpresa', 'estrella', 'fiesta'] as const).map((k) => <span key={k} className={`cell ${k}`}>{ART[k]}</span>)}</div>
        <h1>La Nochebuena <em>se juega</em></h1>
        <p className="lead">Preguntas, apuestas y dados. Cada quien desde su móvil.</p>
      </header>
      <form className="card" onSubmit={submit}>
        <div className="tabs" role="tablist">
          {([['crear', 'Crear sala'], ['unirse', 'Unirme'], ['tv', 'Soy la TV']] as const).map(([k, t]) => (
            <button key={k} type="button" role="tab" aria-selected={mode === k} onClick={() => { setMode(k); setError(''); }}>{t}</button>
          ))}
        </div>
        {mode !== 'tv' && (
          <div className="id">
            <label className="photo">
              {me.photo ? <img src={me.photo} alt="Tu foto" /> : <span><Camera /><small>Tu foto</small></span>}
              <input type="file" accept="image/*" onChange={(e) => photo(e.target.files?.[0])} />
            </label>
            <label className="field">Tu nombre
              <input value={me.name} maxLength={14} autoComplete="off" onChange={(e) => setMe({ ...me, name: e.target.value })} />
            </label>
          </div>
        )}
        {mode !== 'crear' && (
          <label className="field">Código de la sala
            <input className="code" value={code} maxLength={4} autoCapitalize="characters" autoComplete="off" spellCheck={false}
              onChange={(e) => setCode(e.target.value.toUpperCase().replace(/[^A-Z]/g, ''))} />
          </label>
        )}
        {error && <p className="error" role="alert">{error}</p>}
        <button className="btn" disabled={busy}>{busy ? 'Entrando…' : mode === 'crear' ? 'Crear la sala' : mode === 'tv' ? 'Mostrar en la TV' : 'Entrar a jugar'}</button>
      </form>
      <a className="soft" href="/?arbol"><Gift /> El árbol de los regalos</a>
      <Rules />
    </main>
  );
}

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
      if (navigator.share) return await navigator.share({ title: 'La Nochebuena se juega', text: `Entra a mi sala: ${r.code}`, url: link });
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
              {host && p.id !== r.me && <button className="x" aria-label={`Sacar a ${p.name}`} onClick={() => confirm(`¿Sacar a ${p.name}?`) && act({ type: 'kick', id: p.id })}><X /></button>}
            </div>
          ))}
        </div>
      </section>
  );
  // En la TV el tablero ya se ve mientras llega la gente.
  if (!r.me) {
    return (
      <main className="tvgame">
        <Board r={r} wide><div className="waiting"><Invite r={r} /><div>{crowd}<p className="wait">{nameOf(r, r.hostId)} empieza la partida cuando estén todos.</p></div><Menu r={r} /></div></Board>
        <Snow />
      </main>
    );
  }
  return (
    <main className="lobby">
      <Invite r={r} />
      {crowd}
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
      <button className="quit" onClick={() => confirm('¿Salir de la sala?') && quit()}>Salir de la sala</button>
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
      <dialog ref={ref} onClick={(e) => e.target === ref.current && ref.current?.close()}>
        <div className="menu">
          <h3>Sala {r.code}</h3>
          <button onClick={() => { setSound(!sound); set(!sound); }}>{sound ? <><Volume2 /> Sonido activado</> : <><VolumeX /> Activar sonido</>}</button>
          {!r.me && <button onClick={go(() => void document.documentElement.requestFullscreen?.())}><Maximize /> Pantalla completa</button>}
          {host && (
            <>
              <button onClick={go(() => act({ type: 'pause' }))}>{r.paused !== null ? <><Play /> Seguir</> : <><Pause /> Pausar</>}</button>
              <button disabled={!annul || r.paused !== null} onClick={go(() => act({ type: 'annul' }))}><Ban /> Anular pregunta y sacar otra</button>
              <button disabled={r.paused !== null} onClick={go(() => act({ type: 'skip' }))}><SkipForward /> Saltar esta espera</button>
              <button disabled={!!r.final} onClick={go(() => confirm('¿Ir ya a la gran final?') && act({ type: 'finish' }))}><Flag /> Ir a la final</button>
              <details><summary>Sacar a alguien</summary>
                {r.players.filter((p) => p.id !== r.me).map((p) => <button key={p.id} onClick={go(() => confirm(`¿Sacar a ${p.name}?`) && act({ type: 'kick', id: p.id }))}>{p.name}</button>)}
              </details>
            </>
          )}
          <Rules />
          <button onClick={() => confirm('¿Salir de la sala?') && quit()}><LogOut /> Salir de la sala</button>
          <button className="btn small" onClick={() => ref.current?.close()}>Cerrar</button>
        </div>
      </dialog>
    </>
  );
}

const ON_BOARD = ['roll', 'rolling', 'moving', 'landed', 'pick', 'card'];

/** En la TV no se puede desplazar: si una pregunta larga no cabe, se achica la letra hasta que quepa. */
function Fit({ children }: { children: ReactNode }) {
  const box = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const room = box.current!;
    const stage = room.firstElementChild as HTMLElement;
    stage.style.fontSize = '';
    let size = parseFloat(getComputedStyle(stage).fontSize);
    for (let i = 0; i < 12 && stage.offsetHeight > room.clientHeight; i++) stage.style.fontSize = `${(size *= 0.94)}px`;
  });
  return <div className="show" ref={box}>{children}</div>;
}

function Game({ r }: { r: RoomView }) {
  const tv = !r.me;
  const key = `${r.phase}-${r.turn?.n}-${r.move?.count}-${r.mini?.round}-${r.mini?.step}-${r.tie?.round}-${r.final?.question?.text}`;
  useEffect(() => {
    play(r);
    // Lo que hay que tocar siempre queda a la vista, aunque la pantalla anterior estuviera desplazada.
    if (r.tv || document.querySelector('.stage button:not([disabled])')) scrollTo(0, 0);
  }, [key]);
  useEffect(() => { scrollTo(0, 0); }, []);
  const left = Math.max(0, Math.ceil(r.gameLeft / 60000));
  const status = r.tie ? 'Desempate' : r.final ? 'Gran final' : left > 0 ? `Quedan ${left} min` : 'Últimos turnos';
  const t = r.turn;
  const cheer = r.phase === 'reveal' && t && (t.targetRight || (t.thiefId && t.thiefAnswer === t.question?.correct)) ? <Burst key={t.n} />
    : r.phase === 'tieResult' && r.tie?.winner ? <Burst key="empate" /> : null;
  const stage = <div className={`stage ph-${r.phase}`} key={key}><Stage r={r} /></div>;

  if (r.phase === 'podium') return <main className={`end ${tv ? 'tv' : ''}`}><Podium r={r} /><Menu r={r} />{tv ? <Reactions r={r} /> : r.tv && <ReactionBar />}</main>;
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
  if (r.tv) {
    // Los emojis se quitan cuando hay botones que tocar, para no taparlos en móviles pequeños.
    const busy = ['bet', 'steal', 'miniShow', 'miniAsk', 'finalBet', 'finalAsk'].includes(r.phase)
      || (t?.targetId === r.me && ['answer', 'pick'].includes(r.phase)) || (t?.thiefId === r.me && r.phase === 'stealAnswer')
      || (r.phase === 'tieAsk' && r.tie!.ids.includes(r.me!));
    return (
      <main className="game remote">
        <header className="top">
          <div className="bar"><span>{r.code}</span><span>{status}</span><Pot r={r} /><Menu r={r} /></div>
          <MyBar r={r} />
        </header>
        <section className="card play">{stage}</section>
        {cheer}
        {!busy && <ReactionBar />}
      </main>
    );
  }
  const onBoard = ON_BOARD.includes(r.phase);
  return (
    <main className="game">
      <header className="top">
        <div className="bar"><span>{r.code}</span><span>{status}</span><Pot r={r} /><Menu r={r} /></div>
        <Ranking r={r} />
      </header>
      {!onBoard && <section className="card play">{stage}</section>}
      <Board r={r}>{onBoard ? stage : <div className="idle">{r.turn && !r.mini ? <>Turno de<b>{r.phase === 'spin' ? '…' : nameOf(r, r.turn.targetId)}</b></> : <b>{r.tie ? '¡Desempate!' : '¡Juegan todos!'}</b>}</div>}</Board>
      {cheer}
      <Splash r={r} />
    </main>
  );
}

function App() {
  const { room, online, restoring } = useRoom();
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
      {!online && !restoring && <div className="offline" role="status">Conectando…</div>}
      {room?.paused != null && <div className="paused" role="status">Partida en pausa</div>}
      {restoring && !room ? <p className="loading">Entrando…</p> : !room ? <Home /> : room.phase === 'lobby' ? <Lobby key={room.code} r={room} /> : <Game r={room} />}
    </>
  );
}

/** `/?arbol` es el control en el móvil y `/?arbol=CÓDIGO` la pantalla de la TV. */
const treeCode = params.get('arbol')?.toUpperCase().replace(/[^A-Z]/g, '').slice(0, 4) ?? null;

/** Si una pantalla falla, se recarga sola y vuelve a la misma partida. */
class Rescue extends Component<{ children: ReactNode }, { broken: boolean }> {
  state = { broken: false };
  static getDerivedStateFromError() { return { broken: true }; }
  componentDidCatch(err: unknown) {
    console.error(err);
    let last = 0;
    try { last = Number(sessionStorage.getItem('rescate')); sessionStorage.setItem('rescate', String(Date.now())); } catch { return; }
    if (Date.now() - last > 15000) setTimeout(() => location.reload(), 600);
  }
  render() {
    if (!this.state.broken) return this.props.children;
    return <div className="loading"><p>Un momento, volviendo a la partida…</p><button className="btn small" onClick={() => location.reload()}>Volver ahora</button></div>;
  }
}

createRoot(document.getElementById('root')!).render(<Rescue>{treeCode ? <TreeScreen code={treeCode} /> : treeCode === '' ? <TreeControl /> : <App />}</Rescue>);
