import { useSyncExternalStore } from 'react';
import { sure } from './sure.tsx';
import { STICKERS, type ChatEvent, type ChatMessage, type ChatRow, type RoomMessage, type StickerId } from '../../shared/types.ts';
import { ask, clearNotes, goToRoom, openSheet, sheetNow, toast } from './cuenta.ts';
import { calling, forgetCalls, know, learn } from './charla.ts';
import { enter, profile, seat, socket } from './net.ts';
import { pop, rings } from './sound.ts';
import { withNames } from '../../shared/menciones.ts';
import { travel, type Trip } from './viaje.ts';
import type { Clip } from './voz.ts';

/** Un mensaje que todavía no confirma el servidor. */
export type Draft = Omit<ChatMessage, 'id'> & { id: 0; key: string; failed?: string; photo?: string; audio?: Blob; src?: string; /** De 0 a 1, mientras sube la foto o la voz. */ sent?: number };
export interface Talk { list: ChatMessage[]; mine: Draft[]; more: boolean; ready: boolean }
/** `sala`: el chat de la partida. Lo demás es el id de una conversación. */
export type View = null | { kind: 'lista' } | { kind: 'sala' } | { kind: 'grupo'; chat?: string } | { kind: 'chat'; id: string; /** Mensaje al que hay que llegar. */ at?: number } | { kind: 'info'; id: string } | /** Hablando, a pantalla completa. */ { kind: 'charla'; id: string } | { kind: 'buscar' | 'tabla' | 'duelos' | 'records'; id: string; /** Se abrió desde la conversación, y ahí vuelve. */ by?: 'chat' };
interface State {
  view: View; rows: ChatRow[] | null; talks: Record<string, Talk>; typing: Record<string, Record<string, number>>;
  room: RoomMessage[]; roomNew: number; peek: { key: string; id: string; name: string; text: string; kind: ChatMessage['kind']; from?: string } | null;
}
let state: State = { view: null, rows: null, talks: {}, typing: {}, room: [], roomNew: 0, peek: null };
const subs = new Set<() => void>();
const set = (s: Partial<State>) => { state = { ...state, ...s }; subs.forEach((f) => f()); };
export const useChat = () => useSyncExternalStore((f) => { subs.add(f); return () => { subs.delete(f); }; }, () => state);
export const OFFLINE = 'No hay conexión. Prueba otra vez.';

// Lo escrito a medias y lo que no salió se guardan en este aparato: recargar o cerrar no los pierde.
export const drafts: Record<string, string> = {};
export const setDraft = (id: string, text: string) => { if (text) drafts[id] = text; else delete drafts[id]; keep(); };
let saving: ReturnType<typeof setTimeout> | undefined;
const box = () => `chat:${myId}`;
function write() {
  clearTimeout(saving); saving = undefined;
  if (!myId) return;
  const { sala: _, ...texts } = drafts;
  // Una foto o una nota de voz pesan demasiado para guardarlas aquí, y una invitación vieja ya no sirve.
  const unsent = Object.values(state.talks).flatMap((t) => t.mine).filter((d) => d.kind === 'texto' || d.kind === 'sticker' || d.kind === 'encuesta');
  try { if (unsent.length || Object.keys(texts).length) localStorage.setItem(box(), JSON.stringify({ texts, unsent })); else localStorage.removeItem(box()); } catch { /* modo privado o sin sitio */ }
}
function keep() { saving ??= setTimeout(write, 250); }
/** Al cerrar sesión no queda nada escrito para quien use el aparato después. */
export function forgetDrafts() {
  clearTimeout(saving); saving = undefined;
  try { localStorage.removeItem(box()); } catch { /* modo privado */ }
  for (const id of Object.keys(drafts)) delete drafts[id];
  set({ talks: {} });
}
function restore() {
  let saved: { texts?: Record<string, string>; unsent?: Draft[] } = {};
  try { saved = JSON.parse(localStorage.getItem(box()) ?? '{}'); } catch { /* dañado o modo privado */ }
  Object.assign(drafts, saved.texts);
  for (const d of saved.unsent ?? []) {
    // Lo de hace rato no sale solo: puede que ya no venga a cuento.
    const recent = Date.now() - d.at < 3_600_000;
    patch(d.chat, { mine: [...talkOf(d.chat).mine, { ...d, failed: recent ? OFFLINE : 'Se quedó sin enviar.' }] });
  }
  resend();
}
/** Lo que se quedó sin mandar por falta de señal sale al volver. */
function resend() { for (const t of Object.values(state.talks)) for (const d of t.mine) if (d.failed === OFFLINE) void post(d); }
const EMPTY: Talk = { list: [], mine: [], more: false, ready: false };
export const talkOf = (id: string) => state.talks[id] ?? EMPTY;
export const rowOf = (id: string) => state.rows?.find((r) => r.id === id);
const patch = (id: string, t: Partial<Talk>) => { set({ talks: { ...state.talks, [id]: { ...talkOf(id), ...t } } }); if (t.mine) keep(); };
/** Al bloquear o desbloquear cambia lo que se ve en los grupos: lo guardado se vuelve a pedir. */
export function forgetTalks() {
  const open = state.view && 'id' in state.view ? state.view.id : '';
  set({ talks: Object.fromEntries(Object.entries(state.talks).filter(([, t]) => t.mine.length).map(([id, t]) => [id, { ...EMPTY, mine: t.mine }])) });
  if (open) void loadTalk(open);
}

let myId = '';
/** La conversación que pidió un aviso, hasta saber quién entró. */
let wanted = '';
const openLater = (id: string) => { if (myId) show({ kind: 'chat', id }); else wanted = id; };
export const unreadCount = (s: State) => (s.rows ?? []).filter((r) => r.unread && (!r.muted || r.mention)).length;
/** Lo fijado arriba; después, lo más reciente. */
const order = (a: ChatRow, b: ChatRow) => +b.pinned - +a.pinned || (b.last?.id ?? 0) - (a.last?.id ?? 0);

/** Lo que dice un mensaje, en una línea. Su dibujo lo pone `Gist`. */
export function preview(m: { kind: ChatMessage['kind']; body: string; deleted?: boolean }): string {
  if (m.deleted) return 'Mensaje borrado';
  return m.kind === 'foto' ? m.body || 'Foto' : m.kind === 'sticker' ? STICKERS[m.body as StickerId]?.text ?? 'Sticker' : m.kind === 'invitacion' ? `Invitación a la sala ${m.body}` : m.kind === 'voz' ? 'Nota de voz' : m.body;
}

let insist: ReturnType<typeof setTimeout> | undefined;
export async function loadRows() {
  clearTimeout(insist);
  const who = myId, r = await ask('chats');
  if (who !== myId) return;
  // Una respuesta perdida no deja la lista en blanco: mientras no haya nada que enseñar, se vuelve a pedir.
  if (!r.ok) { if (!state.rows && myId) { clearTimeout(insist); insist = setTimeout(() => void loadRows(), 1000); } return; }
  // Una conversación recién abierta y todavía vacía no viene en la lista.
  const v = state.view;
  const blank = (state.rows ?? []).filter((x) => x.kind === 'dm' && !x.last && ((v && 'id' in v && v.id === x.id) || calling() === x.id) && !r.chats.some((y: ChatRow) => y.id === x.id));
  set({ rows: [...r.chats, ...blank] });
  learn(r.chats);
}
/** Trae lo último y lo une a lo que ya había, por si se perdió algo sin conexión. */
async function loadTalk(id: string) {
  const r = await ask('chat:abrir', { chat: id });
  if (!r.ok) { if (state.view && 'id' in state.view && state.view.id === id && !talkOf(id).ready) { toast(r.error!); show({ kind: 'lista' }); } return; }
  const now: ChatMessage[] = r.messages;
  const old = talkOf(id);
  // Si entre lo guardado y lo nuevo falta un trozo, se empieza de cero para no dejar huecos.
  const joins = old.list.length && now.length && now[0].id <= old.list[old.list.length - 1].id;
  patch(id, { ready: true, list: joins ? [...old.list.filter((m) => m.id < now[0].id), ...now] : now, more: joins ? old.more : r.more, mine: old.mine.filter((d) => !now.some((m) => m.key === d.key)) });
  upsert(r.chat);
  know(id, r.chat.live);
  read(id);
}
const older = new Map<string, Promise<void>>();
/** Si ya se está pidiendo, espera a esa misma respuesta. */
export function loadOlder(id: string): Promise<void> {
  const now = older.get(id);
  if (now) return now;
  const p = askOlder(id).finally(() => older.delete(id));
  older.set(id, p);
  return p;
}
async function askOlder(id: string) {
  const t = talkOf(id);
  if (!t.more || !t.list.length) return;
  const r = await ask('chat:abrir', { chat: id, before: t.list[0].id });
  if (r.ok && talkOf(id).list.length) { const now = talkOf(id); patch(id, { more: r.more, list: [...r.messages.filter((m: ChatMessage) => m.id < now.list[0].id), ...now.list] }); }
}
/** Carga hacia atrás hasta ese mensaje, de una sola vez. Dice si quedó a la vista. */
export async function loadBack(id: string, to: number): Promise<boolean> {
  const has = () => talkOf(id).list.some((m) => m.id === to);
  await older.get(id);
  const first = talkOf(id).list[0]?.id ?? 0;
  if (has() || !talkOf(id).more || to >= first) return has();
  const p = ask('chat:abrir', { chat: id, before: first, to }).then((r) => {
    const now = talkOf(id);
    if (r.ok && now.list[0]?.id === first) patch(id, { more: r.more, list: [...r.messages, ...now.list] });
  }).finally(() => older.delete(id));
  older.set(id, p);
  await p;
  return has();
}
function upsert(row: ChatRow) {
  const rest = (state.rows ?? []).filter((r) => r.id !== row.id);
  set({ rows: [...rest, row].sort(order) });
}
const watching = (id: string) => !document.hidden && state.view?.kind === 'chat' && state.view.id === id;
const sentRead: Record<string, number> = {};
function read(id: string) {
  if (watching(id)) clearNotes(`chat-${id}`);
  const last = talkOf(id).list.at(-1);
  if (!last || !watching(id)) return;
  const row = state.rows?.find((r) => r.id === id);
  if (row?.unread) set({ rows: state.rows!.map((r) => (r.id === id ? { ...r, unread: 0, mention: false } : r)) });
  if ((sentRead[id] ?? 0) >= last.id) return;
  sentRead[id] = last.id;
  void ask('chat:leido', { chat: id, id: last.id }).then((r) => { if (!r.ok) delete sentRead[id]; });
}

/** Sin abrirla, desde la lista. */
export function markRead(c: ChatRow) {
  if (!c.last) return;
  set({ rows: state.rows!.map((r) => (r.id === c.id ? { ...r, unread: 0, mention: false } : r)) });
  sentRead[c.id] = Math.max(sentRead[c.id] ?? 0, c.last.id);
  clearNotes(`chat-${c.id}`);
  void ask('chat:leido', { chat: c.id, id: c.last.id });
}
export async function setPinned(c: ChatRow, on: boolean) {
  const put = (pinned: boolean) => set({ rows: state.rows!.map((r) => (r.id === c.id ? { ...r, pinned } : r)).sort(order) });
  put(on);
  const r = await ask('chat:fijar', { chat: c.id, on });
  if (!r.ok) { put(!on); toast(r.error!); }
}
/** Se ve corregido al momento; si el servidor dice que no, vuelve a como estaba. */
export async function fix(m: ChatMessage, body: string): Promise<boolean> {
  if (body === m.body) return true;
  swap({ ...m, body, edited: true });
  const r = await ask('chat:corregir', { id: m.id, body });
  swap(r.ok ? r.message : m);
  if (!r.ok) toast(r.error!);
  return r.ok;
}

export function show(view: View) {
  set({ view, ...(view?.kind === 'sala' ? { roomNew: 0 } : {}), peek: null });
  if (view?.kind === 'lista') void loadRows();
  if (view?.kind === 'chat') void loadTalk(view.id);
}
/** Lo mismo, pasando de una pantalla a la otra. */
export const walk = (view: View, way: 'va' | 'vuelve' = 'va', trip?: Trip) => travel(way, () => show(view), trip);
export const viewNow = () => state.view;
/** Sale de una conversación: si se abrió desde una ficha, vuelve a ella; si no, a la lista. */
export const leaveTalk = (trip?: Trip) => walk(sheetNow() ? null : { kind: 'lista' }, 'vuelve', trip);
/** Cierra todo y vuelve a lo que había antes del chat. */
export const quit = () => { openSheet(null); show(null); };
/** Abre la conversación con una amistad. */
export async function talkTo(id: string) {
  const r = await ask('chat:con', { id });
  if (r.ok) walk({ kind: 'chat', id: r.chat }); else toast(r.error!);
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
  const r = d.photo || d.audio ? await upload(d) : await ask('chat:enviar', { chat: d.chat, kind: d.kind, body: d.body, reply: d.reply?.id, key: d.key, ...(d.poll ? { options: d.poll.options } : {}) });
  if (!r.ok) { mark(r.error); return false; }
  arrive(r.message);
  if (d.src) setTimeout(() => URL.revokeObjectURL(d.src!), 90_000);
  return true;
}
/** Las fotos y la voz van aparte: con mala señal tardan más de lo que aguanta la conexión de la partida, y así se ve cuánto falta. */
function upload(d: Draft): Promise<{ ok: boolean; error?: string; message?: any }> {
  return new Promise((done) => {
    const [head, data] = d.photo?.split(',') ?? [];
    const x = new XMLHttpRequest();
    const q = new URLSearchParams({ chat: d.chat, key: d.key, w: String(d.w ?? ''), h: String(d.h ?? ''), ...(d.reply ? { reply: String(d.reply.id) } : {}), ...(d.voice ? { ms: String(d.voice.ms), wave: d.voice.wave.join('.') } : {}) });
    x.open('POST', `/api/chat-archivo?${q}`);
    // Medio emoji, de un texto pegado y cortado, no se puede codificar.
    if (d.body) x.setRequestHeader('X-Texto', encodeURIComponent(d.body.replace(/[\ud800-\udfff]/gu, '')));
    x.setRequestHeader('Content-Type', d.audio ? 'audio/webm' : /^data:([^;]+)/.exec(head)![1]);
    x.timeout = 180_000;
    const step = (sent: number) => patch(d.chat, { mine: talkOf(d.chat).mine.map((m) => (m.key === d.key ? { ...m, sent } : m)) });
    x.upload.onprogress = (e) => { if (e.lengthComputable) step(e.loaded / e.total); };
    x.onload = () => { let r: any = null; try { r = JSON.parse(x.responseText); } catch { /* no era del juego */ } done(r?.ok ? r : { ok: false, error: r?.error ?? (d.audio ? 'No se pudo enviar esa nota de voz' : 'No se pudo enviar esa foto') }); };
    x.onerror = x.ontimeout = () => done({ ok: false, error: OFFLINE });
    step(0);
    x.send(d.audio ?? Uint8Array.from(atob(data), (c) => c.charCodeAt(0)));
  });
}
export const discard = (d: Draft) => patch(d.chat, { mine: talkOf(d.chat).mine.filter((x) => x.key !== d.key) });

function arrive(m: ChatMessage) {
  const t = talkOf(m.chat);
  if (t.ready && !t.list.some((x) => x.id === m.id)) {
    patch(m.chat, { list: [...t.list, m].sort((a, b) => a.id - b.id), mine: t.mine.filter((d) => d.key !== m.key) });
  } else patch(m.chat, { mine: t.mine.filter((d) => d.key !== m.key) });
  if (state.typing[m.chat]?.[m.from]) set({ typing: { ...state.typing, [m.chat]: { ...state.typing[m.chat], [m.from]: 0 } } });
  const row = state.rows?.find((r) => r.id === m.chat);
  // Quien ya está hablando ahí no tiene nada que leer de esa charla.
  const foreign = m.from !== myId && m.kind !== 'nota' && !(m.kind === 'charla' && calling() === m.chat);
  if (row && (row.last?.id ?? 0) < m.id) upsert({ ...row, last: m, unread: foreign && !watching(m.chat) ? row.unread + 1 : row.unread, mention: row.mention || (!watching(m.chat) && !!m.to?.includes(myId)) });
  const peek = () => {
    const c = state.rows?.find((r) => r.id === m.chat);
    const call = !!m.to?.includes(myId);
    if (!c || !foreign || watching(m.chat) || (c.muted && !call) || (m.kind === 'charla' && !m.call?.live)) return;
    if (m.kind === 'charla') rings(); else pop();
    set({ peek: { key: `c${m.id}`, id: m.chat, from: m.from, name: call ? `${m.name} te mencionó en ${c.name}` : c.kind === 'grupo' ? `${m.name} en ${c.name}` : m.name, text: withNames(preview(m), c.members), kind: m.kind } });
  };
  // La primera vez que alguien escribe, esa conversación todavía no está en la lista.
  if (row) peek(); else void loadRows().then(peek);
  read(m.chat);
}
const swap = (m: ChatMessage) => {
  const t = talkOf(m.chat);
  patch(m.chat, { list: t.list.map((x) => (x.id === m.id ? m : x.reply?.id === m.id ? { ...x, reply: { ...x.reply, body: m.body.slice(0, 140), deleted: m.deleted } } : x)) });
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
  // Hablando no se recarga la página: lo que tapa la sala se quita aquí.
  if (calling()) show(null);
  void goToRoom(code);
}

// ───────── Chat de la sala ─────────

export async function sayInRoom(kind: 'texto' | 'sticker', body: string): Promise<string | null> {
  const r = await ask('sala:chat', { kind, body });
  return r.ok ? null : r.error!;
}
export const hidePeek = () => set({ peek: null });

export function setMyId(id: string) {
  if (id === myId) return;
  write();
  for (const k of Object.keys(drafts)) if (k !== 'sala') delete drafts[k];
  myId = id;
  set({ rows: null, talks: {}, typing: {}, peek: null, ...(state.view && state.view.kind !== 'sala' && !id ? { view: null } : {}) });
  forgetCalls();
  if (!id) return;
  restore();
  void loadRows();
  if (wanted) { show({ kind: 'chat', id: wanted }); wanted = ''; }
}

export function bootChat() {
  const link = (url: string) => new URL(url, location.href).searchParams.get('chat');
  const first = link(location.href);
  if (first) { wanted = first; history.replaceState(null, '', '/'); }
  navigator.serviceWorker?.addEventListener('message', (e) => {
    const url = e.data?.url && new URL(e.data.url, location.href).searchParams, id = url && url.get('chat');
    if (id) openLater(id);
    // Tocó un aviso mientras habla: lo que haría una recarga, sin recargar.
    else if (url && calling() && !seat.get()) { if (url.has('sala')) void joinFrom(url.get('sala')!); else if (url.has('amigos')) { show(null); openSheet('amigos'); } }
  });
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
  socket.on('presencia', (p: { id: string; status: ChatRow['members'][0]['status'] }) => {
    if (state.rows?.some((r) => r.members.some((m) => m.id === p.id))) set({ rows: state.rows.map((r) => ({ ...r, members: r.members.map((m) => (m.id === p.id ? { ...m, status: p.status } : m)) })) });
  });
  // También si el cambio se hizo en otro de sus aparatos.
  socket.on('amistades', forgetTalks);
  addEventListener('pagehide', write);
  socket.on('sala:chats', (list: RoomMessage[]) => set({ room: list, roomNew: 0 }));
  socket.on('sala:chat', (m: RoomMessage) => {
    const open = state.view?.kind === 'sala';
    set({ room: [...state.room.filter((x) => x.id !== m.id), m].slice(-80), roomNew: open ? 0 : state.roomNew + 1, ...(open ? {} : { peek: { key: `s${m.id}`, id: 'sala', from: m.from, name: m.name, text: preview(m), kind: m.kind } }) });
  });
  const seen = () => { if (socket.connected) socket.emit('visible', !document.hidden); };
  socket.on('connect', () => {
    seen();
    if (!myId) return;
    void loadRows();
    if (state.view?.kind === 'chat') void loadTalk(state.view.id);
    resend();
  });
  document.addEventListener('visibilitychange', () => { seen(); if (document.hidden) write(); if (!document.hidden && state.view?.kind === 'chat') read(state.view.id); });
}
