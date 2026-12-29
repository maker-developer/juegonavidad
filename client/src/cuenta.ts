import { useSyncExternalStore } from 'react';
import type { Card, Notice, Session, Trophy } from '../../shared/types.ts';
import { calling } from './charla.ts';
import { report } from './fallos.ts';
import { enter, goodbye, profile, quit, seat, socket } from './net.ts';
import { pop } from './sound.ts';

/** La pantalla abierta: amistades, perfil o entrar. */
export type Sheet = null | 'amigos' | 'perfil' | 'entrar';
/** `sub`: dónde está dentro de ella. Vacío es la entrada; en amistades puede ser «agregar» o el id de una persona. */
interface State { session: Session | null; sheet: Sheet; sub: string; notice: Notice | null; toast: string; version: number; earned: Trophy[]; presence: Record<string, Card['status']> }
let state: State = { session: null, sheet: null, sub: '', notice: null, toast: '', version: 0, earned: [], presence: {} };
const subs = new Set<() => void>();
const set = (s: Partial<State>) => { state = { ...state, ...s }; subs.forEach((f) => f()); };
export const useAccount = () => useSyncExternalStore((f) => { subs.add(f); return () => { subs.delete(f); }; }, () => state);
export const openSheet = (sheet: Sheet, sub = '') => set({ sheet, sub });
export const sheetNow = () => state.sheet;

let clear: ReturnType<typeof setTimeout>;
export const toast = (text: string) => { set({ toast: text }); clearTimeout(clear); clear = setTimeout(() => set({ toast: '' }), 2800); };

type Answer = { ok: boolean; error?: string } & Record<string, any>;
export async function ask(event: string, data: object = {}, wait = 10_000): Promise<Answer> {
  const t0 = Date.now(), { id } = socket;
  try { return await socket.timeout(wait).emitWithAck(event, data); } catch {
    if (id && !document.hidden && Date.now() - t0 < wait + 2000) doubt(id, event);
    return { ok: false, error: 'No hay conexión. Prueba otra vez.' };
  }
}
/** Silencio con la conexión puesta. Si a algo sencillo sí contesta, falló el servidor y se apunta; si tampoco, la señal murió sin avisar y se conecta otra vez. */
function doubt(id: string, event: string) {
  if (socket.id !== id) return;
  socket.timeout(4000).emit('sincronizar', {}, (err: unknown) => {
    if (socket.id !== id) return;
    if (err) socket.disconnect().connect(); else report(new Error(`sin respuesta a ${event}`));
  });
}

/** Quién está en línea llega solo, sin preguntar. Lo último que dijo el servidor manda sobre la lista. */
export const statusOf = (presence: State['presence'], c: Card) => presence[c.id] ?? c.status ?? 'fuera';
export async function loadFriends(): Promise<Answer> {
  const r = await ask('amigos');
  if (r.ok) set({ presence: Object.fromEntries(r.friends.filter((c: Card) => c.rel === 'amigo').map((c: Card) => [c.id, c.status])) });
  return r;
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
    // Sigue como estaba hasta que se sepa: a quien tiene cuenta no se le pide que entre otra vez.
    if (session.wait) throw new Error('la base no contesta');
    set({ session });
    if (session.on) { await sync(session); void keepPush(); }
  } catch { if (socket.connected) setTimeout(() => void refresh(), 3000); }
};
/** Para jugar hace falta entrar con una cuenta, y esta persona todavía no entró. */
export const mustLogin = (s: Session | null) => !!s?.on && !s.me && (s.google || s.mail);
export const setMe = (me: Session['me']) => { set({ session: { ...state.session!, me }, version: state.version + 1 }); remember(me); };
export const seen = () => set({ notice: null });
export const praised = () => { if (state.earned.length) set({ earned: [] }); };

/** Tras entrar o salir, la conexión tiene que volver a presentarse. */
export const reconnect = () => { socket.disconnect().connect(); };

/** Entrar en una sala, dejando la que haya. Recargar es empezar de limpio; pero si se está hablando en un chat cortaría la voz, y entonces se entra sin recargar. */
export async function goToRoom(code: string) {
  if (!calling()) {
    await goodbye();
    location.href = `/?sala=${code}&ya`;
    return;
  }
  if (seat.get()) void quit();
  seen(); openSheet(null);
  const mine = profile.get();
  const r = await enter('unirse', { code, name: mine.name || state.session?.me?.name, photo: mine.photo });
  if (!r.ok) toast(r.error ?? 'No se pudo entrar en esa sala');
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
const wanted = (v?: boolean) => { try { if (v !== undefined) localStorage.setItem('avisos', v ? 'si' : 'no'); return localStorage.getItem('avisos') === 'si'; } catch { return false; } };

/** Apunta este teléfono con la clave del servidor. Si la clave cambió, el apunte viejo no sirve. */
async function enlist(hello: boolean): Promise<Answer> {
  const raw = atob(state.session!.vapid!.replace(/-/g, '+').replace(/_/g, '/'));
  const key = Uint8Array.from(raw, (c) => c.charCodeAt(0));
  const { pushManager } = await navigator.serviceWorker.ready;
  let sub = await pushManager.getSubscription();
  const had = sub?.options?.applicationServerKey;
  if (sub && had && String(new Uint8Array(had)) !== String(key)) { await sub.unsubscribe(); sub = null; }
  sub ??= await pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: key });
  return ask('avisos', { ...sub.toJSON(), hello });
}
export async function setPush(on: boolean): Promise<boolean> {
  if (!on) {
    wanted(false);
    const old = await subscription();
    if (old) { await ask('avisos', { off: true, endpoint: old.endpoint }); await old.unsubscribe(); }
    return false;
  }
  if ((await Notification.requestPermission()) !== 'granted') { toast('Los avisos están bloqueados para esta página'); return false; }
  try {
    const r = await enlist(true);
    if (!r.ok) toast(r.error!); else wanted(true);
    return r.ok;
  } catch { toast('No se pudieron activar los avisos en este navegador'); return false; }
}
/** Los navegadores tiran los apuntes viejos sin avisar: al abrir, se comprueba que siga en pie. */
let checked = '';
async function keepPush() {
  const id = state.session?.me?.id;
  if (!id || checked === id || !canPush() || Notification.permission !== 'granted' || !(wanted() || (await subscription()))) return;
  checked = id;
  await enlist(false).catch(() => { checked = ''; });
}
/** Lo que ya se vio aquí dentro no tiene que seguir en la barra del teléfono. */
export const clearNotes = (tag: string) => {
  if (canPush() && Notification.permission === 'granted') void navigator.serviceWorker.ready.then((w) => w.getNotifications({ tag })).then((all) => all.forEach((n) => n.close()), () => {});
};
/** El número rojo en el icono, cuando el juego está instalado. */
export const badge = (n: number) => { const nav = navigator as any; void (n ? nav.setAppBadge?.(n) : nav.clearAppBadge?.())?.catch?.(() => {}); };

export function boot() {
  socket.on('connect', () => void refresh());
  if (socket.connected) void refresh();
  const seenTurn = () => { if (!document.hidden) { clearNotes('turno'); clearNotes('invitacion'); } };
  seenTurn();
  document.addEventListener('visibilitychange', seenTurn);
  socket.on('cuentas', () => void refresh());
  socket.on('insignias', (won: Trophy[]) => { set({ earned: won }); void refresh(); });
  socket.on('presencia', (p: { id: string; status: Card['status'] }) => set({ presence: { ...state.presence, [p.id]: p.status } }));
  socket.on('amistades', () => { set({ version: state.version + 1 }); void refresh(); });
  // Sin conexión no llegan esos avisos: al volver se piden las listas otra vez.
  socket.on('disconnect', () => socket.once('connect', () => set({ version: state.version + 1 })));
  socket.on('aviso', (notice: Notice) => {
    set({ notice, version: state.version + 1 });
    if (!document.hidden) pop();
    if (notice.kind === 'solicitud') void refresh();
  });
  addEventListener('beforeinstallprompt', (e) => { e.preventDefault(); offer = e; set({}); });
  if ('serviceWorker' in navigator && location.protocol === 'https:' || ['localhost', '127.0.0.1'].includes(location.hostname)) {
    navigator.serviceWorker?.register('/sw.js').catch(() => {});
    navigator.serviceWorker?.addEventListener('message', (e) => { if (!seat.get() && !calling() && e.data?.url && !String(e.data.url).includes('?chat=')) location.href = e.data.url; });
  }
  const q = new URLSearchParams(location.search);
  if (history.state?.capa) history.replaceState(null, '');
  if (q.has('amigos')) openSheet('amigos');
  if (q.has('cuenta') && q.get('cuenta') !== 'si') toast('No se pudo entrar con Google. Prueba otra vez.');
  // El alias espera a que la persona entre, si todavía no tiene cuenta.
  const alias = q.get('amigo');
  try { if (alias) sessionStorage.setItem('amigo', alias.slice(0, 20)); if (sessionStorage.getItem('amigo') && !seat.get()) openSheet('amigos', 'agregar'); } catch { /* modo privado */ }
  if (q.has('amigos') || q.has('cuenta') || alias) history.replaceState(null, '', '/');
}
