import { useSyncExternalStore } from 'react';
import { VOICE_MAX, type Voice } from '../../shared/types.ts';
import { toast } from './cuenta.ts';
import { audioContext } from './sound.ts';

// ───────── Grabar ─────────

// El iPhone de antes no entiende el formato de Chrome: siempre que se pueda se graba en el que entienden todos.
const TYPES = ['audio/mp4;codecs=mp4a.40.2', 'audio/webm;codecs=opus', 'audio/webm', 'audio/mp4', 'audio/ogg;codecs=opus'];
export const canRecord = () => !!navigator.mediaDevices?.getUserMedia && 'MediaRecorder' in window;
export interface Clip extends Voice { audio: Blob }
export interface Take { levels: number[]; since: number; stop(): Promise<Clip | null>; cancel(): void }

/** Resume lo grabado en 36 barras. */
function drawing(levels: number[]): number[] {
  const n = 36, top = Math.max(0.04, ...levels);
  return Array.from({ length: n }, (_, i) => {
    const part = levels.slice(Math.floor((i * levels.length) / n), Math.max(Math.floor(((i + 1) * levels.length) / n), Math.floor((i * levels.length) / n) + 1));
    return Math.round(31 * (Math.max(0, ...part) / top) ** 0.8);
  });
}
/** Pide el micrófono y empieza. `ended` se llama al llegar al minuto o si algo lo corta. */
export async function record(ended: () => void): Promise<Take> {
  const ctx = audioContext();
  // En una sala con la voz en vivo, mientras se graba ni se manda ni se oye a los demás.
  const live = (on: boolean) => dispatchEvent(new CustomEvent('graba', { detail: on }));
  live(true);
  const stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true } }).catch((err) => { live(false); throw err; });
  const free = () => { stream.getTracks().forEach((t) => t.stop()); live(false); };
  try {
    const mimeType = TYPES.find((t) => MediaRecorder.isTypeSupported?.(t));
    const rec = new MediaRecorder(stream, { ...(mimeType ? { mimeType } : {}), audioBitsPerSecond: 32_000 });
    const chunks: Blob[] = [];
    const levels: number[] = [];
    let source: MediaStreamAudioSourceNode | null = null;
    let meter: AnalyserNode | null = null;
    try { if (ctx) { source = ctx.createMediaStreamSource(stream); meter = ctx.createAnalyser(); meter.fftSize = 1024; source.connect(meter); } } catch { meter = null; }
    const wave = new Uint8Array(1024);
    rec.ondataavailable = (e) => { if (e.data.size) chunks.push(e.data); };
    let finish: () => void;
    const over = new Promise<void>((ok) => { finish = ok; });
    rec.onstop = () => { clearInterval(timer); clearTimeout(limit); source?.disconnect(); free(); finish(); };
    rec.start();
    const since = performance.now();
    let ms = 0;
    const halt = () => { if (rec.state !== 'inactive') { ms = Math.min(VOICE_MAX, performance.now() - since); rec.stop(); } };
    const timer = setInterval(() => {
      if (!meter) return void levels.push(0.3);
      meter.getByteTimeDomainData(wave);
      let top = 0;
      for (const v of wave) top = Math.max(top, Math.abs(v - 128) / 128);
      levels.push(top);
    }, 90);
    const limit = setTimeout(() => { halt(); ended(); }, VOICE_MAX);
    stream.getTracks()[0]?.addEventListener('ended', () => { halt(); ended(); });
    return {
      levels, since, cancel: halt,
      async stop() {
        halt();
        await over;
        const audio = new Blob(chunks, { type: rec.mimeType });
        return ms < 600 || !audio.size ? null : { audio, ms: Math.round(ms), wave: drawing(levels) };
      },
    };
  } catch (err) { free(); throw err; }
}
export const whyNot = (err: unknown) => ((err as Error)?.name === 'NotAllowedError' ? 'Para grabar, permite el micrófono en los ajustes de esta página'
  : (err as Error)?.name === 'NotFoundError' ? 'Este aparato no tiene micrófono' : 'No se pudo grabar. Prueba otra vez.');
export const lapse = (ms: number) => { const s = Math.max(0, Math.round(ms / 1000)); return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`; };

// ───────── Escuchar ─────────

interface Now { key: string; playing: boolean; at: number; rate: number }
let now: Now = { key: '', playing: false, at: 0, rate: 1 };
let length = 1;
let audio: HTMLAudioElement | null = null;
const subs = new Set<() => void>();
const set = (n: Partial<Now>) => { now = { ...now, ...n }; subs.forEach((f) => f()); };
export const useVoice = () => useSyncExternalStore((f) => { subs.add(f); return () => { subs.delete(f); }; }, () => now);

function player(): HTMLAudioElement {
  if (audio) return audio;
  audio = new Audio();
  audio.preload = 'auto';
  const follow = () => {
    if (!now.playing || !audio) return;
    set({ at: Math.min(1, (audio.currentTime * 1000) / length) });
    requestAnimationFrame(follow);
  };
  audio.onplaying = () => { audio!.playbackRate = now.rate; follow(); };
  audio.onended = () => set({ playing: false, at: 0 });
  audio.onpause = () => { if (!audio!.ended) set({ playing: false }); };
  audio.onerror = () => { if (now.key) { set({ playing: false, key: '', at: 0 }); toast('Este teléfono no pudo tocar la nota de voz'); } };
  return audio;
}
/** Suena una sola a la vez. Tiene que llamarse dentro del toque: el iPhone no la deja sonar después. */
export function playVoice(key: string, src: string, ms: number) {
  const a = player();
  if (now.key === key && now.playing) return a.pause();
  if (now.key !== key) { length = ms; set({ key, at: 0 }); a.src = src; }
  set({ playing: true });
  a.play().catch((err) => { if (err?.name !== 'AbortError') set({ playing: false }); });
}
export function seekVoice(key: string, at: number) {
  if (now.key !== key || !audio) return;
  try { audio.currentTime = (at * length) / 1000; set({ at }); } catch { /* todavía cargando */ }
}
export function faster() {
  const rate = now.rate === 1 ? 1.5 : now.rate === 1.5 ? 2 : 1;
  set({ rate });
  if (audio) audio.playbackRate = rate;
}
export function hushVoice() { if (now.key) { audio?.pause(); set({ key: '', playing: false, at: 0 }); } }
