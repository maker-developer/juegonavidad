import { useEffect, useState } from 'react';
import { io } from 'socket.io-client';
import type { Action, RoomView } from '../../shared/types.ts';

export const socket = io({ reconnectionDelay: 400, reconnectionDelayMax: 2000 });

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
socket.on('respaldo', (copy: string) => write('respaldo', copy));
socket.on('disconnect', (why) => { if (why === 'io server disconnect') socket.connect(); });
socket.on('usadas', (ids: string[]) => write('usadas', JSON.stringify([...new Set([...used(), ...ids])].slice(-1500))));

type Reply = { ok: boolean; tree?: boolean; code?: string; token?: string; error?: string; gone?: boolean; login?: boolean };
export async function enter(event: 'crear' | 'unirse' | 'volver' | 'tv', data: object): Promise<Reply> {
  try {
    const r: Reply = await socket.timeout(12000).emitWithAck(event, {
      ...data, ...(event === 'crear' ? {} : { backup: read('respaldo') }), ...(event === 'crear' || event === 'unirse' ? { used: used() } : {}), ...(event === 'volver' ? { photo: profile.get().photo } : {}),
    });
    if (leaving) return r;
    if (r.ok && r.token) seat.set({ code: r.code!, token: r.token });
    if (r.tree) return { ok: false, error: 'No existe esa sala. Revisa el código.' };
    if (r.ok && event === 'tv') seat.set({ code: r.code! });
    return r;
  } catch {
    return { ok: false, error: 'No hay conexión con el juego. Prueba otra vez.' };
  }
}
export const act = (a: Action) => socket.emit('accion', a);
export const react = (emoji: string) => socket.emit('reaccion', { emoji });
let leaving = false;
export const quit = () => {
  const tv = !!seat.get() && !seat.get()!.token;
  leaving = true;
  socket.emit('salir'); seat.set(null); write('respaldo', null);
  location.href = tv ? '/?tv' : '/';
};

/** Diferencia entre el reloj del servidor y el de este aparato. */
let offset = 0;
export const serverNow = () => Date.now() + offset;

export function useRoom() {
  const [room, setRoom] = useState<RoomView | null>(null);
  const [online, setOnline] = useState(socket.connected);
  const [restoring, setRestoring] = useState(!!seat.get());

  useEffect(() => {
    const state = (r: RoomView) => { offset = r.now - Date.now(); setRoom(r); };
    let run = 0;
    const connect = async () => {
      setOnline(true);
      const mine = ++run;
      const s = seat.get();
      // Solo se abandona la sala si el servidor dice que ya no existe; con mala señal se insiste.
      while (s && mine === run && socket.connected) {
        const r = await enter(s.token ? 'volver' : 'tv', s);
        if (mine !== run) return;
        if (r.ok) break;
        if (r.gone) { seat.set(null); setRoom(null); break; }
        await new Promise((ok) => setTimeout(ok, 1200));
      }
      if (mine === run) setRestoring(false);
    };
    // Al desbloquear el móvil la conexión puede estar muerta sin saberlo.
    const wake = async () => {
      if (document.hidden || !seat.get()) return;
      if (!socket.connected) return void socket.connect();
      try {
        const r: Reply = await socket.timeout(3000).emitWithAck('sincronizar', {});
        if (!r.ok) void connect();
      } catch {
        socket.disconnect().connect();
      }
    };
    // Tráfico regular para que el alojamiento gratis no duerma el servidor.
    const awake = setInterval(() => { if (seat.get()) fetch('/salud').catch(() => {}); }, 4 * 60_000);
    const disconnect = () => setOnline(false);
    const kicked = () => { seat.set(null); setRoom(null); alert('El anfitrión te sacó de la sala.'); };
    socket.on('estado', state).on('connect', connect).on('disconnect', disconnect).on('expulsado', kicked);
    document.addEventListener('visibilitychange', wake);
    window.addEventListener('pageshow', wake);
    window.addEventListener('online', wake);
    if (socket.connected) void connect();
    return () => {
      clearInterval(awake);
      document.removeEventListener('visibilitychange', wake);
      window.removeEventListener('pageshow', wake);
      window.removeEventListener('online', wake);
      socket.off('estado', state).off('connect', connect).off('disconnect', disconnect).off('expulsado', kicked);
    };
  }, []);
  return { room, online, restoring };
}
