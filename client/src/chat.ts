import { useSyncExternalStore } from 'react';
import { sure } from './sure.tsx';
import { STICKERS, type ChatEvent, type ChatMessage, type ChatRow, type RoomMessage, type StickerId } from '../../shared/types.ts';
import { ask, clearNotes, goToRoom, openSheet, toast } from './cuenta.ts';
import { enter, profile, seat, socket } from './net.ts';
import { pop } from './sound.ts';
import type { Clip } from './voz.ts';

/** Un mensaje que todavía no confirma el servidor. */
export type Draft = Omit<ChatMessage, 'id'> & { id: 0; key: string; failed?: string; photo?: string; audio?: Blob; src?: string };
export interface Talk { list: ChatMessage[]; mine: Draft[]; more: boolean; ready: boolean }
/** `sala`: el chat de la partida. Lo demás es el id de una conversación. */
export type View = null | { kind: 'lista' } | { kind: 'sala' } | { kind: 'grupo'; chat?: string } | { kind: 'chat'; id: string } | { kind: 'info'; id: string };
interface State {
  view: View; rows: ChatRow[] | null; talks: Record<string, Talk>; typing: Record<string, Record<string, number>>;
  room: RoomMessage[]; roomNew: number; peek: { key: string; id: string; name: string; text: string; from?: string } | null;
}
let state: State = { view: null, rows: null, talks: {}, typing: {}, room: [], roomNew: 0, peek: null };
const subs = new Set<() => void>();
const set = (s: Partial<State>) => { state = { ...state, ...s }; subs.forEach((f) => f()); };
export const useChat = () => useSyncExternalStore((f) => { subs.add(f); return () => { subs.delete(f); }; }, () => state);
export const chatState = () => state;
export const drafts: Record<string, string> = {};
const EMPTY: Talk = { list: [], mine: [], more: false, ready: false };
export const talkOf = (id: string) => state.talks[id] ?? EMPTY;
const patch = (id: string, t: Partial<Talk>) => set({ talks: { ...state.talks, [id]: { ...talkOf(id), ...t } } });

let myId = '';
/** La conversación que pidió un aviso, hasta saber quién entró. */
let wanted = '';
export const openLater = (id: string) => { if (myId) show({ kind: 'chat', id }); else wanted = id; };
export const unreadCount = (s: State) => (s.rows ?? []).filter((r) => r.unread && !r.muted).length;

export function preview(m: { kind: ChatMessage['kind']; body: string; deleted?: boolean }): string {
  if (m.deleted) return 'Mensaje borrado';
  return m.kind === 'foto' ? '📷 Foto' : m.kind === 'sticker' ? `🦜 ${STICKERS[m.body as StickerId]?.text ?? 'Sticker'}` : m.kind === 'invitacion' ? `Invitación a la sala ${m.body}` : m.kind === 'voz' ? '🎤 Nota de voz' : m.kind === 'encuesta' ? `📊 ${m.body}` : m.kind === 'cronica' ? `🦜 ${m.body}` : m.body;
}

export async function loadRows() {
  const r = await ask('chats');
  if (!r.ok) return;
  // Una conversación recién abierta y todavía vacía no viene en la lista.
  const v = state.view;
  const blank = (state.rows ?? []).filter((x) => x.kind === 'dm' && !x.last && v && 'id' in v && v.id === x.id && !r.chats.some((y: ChatRow) => y.id === x.id));
  set({ rows: [...r.chats, ...blank] });
}
/** Trae lo último y lo une a lo que ya había, por si se perdió algo sin conexión. */
export async function loadTalk(id: string) {
  const r = await ask('chat:abrir', { chat: id });
  if (!r.ok) { if (state.view && 'id' in state.view && state.view.id === id && !talkOf(id).ready) { toast(r.error!); show({ kind: 'lista' }); } return; }
  const now: ChatMessage[] = r.messages;
  const old = talkOf(id);
  // Si entre lo guardado y lo nuevo falta un trozo, se empieza de cero para no dejar huecos.
  const joins = old.list.length && now.length && now[0].id <= old.list[old.list.length - 1].id;
  patch(id, { ready: true, list: joins ? [...old.list.filter((m) => m.id < now[0].id), ...now] : now, more: joins ? old.more : r.more, mine: old.mine.filter((d) => !now.some((m) => m.key === d.key)) });
  upsert(r.chat);
  read(id);
}
const older = new Set<string>();
export async function loadOlder(id: string) {
  const t = talkOf(id);
  if (!t.more || older.has(id) || !t.list.length) return;
  older.add(id);
  const r = await ask('chat:abrir', { chat: id, before: t.list[0].id });
  older.delete(id);
  if (r.ok) { const now = talkOf(id); patch(id, { more: r.more, list: [...r.messages.filter((m: ChatMessage) => m.id < now.list[0].id), ...now.list] }); }
}
function upsert(row: ChatRow) {
  const rest = (state.rows ?? []).filter((r) => r.id !== row.id);
  set({ rows: [...rest, row].sort((a, b) => (b.last?.id ?? 0) - (a.last?.id ?? 0)) });
}
const watching = (id: string) => !document.hidden && state.view?.kind === 'chat' && state.view.id === id;
const sentRead: Record<string, number> = {};
function read(id: string) {
  if (watching(id)) clearNotes(`chat-${id}`);
  const last = talkOf(id).list.at(-1);
  if (!last || !watching(id)) return;
  const row = state.rows?.find((r) => r.id === id);
  if (row?.unread) set({ rows: state.rows!.map((r) => (r.id === id ? { ...r, unread: 0 } : r)) });
  if ((sentRead[id] ?? 0) >= last.id) return;
  sentRead[id] = last.id;
  void ask('chat:leido', { chat: id, id: last.id }).then((r) => { if (!r.ok) delete sentRead[id]; });
}

export function show(view: View) {
  set({ view, ...(view?.kind === 'sala' ? { roomNew: 0 } : {}), peek: null });
  if (view) openSheet(null);
  if (view?.kind === 'lista') void loadRows();
  if (view?.kind === 'chat') void loadTalk(view.id);
}
/** Abre la conversación con una amistad. */
export async function talkTo(id: string) {
  const r = await ask('chat:con', { id });
  if (r.ok) show({ kind: 'chat', id: r.chat }); else toast(r.error!);
}

type Send = { kind: 'texto' | 'sticker' | 'invitacion' | 'foto' | 'voz' | 'encuesta'; body: string; photo?: string; w?: number; h?: number; reply?: ChatMessage | null; clip?: Clip; options?: string[] };
export function send(chat: string, m: Send) {
  const d: Draft = {
    id: 0, chat, from: myId, name: '', kind: m.kind, body: m.body, at: Date.now(), deleted: false, reactions: [], w: m.w, h: m.h, photo: m.photo,
    ...(m.clip ? { audio: m.clip.audio, src: URL.createObjectURL(m.clip.audio), voice: { ms: m.clip.ms, wave: m.clip.wave } } : {}),
    ...(m.options ? { poll: { options: m.options, votes: m.options.map(() => []) } } : {}),
    ...(m.kind === 'invitacion' ? { open: true } : {}),
    reply: m.reply ? { id: m.reply.id, from: m.reply.from, name: m.reply.name, kind: m.reply.kind, body: m.reply.body, deleted: m.reply.deleted } : null,
    key: Math.random().toString(36).slice(2) + Date.now().toString(36),
  };
  patch(chat, { mine: [...talkOf(chat).mine, d] });
  return post(d);
}
export async function post(d: Draft): Promise<boolean> {
  const mark = (failed?: string) => patch(d.chat, { mine: talkOf(d.chat).mine.map((x) => (x.key === d.key ? { ...x, failed } : x)) });
  mark();
  // La foto y la voz pesan: con mala señal necesitan más tiempo.
  const r = await ask('chat:enviar', {
    chat: d.chat, kind: d.kind, body: d.body, photo: d.photo, w: d.w, h: d.h, reply: d.reply?.id, key: d.key,
    ...(d.audio ? { audio: await d.audio.arrayBuffer(), ...d.voice } : {}), ...(d.poll ? { options: d.poll.options } : {}),
  }, d.photo || d.audio ? 30_000 : undefined);
  if (!r.ok) { mark(r.error); return false; }
  arrive(r.message);
  if (d.src) setTimeout(() => URL.revokeObjectURL(d.src!), 90_000);
  return true;
}
export const discard = (d: Draft) => patch(d.chat, { mine: talkOf(d.chat).mine.filter((x) => x.key !== d.key) });

function arrive(m: ChatMessage) {
  const t = talkOf(m.chat);
  if (t.ready && !t.list.some((x) => x.id === m.id)) {
    patch(m.chat, { list: [...t.list, m].sort((a, b) => a.id - b.id), mine: t.mine.filter((d) => d.key !== m.key) });
  } else patch(m.chat, { mine: t.mine.filter((d) => d.key !== m.key) });
  if (state.typing[m.chat]?.[m.from]) set({ typing: { ...state.typing, [m.chat]: { ...state.typing[m.chat], [m.from]: 0 } } });
  const row = state.rows?.find((r) => r.id === m.chat);
  const foreign = m.from !== myId && m.kind !== 'nota';
  if (row && (row.last?.id ?? 0) < m.id) upsert({ ...row, last: m, unread: foreign && !watching(m.chat) ? row.unread + 1 : row.unread });
  const peek = () => {
    const c = state.rows?.find((r) => r.id === m.chat);
    if (!c || !foreign || watching(m.chat) || c.muted) return;
    pop();
    set({ peek: { key: `c${m.id}`, id: m.chat, from: m.from, name: c.kind === 'grupo' ? `${m.name} en ${c.name}` : m.name, text: preview(m) } });
  };
  // La primera vez que alguien escribe, esa conversación todavía no está en la lista.
  if (row) peek(); else void loadRows().then(peek);
  read(m.chat);
}
const swap = (m: ChatMessage) => {
  const t = talkOf(m.chat);
  patch(m.chat, { list: t.list.map((x) => (x.id === m.id ? m : x.reply?.id === m.id && m.deleted ? { ...x, reply: { ...x.reply, body: '', deleted: true } } : x)) });
  const row = state.rows?.find((r) => r.id === m.chat);
  if (row?.last?.id === m.id) upsert({ ...row, last: m });
};
export async function change(event: 'chat:reaccion' | 'chat:borrar' | 'chat:votar', data: object) {
  const r = await ask(event, data);
  if (r.ok) swap(r.message); else toast(r.error!);
}
export const setMuted = (id: string, on: boolean) => {
  set({ rows: state.rows!.map((r) => (r.id === id ? { ...r, muted: on } : r)) });
  void ask('chat:silenciar', { chat: id, on });
};
/** Crea una sala, si hace falta, y manda la invitación a la conversación. */
export async function playHere(chat: string) {
  if (!seat.get()?.token) {
    const mine = profile.get();
    const r = await enter('crear', { name: mine.name, photo: mine.photo });
    if (!r.ok) return toast(r.error ?? 'No se pudo crear la sala');
  }
  const ok = await send(chat, { kind: 'invitacion', body: seat.get()!.code });
  if (!ok) { const d = talkOf(chat).mine.at(-1); if (d) { toast(d.failed ?? 'No se pudo invitar'); discard(d); } return; }
  show(null);
  toast('Invitación enviada');
}

/** Entra a la sala de una invitación. */
export async function joinFrom(code: string) {
  if (seat.get()?.token) {
    if (seat.get()!.code === code) return show(null);
    if (!(await sure('¿Salir de esta sala para entrar en la otra?', 'Cambiar de sala'))) return;
  }
  goToRoom(code);
}

// ───────── Chat de la sala ─────────

export async function sayInRoom(kind: 'texto' | 'sticker', body: string): Promise<string | null> {
  const r = await ask('sala:chat', { kind, body });
  return r.ok ? null : r.error!;
}
export const hidePeek = () => set({ peek: null });

export function setMyId(id: string) {
  if (id === myId) return;
  myId = id;
  set({ rows: null, talks: {}, typing: {}, peek: null, ...(state.view && state.view.kind !== 'sala' && !id ? { view: null } : {}) });
  if (!id) return;
  void loadRows();
  if (wanted) { show({ kind: 'chat', id: wanted }); wanted = ''; }
}

export function bootChat() {
  const link = (url: string) => new URL(url, location.href).searchParams.get('chat');
  const first = link(location.href);
  if (first) { wanted = first; history.replaceState(null, '', '/'); }
  navigator.serviceWorker?.addEventListener('message', (e) => { const id = e.data?.url && link(e.data.url); if (id) openLater(id); });
  socket.on('chat', (e: ChatEvent) => {
    if (e.kind === 'mensaje') arrive(e.message);
    else if (e.kind === 'cambio') swap(e.message);
    else if (e.kind === 'leido') {
      if (e.user === myId) { sentRead[e.chat] = Math.max(sentRead[e.chat] ?? 0, e.id); void loadRows(); }
      else if (state.rows) set({ rows: state.rows.map((r) => (r.id === e.chat ? { ...r, members: r.members.map((m) => (m.id === e.user ? { ...m, read: e.id } : m)) } : r)) });
    } else if (e.kind === 'escribe') {
      set({ typing: { ...state.typing, [e.chat]: { ...state.typing[e.chat], [e.user]: Date.now() + 5000 } } });
      setTimeout(() => set({}), 5100);
    } else {
      void loadRows().then(() => {
        const v = state.view;
        if (v && 'id' in v && !state.rows?.some((r) => r.id === v.id)) { toast('Ya no estás en esa conversación'); show({ kind: 'lista' }); }
      });
    }
  });
  socket.on('sala:chats', (list: RoomMessage[]) => set({ room: list, roomNew: 0 }));
  socket.on('sala:chat', (m: RoomMessage) => {
    const open = state.view?.kind === 'sala';
    set({ room: [...state.room.filter((x) => x.id !== m.id), m].slice(-80), roomNew: open ? 0 : state.roomNew + 1, ...(open ? {} : { peek: { key: `s${m.id}`, id: 'sala', from: m.from, name: m.name, text: preview(m) } }) });
  });
  const seen = () => { if (socket.connected) socket.emit('visible', !document.hidden); };
  socket.on('connect', () => {
    seen();
    if (!myId) return;
    void loadRows();
    if (state.view?.kind === 'chat') void loadTalk(state.view.id);
    // Lo que se quedó sin mandar por falta de señal sale al volver.
    for (const t of Object.values(state.talks)) for (const d of t.mine) if (d.failed?.startsWith('No hay conexión')) void post(d);
  });
  document.addEventListener('visibilitychange', () => { seen(); if (!document.hidden && state.view?.kind === 'chat') read(state.view.id); });
}
