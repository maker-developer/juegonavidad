import type { RoomView } from '../../shared/types.ts';

let ctx: AudioContext | null = null;
/** Viene activado. En los ajustes se apaga, y este aparato lo recuerda. */
let enabled = true;
try { enabled = localStorage.getItem('sonido') !== 'nada'; } catch { /* modo privado */ }
let on = enabled;
export const soundOn = () => enabled;
const wake = () => {
  if (!enabled) return;
  try { ctx ??= new AudioContext(); if (ctx.state !== 'running') ctx.resume().catch(() => {}); } catch { /* sin sonido */ }
};
/** Para medir el micrófono hace falta aunque el sonido esté apagado. Se pide dentro del toque. */
export const audioContext = () => { try { ctx ??= new AudioContext(); if (ctx.state !== 'running') ctx.resume().catch(() => {}); return ctx; } catch { return null; } };
// El navegador solo deja sonar después de un toque, y con el dedo cuenta el momento de soltar.
for (const e of ['pointerdown', 'pointerup', 'touchend', 'click', 'keydown']) addEventListener(e, wake, { passive: true });
document.addEventListener('visibilitychange', () => { if (!document.hidden && ctx) wake(); });
export function setSound(v: boolean) {
  enabled = on = v;
  try { localStorage.setItem('sonido', v ? 'si' : 'nada'); } catch { /* modo privado */ }
  if (v) { wake(); tone([523, 784], 0.09); }
  dispatchEvent(new Event('sonido'));
  return v;
}
/** El toque de cada reacción en la TV. Sube de tono cuando se arma la ola. */
export const bop = (n: number) => tone([392 * 2 ** (Math.min(n, 12) / 12), 587 * 2 ** (Math.min(n, 12) / 12)], 0.05, 'sine', 0.07);
/** Llegó un mensaje o una invitación. */
export const pop = () => { const was = on; on = enabled; tone([740, 988], 0.06, 'sine', 0.12); on = was; };
/** Alguien quiere hablar: el mismo aviso, más largo y dos veces. */
export const rings = () => { const was = on; on = enabled; tone([659, 784, 988, 0, 659, 784, 988], 0.13, 'sine', 0.13); on = was; };
/** Alguien entra a la charla, o se va: dos notas que suben o que bajan, flojas para no pisar a quien habla. */
export const comes = () => { const was = on; on = enabled; tone([523, 784], 0.09, 'sine', 0.09); on = was; };
export const goes = () => { const was = on; on = enabled; tone([587, 392], 0.1, 'sine', 0.08); on = was; };
/** Lo que está pasando es cosa de este móvil. */
function personal(r: RoomView): boolean {
  const t = r.turn;
  const mine = !!r.me && t?.targetId === r.me;
  switch (r.phase) {
    case 'difficulty': case 'answer': case 'roll': return mine;
    case 'stealAnswer': return t?.thiefId === r.me;
    case 'reveal': return mine || t?.thiefId === r.me;
    case 'miniAsk': return r.mini?.holder ? r.mini.holder === r.me : !r.mini?.duel || r.mini.duel.includes(r.me!);
    case 'tieAsk': return !!r.tie?.ids.includes(r.me!);
    case 'finalAsk': case 'podium': case 'write': return true;
    case 'toss': return r.basta?.thrower === r.me;
    case 'marks': return r.deltas.some((d) => d.id === r.me);
    case 'secret': return true;
    case 'clue': return r.impostor?.speaker === r.me;
    case 'guess': return !!r.impostor?.caught?.includes(r.me!);
    case 'sudden': return !!r.basta?.sudden?.ids.includes(r.me!);
    case 'count': return true;
    case 'tile': return !!r.me && r.domino!.turn !== null && r.domino!.seats[r.domino!.turn] === r.me;
    case 'sign': case 'swap': case 'show': return true;
    case 'first': case 'crown': return true;
    case 'throw': case 'tumble': case 'move': case 'walk': case 'stuck': case 'burn': { const v = r.parchis!; return !!r.me && (v.seats[v.turn!] === r.me || (!!v.last?.eats && v.seats[v.last.eats.c] === r.me)); }
    default: return false;
  }
}
function tone(notes: number[], len = 0.12, type: OscillatorType = 'triangle', gain = 0.16) {
  if (!on || !ctx) return;
  notes.forEach((f, i) => {
    const o = ctx!.createOscillator();
    const g = ctx!.createGain();
    const t = ctx!.currentTime + i * len;
    o.type = type;
    o.frequency.value = f;
    g.gain.setValueAtTime(gain, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + len * 1.6);
    o.connect(g).connect(ctx!.destination);
    o.start(t);
    o.stop(t + len * 1.7);
  });
}
/** Un dado contra la mesa. */
export function clack(gain = 0.3) {
  if (!on || !ctx) return;
  const n = Math.floor(ctx.sampleRate * 0.05);
  const buf = ctx.createBuffer(1, n, ctx.sampleRate);
  const d = buf.getChannelData(0);
  for (let i = 0; i < n; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / n) ** 3;
  const [s, f, g] = [ctx.createBufferSource(), ctx.createBiquadFilter(), ctx.createGain()];
  s.buffer = buf;
  s.playbackRate.value = 0.8 + Math.random() * 0.4;
  f.type = 'bandpass'; f.frequency.value = 1700; f.Q.value = 0.9;
  g.gain.value = gain;
  s.connect(f).connect(g).connect(ctx.destination);
  s.start();
}
/** Un toque en los menús: suena a madera y, en Android, se siente en el dedo. */
export function tap(gain = 0.13) {
  navigator.vibrate?.(8);
  if (!enabled || !ctx) return;
  const [o, g, t] = [ctx.createOscillator(), ctx.createGain(), ctx.currentTime];
  o.type = 'sine';
  o.frequency.setValueAtTime(680, t);
  o.frequency.exponentialRampToValueAtTime(240, t + 0.06);
  g.gain.setValueAtTime(gain, t);
  g.gain.exponentialRampToValueAtTime(0.001, t + 0.1);
  o.connect(g).connect(ctx.destination);
  o.start(t);
  o.stop(t + 0.11);
}
export const tick = () => tone([1050], 0.05, 'square', 0.04);
/** La ruleta ya sabe a quién le toca. */
export const ding = () => tone([784, 1175], 0.09, 'triangle', 0.15);
/** Redoble mientras se decide si acertó. */
export const drum = () => tone(Array.from({ length: 11 }, () => 130), 0.08, 'square', 0.05);
export function play(r: RoomView) {
  // Con la TV puesta, el espectáculo suena allá y cada móvil solo cuando le toca.
  on = enabled && (!r.me || !r.tv || personal(r));
  switch (r.phase) {
    // La ruleta suena al pasar cada clavija.
    case 'difficulty': return r.me && r.turn?.targetId === r.me ? tone([523, 659, 784, 1047, 784, 1047], 0.1, 'triangle', 0.24) : undefined;
    case 'bet': return tone([392, 523]);
    case 'miniAsk': if (r.mini?.kind === 'reflejos') return tone([1568], 0.3); if (r.mini?.kind === 'bomba') return tone([880, 660], 0.06);
    // falls through
    case 'answer': case 'finalAsk': case 'tieAsk': return tone([523, 659, 784]);
    case 'steal': return tone([330, 262, 330, 262], 0.13, 'sawtooth', 0.08);
    case 'stealAnswer': return tone([880, 1175], 0.08);
    case 'reveal': return r.turn?.targetRight || r.turn?.thiefAnswer === r.turn?.question?.correct
      ? tone([523, 659, 784, 1047], 0.11) : tone([311, 233, 175], 0.2);
    // Los dados suenan al botar.
    case 'rolling': case 'letter': return clack(0.12);
    case 'toss': return r.me && r.basta?.thrower === r.me ? tone([523, 659, 784, 1047, 784, 1047], 0.1, 'triangle', 0.24) : undefined;
    case 'write': return tone([523, 659, 784, 1047], 0.08, 'triangle', 0.2);
    case 'stop': boom(); return tone([392, 311, 196], 0.13, 'sawtooth', 0.09);
    case 'check': return tone([494, 659], 0.07);
    case 'marks': return r.deltas.length ? tone([659, 784, 1047], 0.09) : tone([311, 233], 0.14);
    case 'round': return tone([392, 523, 659, 784], 0.12);
    case 'sudden': return tone([523, 659, 784], 0.1, 'triangle', 0.22);
    case 'suddenEnd': return r.basta?.sudden?.winner ? tone([523, 659, 784, 1047], 0.11) : tone([311, 233, 175], 0.2);
    case 'secret': return tone([330, 415, 494, 622], 0.12);
    // Corto: enseguida hay alguien hablando.
    case 'clue': return r.me && r.impostor?.speaker === r.me ? tone([659, 988], 0.09, 'triangle', 0.2) : tone([587], 0.06);
    case 'vote': return tone([392, 392, 523], 0.12);
    // Cada voto suena al caer.
    case 'tally': return;
    case 'verdict': return tone([494, 659], 0.07);
    case 'unmask': return r.impostor!.caught!.length ? tone([523, 659, 784, 1047], 0.11) : tone([392, 311, 233, 175], 0.16, 'sawtooth', 0.08);
    case 'guess': return tone([330, 262, 330, 262], 0.13, 'sawtooth', 0.08);
    case 'close': return tone([392, 523, 659, 784], 0.12);
    case 'card': return tone([392, 494, 587, 784, 988], 0.1);
    case 'sign': return tone([494, 659, 494], 0.1, 'sine', 0.13);
    case 'show': { const k = r.cuadrado!.end!.kind; if (k === 'corte') snip(); return k === 'cuadrado' || k === 'corte' ? void setTimeout(() => tone([523, 659, 784, 1047, 1319], 0.1, 'triangle', 0.2), k === 'corte' ? 320 : 60) : k === 'nadie' ? tone([392, 330], 0.2) : tone([370, 277, 208], 0.17, 'sawtooth', 0.08); }
    case 'first': return tone([392, 494, 587], 0.11);
    case 'burn': return tone([330, 262, 196], 0.15, 'sawtooth', 0.07);
    case 'miniShow': return r.mini?.duel ? tone([1200, 900, 1500], 0.07, 'square', 0.05) : tone([440], 0.2);
    case 'miniResult': return r.mini?.kind === 'bomba' ? boom() : tone(r.mini?.winners.length ? [659, 784, 1047] : [311, 233], 0.12);
    case 'landed':
      if (r.move?.icon === 'cohete') return tone([262, 330, 392, 523, 659, 784, 1047, 1319], 0.07);
      if (r.move?.icon === 'carcel') return tone([196, 147, 98], 0.18, 'square', 0.07);
      return r.move?.icon === 'carbon' || r.move?.icon === 'salida' ? tone([262, 196], 0.2) : tone([659, 880]);
    case 'tieIntro': case 'suddenIntro': return tone([330, 330, 330, 262], 0.16, 'sawtooth', 0.08);
    case 'tieResult': return r.tie?.winner ? tone([523, 659, 784, 1047], 0.11) : tone([311, 233, 175], 0.2);
    case 'miniIntro': case 'finalBet': return tone([523, 523, 659, 784, 659, 1047], 0.12);
    case 'podium':
      tone(Array.from({ length: 34 }, () => 140), 0.09, 'square', 0.04);
      return void setTimeout(() => tone([523, 523, 523, 659, 784, 659, 784, 1047], 0.17), 3300);
  }
}

// ───────── Árbol de los regalos ─────────
const NOTE: Record<string, number> = { G4: 392, A4: 440, B4: 494, C5: 523, D5: 587, E5: 659, F5: 698, G5: 784, A5: 880, C6: 1047 };
function melody(score: string, beat: number) {
  if (!on || !ctx) return;
  let t = ctx.currentTime + 0.1;
  for (const item of score.trim().split(/\s+/)) {
    const [name, beats] = item.split(':');
    const long = Number(beats) * beat;
    for (const [mult, gain] of [[1, 0.13], [2, 0.05], [3, 0.02]]) {
      const o = ctx.createOscillator();
      const g = ctx.createGain();
      o.frequency.value = NOTE[name] * mult;
      g.gain.setValueAtTime(gain, t);
      g.gain.exponentialRampToValueAtTime(0.0008, t + long + 0.5);
      o.connect(g).connect(ctx.destination);
      o.start(t);
      o.stop(t + long + 0.55);
    }
    t += long;
  }
}
export const chime = () => melody('C5:.4 E5:.4 G5:.4 C6:1.4', 0.28);
export const fanfare = () => melody('G4:.5 G4:.5 G4:.5 C5:1 G4:.5 C5:.5 E5:2', 0.24);
/** Jingle Bells, de 1857: es de dominio público. */
export const jingle = () => melody(`E5:1 E5:1 E5:2 E5:1 E5:1 E5:2 E5:1 G5:1 C5:1.5 D5:.5 E5:4
  F5:1 F5:1 F5:1.5 F5:.5 F5:1 E5:1 E5:1 E5:.5 E5:.5 E5:1 D5:1 D5:1 E5:1 D5:2 G5:2
  E5:1 E5:1 E5:2 E5:1 E5:1 E5:2 E5:1 G5:1 C5:1.5 D5:.5 E5:4
  F5:1 F5:1 F5:1.5 F5:.5 F5:1 E5:1 E5:1 E5:.5 E5:.5 G5:1 G5:1 F5:1 D5:1 C5:4`, 0.27);
export function boom() {
  if (!on || !ctx) return;
  const n = ctx.createBuffer(1, ctx.sampleRate * 0.7, ctx.sampleRate);
  const d = n.getChannelData(0);
  for (let i = 0; i < d.length; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / d.length) ** 4;
  const s = ctx.createBufferSource();
  const f = ctx.createBiquadFilter();
  const g = ctx.createGain();
  s.buffer = n;
  f.type = 'lowpass';
  f.frequency.value = 480;
  g.gain.value = 0.22;
  s.connect(f).connect(g).connect(ctx.destination);
  s.start();
}
/** Una ficha de dominó contra la mesa: el golpe seco del hueso y, debajo, la madera. `hard`: la última de la mano. */
export function slap(hard = false, gain = 0.5) {
  if (!on || !ctx) return;
  const t = ctx.currentTime, n = Math.floor(ctx.sampleRate * 0.04), buf = ctx.createBuffer(1, n, ctx.sampleRate), d = buf.getChannelData(0);
  for (let i = 0; i < n; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / n) ** 5;
  const [s, f, g] = [ctx.createBufferSource(), ctx.createBiquadFilter(), ctx.createGain()];
  s.buffer = buf;
  f.type = 'bandpass'; f.frequency.value = 2900 + Math.random() * 500; f.Q.value = 1.1;
  g.gain.value = gain * (hard ? 1.5 : 1);
  s.connect(f).connect(g).connect(ctx.destination);
  s.start(t);
  for (const [from, to, vol, len] of hard ? [[1180, 900, 0.1, 0.05], [190, 62, 0.62, 0.3]] : [[1320, 1010, 0.08, 0.035], [210, 96, 0.3, 0.09]]) {
    const [o, v] = [ctx.createOscillator(), ctx.createGain()];
    o.type = 'sine';
    o.frequency.setValueAtTime(from, t);
    o.frequency.exponentialRampToValueAtTime(to, t + len);
    v.gain.setValueAtTime(vol, t);
    v.gain.exponentialRampToValueAtTime(0.001, t + len * 1.4);
    o.connect(v).connect(ctx.destination);
    o.start(t);
    o.stop(t + len * 1.5);
  }
}
/** Una carta que se desliza y cae: el roce del papel y un toque muy leve de la mesa. */
export function flick(gain = 0.34) {
  if (!on || !ctx) return;
  const t = ctx.currentTime, n = Math.floor(ctx.sampleRate * 0.075), buf = ctx.createBuffer(1, n, ctx.sampleRate), d = buf.getChannelData(0);
  for (let i = 0; i < n; i++) d[i] = (Math.random() * 2 - 1) * Math.min(1, i / (n * 0.18)) * (1 - i / n) ** 2.2;
  const [s, f, g] = [ctx.createBufferSource(), ctx.createBiquadFilter(), ctx.createGain()], k = 0.9 + Math.random() * 0.25;
  s.buffer = buf;
  f.type = 'bandpass'; f.Q.value = 0.8;
  f.frequency.setValueAtTime(4600 * k, t);
  f.frequency.exponentialRampToValueAtTime(1500 * k, t + 0.07);
  g.gain.value = gain;
  s.connect(f).connect(g).connect(ctx.destination);
  s.start(t);
  const [o, v] = [ctx.createOscillator(), ctx.createGain()];
  o.type = 'sine';
  o.frequency.setValueAtTime(260 * k, t + 0.045);
  o.frequency.exponentialRampToValueAtTime(120, t + 0.1);
  v.gain.setValueAtTime(0.0001, t);
  v.gain.setValueAtTime(gain * 0.36, t + 0.045);
  v.gain.exponentialRampToValueAtTime(0.0005, t + 0.12);
  o.connect(v).connect(ctx.destination);
  o.start(t); o.stop(t + 0.13);
}
/** Las tijeras: dos hojas que se cierran. */
export function snip() {
  for (const [at, f] of [[0, 2300], [150, 3100]] as const) setTimeout(() => { flick(0.4); tone([f, f * 1.5], 0.018, 'square', 0.035); }, at);
}
/** Una ficha del parchís que salta de casilla en casilla: madera contra marfil, un pelo más aguda en cada paso. */
export function toc(k = 0, gain = 0.16) {
  if (!on || !ctx) return;
  const t = ctx.currentTime, f = 470 * 2 ** (Math.min(k, 20) / 34), n = Math.floor(ctx.sampleRate * 0.012), buf = ctx.createBuffer(1, n, ctx.sampleRate), d = buf.getChannelData(0);
  for (let i = 0; i < n; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / n) ** 3;
  const [s, hp, sg] = [ctx.createBufferSource(), ctx.createBiquadFilter(), ctx.createGain()];
  s.buffer = buf; hp.type = 'bandpass'; hp.frequency.value = 3200; hp.Q.value = 0.8; sg.gain.value = gain * 1.5;
  s.connect(hp).connect(sg).connect(ctx.destination); s.start(t);
  for (const [m, vol, len] of [[1, 1, 0.075], [2.7, 0.32, 0.03]]) {
    const [o, g] = [ctx.createOscillator(), ctx.createGain()];
    o.type = 'sine'; o.frequency.setValueAtTime(f * m, t); o.frequency.exponentialRampToValueAtTime(f * m * 0.72, t + len);
    g.gain.setValueAtTime(gain * vol, t); g.gain.exponentialRampToValueAtTime(0.0006, t + len * 1.5);
    o.connect(g).connect(ctx.destination); o.start(t); o.stop(t + len * 1.6);
  }
}
/** Se la comieron: vuela a su casa. */
export function swoop() {
  if (!on || !ctx) return;
  const t = ctx.currentTime, [o, g] = [ctx.createOscillator(), ctx.createGain()];
  o.type = 'triangle'; o.frequency.setValueAtTime(330, t); o.frequency.exponentialRampToValueAtTime(980, t + 0.16); o.frequency.exponentialRampToValueAtTime(190, t + 0.66);
  g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.17, t + 0.06); g.gain.exponentialRampToValueAtTime(0.001, t + 0.7);
  o.connect(g).connect(ctx.destination); o.start(t); o.stop(t + 0.72);
}
/** Una ficha llegó a la meta. */
export const win = () => tone([659, 784, 988, 1319], 0.085, 'triangle', 0.2);
/** Ya las tengo: cuatro toques que suben. */
export const four = () => tone([659, 784, 988, 1319], 0.075, 'triangle', 0.2);
/** Dos toques con los nudillos en la mesa: «paso». */
export function knock() {
  if (!on || !ctx) return;
  for (const at of [0, 0.15]) {
    const [o, g, t] = [ctx.createOscillator(), ctx.createGain(), ctx.currentTime + at];
    o.type = 'triangle';
    o.frequency.setValueAtTime(230, t);
    o.frequency.exponentialRampToValueAtTime(105, t + 0.07);
    g.gain.setValueAtTime(0.42, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.13);
    o.connect(g).connect(ctx.destination);
    o.start(t);
    o.stop(t + 0.14);
  }
}
/** Dar agua: las fichas rozándose boca abajo mientras se revuelven. */
export function rattle(ms = 1700) {
  for (let t = 0; t < ms; t += 45 + Math.random() * 60) setTimeout(() => slap(false, 0.07 + Math.random() * 0.13), t);
}
/** Una pieza de madera, con su fieltro debajo, que se posa en el tablero. */
export function thud(gain = 0.34) {
  if (!on || !ctx) return;
  const t = ctx.currentTime, n = Math.floor(ctx.sampleRate * 0.016), buf = ctx.createBuffer(1, n, ctx.sampleRate), d = buf.getChannelData(0), k = 0.94 + Math.random() * 0.12;
  for (let i = 0; i < n; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / n) ** 3;
  const [s, f, sg] = [ctx.createBufferSource(), ctx.createBiquadFilter(), ctx.createGain()];
  s.buffer = buf; f.type = 'bandpass'; f.frequency.value = 1500 * k; f.Q.value = 0.7; sg.gain.value = gain * 0.9;
  s.connect(f).connect(sg).connect(ctx.destination); s.start(t);
  for (const [hz, vol, len] of [[214, 1, 0.075], [562, 0.4, 0.04]]) {
    const [o, g] = [ctx.createOscillator(), ctx.createGain()];
    o.type = 'sine'; o.frequency.setValueAtTime(hz * k, t); o.frequency.exponentialRampToValueAtTime(hz * k * 0.66, t + len);
    g.gain.setValueAtTime(gain * vol, t); g.gain.exponentialRampToValueAtTime(0.0006, t + len * 1.7);
    o.connect(g).connect(ctx.destination); o.start(t); o.stop(t + len * 1.8);
  }
}
/** Se come una pieza: la madera contra la madera y, encima, el golpe al posarse. `k`: la que hace en una cadena. */
export function gulp(k = 0) { toc(6 + k * 3, 0.26); setTimeout(() => thud(0.42), 55); }
/** ¡Jaque! Dos notas que avisan. */
export const alarm = () => tone([988, 740], 0.11, 'triangle', 0.17);
/** Se coronó. */
export const crowned = () => tone([523, 659, 784, 1047], 0.075, 'triangle', 0.17);
/** Un soplo. */
export function puff() {
  if (!on || !ctx) return;
  const t = ctx.currentTime, n = Math.floor(ctx.sampleRate * 0.42), buf = ctx.createBuffer(1, n, ctx.sampleRate), d = buf.getChannelData(0);
  for (let i = 0; i < n; i++) d[i] = (Math.random() * 2 - 1) * Math.min(1, i / (n * 0.12)) * (1 - i / n) ** 1.6;
  const [s, f, g] = [ctx.createBufferSource(), ctx.createBiquadFilter(), ctx.createGain()];
  s.buffer = buf; f.type = 'bandpass'; f.Q.value = 0.6; f.frequency.setValueAtTime(700, t); f.frequency.exponentialRampToValueAtTime(2300, t + 0.14); f.frequency.exponentialRampToValueAtTime(900, t + 0.4);
  g.gain.value = 0.5; s.connect(f).connect(g).connect(ctx.destination); s.start(t);
}
