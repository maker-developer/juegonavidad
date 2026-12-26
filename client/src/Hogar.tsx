import { useEffect, useRef, useState, type FormEvent } from 'react';
import { ArrowLeft, Camera, CircleHelp, Keyboard, Play, Plus, Tv, X } from 'lucide-react';
import type { Card } from '../../shared/types.ts';
import { ask, loadFriends, mustLogin, openSheet, playWith, refresh, setMe as setAccount, statusOf, useAccount } from './cuenta.ts';
import { Escena } from './Escena.tsx';
import { Backdrop } from './Fondo.tsx';
import { Nav } from './Nav.tsx';
import { enter, minutes, pack, profile } from './net.ts';
import { PickPack, PickTime, Step, useSteps } from './Pasos.tsx';
import { shrink } from './photo.ts';
import { Face, Login, PushTip } from './Social.tsx';
import { Rules } from './ui.tsx';
import './hogar.css';

const params = new URLSearchParams(location.search);
/** El código del enlace se guarda mientras la persona va a Google y vuelve. */
const linkCode = ((): string => {
  const c = (params.get('sala') ?? '').toUpperCase().replace(/[^A-Z]/g, '').slice(0, 4);
  try {
    if (c) sessionStorage.setItem('codigo', c);
    return c || (params.has('cuenta') && sessionStorage.getItem('codigo')) || '';
  } catch { return c; }
})();
const forget = () => { try { sessionStorage.removeItem('codigo'); } catch { /* modo privado */ } };

/** Cuatro huecos para el código. Es un solo campo: así pegar, dictar y borrar funcionan como siempre. */
export function Code({ value, set, auto }: { value: string; set: (v: string) => void; auto?: boolean }) {
  return (
    <label className="huecos"><span className="oculto">Código de la sala</span>
      <input value={value} maxLength={4} autoFocus={auto} autoCapitalize="characters" autoComplete="off" autoCorrect="off" spellCheck={false} enterKeyHint="go" onChange={(e) => set(e.target.value.toUpperCase().replace(/[^A-Z]/g, ''))} />
      {[0, 1, 2, 3].map((i) => <b key={i} className={i === Math.min(value.length, 3) ? 'toca' : ''} aria-hidden>{value[i] ?? ''}</b>)}
    </label>
  );
}

const Word = () => <h1 className="rotulo">Sabichoso</h1>;

function Friends() {
  const { version, presence, sheet } = useAccount();
  const [list, setList] = useState<Card[] | null>(null);
  const [calling, setCalling] = useState('');
  useEffect(() => {
    let live = true;
    const load = () => void loadFriends().then((r) => { if (live && r.ok) setList(r.friends.filter((c: Card) => c.rel === 'amigo')); });
    load();
    const t = setInterval(() => { if (!document.hidden) load(); }, 60_000);
    return () => { live = false; clearInterval(t); };
    // Al volver de Amistades puede haber gente nueva.
  }, [version, !sheet]);
  if (!list) return <section className="gente" aria-hidden><div>{[0, 1, 2, 3].map((i) => <span key={i} className="fantasma" />)}</div></section>;
  const order = { libre: 0, jugando: 1, fuera: 2 };
  const all = list.map((c) => ({ ...c, status: statusOf(presence, c) })).sort((a, b) => order[a.status] - order[b.status]).slice(0, 12);
  return (
    <section className="gente">
      <h2>Juega con</h2>
      <div>
        {all.map((c) => (
          <button key={c.id} className={c.status} disabled={!!calling} aria-label={`Jugar con ${c.name}`} onClick={() => { setCalling(c.id); void playWith(c.id, c.name).finally(() => setCalling('')); }}><Face c={c} /><b>{c.name}</b></button>
        ))}
        <button className="mas" onClick={() => openSheet('amigos')}><i><Plus /></i><b>Agregar</b></button>
      </div>
    </section>
  );
}

export function Help() {
  const ref = useRef<HTMLDialogElement>(null);
  return (
    <>
      <button className="ayuda" aria-label="Cómo se juega" onClick={() => ref.current?.showModal()}><CircleHelp /></button>
      <dialog ref={ref} className="reglas" onClick={(e) => e.target === ref.current && ref.current?.close()}><header><h2>Cómo se juega</h2><button aria-label="Cerrar" onClick={() => ref.current?.close()}><X /></button></header><Rules open /></dialog>
    </>
  );
}

export function Home() {
  const [me, show] = useState(profile.get);
  const newPhoto = useRef(false);
  /** Se recuerda al momento, por si va a entrar con su cuenta antes de jugar. */
  const setMe = (p: typeof me) => { show(p); profile.set(p); };
  const [code, setCode] = useState(linkCode);
  const [tv, setTv] = useState(params.has('tv'));
  const steps = useSteps<'inicio' | 'codigo' | 'tema' | 'rato'>('inicio');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const { session, version } = useAccount();
  useEffect(() => { if (version) show(profile.get()); }, [version]);
  const locked = !session || mustLogin(session);
  // Recién registrada, la persona pone su foto y su nombre antes de nada. Si venía a una sala, entra directo.
  const [ready, setReady] = useState(() => { try { return localStorage.getItem('listo'); } catch { return null; } });
  const [named, setNamed] = useState(!!me.name.trim());
  const welcome = !locked && (session.me ? !!session.me.fresh && ready !== session.me.id : !named);

  const go = async (event: 'crear' | 'unirse' | 'tv', c = code) => {
    if (busy) return;
    if (event !== 'crear' && c.length !== 4) return setError('El código tiene 4 letras');
    setBusy(true); setError('');
    const r = await enter(event, { code: c, name: me.name.trim() || session?.me?.name, photo: me.photo });
    setBusy(false);
    if (r.login) return void refresh();
    if (!r.ok) return setError(r.error ?? 'No se pudo entrar');
    forget();
  };
  // Tocó «Entrar» en una invitación: pasa directo si ya sabemos su nombre.
  useEffect(() => { if (params.has('ya')) { history.replaceState(null, '', '/'); if (me.name) void go('unirse'); } }, []);
  const start = (e: FormEvent) => {
    e.preventDefault();
    if (!me.name.trim()) return setError('Escribe tu nombre');
    setError(''); setNamed(true);
    if (session?.me) {
      void ask('cuenta:guardar', { name: me.name, ...(newPhoto.current ? { photo: me.photo } : {}) }).then((r) => r.ok && setAccount(r.me));
      try { localStorage.setItem('listo', session.me.id); } catch { /* modo privado */ }
      setReady(session.me.id);
    }
    if (linkCode && code.length === 4) void go('unirse');
  };
  const photo = async (f?: File) => {
    if (!f) return;
    try { setMe({ ...me, photo: await shrink(f) }); newPhoto.current = true; setError(''); } catch { setError('No se pudo abrir esa foto. Prueba con otra.'); }
  };
  const oops = error && <p className="fallo" role="alert">{error}</p>;
  const my = me.photo || me.name ? <span className="avatar">{me.photo ? <img src={me.photo} alt="" /> : <b>{[...me.name][0]?.toUpperCase()}</b>}</span> : undefined;

  if (tv) {
    return (
      <main className="hogar puerta">
        <Backdrop tone="anil" bar="mango" />
        <Escena><Word /></Escena>
        <form className="abajo" onSubmit={(e) => { e.preventDefault(); void go('tv'); }}>
          <h2><Tv /> Código de la sala</h2>
          <Code value={code} set={(v) => { setCode(v); setError(''); if (v.length === 4) void go('tv', v); }} auto />
          {oops}
          <button className="btn" disabled={busy}>{busy ? 'Entrando…' : 'Mostrar en la TV'}</button>
          <button type="button" className="suave" onClick={() => { if (params.has('tv')) location.href = '/'; else { setTv(false); setCode(linkCode); setError(''); } }}><ArrowLeft /> Volver</button>
        </form>
      </main>
    );
  }
  if (locked || welcome) {
    return (
      <main className={`hogar puerta ${welcome ? 'nueva' : ''}`}>
        <Backdrop tone="anil" bar="mango" />
        <Escena face={my}><Word /></Escena>
        <div className="abajo">
          {!session ? <p className="despierta"><i />Despertando el juego</p> : locked ? (
            <><div className="card"><Login s={session} title={code.length === 4 ? `Sala ${code}` : 'Entra para jugar'} /></div>
              <button className="suave" onClick={() => { setTv(true); setError(''); }}><Tv /> Esta pantalla es la TV</button></>
          ) : (
            <form className="card welcome" onSubmit={start}>
              <label className="photo">
                {me.photo ? <img src={me.photo} alt="Tu foto" /> : <span><Camera /></span>}
                <input type="file" accept="image/*" aria-label="Tu foto" onChange={(e) => void photo(e.target.files?.[0])} />
              </label>
              <input className="nombre" value={me.name} maxLength={14} autoComplete="off" placeholder="Tu nombre" aria-label="Tu nombre" onChange={(e) => { setMe({ ...me, name: e.target.value }); setError(''); }} />
              {oops}
              <button className="btn" disabled={busy}>{linkCode && code.length === 4 ? `Entrar a la sala ${code}` : 'Empezar'}</button>
              {!session.me && <button type="button" className="suave" onClick={() => setTv(true)}><Tv /> Esta pantalla es la TV</button>}
            </form>
          )}
          <p className="credit">Creado por Alejandro<small>© 2026 Alejandro. Todos los derechos reservados.</small></p>
        </div>
      </main>
    );
  }
  return (
    <main className={`hogar ${session.me ? 'connav' : ''}`}>
      <Backdrop tone="anil" bar="mango" />
      <Escena face={my}><Word /><Help /></Escena>
      <div className="abajo">
        {linkCode && code === linkCode && steps.step === 'inicio' ? (
          <><button className="btn jugar" disabled={busy} onClick={() => void go('unirse')}>{busy ? 'Entrando…' : `Entrar a ${code}`}</button><button className="suave" onClick={() => { setCode(''); setError(''); forget(); }}>Ahora no</button></>
        ) : (
          <div className="salir"><button className="btn jugar" onClick={() => { setError(''); steps.go('tema'); }}><Play fill="currentColor" /> Jugar</button>
            <button className="btn teclado" onClick={() => { setCode(''); setError(''); steps.go('codigo'); }}><Keyboard />Código</button></div>
        )}
        {steps.step === 'inicio' && oops}
        {session.me && <Friends />}
      </div>
      <PushTip />
      <Nav at="jugar" />
      {steps.step === 'tema' && <Step key="tema" title="¿De qué jugamos?" way={steps.way} back={steps.back} at={1} of={2}><PickPack value={pack.get()} pick={() => steps.go('rato')} /></Step>}
      {steps.step === 'rato' && <Step key="rato" title="¿Cuánto rato?" way={steps.way} back={steps.back} at={2} of={2}><PickTime value={minutes.get()} busy={busy} pick={() => void go('crear')} />{oops}</Step>}
      {steps.step === 'codigo' && (
        <Step key="codigo" title="Código de la sala" way={steps.way} back={steps.back}>
          <form className="clave" onSubmit={(e) => { e.preventDefault(); void go('unirse'); }}><Code value={code} set={(v) => { setCode(v); setError(''); if (v.length === 4) void go('unirse', v); }} auto />{oops}{busy && <p className="despierta"><i /></p>}</form>
        </Step>
      )}
    </main>
  );
}
