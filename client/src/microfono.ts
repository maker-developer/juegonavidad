import { useEffect, useSyncExternalStore } from 'react';
import { FRAME, Packer, RATE, unpack, type Crew, type Hush, type Mate } from '../../shared/voz.ts';
import type { RoomView } from '../../shared/types.ts';
import { toast } from './cuenta.ts';
import { heard, measureWith } from './hablan.ts';
import { socket } from './net.ts';
import { audioContext, setSound, soundOn } from './sound.ts';

/*
 * La voz en vivo. Cada quien abre su micrófono y los demás oyen.
 *
 * Va directa de un teléfono a otro (WebRTC). Mientras dos no están conectados, o si nunca lo logran, la voz pasa por nuestro servidor:
 * así se oye desde el primer instante y un cambio de wifi a datos no la corta. El servidor (`server/microfono.ts`) presenta a la gente,
 * dice a quién le toca silencio y guarda el tope del mes. El aro de quien habla lo pinta `hablan.ts`; el botón, `Microfono.tsx`.
 */

type Mic = 'cerrado' | 'abriendo' | 'abierto';
export interface Look {
  mic: Mic; hush: Hush;
  /** Quienes tienen el micrófono abierto, sin contarme. */
  open: string[];
  /** A quienes no quiero oír, y a quienes no hace falta porque están a mi lado. */
  off: string[]; near: string[];
  /** Tienen el micrófono abierto, pero ni directo ni por el servidor llega su voz. */
  lost: string[];
  /** Alguien de mi cuarto tiene el micrófono abierto: lo que dicen los demás ya suena en su teléfono. */
  by: string | null;
  /** Antes de abrir el micrófono hay que preguntar quién está al lado. */
  ask: boolean;
  /** Se intentó abrir y no se pudo: no tiene, o no se dio permiso. */
  no: boolean;
}
const NONE: Look = { mic: 'cerrado', hush: '', open: [], off: [], near: [], lost: [], by: null, ask: false, no: false };
let look = NONE;
const subs = new Set<() => void>();

/** Este aparato. Si la misma persona abre el juego en otro, la voz se va con el último. */
const tab = Math.random().toString(36).slice(2, 12);
const DIRECT = 'RTCPeerConnection' in window && 'RTCRtpTransceiver' in window;
const RELAY = 'AudioWorkletNode' in window;
const ICE: RTCConfiguration = { iceServers: [{ urls: ['stun:stun.l.google.com:19302', 'stun:stun.cloudflare.com:3478'] }], bundlePolicy: 'max-bundle' };

let code = '';
let me = '';
let crew: Crew | null = null;
let hush: Hush = '';
/** Otro aparato mío lleva la voz. */
let passive = false;
/** Lo que quiere la persona, aunque ahora mismo esté en pausa. */
let want = false;
let failed = false;
let mic: Mic = 'cerrado';
let track: MediaStreamTrack | null = null;
/** Por qué el micrófono está en pausa: la app está oculta o se graba una nota de voz. */
const pauses = new Set<string>();
/** A quienes silenció la persona. Aguanta una recarga. */
let mute = new Set<string>();
/** Hasta el primer toque el navegador no deja sonar nada (al recargar, por ejemplo): mientras tanto no se le pide voz a nadie. */
let touched = (navigator as { userActivation?: { hasBeenActive: boolean } }).userActivation?.hasBeenActive ?? true;

const others = (): Mate[] => crew?.people.filter((m) => m.id !== me) ?? [];
const beside = (id: string) => !!crew?.near.includes(id);
const quiet = (id: string) => mute.has(id) || beside(id);
/**
 * En un mismo cuarto suena un solo teléfono: el de quien tiene el micrófono abierto, que sabe descontar lo que él mismo toca.
 * Si sonaran dos, el micrófono recogería al otro y quien está lejos se oiría a sí mismo.
 */
function speaker(): string | null {
  const open = others().filter((m) => m.mic && beside(m.id)).map((m) => m.id);
  if (mic === 'abierto') open.push(me);
  const one = open.sort()[0];
  return !one || one === me ? null : one;
}
const listening = () => touched && !!code && !passive && !hush && soundOn() && !pauses.size && !speaker();

// ───────── De teléfono a teléfono ─────────

interface Line {
  id: string; tab: string; pc: RTCPeerConnection; port: RTCRtpTransceiver | null;
  /** Cada conexión nueva con la misma persona lleva un número: lo que llegue de una vieja se ignora. */
  n: number; live: boolean; el: HTMLAudioElement | null; ear: MediaStreamTrack | null;
  ice: RTCIceCandidateInit[]; out: RTCIceCandidateInit[]; post?: ReturnType<typeof setTimeout>;
  work: Promise<void>; tries: number; next: number; idle: number; gone: number;
}
const lines = new Map<string, Line>();
const rounds = new Map<string, number>();
/** Propone siempre la misma de las dos partes, para que no se crucen. */
const leads = (id: string) => me < id;
const sounds = (l?: Line) => !!l?.live && !!l.el && !l.el.paused;
/** Si no se logra, se vuelve a intentar enseguida una vez, y luego con más calma: hay redes que no dejan, y para eso está el servidor. */
/**
 * En iPhone cada reproductor necesita su propio toque para poder sonar. En el primero se prepara uno por persona:
 * así la voz de quien hable después sale directa y al momento.
 */
const players: HTMLAudioElement[] = [];
function ready() {
  const used = [...lines.values()].filter((l) => l.el).length;
  while (used + players.length < others().length) { const el = new Audio(); el.load(); players.push(el); }
}
const PATIENCE = [12_000, 12_000, 30_000, 60_000, 120_000];
const later = (l: Line) => { l.next = Date.now() + PATIENCE[Math.min(l.tries++, PATIENCE.length - 1)]; };

/** Voz ligera: 28 kbps, casi nada mientras nadie habla, y con remiendos para lo que se pierda. */
function light(sdp: string) {
  const many = (crew?.people.length ?? 0) > 6;
  return sdp.replace(/a=fmtp:(\d+) ([^\r\n]*useinbandfec=1[^\r\n]*)/g, (_, k, x) => `a=fmtp:${k} ${x.replace(/;(usedtx|maxaveragebitrate)=\d+/g, '')};usedtx=1;maxaveragebitrate=${many ? 22_000 : 28_000}${many ? '\r\na=ptime:40' : ''}`);
}
const tell = (l: Line, x: object) => { if (socket.connected) socket.emit('voz:a', { to: l.id, tab: l.tab, d: JSON.stringify({ n: l.n, ...x }) }); };
const current = (l: Line) => lines.get(l.id) === l;

function drop(l: Line, bye = false) {
  if (current(l)) lines.delete(l.id);
  if (bye) tell(l, { bye });
  clearTimeout(l.post);
  l.pc.onicecandidate = l.pc.ontrack = l.pc.onconnectionstatechange = l.pc.oniceconnectionstatechange = null;
  l.pc.close();
  if (l.el) { l.el.onpause = null; l.el.pause(); l.el.srcObject = null; players.push(l.el); }
}
function connect(m: Mate, n: number): Line {
  const pc = new RTCPeerConnection(ICE);
  const l: Line = { id: m.id, tab: m.tab, pc, port: null, n, live: false, el: null, ear: null, ice: [], out: [], work: Promise.resolve(), tries: 0, next: 0, idle: 0, gone: 0 };
  lines.set(m.id, l);
  pc.onicecandidate = (e) => {
    if (!e.candidate?.candidate) return;
    l.out.push(e.candidate.toJSON());
    // De unas pocas en unas pocas, y no un recado por cada una.
    l.post ??= setTimeout(() => { l.post = undefined; tell(l, { ice: l.out.splice(0) }); }, 100);
  };
  pc.ontrack = (e) => {
    l.ear = e.track;
    l.el ??= players.pop() ?? new Audio();
    l.el.autoplay = true;
    l.el.setAttribute('playsinline', '');
    l.el.srcObject = new MediaStream([e.track]);
    // Una llamada o Siri lo pausan: se intenta seguir, y mientras tanto la voz viene por el servidor.
    l.el.onpause = () => { refresh(); setTimeout(() => { if (current(l) && !document.hidden) start(l); }, 400); };
    start(l);
  };
  pc.onconnectionstatechange = pc.oniceconnectionstatechange = () => {
    const s = pc.connectionState ?? pc.iceConnectionState;
    const live = s === 'connected' || (s as string) === 'completed';
    if (live) l.tries = 0;
    else if (s === 'failed') { if (l.tries < 2) l.next = Date.now(); }
    else if (s === 'disconnected') { l.tries = 0; l.next = Date.now() + 2500; }
    if (live !== l.live) { l.live = live; refresh(); }
  };
  return l;
}
/** El navegador solo deja sonar después de un toque: si dice que no, se prueba en el siguiente. */
function start(l: Line) { l.el?.play().then(() => { touched = true; refresh(); }, refresh); }

function offer(l: Line, again = false) {
  later(l);
  l.work = l.work.then(async () => {
    if (!current(l)) return;
    if (!l.port) { l.port = l.pc.addTransceiver('audio', { direction: 'sendrecv' }); await l.port.sender.replaceTrack(track); }
    const o = await l.pc.createOffer(again ? { iceRestart: true } : undefined);
    if (!current(l)) return;
    await l.pc.setLocalDescription(o);
    tell(l, { sdp: l.pc.localDescription });
  }).catch(() => {});
}
function call(m: Mate) {
  const n = (rounds.get(m.id) ?? 0) + 1;
  rounds.set(m.id, n);
  offer(connect(m, n));
}

socket.on('voz:de', (x: { from: string; tab: string; d: string }) => {
  const m = others().find((y) => y.id === x.from && y.tab === x.tab);
  if (!m || !DIRECT || passive) return;
  let d: { n: number; sdp?: RTCSessionDescriptionInit; ice?: RTCIceCandidateInit[]; again?: boolean; bye?: boolean };
  try { d = JSON.parse(x.d); } catch { return; }
  let l = lines.get(m.id);
  if (d.sdp?.type === 'offer' && !leads(m.id) && (!l || l.tab !== m.tab || d.n > l.n)) { if (l) drop(l); l = connect(m, d.n); }
  if (!l || l.n !== d.n) return;
  const it = l;
  if (d.bye) return drop(it);
  if (d.again && leads(m.id) && !it.live && Date.now() > it.next - 5000) return offer(it, true);
  it.work = it.work.then(async () => {
    if (!current(it)) return;
    const pc = it.pc;
    if (d.sdp) {
      if (d.sdp.type === 'answer' ? pc.signalingState !== 'have-local-offer' : leads(m.id)) return;
      await pc.setRemoteDescription({ type: d.sdp.type, sdp: light(String(d.sdp.sdp)) });
      if (d.sdp.type === 'offer') {
        later(it);
        it.port = pc.getTransceivers()[0];
        it.port.direction = 'sendrecv';
        await it.port.sender.replaceTrack(track);
        await pc.setLocalDescription(await pc.createAnswer());
        tell(it, { sdp: pc.localDescription });
      }
      for (const c of it.ice.splice(0)) await pc.addIceCandidate(c).catch(() => {});
    }
    for (const c of d.ice ?? []) if (pc.remoteDescription) await pc.addIceCandidate(c).catch(() => {}); else it.ice.push(c);
  }).catch(() => {});
});

/** Hace falta una conexión con cada quien mientras uno de los dos tenga el micrófono abierto, salvo que estén juntos. */
const needs = (m: Mate) => (mic !== 'cerrado' || m.mic) && !beside(m.id);
function weave() {
  if (passive || pauses.has('oculta')) return;
  const now = Date.now();
  const people = new Map(others().map((m) => [m.id, m]));
  for (const l of [...lines.values()]) {
    const m = people.get(l.id);
    // Un corte de señal de unos segundos no deshace una conexión que sigue sonando.
    if (!m) { l.gone ||= now; if (now - l.gone > 15_000) drop(l); continue; }
    l.gone = 0;
    if (m.tab !== l.tab) { drop(l); continue; }
    if (needs(m)) l.idle = 0;
    else { l.idle ||= now; if (now - l.idle > 90_000) { drop(l, true); continue; } }
    if (!l.live && !l.idle && now > l.next && socket.connected) { if (leads(l.id)) offer(l, true); else { later(l); tell(l, { again: true }); } }
  }
  if (DIRECT) for (const m of people.values()) if (leads(m.id) && !lines.has(m.id) && needs(m)) call(m);
}
measureWith((id) => { const l = lines.get(id); return sounds(l) ? l!.pc.getReceivers()[0]?.getSynchronizationSources?.()[0]?.audioLevel : undefined; });

// ───────── Por el servidor ─────────

/*
 * Dos ayudantes que trabajan en el hilo del sonido. `oye` corta mi voz en trozos de 40 ms a 16 kHz. `suena` guarda los que llegan y los
 * toca seguidos: espera un poco antes de empezar, espera más si la red va a tirones, y si se le acumulan los toca algo más rápido.
 */
const WORK = `
registerProcessor('oye', class extends AudioWorkletProcessor {
  constructor() { super(); this.b = new Float32Array(${FRAME}); this.n = 0; this.t = 0; this.was = 0; this.r = sampleRate / ${RATE}; }
  process(inputs) {
    const x = inputs[0][0];
    if (!x) return true;
    for (; this.t < x.length; this.t += this.r) {
      const i = Math.floor(this.t), a = i ? x[i - 1] : this.was;
      this.b[this.n++] = a + (x[i] - a) * (this.t - i);
      if (this.n === ${FRAME}) { this.port.postMessage(this.b.slice()); this.n = 0; }
    }
    this.t -= x.length; this.was = x[x.length - 1];
    return true;
  }
});
registerProcessor('suena', class extends AudioWorkletProcessor {
  constructor() {
    super();
    this.q = []; this.have = 0; this.on = false; this.p = 0; this.want = 1280; this.tail = 0; this.rise = 0; this.calm = 0; this.end = false;
    this.port.onmessage = ({ data: d }) => {
      if (!d) { this.q = []; this.have = this.p = 0; this.on = false; return; }
      this.q.push(d); this.have += d.pcm.length; if (d.last) this.end = true;
      if (this.have > ${RATE}) while (this.have > this.want && this.q.length > 1) { this.have -= this.q[0].pcm.length - this.p; this.p = 0; this.q.shift(); this.rise = 0; }
    };
  }
  process(_, outputs) {
    const out = outputs[0][0], r = ${RATE} / sampleRate * (this.have > this.want + 1600 ? 1.08 : 1);
    for (let i = 0; i < out.length; i++) {
      if (!this.on && (this.have >= this.want || (this.end && this.have > 0))) { this.on = true; this.rise = 0; }
      const c = this.on ? this.q[0] : null;
      if (!c) {
        // Se acabó antes de tiempo: la próxima vez se espera un poco más. Si es que dejó de hablar, no pasa nada.
        if (this.on) { this.on = false; if (!this.over) { this.want = Math.min(4800, this.want + 640); this.calm = 0; } this.over = false; }
        out[i] = this.tail *= 0.985;
        continue;
      }
      const k = this.p | 0, f = this.p - k, a = c.pcm[k], b = k + 1 < c.pcm.length ? c.pcm[k + 1] : this.q[1] ? this.q[1].pcm[0] : a;
      const v = a + (b - a) * f;
      this.rise = Math.min(1, this.rise + 0.004);
      out[i] = this.tail = this.tail + (v - this.tail) * this.rise;
      this.p += r; this.have = Math.max(0, this.have - r);
      if (this.p >= c.pcm.length) {
        this.p -= c.pcm.length; this.q.shift(); this.over = c.last; if (c.last) this.end = false;
        if (this.q[0] && ((this.q[0].n - c.n) & 127) !== 1) this.rise = 0;
        if (++this.calm > 250 && this.want > 960) { this.want -= 160; this.calm = 200; }
      }
    }
    return true;
  }
});`;
let tools: Promise<AudioContext | null> | null = null;
/** El sonido listo para medir y tocar voz, o nada si este aparato no puede. */
function workshop(): Promise<AudioContext | null> {
  const ctx = audioContext();
  if (!ctx || !RELAY || !ctx.audioWorklet) return Promise.resolve(null);
  return tools ??= ctx.audioWorklet.addModule(URL.createObjectURL(new Blob([WORK], { type: 'text/javascript' }))).then(() => ctx, () => { tools = null; return null; });
}
const pass = (ctx: AudioContext, hz: number) => { const f = ctx.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = hz; return f; };

interface Ear { node: AudioWorkletNode; at: number }
const ears = new Map<string, Ear>();
let mouth: AudioNode | null = null;
let asked: string[] = [];
let sent = '';
async function ear(id: string): Promise<Ear | null> {
  const ctx = await workshop();
  if (!ctx || !asked.includes(id)) return null;
  const was = ears.get(id);
  if (was) return was;
  if (!mouth) { mouth = pass(ctx, 7400); mouth.connect(ctx.destination); }
  const node = new AudioWorkletNode(ctx, 'suena', { numberOfInputs: 0, outputChannelCount: [1] });
  node.connect(mouth);
  const e = { node, at: Date.now() };
  ears.set(id, e);
  return e;
}
const deafen = (id: string) => { const e = ears.get(id); if (e) { ears.delete(id); e.node.port.postMessage(null); e.node.disconnect(); } };
const power = (pcm: Float32Array) => { let s = 0; for (const v of pcm) s += v * v; return Math.sqrt(s / pcm.length); };
socket.on('voz:trozo', (id: string, data: ArrayBuffer) => {
  if (!asked.includes(id)) return;
  const x = unpack(new Uint8Array(data));
  if (!x) return;
  heard(id, power(x.pcm));
  void ear(id).then((e) => { if (e) { e.at = Date.now(); e.node.port.postMessage(x, [x.pcm.buffer]); } });
});
let post: ReturnType<typeof setTimeout> | undefined;
function ask(ids: string[]) {
  asked = ids;
  for (const id of ears.keys()) if (!ids.includes(id)) deafen(id);
  post ??= setTimeout(() => {
    post = undefined;
    const key = asked.join();
    if (key !== sent && socket.connected) { sent = key; socket.emit('voz:pide', { ids: asked }); }
  }, 40);
}

// ───────── Mi micrófono ─────────

let feeding = false;
let talking = false;
let floor = 0.004;
let until = 0;
let packer = new Packer();
let before: Float32Array[] = [];
let unplug = () => {};
socket.on('voz:hace-falta', (x: { on: boolean }) => { feeding = x.on; before = []; });
/** Con la red atascada es mejor saltarse un trozo que dejarlo en la cola delante de las jugadas. */
const clear = () => {
  const e = socket.io.engine as unknown as { transport: { name: string; ws?: WebSocket }; writeBuffer: unknown[] } | undefined;
  return socket.connected && e?.transport.name === 'websocket' && e.writeBuffer.length < 16 && (e.transport.ws?.bufferedAmount ?? 0) < 6000;
};

/** Un trozo de mi voz: ¿estoy hablando? El silencio no se manda, y el umbral se ajusta solo al ruido del sitio. */
function mine(pcm: Float32Array) {
  const v = hush === 'todos' ? 0 : power(pcm);
  floor = v < floor ? floor * 0.8 + v * 0.2 : Math.min(0.02, floor * 1.004 + 1e-6);
  if (v > Math.max(0.008, floor * (talking ? 2 : 3))) until = Date.now() + 360;
  const now = Date.now() < until;
  if (now) heard(me, v);
  if (now !== talking) socket.emit('voz:habla', { on: now });
  if (feeding && clear()) {
    // También los tres de antes de arrancar, para no comerse la primera sílaba.
    if (now && !talking) for (const x of before) socket.emit('voz:trozo', packer.pack(x));
    if (now || talking) socket.emit('voz:trozo', packer.pack(pcm, !now));
  }
  before = [...before.slice(-2), pcm];
  talking = now;
}
async function plug(stream: MediaStream) {
  const ctx = await workshop();
  if (!ctx || track !== stream.getAudioTracks()[0]) return;
  unplug();
  const [source, a, b, mute] = [ctx.createMediaStreamSource(stream), pass(ctx, 7000), pass(ctx, 7000), ctx.createGain()];
  const node = new AudioWorkletNode(ctx, 'oye', { numberOfOutputs: 1, outputChannelCount: [1] });
  mute.gain.value = 0;
  // Sin salida, algunos navegadores no lo ponen a trabajar: se conecta callado.
  source.connect(a).connect(b).connect(node).connect(mute).connect(ctx.destination);
  node.port.onmessage = (e) => mine(e.data);
  unplug = () => { unplug = () => {}; node.port.onmessage = null; source.disconnect(); node.disconnect(); mute.disconnect(); };
}
const why = (err: unknown) => ((err as Error)?.name === 'NotAllowedError' ? 'Permite el micrófono en los ajustes de esta página' : (err as Error)?.name === 'NotFoundError' ? 'Este aparato no tiene micrófono' : 'No se pudo abrir el micrófono');
const carry = () => { for (const l of lines.values()) void l.port?.sender.replaceTrack(track).catch(() => {}); };

function release() {
  const t = track;
  track = null;
  if (t) { t.onended = null; t.stop(); }
  unplug();
  talking = false; until = 0; before = [];
  carry();
}
async function open() {
  if (mic !== 'cerrado' || !want || pauses.size) return;
  mic = 'abriendo';
  refresh();
  audioContext();
  try {
    if (!navigator.mediaDevices?.getUserMedia) throw Object.assign(new Error('sin micrófono'), { name: 'NotFoundError' });
    const stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true, channelCount: 1 } });
    const t = stream.getAudioTracks()[0];
    // Mientras se pedía permiso se arrepintió, o la app se ocultó.
    if ((mic as Mic) !== 'abriendo' || !want || pauses.size || !t) { stream.getTracks().forEach((x) => x.stop()); if ((mic as Mic) === 'abriendo') mic = 'cerrado'; return refresh(); }
    track = t;
    t.enabled = hush !== 'todos';
    // Lo quitó el sistema: otra app, un audífono que se desconecta. Se prueba una vez más y, si no, se cierra.
    t.onended = () => { if (track !== t) return; release(); mic = 'cerrado'; hello(); if (want) void open(); };
    mic = 'abierto';
    failed = false;
    // En iPhone, abrir el micrófono puede dejar dormido el sonido del juego.
    audioContext();
    plug(stream).catch(() => {});
    carry();
    hello();
  } catch (err) {
    want = false;
    failed = true;
    if ((mic as Mic) === 'abriendo') mic = 'cerrado';
    toast(why(err));
  }
  refresh();
}
function shut() {
  if (mic === 'cerrado') return;
  mic = 'cerrado';
  release();
  hello();
  refresh();
}
/** Dentro del toque: el navegador solo deja abrir el micrófono y sonar así. Quien quiere hablar quiere oír: si el sonido estaba apagado, se enciende. */
export function setMic(on: boolean) {
  want = on;
  passive = false;
  if (on && !soundOn()) setSound(true);
  if (on) void open(); else shut();
}
/** Quiénes están en mi mismo cuarto. Los demás, no. */
export const setBeside = (ids: string[]) => { if (crew) crew = { ...crew, near: ids, ask: false }; socket.emit('voz:juntos', { ids }); weave(); refresh(); };
/** Dejar de oír a alguien o volver a oírle. Querer oír a quien está al lado es decir que no está al lado. */
export function setQuiet(id: string, v: boolean) {
  if (v) mute.add(id); else mute.delete(id);
  if (!v && !soundOn()) setSound(true);
  try { sessionStorage.setItem('oidos', JSON.stringify([code, [...mute]])); } catch { /* modo privado */ }
  if (!v && beside(id)) setBeside(crew!.near.filter((x) => x !== id)); else refresh();
}
function pause(why: string, on: boolean) {
  if (on === pauses.has(why)) return;
  if (on) { pauses.add(why); shut(); } else { pauses.delete(why); if (want) void open(); }
  refresh();
}

// ───────── La sala ─────────

let greeting = false;
/** «Aquí estoy.» Si todavía no me dejan entrar, se repite: justo al volver la señal, la sala tarda un instante en reconocerme. */
function hello(tries = 6) {
  if (!code || !socket.connected || passive) return;
  greeting = true;
  const at = code;
  socket.timeout(4000).emit('voz:hola', { tab, mic: mic === 'abierto' }, (err: unknown, r?: { ok: boolean }) => {
    greeting = false;
    if (code !== at) return;
    if (!err && r?.ok) { sent = '?'; return refresh(); }
    if (tries) setTimeout(() => hello(tries - 1), 900);
  });
}
/** Todo lo que depende de quién está, quién habla y a quién le toca silencio. Se puede llamar las veces que haga falta. */
function refresh() {
  const on = listening();
  if (track) track.enabled = hush !== 'todos';
  const [byServer, lost]: [string[], string[]] = [[], []];
  const relay = !!crew?.relay && RELAY && socket.connected && socket.io.engine?.transport?.name === 'websocket';
  for (const m of others()) {
    const l = lines.get(m.id);
    const wanted = on && m.mic && !quiet(m.id), direct = sounds(l);
    if (l?.ear) l.ear.enabled = wanted && direct;
    if (wanted && !direct) { if (relay) byServer.push(m.id); else lost.push(m.id); }
  }
  ask(byServer);
  // En iPhone, con el teléfono en silencio, lo que llega por el servidor no sonaría. Con el micrófono abierto decide él.
  const s = (navigator as { audioSession?: { type: string } }).audioSession;
  try { const type = byServer.length && mic === 'cerrado' && !pauses.size ? 'playback' : 'auto'; if (s && s.type !== type) s.type = type; } catch { /* no lo permite */ }
  const next: Look = {
    mic, hush, lost, open: others().filter((m) => m.mic).map((m) => m.id), off: others().filter((m) => quiet(m.id) || !soundOn()).map((m) => m.id), near: crew?.near ?? [],
    by: others().some((m) => m.mic && !quiet(m.id)) ? speaker() : null, ask: !!crew?.ask, no: failed,
  };
  if (JSON.stringify(next) !== JSON.stringify(look)) { look = next; subs.forEach((f) => f()); }
}
/** Colgar del todo: salió de la sala o le sacaron. */
function hang() {
  code = me = ''; crew = null; hush = ''; want = passive = false; mic = 'cerrado'; feeding = false;
  release();
  for (const l of [...lines.values()]) drop(l);
  rounds.clear();
  clearInterval(beat);
  refresh();
}
let beat: ReturnType<typeof setInterval> | undefined;
function attend(r: RoomView | null) {
  if (!r?.me) { if (code) hang(); return; }
  if (r.code !== code || r.me !== me) {
    if (code) hang();
    [code, me] = [r.code, r.me];
    try { const [at, list] = JSON.parse(sessionStorage.getItem('oidos') ?? '[]'); mute = new Set(at === code ? list : []); } catch { mute = new Set(); }
    clearInterval(beat);
    beat = setInterval(() => {
      weave();
      for (const [id, e] of ears) if (Date.now() - e.at > 8000) deafen(id);
      if (!greeting && !passive && !pauses.has('oculta') && socket.connected && crew && !crew.people.some((m) => m.id === me)) hello(0);
    }, 1000);
    hello();
  }
  // A quien sacan de la sala se le corta ya, sin esperar.
  const here = new Set(r.players.map((p) => p.id));
  for (const l of [...lines.values()]) if (!here.has(l.id)) drop(l);
}

socket.on('voz:gente', (c: Crew) => {
  if (!code) return;
  const mate = c.people.find((m) => m.id === me);
  crew = c;
  hush = c.hush;
  const elsewhere = !!mate && mate.tab !== tab;
  // Si acabo de saludar, esta lista puede ser de justo antes: manda la siguiente.
  if (elsewhere && !greeting && !passive) {
    passive = true; want = false; mic = 'cerrado';
    release();
    for (const l of [...lines.values()]) drop(l);
  } else if (!elsewhere) passive = false;
  weave();
  refresh();
});
socket.on('voz:calla', (h: Hush) => { hush = h; refresh(); });
socket.on('disconnect', () => { feeding = false; refresh(); });
// Al volver la señal, la sala me reconoce y manda el estado: es el momento de saludar otra vez.
let again = false;
socket.on('connect', () => { again = true; });
socket.on('estado', () => { if (again && code) { again = false; hello(); } });
socket.on('expulsado', hang);

for (const e of ['pointerup', 'touchend', 'click', 'keydown']) addEventListener(e, () => {
  for (const l of lines.values()) if (l.el?.paused) start(l);
  if (code && DIRECT) ready();
  if (!touched) { touched = true; refresh(); }
}, { passive: true });
for (const e of ['sonido', 'online']) addEventListener(e, () => { for (const l of lines.values()) if (!l.live) l.next = 0; refresh(); });
addEventListener('graba', (e) => pause('graba', (e as CustomEvent<boolean>).detail));
// En el móvil, al salir de la app se cierra el micrófono y deja de sonar. Si se vuelve pronto, todo sigue como estaba.
let away = 0;
let nap: ReturnType<typeof setTimeout> | undefined;
document.addEventListener('visibilitychange', () => {
  if (!matchMedia('(pointer: coarse)').matches || document.hidden === pauses.has('oculta')) return;
  clearTimeout(nap);
  if (document.hidden) {
    away = Date.now();
    pause('oculta', true);
    // Si tarda, se cuelga: los demás no le mandan voz a un teléfono guardado en el bolsillo.
    nap = setTimeout(() => { for (const l of [...lines.values()]) drop(l, true); socket.emit('voz:adios'); }, 40_000);
  } else {
    if (Date.now() - away > 120_000) want = false;
    pause('oculta', false);
    if (Date.now() - away > 30_000) hello();
  }
});

export const useMic = (): Look => useSyncExternalStore((f) => { subs.add(f); return () => { subs.delete(f); }; }, () => look);
/** La voz de la sala en la que se está. Lo llama una sola pieza, la que vive por encima de todas las pantallas. */
export const useVoice = (r: RoomView | null) => useEffect(() => { attend(r); });
