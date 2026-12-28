import { useEffect, useRef, useState, type FormEvent, type ReactNode } from 'react';
import { flushSync } from 'react-dom';
import type { Card } from '../../shared/types.ts';
import { useSocial } from './aparte.ts';
import { Face } from './Cara.tsx';
import { useChat } from './chat.ts';
import { Cotorra } from './Cotorra.tsx';
import { ask, loadFriends, mustLogin, playWith, refresh, setMe as setAccount, statusOf, useAccount } from './cuenta.ts';
import { Escena } from './Escena.tsx';
import { Backdrop } from './Fondo.tsx';
import { Boleto, Camara, Fichas, Jugar, Mas, Tele } from './Iconos.tsx';
import { Logo } from './Logo.tsx';
import { goTo, Nav } from './Nav.tsx';
import { clocks, dice, goal, enter, lastMe, game, letters, minutes, pack, profile, rounds, squares, tokens } from './net.ts';
import { PickClock, PickGame, PickLetters, PickPack, PickGoal, PickRounds, PickSquares, PickTime, PickTokens, Step, useSteps } from './Pasos.tsx';
import { shrink } from './photo.ts';
import { Cartelera } from './Vivo.tsx';
import { Help } from './Reglas.tsx';
import { tap } from './sound.ts';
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
/** El color de arriba del todo de la pared, para que siga en la barra del teléfono. */
const SUN = '#ffb627';
/** Las letras del nombre caen una sola vez, al abrir. */
const born = Date.now();
const fresh = () => Date.now() - born < 9000;
const forget = () => { try { sessionStorage.removeItem('codigo'); } catch { /* modo privado */ } };
/** El enlace de la TV ya trae el código: entra sola, una vez. */
let direct = params.has('tv') && linkCode.length === 4;
/** El de una invitación también, y también una sola vez: a quien sale o le sacan no se le vuelve a meter. */
let invited = params.has('ya');

/** Cuatro huecos para el código. Es un solo campo: así pegar, dictar y borrar funcionan como siempre. */
export function Code({ value, set, auto }: { value: string; set: (v: string) => void; auto?: boolean }) {
  return (
    <label className="huecos"><span className="oculto">Código de la sala</span>
      <input value={value} maxLength={4} autoFocus={auto} autoCapitalize="characters" autoComplete="off" autoCorrect="off" spellCheck={false} enterKeyHint="go" onChange={(e) => { const v = e.target.value.toUpperCase().replace(/[^A-Z]/g, ''); if (v.length > value.length) tap(0.08); set(v); }} />
      {[0, 1, 2, 3].map((i) => <b key={`${i}${value[i] ?? ''}`} className={`${i === Math.min(value.length, 3) ? 'toca' : ''} ${value[i] ? 'lleno' : ''}`} aria-hidden>{value[i] ?? ''}</b>)}
    </label>
  );
}

function Friends() {
  const { version, presence, sheet } = useAccount();
  const [list, setList] = useState<Card[] | null>(null);
  const [calling, setCalling] = useState('');
  useEffect(() => {
    let live = true;
    let again: ReturnType<typeof setTimeout>;
    const load = () => void loadFriends().then((r) => { if (!live) return; if (r.ok) setList(r.friends.filter((c: Card) => c.rel === 'amigo')); else again = setTimeout(load, 3000); });
    load();
    const t = setInterval(() => { if (!document.hidden) load(); }, 60_000);
    return () => { live = false; clearInterval(t); clearTimeout(again); };
    // Al volver de Amistades puede haber gente nueva.
  }, [version, !sheet]);
  if (!list) return <section className="gente" aria-hidden><h2>Juega con</h2><div>{[0, 1, 2, 3].map((i) => <span key={i} className="fantasma" />)}</div></section>;
  if (!list.length) return <button className="sola" onClick={() => { tap(); goTo('amigos', 'agregar'); }}><Fichas /><b>Agrega a tu gente</b><Mas /></button>;
  const order = { libre: 0, jugando: 1, fuera: 2 };
  const all = list.map((c) => ({ ...c, status: statusOf(presence, c) })).sort((a, b) => order[a.status] - order[b.status]).slice(0, 12);
  return (
    <section className="gente">
      <h2>Juega con</h2>
      <div>
        {all.map((c) => (
          <button key={c.id} className={`${c.status} ${calling === c.id ? 'llamando' : ''}`} disabled={!!calling} aria-label={`Jugar con ${c.name}`} onClick={() => { tap(); setCalling(c.id); void playWith(c.id, c.name).finally(() => setCalling('')); }}><Face c={c} /><b>{c.name}</b></button>
        ))}
        <button className="mas" onClick={() => { tap(); goTo('amigos', 'agregar'); }}><i><Mas /></i><b>Agregar</b></button>
      </div>
    </section>
  );
}

/** El hueco de la tarjeta, con su medida de verdad: cuando llega el botón, nada salta. */
const Hueco = ({ title }: { title: string }) => <div className="login hueca" aria-busy="true"><h2>{title}</h2><span className="google" /><small><i /><i /></small></div>;

/** `signal`: el aviso de la conexión. En el inicio va en el canto de la mesa, para no tapar el nombre del juego. */
export function Home({ signal }: { signal?: ReactNode }) {
  const [me, show] = useState(profile.get);
  const newPhoto = useRef(false);
  /** Se recuerda al momento, por si va a entrar con su cuenta antes de jugar. */
  const setMe = (p: typeof me) => { show(p); profile.set(p); };
  const [code, setCode] = useState(linkCode);
  const [tv, setTv] = useState(params.has('tv'));
  const steps = useSteps<'inicio' | 'codigo' | 'juego' | 'tema' | 'rato' | 'letras' | 'rondas' | 'puntos' | 'cuadrados' | 'fichas' | 'reloj'>('inicio');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const { session, version, sheet } = useAccount();
  const social = useSocial();
  const { view } = useChat();
  useEffect(() => { if (version) show(profile.get()); }, [version]);
  const who = session ? session.me : lastMe;
  const locked = session ? mustLogin(session) : !who;
  // Recién registrada, la persona pone su foto y su nombre antes de nada. Si venía a una sala, entra directo.
  const [ready, setReady] = useState(() => { try { return localStorage.getItem('listo'); } catch { return null; } });
  const [named, setNamed] = useState(!!me.name.trim());
  const welcome = !!session && !locked && (session.me ? !!session.me.fresh && ready !== session.me.id : !named);

  // Quien sale de su cuenta no deja aquí ni su nombre ni su foto: la siguiente persona empieza de cero.
  const had = useRef(!!lastMe);
  if (session?.me) had.current = true;
  useEffect(() => { if (session && locked && had.current) { had.current = false; setMe({ name: '', photo: null }); } }, [session, locked]);

  const go = async (event: 'crear' | 'unirse' | 'tv', c = code) => {
    invited = false;
    if (busy) return;
    if (event !== 'crear' && c.length !== 4) return setError('El código tiene 4 letras');
    setBusy(true); setError('');
    const r = await enter(event, { code: c, name: me.name.trim() || session?.me?.name, photo: me.photo });
    setBusy(false);
    if (r.login) return void refresh();
    if (!r.ok) return setError(r.error ?? 'No se pudo entrar');
    forget();
  };
  useEffect(() => { if (direct) { direct = false; history.replaceState(null, '', '/?tv'); void go('tv'); } }, []);
  // Tocó «Entrar» en una invitación: pasa directo en cuanto se sabe su nombre, que con mala señal llega un poco después que la pantalla.
  useEffect(() => {
    if (!invited) return;
    history.replaceState(null, '', '/');
    if (me.name || (session?.me?.name && !welcome && fresh())) void go('unirse');
  }, [session?.me?.name]);
  const start = (e: FormEvent) => {
    e.preventDefault();
    // Con mala señal, el nombre de la cuenta puede llegar un instante después que el botón.
    const name = me.name.trim() || session?.me?.name;
    if (!name) return setError('Escribe tu nombre');
    if (name !== me.name) setMe({ ...me, name });
    setError(''); setNamed(true);
    if (session?.me) {
      void ask('cuenta:guardar', { name, ...(newPhoto.current ? { photo: me.photo } : {}) }).then((r) => r.ok && setAccount(r.me));
      try { localStorage.setItem('listo', session.me.id); } catch { /* modo privado */ }
      setReady(session.me.id);
    }
    if (linkCode && code.length === 4) void go('unirse');
  };
  const photo = async (f?: File) => {
    if (!f) return;
    try { setMe({ ...me, photo: await shrink(f) }); newPhoto.current = true; setError(''); } catch { setError('No se pudo abrir esa foto. Prueba con otra.'); }
  };
  const gate = code.length === 4 ? `Sala ${code}` : 'Entra para jugar';
  const oops = error && <p className="fallo" role="alert">{error}</p>;
  const my = me.photo || me.name ? <span className="avatar">{me.photo ? <img src={me.photo} alt="" /> : <b>{[...me.name][0]?.toUpperCase()}</b>}</span> : undefined;

  if (tv) {
    return (
      <main className="hogar piel puerta">
        <Backdrop tone="anil" bar={SUN} />
        <Escena signal={signal}><Logo /></Escena>
        <form className="abajo" onSubmit={(e) => { e.preventDefault(); void go('tv'); }}>
          <h2><Tele /> Código de la sala</h2>
          <Code value={code} set={(v) => { setCode(v); setError(''); if (v.length === 4) void go('tv', v); }} auto />
          {oops}
          <button className="btn" disabled={busy}>{busy ? 'Entrando…' : 'Mostrar en la TV'}</button>
          <button type="button" className="suave" onClick={() => { if (params.has('tv')) location.href = '/'; else { setTv(false); setCode(linkCode); setError(''); } }}>Volver</button>
        </form>
      </main>
    );
  }
  if (locked || welcome) {
    return (
      <main className={`hogar piel puerta ${welcome ? 'nueva' : ''}`}>
        <Backdrop tone="anil" bar={SUN} />
        <Escena face={welcome ? my : undefined} signal={signal}><Logo live={fresh()} /></Escena>
        <div className="abajo">
          {locked ? (
            <><Cartelera /><div className="card">{session && social ? <social.Login s={session} title={gate} /> : <Hueco title={gate} />}</div>
              <button className="suave" onClick={() => { setTv(true); setError(''); }}><Tele /> Esta pantalla es la TV</button></>
          ) : (
            <form className="card welcome" onSubmit={start}>
              <label className="photo">
                {me.photo ? <><img src={me.photo} alt="Tu foto" /><i><Camara /></i></> : <Camara />}
                <input type="file" accept="image/*" aria-label="Tu foto" onChange={(e) => void photo(e.target.files?.[0])} />
              </label>
              <input className="nombre" value={me.name} maxLength={14} autoComplete="off" placeholder="Tu nombre" aria-label="Tu nombre" onChange={(e) => { setMe({ ...me, name: e.target.value }); setError(''); }} />
              {oops}
              <button className="btn" disabled={busy}>{linkCode && code.length === 4 ? `Entrar a la sala ${code}` : 'Empezar'}</button>
              {!session?.me && <button type="button" className="suave" onClick={() => setTv(true)}><Tele /> Esta pantalla es la TV</button>}
            </form>
          )}
          <p className="credit">Creado por Alejandro<small>© 2026 Alejandro. Todos los derechos reservados.</small></p>
        </div>
      </main>
    );
  }
  // iPhone solo saca el teclado si se pide dentro del mismo toque.
  const typeCode = () => { tap(); flushSync(() => { setCode(''); setError(''); steps.go('codigo', true); }); document.querySelector<HTMLInputElement>('.clave input')?.focus({ preventScroll: true }); };
  return (
    <main className={`hogar piel ${who ? 'connav' : ''}`} onScroll={(e) => e.currentTarget.scrollTo(0, 0)}>
      <Backdrop tone="anil" bar={SUN} />
      <Escena face={my} corner={<Help light />} signal={steps.step === 'inicio' && signal}><Logo live={fresh()} /></Escena>
      {steps.step !== 'inicio' && signal}
      <div className="abajo">
        {linkCode && code === linkCode && steps.step === 'inicio' ? (
          <><button className="btn grande brilla" disabled={busy} onClick={() => { tap(); void go('unirse'); }}>{busy ? 'Entrando…' : `Entrar a ${code}`}</button><button className="suave" onClick={() => { invited = false; setCode(''); setError(''); forget(); }}>Ahora no</button></>
        ) : (
          <div className="salir"><button className="btn grande brilla jugar" onClick={() => { tap(); setError(''); steps.go('juego'); }}><Jugar /> Jugar</button>
            <button className="btn blanco teclado" onClick={typeCode}><Boleto />Código</button></div>
        )}
        {steps.step === 'inicio' && oops}
        <Cartelera />
        {who && <Friends />}
      </div>
      {social && <social.PushTip />}
      <Nav at={view ? 'chats' : sheet === 'amigos' || sheet === 'perfil' ? sheet : 'jugar'} />
      {steps.step === 'juego' && <Step key="juego" title="¿A qué jugamos?" way={steps.way} back={steps.back}><PickGame value={game.get()} pick={(g) => steps.go(g === 'basta' ? 'letras' : g === 'impostor' ? 'rondas' : g === 'domino' ? 'puntos' : g === 'cuadrado' ? 'cuadrados' : g === 'parchis' ? 'fichas' : g === 'damas' || g === 'ajedrez' ? 'reloj' : 'tema')} /></Step>}
      {steps.step === 'letras' && <Step key="letras" title="¿Cuántas letras?" way={steps.way} back={steps.back}><PickLetters value={letters.get()} busy={busy} pick={() => void go('crear')} />{oops}</Step>}
      {steps.step === 'rondas' && <Step key="rondas" title="¿Cuántas rondas?" way={steps.way} back={steps.back}><PickRounds value={rounds.get()} busy={busy} pick={() => void go('crear')} />{oops}</Step>}
      {steps.step === 'cuadrados' && <Step key="cuadrados" title="¿Cuántos cuadrados?" way={steps.way} back={steps.back}><PickSquares value={squares.get()} busy={busy} pick={() => void go('crear')} />{oops}</Step>}
      {steps.step === 'fichas' && <Step key="fichas" title="¿Cuántas fichas?" way={steps.way} back={steps.back}><PickTokens value={tokens.get()} dice={dice.get()} busy={busy} pick={() => void go('crear')} />{oops}</Step>}
      {steps.step === 'reloj' && <Step key="reloj" title="¿Con qué reloj?" way={steps.way} back={steps.back}><PickClock game={game.get()} value={clocks.get(game.get())} busy={busy} pick={() => void go('crear')} />{oops}</Step>}
      {steps.step === 'puntos' && <Step key="puntos" title="¿A cuántos puntos?" way={steps.way} back={steps.back}><PickGoal value={goal.get()} busy={busy} pick={() => void go('crear')} />{oops}</Step>}
      {steps.step === 'tema' && <Step key="tema" title="¿De qué jugamos?" way={steps.way} back={steps.back} at={1} of={2}><PickPack value={pack.get()} pick={() => steps.go('rato')} /></Step>}
      {steps.step === 'rato' && <Step key="rato" title="¿Cuánto rato?" way={steps.way} back={steps.back} at={2} of={2}><PickTime value={minutes.get()} busy={busy} pick={() => void go('crear')} />{oops}</Step>}
      {steps.step === 'codigo' && (
        <Step key="codigo" title="Código de la sala" way={steps.way} back={steps.back} quiet>
          <form className="clave" onSubmit={(e) => { e.preventDefault(); void go('unirse'); }}>
            <div className="asoma"><Cotorra mood={error ? 'susto' : busy ? 'feliz' : 'pilla'} look={[code.length * 0.6 - 0.9, 1]} /></div>
            <Code value={code} set={(v) => { setCode(v); setError(''); if (v.length === 4) void go('unirse', v); }} auto />{oops}
          </form>
        </Step>
      )}
    </main>
  );
}
