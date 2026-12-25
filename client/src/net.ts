import { useEffect, useState } from 'react';
import { io } from 'socket.io-client';
import type { Action, RoomView } from '../../shared/types.ts';

export const socket = io({ reconnectionDelayMax: 3000 });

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
const used = (): string[] => { try { return JSON.parse(read('usadas') ?? '[]'); } catch { return []; } };
socket.on('usadas', (ids: string[]) => write('usadas', JSON.stringify(ids)));

type Reply = { ok: boolean; code?: string; token?: string; error?: string };
export async function enter(event: 'crear' | 'unirse' | 'volver' | 'tv', data: object): Promise<Reply> {
  try {
    const r: Reply = await socket.timeout(12000).emitWithAck(event, event === 'crear' ? { ...data, used: used() } : data);
    if (r.ok && r.token) seat.set({ code: r.code!, token: r.token });
    if (r.ok && event === 'tv') seat.set({ code: r.code! });
    return r;
  } catch {
    return { ok: false, error: 'No hay conexión con el juego. Prueba otra vez.' };
  }
}
export const act = (a: Action) => socket.emit('accion', a);
export const react = (emoji: string) => socket.emit('reaccion', { emoji });
export const quit = () => { socket.emit('salir'); seat.set(null); location.href = '/'; };

/** Diferencia entre el reloj del servidor y el de este aparato. */
let offset = 0;
export const serverNow = () => Date.now() + offset;

export function useRoom() {
  const [room, setRoom] = useState<RoomView | null>(null);
  const [online, setOnline] = useState(socket.connected);
  const [restoring, setRestoring] = useState(!!seat.get());

  useEffect(() => {
    const state = (r: RoomView) => { offset = r.now - Date.now(); setRoom(r); };
    const connect = async () => {
      setOnline(true);
      const s = seat.get();
      if (!s) return setRestoring(false);
      const r = await enter(s.token ? 'volver' : 'tv', s);
      if (!r.ok && socket.connected) { seat.set(null); setRoom(null); }
      setRestoring(false);
    };
    const disconnect = () => setOnline(false);
    const kicked = () => { seat.set(null); setRoom(null); alert('El anfitrión te sacó de la sala.'); };
    socket.on('estado', state).on('connect', connect).on('disconnect', disconnect).on('expulsado', kicked);
    if (socket.connected) void connect();
    return () => {
      socket.off('estado', state).off('connect', connect).off('disconnect', disconnect).off('expulsado', kicked);
    };
  }, []);
  return { room, online, restoring };
}
