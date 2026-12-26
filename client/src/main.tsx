import '@fontsource-variable/fredoka/index.css';
import '@fontsource-variable/nunito/index.css';
import '@fontsource/shrikhand/index.css';
import './style.css';
import './social.css';
import './piel.css';
import { report, watchScreen } from './fallos.ts';
import { Component, useEffect, useRef, useState, type ComponentType, type ReactNode } from 'react';
import { createRoot } from 'react-dom/client';
import type { RoomView } from '../../shared/types.ts';
import { Listo } from './Iconos.tsx';
import { quit, useRoom } from './net.ts';
import { boot, useAccount } from './cuenta.ts';
import { bootChat } from './chat.ts';
import { Backdrop } from './Fondo.tsx';
import { Home } from './Hogar.tsx';
import { Social } from './Social.tsx';
import { Sure } from './sure.tsx';
import { morph } from './transicion.ts';
import ave from './ave.svg';

type Screen = 'carga' | 'vuelve' | 'inicio' | 'sala' | 'juego';
/** La sala y el juego van aparte: el inicio abre antes, y ellos se van trayendo mientras tanto. */
const parts: Partial<Record<Screen, ComponentType<{ r: RoomView }>>> = {};
const bring: Partial<Record<Screen, () => Promise<void>>> = {
  sala: () => import('./Sala.tsx').then((m) => { parts.sala = m.Lobby; }),
  juego: () => import('./Juego.tsx').then((m) => { parts.juego = m.Game; }),
};
const ready = (s: Screen) => !bring[s] || !!parts[s];

const params = new URLSearchParams(location.search);
/** Pantalla de arranque: la misma que pinta el navegador antes de cargar nada. */
function Boot({ text, exit }: { text?: string; exit?: string }) {
  const [slow, setSlow] = useState(false);
  useEffect(() => { const t = setTimeout(() => setSlow(true), 3500); return () => clearTimeout(t); }, []);
  return (
    <main className="boot piel">
      <Backdrop tone="mango" />
      <img src={ave} alt="" />
      {text && <p>{text}</p>}
      {exit && slow && <button className="btn noche" onClick={quit}>{exit}</button>}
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
  return <div className={`signal ${state}`} role="status">{state === 'lost' ? <><i />Sin señal, reconectando…</> : <><Listo />¡De vuelta!</>}</div>;
}

function App() {
  const { room, online, restoring } = useRoom();
  const { session } = useAccount();
  // La entrada espera un momento a saber si ya hay una cuenta abierta: así no parpadea.
  const [patient, setPatient] = useState(!params.has('tv'));
  useEffect(() => { const t = setTimeout(() => setPatient(false), 4000); return () => clearTimeout(t); }, []);
  const next: Screen = restoring && !room ? 'vuelve' : !room ? (!session && patient ? 'carga' : 'inicio') : room.phase === 'lobby' ? 'sala' : 'juego';
  // La pantalla de ahora se queda como está hasta que la siguiente está lista para entrar.
  const [screen, setScreen] = useState<Screen>(ready(next) ? next : 'carga');
  const latest = useRef(next);
  latest.current = next;
  const kept = useRef(room);
  if (screen === next) kept.current = room;
  const r = kept.current;
  useEffect(() => {
    if (screen === next) return;
    let live = true;
    let t: ReturnType<typeof setTimeout>;
    const turn = () => { if (live) morph(screen === 'carga' && next === 'inicio' ? 'nace' : 'cambia', () => { if (ready(latest.current)) setScreen(latest.current); }, 'rato'); };
    const load = () => void bring[next]!().then(turn, () => { if (live) t = setTimeout(load, 1500); });
    if (ready(next)) turn(); else load();
    return () => { live = false; clearTimeout(t); };
  }, [screen, next]);
  const Part = parts[screen];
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
      {Part && r ? <Part key={screen === 'sala' ? r.code : screen} r={r} /> : screen === 'inicio' ? <Home /> : screen === 'vuelve' ? <Boot text="Volviendo a la sala…" exit="Salir de esa sala" /> : <Boot />}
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
    return <main className="boot piel"><img src={ave} alt="" /><p>Un momento, volviendo a la partida…</p><button className="btn noche" onClick={() => location.reload()}>Volver ahora</button></main>;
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
// Quien no sabe separar en flex (antes de 2020, muchas Smart TV) recibe además unos márgenes.
const probe = document.createElement('div');
probe.style.cssText = 'position:absolute;display:flex;flex-direction:column;row-gap:1px';
probe.append(document.createElement('i'), document.createElement('i'));
document.body.append(probe);
if (!probe.scrollHeight) { document.documentElement.classList.add('viejo'); void import('./viejo.css').catch(() => {}); }
probe.remove();
// Tras publicar una versión nueva, las piezas de la anterior ya no están: se vuelve a cargar la página una vez.
addEventListener('vite:preloadError', (e) => {
  let last = 0;
  try { last = Number(sessionStorage.getItem('piezas')); sessionStorage.setItem('piezas', String(Date.now())); } catch { return; }
  if (Date.now() - last > 20_000) { e.preventDefault(); location.reload(); }
});
// Se espera a las letras (un segundo como mucho) para que el nombre no cambie de forma a la vista.
const letters = ['400 1em Shrikhand', '600 1em "Fredoka Variable"', '700 1em "Nunito Variable"'].map((f) => document.fonts?.load(f));
void Promise.race([Promise.all(letters).catch(() => {}), new Promise((ok) => setTimeout(ok, 1000))])
  .then(() => { createRoot(document.getElementById('root')!).render(<Rescue><App /></Rescue>); setTimeout(() => { for (const get of Object.values(bring)) void get().catch(() => {}); }, 300); });
