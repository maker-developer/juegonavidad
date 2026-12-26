import { useSyncExternalStore } from 'react';

type Social = typeof import('./Social.tsx');
let part: Social | null = null;
let coming: Promise<void> | null = null;
const subs = new Set<() => void>();
/** Amistades, chats y perfil van aparte: el inicio se pinta sin esperarlos y ellos llegan enseguida. */
export const bringSocial = (): Promise<void> => (coming ??= import('./Social.tsx').then(
  (m) => { part = m; subs.forEach((f) => f()); },
  () => { coming = null; setTimeout(() => void bringSocial(), 1500); },
));
export const useSocial = () => useSyncExternalStore((f) => { subs.add(f); return () => { subs.delete(f); }; }, () => part);
