import '@fontsource/lilita-one/latin-400.css';
import '@fontsource-variable/nunito/index.css';
import './style.css';
import { useEffect, useRef, useState, type FormEvent } from 'react';
import { createRoot } from 'react-dom/client';
import QRCode from 'qrcode';
import { type Fact, type RoomView } from '../../shared/types.ts';
import { act, enter, profile, quit, useRoom } from './net.ts';
import { play, setSound, soundOn } from './sound.ts';
import { Podium, Stage } from './Stage.tsx';
import { Avatar, Board, nameOf, Ranking, Rules } from './ui.tsx';

const params = new URLSearchParams(location.search);
const linkCode = (params.get('sala') ?? '').toUpperCase().slice(0, 4);

/** Recorta la foto en cuadrado y la reduce antes de enviarla. */
async function shrink(file: File): Promise<string> {
  const url = URL.createObjectURL(file);
  try {
    const img = new Image();
    img.src = url;
    await img.decode();
    const side = Math.min(img.naturalWidth, img.naturalHeight);
    const c = document.createElement('canvas');
    c.width = c.height = 256;
    c.getContext('2d')!.drawImage(img, (img.naturalWidth - side) / 2, (img.naturalHeight - side) / 2, side, side, 0, 0, 256, 256);
    return c.toDataURL('image/jpeg', 0.82);
  } finally {
    URL.revokeObjectURL(url);
  }
}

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
      <h1>La Nochebuena<br />se juega</h1>
      <p className="lead">Preguntas, dados y mala fe. Cada quien desde su móvil.</p>
      <form className="card" onSubmit={submit}>
        <div className="tabs" role="tablist">
          {([['crear', 'Crear sala'], ['unirse', 'Unirme'], ['tv', 'Esta es la TV']] as const).map(([k, t]) => (
            <button key={k} type="button" role="tab" aria-selected={mode === k} onClick={() => { setMode(k); setError(''); }}>{t}</button>
          ))}
        </div>
        {mode !== 'tv' && (
          <div className="id">
            <label className="photo">
              {me.photo ? <img src={me.photo} alt="Tu foto" /> : <span>📷<small>Tu foto</small></span>}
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
    QRCode.toDataURL(link, { margin: 1, width: 440, color: { dark: '#0c3038', light: '#fff6e4' } }).then(setQr).catch(() => {});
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

function Facts({ r }: { r: RoomView }) {
  const [facts, setFacts] = useState<Fact[]>(() => [0, 1].map((i) => r.facts[i] ?? { text: '', truth: i === 0 }));
  const [open, setOpen] = useState(!r.facts.length);
  const set = (i: number, f: Partial<Fact>) => setFacts(facts.map((x, k) => (k === i ? { ...x, ...f } : x)));
  if (!open) return <div className="card slim"><p>🤥 Tus frases están guardadas.</p><button className="btn small ghost" onClick={() => setOpen(true)}>Cambiar</button></div>;
  return (
    <form className="card facts" onSubmit={(e) => { e.preventDefault(); act({ type: 'facts', facts }); setOpen(false); }}>
      <h3>¿Verdad o mentira?</h3>
      <p>Escribe algo sobre ti que pueda engañar a la familia. Saldrá en un minijuego.</p>
      {facts.map((f, i) => (
        <div key={i} className="fact">
          <input value={f.text} maxLength={140} aria-label={`Frase ${i + 1}`} placeholder={i ? 'Una vez canté en la televisión' : 'De niño me caí en un pozo'} onChange={(e) => set(i, { text: e.target.value })} />
          <button type="button" className={f.truth ? 'yes' : 'no'} onClick={() => set(i, { truth: !f.truth })}>{f.truth ? 'Verdad' : 'Mentira'}</button>
        </div>
      ))}
      <button className="btn small" disabled={!facts.some((f) => f.text.trim())}>Guardar</button>
    </form>
  );
}

function Lobby({ r }: { r: RoomView }) {
  const host = r.me === r.hostId;
  const [minutes, setMinutes] = useState(r.minutes);
  const ready = r.players.filter((p) => p.connected).length >= 2;
  return (
    <main className={`lobby ${r.me ? '' : 'tv'}`}>
      <Invite r={r} />
      <section>
        <h2>{r.players.length === 1 ? 'Falta gente' : `Ya son ${r.players.length}`}</h2>
        <div className="crowd">
          {r.players.map((p) => (
            <div key={p.id} className="guest">
              <Avatar r={r} p={p} /><span>{p.name}{p.id === r.hostId && ' 👑'}</span>
              {host && p.id !== r.me && <button className="x" aria-label={`Sacar a ${p.name}`} onClick={() => confirm(`¿Sacar a ${p.name}?`) && act({ type: 'kick', id: p.id })}>×</button>}
            </div>
          ))}
        </div>
      </section>
      {r.me && <Facts r={r} />}
      {host ? (
        <section className="card">
          <h3>¿Cuánto dura la partida?</h3>
          <div className="tabs">{[15, 30, 45, 60].map((m) => <button key={m} type="button" aria-selected={minutes === m} onClick={() => setMinutes(m)}>{m} min</button>)}</div>
          <button className="btn" disabled={!ready} onClick={() => act({ type: 'start', minutes })}>{ready ? '¡Empezar!' : 'Hacen falta 2 jugadores'}</button>
        </section>
      ) : <p className="wait">{nameOf(r, r.hostId)} empieza la partida cuando estén todos.</p>}
      {r.me && <Rules />}
      {r.me && <button className="quit" onClick={() => confirm('¿Salir de la sala?') && quit()}>Salir de la sala</button>}
    </main>
  );
}

function Menu({ r }: { r: RoomView }) {
  const ref = useRef<HTMLDialogElement>(null);
  const [sound, set] = useState(soundOn());
  const host = r.me === r.hostId;
  const go = (fn: () => void) => () => { fn(); ref.current?.close(); };
  const annul = ['bet', 'answer', 'steal', 'stealAnswer', 'reveal'].includes(r.phase);
  return (
    <>
      <button className="menubtn" onClick={() => ref.current?.showModal()} aria-label="Menú">☰</button>
      <dialog ref={ref} onClick={(e) => e.target === ref.current && ref.current?.close()}>
        <div className="menu">
          <h3>Sala {r.code}</h3>
          <button onClick={() => { setSound(!sound); set(!sound); }}>{sound ? '🔊 Sonido activado' : '🔇 Activar sonido'}</button>
          {host && (
            <>
              <button onClick={go(() => act({ type: 'pause' }))}>{r.paused !== null ? '▶️ Seguir' : '⏸️ Pausar'}</button>
              <button disabled={!annul || r.paused !== null} onClick={go(() => act({ type: 'annul' }))}>🚫 Anular pregunta y sacar otra</button>
              <button disabled={r.paused !== null} onClick={go(() => act({ type: 'skip' }))}>⏭️ Saltar esta espera</button>
              <button disabled={!!r.final} onClick={go(() => confirm('¿Ir ya a la gran final?') && act({ type: 'finish' }))}>🏁 Ir a la final</button>
              <details><summary>Sacar a alguien</summary>
                {r.players.filter((p) => p.id !== r.me).map((p) => <button key={p.id} onClick={go(() => confirm(`¿Sacar a ${p.name}?`) && act({ type: 'kick', id: p.id }))}>{p.name}</button>)}
              </details>
            </>
          )}
          <Rules />
          <button onClick={() => confirm('¿Salir de la sala?') && quit()}>Salir de la sala</button>
          <button className="btn small" onClick={() => ref.current?.close()}>Cerrar</button>
        </div>
      </dialog>
    </>
  );
}

const ON_BOARD = ['roll', 'rolling', 'moving', 'landed', 'pick'];

function Game({ r }: { r: RoomView }) {
  const tv = !r.me;
  const key = `${r.phase}-${r.turn?.n}-${r.move?.count}-${r.mini?.round}`;
  useEffect(() => play(r), [key]);
  const left = Math.max(0, Math.ceil(r.gameLeft / 60000));
  const status = r.final ? 'Gran final' : left > 0 ? `Quedan ${left} min` : 'Últimos turnos';
  const stage = <div className={`stage ph-${r.phase}`} key={key}><Stage r={r} /></div>;

  if (r.phase === 'podium') return <main className="end"><Podium r={r} /><Menu r={r} /></main>;
  if (tv) {
    return (
      <main className="tvgame">
        <Board r={r}>{stage}</Board>
        <aside>
          <header><span>Sala <b>{r.code}</b></span><span>{status}</span><Menu r={r} /></header>
          <Ranking r={r} tv />
        </aside>
      </main>
    );
  }
  const onBoard = ON_BOARD.includes(r.phase);
  return (
    <main className="game">
      <header className="top">
        <div className="bar"><span>{r.code}</span><span>{status}</span><Menu r={r} /></div>
        <Ranking r={r} />
      </header>
      {!onBoard && <section className="card play">{stage}</section>}
      <Board r={r}>{onBoard ? stage : <div className="idle">{r.turn && !r.mini ? <>Turno de<b>{r.phase === 'spin' ? '…' : nameOf(r, r.turn.targetId)}</b></> : <b>¡Juegan todos!</b>}</div>}</Board>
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
      {room?.paused != null && <div className="paused" role="status">⏸️ Partida en pausa</div>}
      {restoring && !room ? <p className="loading">Entrando…</p> : !room ? <Home /> : room.phase === 'lobby' ? <Lobby key={room.code} r={room} /> : <Game r={room} />}
    </>
  );
}

createRoot(document.getElementById('root')!).render(<App />);
