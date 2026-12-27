import { useSyncExternalStore } from 'react';
import type { CallEvent, ChatRow, Live } from '../../shared/types.ts';
import { socket } from './net.ts';

/*
 * En qué chats se está hablando ahora, quiénes y cuánto llevan. Lo cuenta el servidor (`server/charla.ts`).
 * Va con lo primero que se carga, porque la lista de chats lo enseña; la voz la lleva `microfono.ts` y lo que se ve, `Charla.tsx`.
 */

/** `at`: cuándo llegó la noticia. Desde ahí sigue el contador en este teléfono. */
export interface Going extends Live { at: number }
/** La última que terminó, para despedirla. */
export interface Ended { chat: string; ms: number; why: CallEvent['why']; at: number }
interface State {
  lives: Record<string, Going>;
  /** El chat en cuya charla está este aparato. Lo pone `microfono.ts`. */
  mine: string;
  ended: Ended | null;
}
let state: State = { lives: {}, mine: '', ended: null };
const subs = new Set<() => void>();
const set = (s: Partial<State>) => { state = { ...state, ...s }; subs.forEach((f) => f()); };
export const useCalls = () => useSyncExternalStore((f) => { subs.add(f); return () => { subs.delete(f); }; }, () => state);
export const liveOf = (chat: string): Going | undefined => state.lives[chat];
/** El chat en el que se está hablando desde este teléfono, o nada. */
export const calling = () => state.mine;
export const setCalling = (mine: string) => { if (mine !== state.mine) set({ mine, ...(mine ? { ended: null } : {}) }); };
/** Lo que marca el contador en este instante. */
export const elapsed = (g: Going) => g.ms + (g.runs ? Date.now() - g.at : 0);

const put = (chat: string, live: Live | null | undefined) => {
  const { [chat]: _, ...rest } = state.lives;
  set({ lives: live ? { ...rest, [chat]: { ...live, at: Date.now() } } : rest });
};
export const know = (chat: string, live: Live | null | undefined) => { if (live || state.lives[chat]) put(chat, live); };
/** La lista de chats recién traída dice dónde se habla. */
export function learn(rows: ChatRow[]) {
  const at = Date.now(), here = new Set(rows.map((r) => r.id));
  // Una conversación que se estrena hablando tarda un instante en salir en la lista.
  const own = Object.entries(state.lives).filter(([id]) => id === state.mine && !here.has(id));
  set({ lives: Object.fromEntries([...own, ...rows.flatMap((r) => (r.live ? [[r.id, { ...r.live, at }] as const] : []))]) });
}
export const forgetCalls = () => set({ lives: {}, ended: null });

type Hear = (e: CallEvent, was: Going | undefined) => void;
const ears = new Set<Hear>();
/** Avisa de cada cambio, con lo que había antes. */
export const onCall = (f: Hear) => { ears.add(f); return () => { ears.delete(f); }; };
socket.on('charla', (e: CallEvent) => {
  const was = state.lives[e.chat];
  put(e.chat, e.live);
  if (!e.live) set({ ended: { chat: e.chat, ms: e.ms, why: e.why, at: Date.now() } });
  for (const f of ears) f(e, was);
});
