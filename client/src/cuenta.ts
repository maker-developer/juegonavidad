import { useSyncExternalStore } from 'react';
import type { Notice, Session } from '../../shared/types.ts';
import { enter, profile, seat, socket } from './net.ts';

/** Lo que muestra la hoja de cuenta: la pestaña o el alias de alguien por agregar. */
export type Sheet = null | 'amigos' | 'perfil' | 'entrar';
interface State { session: Session | null; sheet: Sheet; notice: Notice | null; toast: string; version: number }
let state: State = { session: null, sheet: null, notice: null, toast: '', version: 0 };
const subs = new Set<() => void>();
const set = (s: Partial<State>) => { state = { ...state, ...s }; subs.forEach((f) => f()); };
export const useAccount = () => useSyncExternalStore((f) => { subs.add(f); return () => { subs.delete(f); }; }, () => state);
export const openSheet = (sheet: Sheet) => set({ sheet });

let clear: ReturnType<typeof setTimeout>;
export const toast = (text: string) => { set({ toast: text }); clearTimeout(clear); clear = setTimeout(() => set({ toast: '' }), 3800); };

type Answer = { ok: boolean; error?: string } & Record<string, any>;
export async function ask(event: string, data: object = {}): Promise<Answer> {
  try { return await socket.timeout(10_000).emitWithAck(event, data); } catch { return { ok: false, error: 'No hay conexión. Prueba otra vez.' }; }
}

const toData = async (url: string) => {
  const blob = await (await fetch(url)).blob();
  return new Promise<string>((ok, no) => { const f = new FileReader(); f.onload = () => ok(String(f.result)); f.onerror = no; f.readAsDataURL(blob); });
};

/** Cuenta y aparato se ponen de acuerdo: la cuenta manda; si está vacía, toma lo que ya había aquí. */
async function sync(s: Session) {
  const me = s.me;
  if (!me) return;
  const mine = profile.get();
  let owner = '';
  try { owner = localStorage.getItem('cuenta') ?? ''; } catch { /* modo privado */ }
  const mark = `${me.id}:${me.photo}:${me.name}`;
  if (owner === mark) return;
  if (me.fresh && !me.photo && (mine.photo || mine.name)) {
    const r = await ask('cuenta:guardar', { ...(mine.name ? { name: mine.name } : {}), ...(mine.photo ? { photo: mine.photo } : {}) });
    if (r.ok) { set({ session: { ...s, me: r.me } }); remember(r.me); }
    return;
  }
  const photo = me.photo ? await toData(`/cara/${me.id}?v=${me.photo}`).catch(() => mine.photo) : null;
  profile.set({ name: me.name, photo });
  remember(me);
  set({ version: state.version + 1 });
}
export const remember = (me: { id: string; photo: number; name: string } | null) => {
  try { if (me) localStorage.setItem('cuenta', `${me.id}:${me.photo}:${me.name}`); else localStorage.removeItem('cuenta'); } catch { /* modo privado */ }
};
export const refresh = async () => {
  try {
    const session: Session = await socket.timeout(10_000).emitWithAck('cuenta', {});
    set({ session });
    if (session.on) await sync(session);
  } catch { if (socket.connected) setTimeout(() => void refresh(), 3000); }
};
/** Para jugar hace falta entrar con una cuenta, y esta persona todavía no entró. */
export const mustLogin = (s: Session | null) => !!s?.on && !s.me && (s.google || s.mail);
export const setMe = (me: Session['me']) => { set({ session: { ...state.session!, me }, version: state.version + 1 }); remember(me); };
export const seen = () => set({ notice: null });

/** Tras entrar o salir, la conexión tiene que volver a presentarse. */
export const reconnect = () => { socket.disconnect().connect(); };

export function goToRoom(code: string) {
  if (seat.get()?.token) { socket.emit('salir'); seat.set(null); }
  location.href = `/?sala=${code}&ya`;
}
/** Abre una sala nueva y avisa a esa persona. */
export async function playWith(id: string, name: string) {
  const mine = profile.get();
  const r = seat.get() ? { ok: true } : await enter('crear', { name: mine.name || state.session?.me?.name, photo: mine.photo });
  if (!r.ok) return toast('error' in r && r.error ? r.error : 'No se pudo crear la sala');
  openSheet(null);
  await invite(id, name);
}
export async function invite(id: string, name: string) {
  const r = await ask('amigos:invitar', { id });
  toast(!r.ok ? r.error! : r.how === 'fuera' ? `${name} no tiene los avisos activados. Mándale el enlace.` : `Invitación enviada a ${name}`);
  return r.ok && r.how !== 'fuera';
}

// ───────── App instalada y avisos ─────────

export const installed = () => matchMedia('(display-mode: standalone)').matches || (navigator as any).standalone === true;
export const isIOS = /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
let offer: any = null;
export const canInstall = () => !!offer;
export const install = async () => { if (!offer) return; offer.prompt(); await offer.userChoice; offer = null; set({}); };
export const canPush = () => 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window;

const subscription = async () => (canPush() ? (await navigator.serviceWorker.ready).pushManager.getSubscription() : null);
export const pushOn = async () => canPush() && Notification.permission === 'granted' && !!(await subscription());
export async function setPush(on: boolean): Promise<boolean> {
  const old = await subscription();
  if (!on) {
    if (old) { await ask('avisos', { off: true, endpoint: old.endpoint }); await old.unsubscribe(); }
    return false;
  }
  if ((await Notification.requestPermission()) !== 'granted') { toast('El navegador tiene los avisos bloqueados para esta página'); return false; }
  const raw = atob(state.session!.vapid!.replace(/-/g, '+').replace(/_/g, '/'));
  const key = Uint8Array.from(raw, (c) => c.charCodeAt(0));
  try {
    const sub = old ?? await (await navigator.serviceWorker.ready).pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: key });
    const r = await ask('avisos', sub.toJSON());
    if (!r.ok) toast(r.error!);
    return r.ok;
  } catch { toast('No se pudieron activar los avisos en este navegador'); return false; }
}

export function boot() {
  socket.on('connect', () => void refresh());
  if (socket.connected) void refresh();
  socket.on('cuentas', () => void refresh());
  socket.on('aviso', (notice: Notice) => {
    set({ notice, version: state.version + 1 });
    if (notice.kind === 'solicitud') void refresh();
  });
  addEventListener('beforeinstallprompt', (e) => { e.preventDefault(); offer = e; set({}); });
  if ('serviceWorker' in navigator && location.protocol === 'https:' || ['localhost', '127.0.0.1'].includes(location.hostname)) {
    navigator.serviceWorker?.register('/sw.js').catch(() => {});
    navigator.serviceWorker?.addEventListener('message', (e) => { if (!seat.get() && e.data?.url && !String(e.data.url).includes('?chat=')) location.href = e.data.url; });
  }
  const q = new URLSearchParams(location.search);
  if (q.has('amigos')) openSheet('amigos');
  if (q.has('cuenta')) toast(q.get('cuenta') === 'si' ? 'Ya entraste con tu cuenta' : 'No se pudo entrar con Google. Prueba otra vez.');
  // El alias espera a que la persona entre, si todavía no tiene cuenta.
  const alias = q.get('amigo');
  try { if (alias) sessionStorage.setItem('amigo', alias.slice(0, 20)); if (sessionStorage.getItem('amigo') && !seat.get()) openSheet('amigos'); } catch { /* modo privado */ }
  if (q.has('amigos') || q.has('cuenta') || alias) history.replaceState(null, '', '/');
}
