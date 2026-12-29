import { useSyncExternalStore } from 'react';
import { socket } from './net.ts';

/*
 * Quién está hablando ahora. El aro de su foto se mueve con su voz, esté donde esté: la sala, el ranking, su turno o la TV.
 * Se pinta directo en la página, sin volver a dibujar nada: la voz cambia muchas veces por segundo.
 */
interface Talk { level: number; at: number; shown: number }
const talks = new Map<string, Talk>();
let timer: ReturnType<typeof setInterval> | undefined;
/** Cuánto suena ahora alguien a quien se oye directo. Lo pone `microfono.ts`. */
let gauge: (id: string) => number | undefined = () => undefined;
export const measureWith = (f: typeof gauge) => { gauge = f; };
/** Con qué otro nombre sale esa persona en la pantalla: en la partida, quien habla por la charla de un chat. Lo pone `microfono.ts`. */
let twin: (id: string) => string | undefined = () => undefined;
export const alsoAs = (f: typeof twin) => { twin = f; };
const names = (id: string) => { const t = twin(id); return t ? [id, t] : [id]; };
/** De la fuerza de la voz a lo que crece el aro: hablar normal ya lo mueve, y gritar no lo saca de la pantalla. */
const curve = (v: number) => Math.min(1, (v * 6) ** 0.6);
/** Cuánto suena un trozo de voz, el mío o uno que llegó por el servidor. */
export const heard = (id: string, v: number) => { const t = talks.get(id); if (t) { t.level = curve(v); t.at = performance.now(); } };

/** Quien se calla se apaga. También una foto que ahora es de otra persona. */
const clean = () => { const on = new Set([...talks.keys()].flatMap(names)); for (const el of document.querySelectorAll<HTMLElement>('[data-habla]')) if (!on.has(el.dataset.quien ?? '')) el.removeAttribute('data-habla'); };
function paint() {
  const now = performance.now();
  clean();
  for (const [id, t] of talks) {
    const v = gauge(id);
    if (v !== undefined) { t.level = curve(v); t.at = now; }
    // La TV no recibe la voz, solo el aviso de quién habla: el aro se mueve con un vaivén que se le parece.
    const want = now - t.at < 300 ? t.level : 0.52 + 0.34 * Math.sin(now / 95) * Math.sin(now / 410 + id.length);
    t.shown += (want - t.shown) * (want > t.shown ? 0.75 : 0.4);
    for (const el of document.querySelectorAll<HTMLElement>(names(id).map((x) => `[data-quien="${x}"]`).join())) { el.setAttribute('data-habla', ''); el.style.setProperty('--voz', t.shown.toFixed(2)); }
  }
}

/** Quiénes hablan, por orden de llegada. Se quedan un momento después de callar: entre frase y frase hay pausas. */
let list: string[] = [];
const subs = new Set<() => void>();
const late = new Map<string, ReturnType<typeof setTimeout>>();
const say = (next: string[]) => { list = next; subs.forEach((f) => f()); };
export const useTalking = () => useSyncExternalStore((f) => { subs.add(f); return () => { subs.delete(f); }; }, () => list);

function set(id: string, on: boolean) {
  if (on === talks.has(id)) return;
  clearTimeout(late.get(id));
  if (on) {
    talks.set(id, { level: 0.4, at: 0, shown: 0 });
    if (!list.includes(id)) say([...list, id]);
  } else {
    talks.delete(id);
    late.set(id, setTimeout(() => say(list.filter((x) => x !== id)), 1400));
  }
  clearInterval(timer);
  timer = talks.size ? setInterval(paint, 90) : undefined;
  if (on) paint(); else clean();
}
/** Al público la voz le llega un instante después de dicha: la luz de la foto la espera. Lo pone `oyente.ts`. */
let lag = 0;
let waits: ReturnType<typeof setTimeout>[] = [];
const forget = () => { waits.forEach(clearTimeout); waits = []; };
export const lagBy = (ms: number) => { forget(); lag = ms; };
socket.on('voz:habla', (x: { id: string; on: boolean }) => { if (lag) waits.push(setTimeout(() => { waits.shift(); set(x.id, x.on); }, lag)); else set(x.id, x.on); });
/** Se acabó de hablar aquí: nadie se queda encendido. */
export const hush = () => { forget(); for (const id of [...talks.keys()]) set(id, false); };
for (const e of ['disconnect', 'expulsado']) socket.on(e, hush);
