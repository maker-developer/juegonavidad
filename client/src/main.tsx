import '@fontsource-variable/fredoka/index.css';
import '@fontsource-variable/nunito/index.css';
import '@fontsource/shrikhand/index.css';
// Todos los estilos van juntos y en este orden: en una misma pantalla manda el que llega después. Lo que va aparte es el código.
import './style.css';
import './social.css';
import './piel.css';
import './hoja.css';
import './dados.css';
import './casillas.css';
import './emociones.css';
import './plena.css';
import './piezas.css';
import './chat.css';
import './pasos.css';
import './reglas.css';
import './hogar.css';
import './horno.css';
import './microfono.css';
import './charla.css';
import './vivo.css';
import { report, watchScreen } from './fallos.ts';
import { Component, useEffect, useRef, useState, type ComponentType, type ReactNode } from 'react';
import { createRoot } from 'react-dom/client';
import type { RoomView } from '../../shared/types.ts';
import { Listo } from './Iconos.tsx';
import { lastMe, mirando, quit, seat, useAsleep, useRoom } from './net.ts';
import { boot } from './cuenta.ts';
import { bringSocial, useSocial } from './aparte.ts';
import { bootChat, joinFrom } from './chat.ts';
import { Backdrop } from './Fondo.tsx';
import { bringTable, cradle } from './Escena.tsx';
import { Home } from './Hogar.tsx';
import { Sure } from './sure.tsx';
import { calm, morph } from './transicion.ts';
import { fresh } from './version.ts';
import { EnVivo } from './Vivo.tsx';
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
/** Se abrió el enlace de una sala con el sitio puesto en otra: primero se vuelve a la suya y allí se le pregunta. */
let link = seat.get()?.token && !params.has('tv') ? (params.get('sala') ?? '').toUpperCase() : '';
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

/** El aviso de que se fue la señal o el servidor despierta. Un corte de un segundo no se anuncia: solo asusta. */
function useSignal(online: boolean, asleep: boolean) {
  const dozed = useRef(false);
  if (asleep) dozed.current = true;
  const [state, set] = useState<'' | 'lost' | 'back'>('');
  useEffect(() => {
    if (!online) { const t = setTimeout(() => set('lost'), 900); return () => clearTimeout(t); }
    set((s) => (s === 'lost' ? 'back' : ''));
    const t = setTimeout(() => set(''), 1600);
    return () => clearTimeout(t);
  }, [online]);
  if (!state) return null;
  return <div className={`signal ${state}`} role="status">{state === 'lost' ? <><i />{asleep ? 'Despertando al Sabichoso…' : 'Sin señal, reconectando…'}</> : <><Listo />{dozed.current ? '¡Buenos días!' : '¡De vuelta!'}</>}</div>;
}

function App() {
  const { room, online, restoring } = useRoom();
  const asleep = useAsleep();
  const social = useSocial();
  // Al abrir, la conexión tarda un momento: eso todavía no es quedarse sin señal.
  const [patient, setPatient] = useState(!params.has('tv'));
  useEffect(() => { const t = setTimeout(() => setPatient(false), 4000); return () => clearTimeout(t); }, []);
  const signal = useSignal(online || (!room && !asleep && (restoring || patient)), asleep);
  const next: Screen = restoring && !room ? 'vuelve' : !room ? 'inicio' : room.phase === 'lobby' ? 'sala' : 'juego';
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
    // Lo último que se tocó en el inicio se convierte en su botón de la sala.
    const last = room?.game === 'basta' ? 'letras' : room?.game === 'impostor' ? 'rondas' : room?.game === 'domino' ? 'puntos' : room?.game === 'cuadrado' ? 'cuadrados' : room?.game === 'parchis' ? 'fichas' : room?.game === 'damas' || room?.game === 'ajedrez' ? 'reloj' : 'rato';
    const turn = () => { if (live) morph('cambia', () => { if (ready(latest.current)) setScreen(latest.current); }, last); };
    const load = () => void bring[next]!().then(turn, () => { if (live) t = setTimeout(load, 1500); });
    if (ready(next)) turn(); else load();
    return () => { live = false; clearTimeout(t); };
  }, [screen, next]);
  useEffect(() => {
    if (!link || restoring) return;
    const to = link;
    link = '';
    // Si la suya ya no existe, el enlace es cosa del inicio.
    if (room?.me) { history.replaceState(null, '', '/'); if (to !== room.code) void joinFrom(to); }
  }, [restoring, !!room]);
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
      {screen !== 'inicio' && signal}
      {Part && r ? <Part key={screen === 'sala' ? r.code : screen} r={r} /> : screen === 'inicio' ? <Home signal={signal} /> : screen === 'vuelve' ? <Boot text={mirando() ? 'Entrando a mirar…' : 'Volviendo a la sala…'} exit={mirando() ? 'Ir al inicio' : 'Salir de esa sala'} /> : <Boot />}
      <EnVivo r={room} />
      {social && <social.Social r={room} />}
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
    if (Date.now() - last > 15000) setTimeout(fresh, 600);
  }
  render() {
    if (!this.state.broken) return this.props.children;
    return <main className="boot piel"><img src={ave} alt="" /><p>Un momento, volviendo a la partida…</p><button className="btn noche" onClick={() => location.reload()}>Volver ahora</button></main>;
  }
}

watchScreen(() => [params.has('tv') ? 'tv' : 'movil', document.querySelector('.stage')?.className.match(/ph-\w+/)?.[0] ?? document.querySelector('main')?.className ?? '', document.querySelector('.chatapp') ? 'chat' : document.querySelector('.sheet[open]') ? 'hoja' : '', `${innerWidth}x${innerHeight}`].filter(Boolean).join(' '));
if (!params.has('tv')) { boot(); bootChat(); }
// La franja del reloj sigue a lo que tiene justo debajo. Instalado en un iPhone no sale del theme-color sino del fondo de la página:
// aquí van siempre iguales, y basta con que cada pantalla diga el suyo.
const bar = document.querySelector('meta[name=theme-color]')!;
const dye = () => { document.documentElement.style.background = bar.getAttribute('content')!; };
new MutationObserver(dye).observe(bar, { attributes: true });
dye();
// Sellada como una app: dejar presionado o tocar muchas veces no selecciona, no copia, no arrastra y no hace zoom.
const field = (e: Event) => e.target instanceof Element && !!e.target.closest('input, textarea');
for (const type of ['contextmenu', 'selectstart', 'copy', 'cut', 'dragstart', 'dblclick']) document.addEventListener(type, (e) => { if (!field(e)) e.preventDefault(); });
for (const type of ['gesturestart', 'gesturechange']) document.addEventListener(type, (e) => e.preventDefault(), { passive: false });
// Con el dedo no se dibuja el recuadro del foco; con teclado o con el mando de la TV, sí.
const root = document.documentElement.classList;
root.toggle('dedo', matchMedia('(pointer: coarse)').matches);
addEventListener('pointerdown', () => root.add('dedo'), true);
addEventListener('keydown', (e) => { if (/^(Tab|Arrow)/.test(e.key)) root.remove('dedo'); }, true);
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
// Si lo que falla es la señal no se recarga, que se quedaría en blanco: la pieza se pide otra vez sola.
addEventListener('vite:preloadError', () => {
  let last = 0;
  try { last = Number(sessionStorage.getItem('piezas')); } catch { return; }
  if (Date.now() - last < 20_000) return;
  void fetch('/salud', { cache: 'no-store' }).then((r) => {
    if (!r.ok) return;
    sessionStorage.setItem('piezas', String(Date.now()));
    void fresh();
  }, () => {});
});
// Se espera a las letras de los títulos (un segundo como mucho) para que el nombre no cambie de forma a la vista.
const letters = ['400 1em Shrikhand', '600 1em "Fredoka Variable"'].map((f) => document.fonts?.load(f));
/** Los estilos se bajan sin tapar la cotorra del arranque (ver vite.config.ts) y aquí se ponen. Sin ellos no se pinta nada: si la señal falla, se vuelven a pedir. */
const dress = (l: HTMLLinkElement): Promise<void> => new Promise((ok) => {
  l.onload = () => { if (l.sheet) ok(); };
  l.onerror = () => setTimeout(() => { const next = l.cloneNode() as HTMLLinkElement; l.replaceWith(next); void dress(next).then(ok); }, 1500);
  l.rel = 'stylesheet';
});
const styles = [...document.querySelectorAll<HTMLLinkElement>('link[data-estilos]')].map(dress);
const wait = (ms: number) => new Promise<void>((ok) => setTimeout(ok, ms));
// Quien aún no tiene cuenta necesita ya el botón de entrar: se trae desde el principio.
// La mesa en 3D se prepara mientras se bajan las letras. Si tarda, el inicio sale sin ella y la cotorra la espera.
const table = seat.get() ? undefined : bringTable();
void Promise.all([...styles, Promise.race([Promise.all(letters).catch(() => {}), wait(1000)])]).then(() => Promise.race([table, wait(150)])).then(() => {
  const root = createRoot(document.getElementById('root')!);
  // La cotorra del arranque, la que ya estaba pintada, salta a la mesa, y su fondo se recoge y queda de pared.
  if (table) { cradle.leave(document.querySelector('.boot img')?.getBoundingClientRect()); if (!calm()) { document.documentElement.dataset.nace = ''; setTimeout(() => { delete document.documentElement.dataset.nace; }, 1700); } }
  root.render(<Rescue><App /></Rescue>);
  // Lo demás se trae mientras se mira el inicio.
  if (!params.has('tv')) setTimeout(() => void bringSocial(), lastMe ? 250 : 0);
  setTimeout(() => { void document.fonts?.load('700 1em "Nunito Variable"').catch(() => {}); for (const get of Object.values(bring)) void get().catch(() => {}); }, 600);
});
