import { useEffect, useState, type CSSProperties, type ReactNode } from 'react';
import { openSheet, useAccount } from './cuenta.ts';
import { show, unreadCount, useChat } from './chat.ts';
import { Dado, Fichas, Globo } from './Iconos.tsx';
import { Face } from './Cara.tsx';
import { lastMe } from './net.ts';
import { tap } from './sound.ts';

export type Place = 'jugar' | 'amigos' | 'chats' | 'perfil';
const ORDER: Place[] = ['jugar', 'amigos', 'chats', 'perfil'];
/** Dónde quedó la losa: cada pantalla pone su barra, y la losa sigue desde ahí como si fuera la misma. */
let last = 0;

/** Ir a una de las cuatro pantallas: cierra la que esté abierta y abre esa. `sub`: una de dentro, ya abierta. */
export function goTo(p: Place, sub?: string) {
  if (p !== 'chats') show(null);
  openSheet(p === 'amigos' || p === 'perfil' ? p : null, sub);
  if (p === 'chats') show({ kind: 'lista' });
}

/** La barra de abajo. Va en las cuatro pantallas principales; dentro de una sala o de una conversación, no. */
export function Nav({ at }: { at: Place }) {
  const { session: s } = useAccount();
  const unread = unreadCount(useChat());
  const [i, slide] = useState(last);
  useEffect(() => {
    const f = requestAnimationFrame(() => { last = ORDER.indexOf(at); slide(last); });
    return () => cancelAnimationFrame(f);
  }, [at]);
  const me = s ? s.me : lastMe;
  if (!me) return null;
  const item = (p: Place, name: string, icon: ReactNode, n = 0) => (
    <button aria-current={at === p ? 'page' : undefined} onClick={() => { if (at !== p) tap(); goTo(p); }}><i>{icon}{n > 0 && <em aria-label={`${n} por ver`}>{n > 99 ? '99+' : n}</em>}</i>{name}</button>
  );
  return (
    <nav className="nav" aria-label="Pantallas" style={{ '--i': i } as CSSProperties}>
      <div>
        <span className="luz" />
        {item('jugar', 'Jugar', <Dado />)}
        {item('amigos', 'Amistades', <Fichas />, s?.pending)}
        {item('chats', 'Chats', <Globo />, unread)}
        {item('perfil', 'Perfil', <Face c={{ ...me, frame: null }} />)}
      </div>
    </nav>
  );
}
