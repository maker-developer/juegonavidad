import { useSyncExternalStore } from 'react';
import type { RoomView } from '../../shared/types.ts';
import { BYTES, FRAME, RATE, unpack, type Aire, type Piece } from '../../shared/voz.ts';
import { heard, hush, lagBy } from './hablan.ts';
import { COARSE, pass, power, RELAY, sounding, workshop } from './microfono.ts';
import { socket } from './net.ts';
import { audioContext, setSound, soundOn } from './sound.ts';

/*
 * Quien mira una partida en vivo oye a quienes juegan y lo permiten. No abre ningún micrófono ni se conecta con nadie: la voz le llega por
 * el servidor en tandas de 200 ms, y se guarda algo más que en una llamada antes de tocarla, para que no se corte.
 * A quién se puede oír lo dice `server/microfono.ts`; el aro de quien habla lo pinta `hablan.ts`, y el botón está en `Vivo.tsx`.
 */

/** `open`: quienes tienen el micrófono abierto para el público. `on`: se les está oyendo. */
interface Look { open: string[]; on: boolean }
let look: Look = { open: [], on: false };
const subs = new Set<() => void>();
export const useOyente = () => useSyncExternalStore((f) => { subs.add(f); return () => { subs.delete(f); }; }, () => look);

/** Lo que se espera antes de tocar la primera tanda, en muestras y en milisegundos. */
const WAIT = 4800, LATE = (WAIT / RATE) * 1000;
const NADA: Aire = { open: [], near: false };
let air = NADA;
/** La partida y la conexión en las que ya se preguntó a quién se puede oír. */
let seat = '';
/** Lo que escogió la persona en esta partida. Sin tocar nada se oye, salvo que entre desde la casa de quienes juegan: ahí ya se oyen. */
let pick: boolean | null = null;
/** Lo último que se le dijo al servidor. */
let told = false;
let ctx: AudioContext | null = null;

interface Voice { node: AudioWorkletNode; at: number }
const voices = new Map<string, Voice>();
let out: AudioNode | null = null;
async function voice(id: string): Promise<Voice | null> {
  const c = await workshop();
  if (!c || !look.on) return null;
  const was = voices.get(id);
  if (was) return was;
  if (!out) { out = pass(c, 7400); out.connect(c.destination); }
  const node = new AudioWorkletNode(c, 'suena', { numberOfInputs: 0, outputChannelCount: [1], processorOptions: { want: WAIT, least: 3200, most: 9600, slack: WAIT } });
  node.connect(out);
  const v = { node, at: Date.now() };
  voices.set(id, v);
  return v;
}
const drop = (id: string) => { const v = voices.get(id); if (v) { voices.delete(id); v.node.port.postMessage(null); v.node.disconnect(); } };
setInterval(() => { for (const [id, v] of voices) if (Date.now() - v.at > 8000) drop(id); }, 4000);

socket.on('voz:tanda', (id: string, data: ArrayBuffer) => {
  if (!look.on) return;
  const all = new Uint8Array(data), list: Piece[] = [];
  for (let i = 0; i + BYTES <= all.length; i += BYTES) { const x = unpack(all.subarray(i, i + BYTES)); if (x) list.push(x); }
  // El aro se mueve cuando suena, y no cuando llega.
  list.map((x) => power(x.pcm)).forEach((v, i) => setTimeout(() => heard(id, v), LATE + (i * FRAME * 1000) / RATE));
  // Hay teléfonos que a ratos no dejan abrir el sonido: se pierde esa tanda y se prueba con la siguiente.
  voice(id).then((v) => { if (v) { v.at = Date.now(); for (const x of list) v.node.port.postMessage(x, [x.pcm.buffer]); } }, () => {});
});

function refresh() {
  // El navegador no deja sonar nada hasta el primer toque: mientras tanto no se le pide voz a nadie. En el móvil, tampoco con la app guardada.
  const want = !!seat && RELAY && (pick ?? !air.near) && soundOn() && ctx?.state === 'running' && !(document.hidden && COARSE());
  if (seat && want !== told && socket.connected) { told = want; socket.emit('voz:oigo', { on: want }, () => {}); }
  const next = { open: RELAY ? air.open : [], on: want && air.open.length > 0 };
  if (!next.on) for (const id of [...voices.keys()]) drop(id);
  sounding(next.on);
  if (next.on !== look.on || next.open.join() !== look.open.join()) { look = next; subs.forEach((f) => f()); }
}
/** Que se oiga o no. Dentro del toque: el navegador solo deja sonar así. */
export function hear(v: boolean) {
  pick = v;
  if (v && !soundOn()) setSound(true);
  audioContext();
  refresh();
}
socket.on('voz:publico', (x: Aire) => { if (!seat) return; air = x; refresh(); });
// El estado de la partida es la señal de que el servidor ya nos tiene entre el público: al entrar y después de cada corte.
socket.on('estado', (r: RoomView) => {
  const at = r.mira ? `${r.code} ${socket.id}` : '';
  if (at === seat) return;
  if (!at) return leaveStand();
  if (!seat.startsWith(r.code)) pick = null;
  seat = at; told = false; air = NADA;
  lagBy(LATE);
  if (!ctx) { ctx = audioContext(); ctx?.addEventListener('statechange', refresh); }
  socket.emit('voz:oigo', { on: false }, () => {});
  refresh();
});
/** Ya no se está mirando: se deja de oír y se apagan las luces. */
export function leaveStand() {
  if (!seat) return;
  seat = ''; air = NADA; told = false;
  lagBy(0);
  hush();
  refresh();
}
socket.on('vivo:fin', leaveStand);
socket.on('disconnect', () => { if (seat) { seat = seat.split(' ')[0]; told = false; } });
for (const e of ['sonido', 'visibilitychange']) (e === 'sonido' ? window : document).addEventListener(e, refresh);
