import { useEffect, useSyncExternalStore } from 'react';
import type { LiveCard, Wisher } from '../../shared/types.ts';
import { ask, toast } from './cuenta.ts';
import { enter, mirando, onOver, profile, quit, socket } from './net.ts';
import { pop } from './sound.ts';

/*
 * Partidas en vivo. `n`: cuánta gente mira. `wishes`: quiénes quieren jugar la siguiente, solo para quien manda.
 * `asked`: yo miro y me apunté. `over`: por qué ya no se puede mirar la que se abrió.
 */
interface State { n: number; wishes: Wisher[]; asked: boolean; over: string }
let state: State = { n: 0, wishes: [], asked: false, over: '' };
const subs = new Set<() => void>();
const set = (s: Partial<State>) => { state = { ...state, ...s }; subs.forEach((f) => f()); };
export const useVivo = () => useSyncExternalStore((f) => { subs.add(f); return () => { subs.delete(f); }; }, () => state);

socket.on('vivo', ({ n, wishes }: { n: number; wishes?: Wisher[] }) => {
  if (wishes && wishes.length > state.wishes.length) pop();
  set({ n, ...(wishes ? { wishes } : {}) });
});
/** Le dijeron que sí: ya tiene el código, y entra como cualquiera. */
socket.on('vivo:pasa', async ({ code }: { code: string }) => {
  const { name, photo } = profile.get(), r = await enter('unirse', { code, name: name || me, photo });
  set({ asked: false });
  if (!r.ok) toast(r.error ?? 'No se pudo entrar');
});
onOver((why) => set({ over: why, asked: false, n: 0 }));

let me = '';
/** Cómo se llama en su cuenta, por si este teléfono todavía no lo sabe. */
export const myName = (name: string) => { me = name; };

export const forgive = () => { if (state.over) set({ over: '' }); };
export async function watch(id: string) {
  forgive();
  set({ asked: false, n: 0 });
  const r = await enter('mirar', { id });
  if (!r.ok && !r.gone) toast(r.error ?? 'No se pudo entrar');
  return r;
}
/** `'cuenta'`: para jugar le falta entrar. */
export async function wish(on: boolean): Promise<'ok' | 'cuenta' | 'no'> {
  set({ asked: on });
  const r = await ask('quiero', { on, name: profile.get().name });
  if (r.ok) return 'ok';
  set({ asked: false });
  if (r.login) return 'cuenta';
  toast(r.error!);
  return 'no';
}
// Al volver la señal, el servidor ya no sabe que se había apuntado.
socket.on('disconnect', () => { if (!state.asked) return; const again = () => { if (state.asked && mirando()) void wish(true); }; socket.once('connect', () => setTimeout(again, 1500)); });
export const reply = async (id: string, yes: boolean) => {
  const was = state.wishes;
  set({ wishes: was.filter((w) => w.id !== id) });
  const r = await ask('quiero:responder', { id, yes });
  if (!r.ok) { set({ wishes: was }); toast(r.error!); }
};
export const stopWatching = () => { set({ asked: false, n: 0 }); void quit(); };

/** Las que se pueden mirar ahora. Se preguntan mientras se está delante. */
let list: LiveCard[] = [];
const seen = new Set<() => void>();
const load = () => void ask('vivos').then((r) => { if (!r.ok) return; if (JSON.stringify(r.list) === JSON.stringify(list)) return; list = r.list; seen.forEach((f) => f()); });
export function useLives(): LiveCard[] {
  useEffect(() => {
    load();
    const t = setInterval(() => { if (!document.hidden && socket.connected) load(); }, 8000), back = () => { if (!document.hidden) load(); };
    document.addEventListener('visibilitychange', back);
    socket.on('connect', load);
    return () => { clearInterval(t); document.removeEventListener('visibilitychange', back); socket.off('connect', load); };
  }, []);
  return useSyncExternalStore((f) => { seen.add(f); return () => { seen.delete(f); }; }, () => list);
}

/** El navegador que llevan dentro Instagram, TikTok y otras: Google no deja entrar desde ahí. */
const agent = navigator.userAgent;
export const inApp = /Instagram|FBAN|FBAV|FB_IAB|musical_ly|TikTok|BytedanceWebview|Snapchat|Twitter|Line\/|Pinterest/i.test(agent);
/** Esta misma página en el navegador de verdad del teléfono. En los demás aparatos no hay forma de pedirlo. */
export function outside(): { name: string; href: string } | null {
  const here = location.host + location.pathname + location.search;
  if (/Android/i.test(agent)) return { name: 'Chrome', href: `intent://${here}#Intent;scheme=https;action=android.intent.action.VIEW;end` };
  return /iPhone|iPad|iPod/i.test(agent) ? { name: 'Safari', href: `x-safari-https://${here}` } : null;
}
export const linkTo = (id: string) => `${location.origin}/vivo/${id}`;
/** Manda un enlace por donde quiera la persona. Sin menú de compartir, lo copia. */
export async function share(url: string, text: string): Promise<'copiado' | ''> {
  try {
    if (navigator.share) { await navigator.share({ title: 'Sabichoso', text, url }); return ''; }
    await navigator.clipboard.writeText(url);
    return 'copiado';
  } catch { return ''; /* canceló */ }
}
