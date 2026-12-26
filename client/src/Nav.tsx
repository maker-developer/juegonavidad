import { Gamepad2, MessageCircle, Users } from 'lucide-react';
import { openSheet, useAccount } from './cuenta.ts';
import { show, unreadCount, useChat } from './chat.ts';
import { Face } from './Social.tsx';
import './hogar.css';

export type Place = 'jugar' | 'amigos' | 'chats' | 'perfil';
/** Ir a una de las cuatro pantallas: cierra la que esté abierta y abre esa. */
export function goTo(p: Place) {
  if (p !== 'chats') show(null);
  openSheet(p === 'amigos' || p === 'perfil' ? p : null);
  if (p === 'chats') show({ kind: 'lista' });
}

/** La barra de abajo. Va en las cuatro pantallas principales; dentro de una sala o de una conversación, no. */
export function Nav({ at }: { at: Place }) {
  const { session: s } = useAccount();
  const unread = unreadCount(useChat());
  if (!s?.me) return null;
  const item = (p: Place, name: string, icon: React.ReactNode, n = 0) => (
    <button aria-current={at === p ? 'page' : undefined} onClick={() => goTo(p)}><i>{icon}{n > 0 && <em aria-label={`${n} por ver`}>{n > 99 ? '99+' : n}</em>}</i>{name}</button>
  );
  return (
    <nav className="nav" aria-label="Pantallas">
      {item('jugar', 'Jugar', <Gamepad2 />)}
      {item('amigos', 'Amistades', <Users />, s.pending)}
      {item('chats', 'Chats', <MessageCircle />, unread)}
      {item('perfil', 'Perfil', <Face c={{ ...s.me, frame: null }} />)}
    </nav>
  );
}
