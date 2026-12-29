import { useEffect, useState, useSyncExternalStore } from 'react';
import { io } from 'socket.io-client';
import { CLOCKS, GAMES, GOALS, LETTERS, PACKS, ROUNDS, SQUARES, type Action, type Game, type Pack, type RoomView } from '../../shared/types.ts';
import { sure, tell } from './sure.tsx';

export const socket = io({ reconnectionDelay: 400, reconnectionDelayMax: 2000, timeout: 8000 });
/**
 * Con la señal a medias un intento puede quedarse colgado, y al pasar de wifi a datos la conexión vieja muere sin avisar.
 * Los primeros intentos se sueltan pronto y los siguientes esperan más, por si la red es lenta de verdad.
 */
socket.io.on('reconnect_attempt', (n) => socket.io.timeout(Math.min(2000 + n * 2000, 15_000)));
let heard = Date.now();
const hear = () => { heard = Date.now(); };
let word = Date.now();
/** La última vez que se supo algo del servidor. */
export const lastWord = () => word;
socket.io.on('open', () => { hear(); socket.io.engine.on('packet', () => { hear(); word = Date.now(); }); });
document.addEventListener('visibilitychange', hear);
// El servidor habla como mucho cada 10 segundos: si calla más, esa conexión ya no sirve.
setInterval(() => {
  if (document.hidden || socket.io.engine?.readyState !== 'open' || Date.now() - heard < (socket.connected ? 13_000 : 5000)) return;
  hear();
  socket.disconnect().connect();
}, 1000);

/**
 * El alojamiento se duerme cuando nadie juega y tarda casi un minuto en despertar. Si al abrir hay internet pero no contesta
 * nuestro servidor, es eso y no falta de señal.
 */
let asleep = false;
const watchers = new Set<() => void>();
const doze = (v: boolean) => { if (v === asleep) return; asleep = v; watchers.forEach((f) => f()); };
export const useAsleep = () => useSyncExternalStore((f) => { watchers.add(f); return () => { watchers.delete(f); }; }, () => asleep);
let met = false;
socket.on('connect', () => { met = true; doze(false); });
async function listen() {
  if (met) return;
  const said = await Promise.race([
    fetch('/salud', { cache: 'no-store', headers: { Accept: 'text/html' } }).then((r) => r.text(), () => 'sin red'),
    new Promise<string>((ok) => setTimeout(ok, 3500, 'nada')),
  ]);
  if (met) return;
  doze(said !== 'ok' && said !== 'sin red' && navigator.onLine);
  setTimeout(listen, 2500);
}
setTimeout(listen, 1600);
/** Mientras despierta, un toque no falla: espera a que abra los ojos. */
const awake = () => new Promise<void>((ok) => { if (!asleep || socket.connected) return ok(); socket.once('connect', ok); setTimeout(ok, 75_000); });

const read = (k: string) => { try { return localStorage.getItem(k); } catch { return null; } };
const write = (k: string, v: string | null) => {
  try { if (v === null) localStorage.removeItem(k); else localStorage.setItem(k, v); } catch { /* modo privado */ }
};

export interface Seat { code: string; token?: string }
export const seat = {
  get: (): Seat | null => { try { return JSON.parse(read('sala') ?? 'null'); } catch { return null; } },
  set: (s: Seat | null) => write('sala', s && JSON.stringify(s)),
};
export const profile = {
  get: (): { name: string; photo: string | null } => {
    try { return { name: '', photo: null, ...JSON.parse(read('perfil') ?? '{}') }; } catch { return { name: '', photo: null }; }
  },
  set: (p: { name: string; photo: string | null }) => write('perfil', JSON.stringify(p)),
};
/** La última cuenta abierta aquí. Con ella se pinta el inicio al momento; si ya no es esa, el servidor lo dice enseguida. */
export const lastMe = ((): { id: string; photo: number; name: string } | null => {
  const [id, photo, ...name] = (read('cuenta') ?? '').split(':');
  return id ? { id, photo: Number(photo) || 0, name: name.join(':') } : null;
})();
/** Lo que esta persona escogió la última vez: a qué se juega, el tema, los minutos y las letras. Con eso se crean sus salas. */
export const game = {
  get: (): Game => { const g = read('juego') as Game; return g && g in GAMES ? g : 'preguntas'; },
  set: (g: Game) => write('juego', g),
};
/** Cuántas letras, cuántas rondas y el reloj solo se tocan en la sala. Sin tocarlos, el cero: sin límite y sin reloj. */
export const letters = {
  get: (): number => { const n = Number(read('basta-letras')); return LETTERS.includes(n) ? n : 0; },
  set: (n: number) => write('basta-letras', String(n)),
};
export const rounds = {
  get: (): number => { const n = Number(read('impostor-rondas')); return ROUNDS.includes(n) ? n : 0; },
  set: (n: number) => write('impostor-rondas', String(n)),
};
export const goal = {
  get: (): number => { const n = Number(read('puntos')); return GOALS.includes(n) ? n : 100; },
  set: (n: number) => write('puntos', String(n)),
};
export const squares = {
  get: (): number => { const n = Number(read('cuadrados')); return SQUARES.includes(n) ? n : 1; },
  set: (n: number) => write('cuadrados', String(n)),
};
/** El parchís: con cuántas fichas y con cuántos dados. */
export const tokens = {
  get: (): number => (read('fichas') === '2' ? 2 : 4),
  set: (n: number) => write('fichas', String(n)),
};
export const dice = {
  get: (): number => (read('dados') === '1' ? 1 : 2),
  set: (n: number) => write('dados', String(n)),
};
/** Damas y ajedrez: los minutos de cada quien, que cada juego recuerda los suyos, y en las damas el tablero y si se sopla. */
export const clocks = {
  get: (g: Game): number => { const n = read(`crono-${g}`); return n && n in CLOCKS ? Number(n) : 0; },
  set: (g: Game, n: number) => write(`crono-${g}`, String(n)),
};
export const board = {
  get: (): 8 | 10 => (read('tablero') === '10' ? 10 : 8),
  set: (n: number) => write('tablero', String(n)),
};
export const blows = {
  get: (): boolean => read('soplar') === '1',
  set: (on: boolean) => write('soplar', on ? '1' : '0'),
};
export const pack = {
  get: (): Pack => { const p = read('paquete') as Pack; return p && p in PACKS ? p : 'mundo'; },
  set: (p: Pack) => write('paquete', p),
};
export const minutes = {
  get: (): number => { const m = Number(read('minutos')); return [15, 30, 45, 60].includes(m) ? m : 45; },
  set: (m: number) => write('minutos', String(m)),
};
/** La partida en vivo que se está mirando, o que trae el enlace. Mirar no ocupa sitio: no se guarda, va en la dirección. */
let eye = (() => {
  const q = new URLSearchParams(location.search);
  let id = q.get('vivo') ?? '';
  // Fue a Google a entrar con su cuenta desde una partida en vivo: vuelve a la misma.
  try { if (q.has('cuenta')) id ||= sessionStorage.getItem('mirando') ?? ''; sessionStorage.removeItem('mirando'); } catch { /* modo privado */ }
  return (/^[a-z0-9]{8}$/.exec(id) ?? [''])[0];
})();
export const mirando = () => eye;
/** Antes de salir hacia Google. */
export const holdEye = () => { try { if (eye) sessionStorage.setItem('mirando', eye); } catch { /* modo privado */ } };
const at = (path: string) => { if (location.pathname + location.search !== path) history.replaceState(history.state, '', path); };
let over = (_why: string) => {};
/** Ya no se puede mirar: se acabó, la cerraron o el enlace es viejo. Lo pone `vivo.ts`. */
export const onOver = (f: (why: string) => void) => { over = f; };
const used = (): string[] => { try { return JSON.parse(read('usadas') ?? '[]'); } catch { return []; } };
socket.on('respaldo', (copy: string) => write('respaldo', copy));
socket.on('disconnect', (why) => { if (why === 'io server disconnect') socket.connect(); });
/** En la dirección vieja ya no se juega (server/sitio.ts): se suelta lo que este aparato guardó para abrir sin señal y se vuelve a cargar, que ahí ya hay otra pantalla. */
socket.on('mudanza', () => {
  socket.disconnect();
  const go = () => location.reload();
  if (window.caches) caches.keys().then((all) => Promise.all(all.map((k) => caches.delete(k)))).then(go, go); else go();
});
socket.on('usadas', (ids: string[]) => write('usadas', JSON.stringify([...new Set([...used(), ...ids])].slice(-1500))));

/** Por qué la sala ya no cuenta con alguien: se fue, tardó demasiado en volver, le sacaron o, sin estar jugando, su sitio ya no está. */
type Why = 'sale' | 'tiempo' | 'sacado' | 'fuera';
type Reply = { ok: boolean; tree?: boolean; code?: string; token?: string; error?: string; gone?: boolean; why?: Why; login?: boolean };
export async function enter(event: 'crear' | 'unirse' | 'volver' | 'tv' | 'mirar', data: object): Promise<Reply> {
  await awake();
  await farewell();
  if ([(data as { code?: string }).code, (data as { id?: string }).id].includes(left)) left = '';
  try {
    const r: Reply = await socket.timeout(12000).emitWithAck(event, {
      ...data, ...(event === 'crear' ? { game: game.get(), pack: pack.get(), minutes: minutes.get(), letters: letters.get(), rounds: rounds.get(), goal: goal.get(), squares: squares.get(), tokens: tokens.get(), dice: dice.get(), clock: clocks.get(game.get()), size: board.get(), blow: blows.get() } : event === 'mirar' ? {} : { backup: read('respaldo') }), ...(event === 'crear' || event === 'unirse' ? { used: used() } : {}), ...(event === 'volver' ? { photo: profile.get().photo } : {}),
    });
    if (leaving) return r;
    if (r.ok && r.token) seat.set({ code: r.code!, token: r.token });
    if (r.ok) { eye = event === 'mirar' ? (data as { id: string }).id : ''; if (eye) at(`/vivo/${eye}`); else if (/^\/vivo\/|\?vivo=/.test(location.pathname + location.search)) at('/'); }
    if (r.ok && event !== 'tv' && event !== 'mirar') { own = r.token ?? (data as Seat).token!; if (bye?.code === r.code) part(null); }
    if (r.tree) return { ok: false, error: 'No existe esa sala. Revisa el código.' };
    if (r.ok && event === 'tv') seat.set({ code: r.code! });
    if (r.ok) { joined = true; again(); mail(); }
    return r;
  } catch {
    return { ok: false, error: 'No hay conexión con el juego. Prueba otra vez.' };
  }
}

/**
 * Un toque no se pierde por mala señal: si el servidor no confirma, se repite al volver la conexión,
 * mientras siga siendo el mismo momento de la partida. El servidor ignora los repetidos.
 */
let joined = false;
let moment = '';
let held: { a: Action; at: string; left: number } | null = null;
const momentOf = (r: RoomView) => [r.code, r.phase, r.turn?.n, r.move?.count, r.mini?.round, r.mini?.step, r.mini?.holder, r.tie?.round, r.basta?.key, r.basta?.at, r.basta?.sudden?.round, r.impostor?.key, r.impostor?.clues.length, r.domino?.key, r.domino?.n, r.cuadrado?.key, r.parchis?.key, r.parchis?.n, r.parchis?.turn, r.duelo?.key, r.duelo?.n].join();
const once = new Set(['start', 'pause', 'skip', 'annul', 'last', 'finish', 'kick', 'again', 'swap', 'gesture']);
function push() {
  const h = held;
  if (!h || !h.left--) return;
  socket.timeout(2500).emit('accion', h.a, (err: unknown) => {
    if (held !== h) return;
    if (err) again(); else held = null;
  });
}
function again() {
  if (!held || !joined || !socket.connected) return;
  if (held.at === moment) push(); else held = null;
}
export const act = (a: Action) => {
  if (once.has(a.type)) return void socket.emit('accion', a);
  held = { a, at: moment, left: 6 };
  if (joined && socket.connected) push();
};
socket.on('disconnect', () => { joined = false; });

/** Lo que se va escribiendo en ¡Basta!. Sale unas pocas veces por segundo y siempre entero: si uno se pierde, el siguiente lo trae todo. */
let sheet: { key: number; words: string[] } | null = null;
let post: ReturnType<typeof setTimeout> | undefined;
let posted = 0;
function mail() {
  clearTimeout(post);
  post = undefined;
  if (!sheet || !joined || !socket.connected) return;
  posted = Date.now();
  socket.emit('borrador', sheet);
}
/** `now`: es lo último, no puede esperar. */
export const draft = (key: number, words: string[], now = false) => {
  sheet = { key, words };
  if (now) mail(); else post ??= setTimeout(mail, Math.max(0, 260 - (Date.now() - posted)));
};
/** También se guarda aquí, por casillas: si el móvil se recarga sin señal o el servidor se cae, lo escrito vuelve a su sitio. */
export const keepSheet = (id: string, words: Record<string, string>) => write('hoja', JSON.stringify({ id, words }));
export const keptSheet = (id: string): Record<string, string> => { try { const s = JSON.parse(read('hoja') ?? '{}'); return (s.id === id && s.words) || {}; } catch { return {}; } };
export const react = (emoji: string) => socket.emit('reaccion', { emoji });
let leaving = false;
/** Hay algo que una recarga cortaría: se está hablando en un chat o, con `room`, también en la sala. Lo pone `microfono.ts`. */
let stays = (_room = false) => false;
export const stayWhile = (f: typeof stays) => { stays = f; };
export const voices = () => stays(true);
/** La sala que se acaba de dejar sin recargar: lo que llegue de ella ya no cuenta. */
let left = '';
let empty = () => {};
/** Se dejó la sala sin recargar: lo que quedaba a medias de ella no se manda a la siguiente. */
const drop = () => { joined = false; held = null; sheet = null; clearTimeout(post); post = undefined; };

/**
 * La despedida de una sala. Hasta que el servidor la reciba, a quienes siguen jugando se les queda esperando a alguien que no va a volver:
 * se guarda aquí y, si no había señal, sale en cuanto la haya, aunque la página se haya recargado entre medias.
 */
let bye: Seat | null = (() => { try { return JSON.parse(read('adios') ?? 'null'); } catch { return null; } })();
const part = (s: Seat | null) => { bye = s; write('adios', s && JSON.stringify(s)); };
let parting: Promise<void> | null = null;
const farewell = () => (parting ??= (async () => {
  for (let s = bye; s; s = bye) {
    try { await socket.timeout(5000).emitWithAck('salir', s); } catch { return; }
    if (bye === s) part(null);
  }
})().finally(() => { parting = null; }));
/** El puesto con el que está esta pestaña. El guardado es de todas: otra puede haber entrado ya en otra sala. */
let own = '';
const forget = (token = own) => { if (seat.get()?.token === token) seat.set(null); };
/** Deja la sala. Antes de recargar se espera un momento a que el servidor lo sepa. */
export const goodbye = async () => {
  const s = seat.get();
  seat.set(null); write('respaldo', null);
  if (!s?.token) return void socket.emit('salir');
  part(s);
  await Promise.race([farewell(), new Promise((ok) => setTimeout(ok, 1200))]);
};
export const quit = async () => {
  if (eye) { left = eye; eye = ''; socket.emit('salir'); drop(); at('/'); empty(); return; }
  const s = seat.get(), tv = !!s && !s.token;
  leaving = tv || !stays();
  const told = goodbye();
  if (leaving) { await told; location.href = tv ? '/?tv' : '/'; return; }
  drop();
  left = s?.code ?? '';
  empty();
};
/** Lo último que se sabe de la sala. */
let last: RoomView | null = null;
export const roomNow = () => last;
/** Llegó una sala de un juego que esta página no conoce: es de antes de que existiera. Lo pone `version.ts`. */
let strange = () => {};
export const onStrange = (f: () => void) => { strange = f; };
/**
 * Antes de dejar la sala se pregunta. A media partida, irse es perderla, y se dice; cuando ya acabó no se pierde nada y no se pregunta.
 * `other`: es para entrar en otra.
 */
export const askLeave = async (other = false) => {
  if (!seat.get()?.token || last?.phase === 'podium') return true;
  if (last?.stake) return sure('¿Abandonar la partida?', 'Abandonar', true, 'Cuenta como derrota');
  return other ? sure('¿Salir de esta sala para entrar en la otra?', 'Cambiar de sala') : sure('¿Salir de la sala?', 'Salir', true);
};

/** Diferencia entre el reloj del servidor y el de este aparato. */
let offset = 0;
export const serverNow = () => Date.now() + offset;

export function useRoom() {
  const [room, setRoom] = useState<RoomView | null>(null);
  const [online, setOnline] = useState(socket.connected);
  const [restoring, setRestoring] = useState(!!seat.get() || !!eye);

  useEffect(() => {
    let fresh = Date.now();
    empty = () => { last = null; setRoom(null); };
    const state = (r: RoomView) => { if (r.code === left) return; if (!(r.game in GAMES)) return strange(); last = r; fresh = Date.now(); offset = r.now - Date.now(); moment = momentOf(r); if (r.phase === 'lobby' || r.phase === 'podium') write('hoja', null); setRoom(r); };
    /** La sala sigue, pero ya sin esta persona: se le dice por qué y, si puede entrar otra vez, se le ofrece. Quien se fue porque quiso ya lo sabe. */
    const out = async (code: string, why?: Why) => {
      if (why === 'sacado') return void tell('Te sacaron de la sala');
      // Con el enlace de otra sala delante, la de antes ya da igual.
      const link = new URLSearchParams(location.search).get('sala')?.toUpperCase();
      if ((why !== 'tiempo' && why !== 'fuera') || (link && link !== code)) return;
      if (!(await sure(why === 'tiempo' ? 'Perdiste la partida' : 'La sala siguió sin ti', 'Volver a la sala', false, 'Estuviste demasiado rato fuera', 'Ir al inicio'))) return;
      const { name, photo } = profile.get(), r = await enter('unirse', { code, name, photo });
      if (!r.ok) void tell(r.error!);
    };
    let run = 0;
    const connect = async () => {
      setOnline(true);
      void farewell();
      const mine = ++run;
      const s = seat.get();
      // Solo se abandona la sala si el servidor dice que ya no existe; con mala señal se insiste.
      while (s && mine === run && socket.connected) {
        const r = await enter(s.token ? 'volver' : 'tv', s);
        if (mine !== run) return;
        if (r.ok) break;
        if (r.gone) { if (s.token) forget(s.token); else seat.set(null); empty(); void out(s.code, r.why); break; }
        await new Promise((ok) => setTimeout(ok, 1200));
      }
      // Mirando: si el servidor acaba de reiniciarse, la sala revive cuando vuelve la primera persona que jugaba. Se insiste un rato.
      const since = Date.now(), had = !!last?.mira;
      while (eye && !joined && mine === run && socket.connected) {
        const id = eye, r = await enter('mirar', { id });
        if (mine !== run || r.ok || eye !== id) break;
        if (r.gone && !(had && Date.now() - since < 25_000)) { eye = ''; at('/'); over(r.error!); empty(); break; }
        await new Promise((ok) => setTimeout(ok, 1500));
      }
      if (mine === run) setRestoring(false);
    };
    // Al volver (desbloquear, venir de otra app, cambiar de red) la conexión puede estar muerta sin saberlo, se esté en una sala o en los chats.
    let asking = false;
    const wake = async () => {
      if (document.hidden || asking) return;
      if (!socket.connected) return void socket.connect();
      asking = true;
      try {
        const r: Reply = await socket.timeout(3000).emitWithAck('sincronizar', {});
        if (!r.ok && (seat.get() || eye)) { joined = false; void connect(); }
      } catch {
        if (socket.connected) socket.disconnect().connect();
      }
      asking = false;
    };
    // Si lleva un rato sin noticias, pregunta: un mensaje perdido no deja a nadie en una pantalla vieja.
    const ask = setInterval(() => {
      if (document.hidden || !joined || !socket.connected || Date.now() - fresh < 10_000) return;
      fresh = Date.now();
      socket.timeout(8000).emit('sincronizar', {}, (err: unknown, r: Reply) => { if (!err && !r.ok && joined) { if (eye) joined = false; void connect(); } });
    }, 2000);
    // Tráfico regular para que el alojamiento gratis no duerma el servidor.
    const stir = setInterval(() => { if (seat.get() || stays()) fetch('/salud').catch(() => {}); }, 4 * 60_000);
    const disconnect = () => setOnline(false);
    const kicked = ({ why }: { why?: Why } = {}) => { const code = last?.code; drop(); forget(); empty(); if (code) void out(code, why ?? 'sacado'); };
    const fin = () => { if (!eye) return; eye = ''; drop(); at('/'); over('Se acabó la transmisión'); empty(); };
    socket.on('estado', state).on('connect', connect).on('disconnect', disconnect).on('expulsado', kicked).on('vivo:fin', fin);
    document.addEventListener('visibilitychange', wake);
    window.addEventListener('pageshow', wake);
    window.addEventListener('online', wake);
    if (socket.connected) void connect();
    return () => {
      clearInterval(stir); clearInterval(ask);
      document.removeEventListener('visibilitychange', wake);
      window.removeEventListener('pageshow', wake);
      window.removeEventListener('online', wake);
      socket.off('estado', state).off('connect', connect).off('disconnect', disconnect).off('expulsado', kicked).off('vivo:fin', fin);
    };
  }, []);
  return { room, online, restoring };
}
