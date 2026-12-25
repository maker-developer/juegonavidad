import type { RoomView } from '../../shared/types.ts';

let ctx: AudioContext | null = null;
let on = false;
export const soundOn = () => on;
export function setSound(value: boolean) {
  on = value;
  if (on) { ctx ??= new AudioContext(); void ctx.resume(); tone([523, 784], 0.09); }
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
export function play(r: RoomView) {
  switch (r.phase) {
    case 'spin': return tone(Array.from({ length: 22 }, (_, i) => 420 + (i % 2) * 90), 0.18, 'square', 0.03);
    case 'bet': return tone([392, 523]);
    case 'answer': case 'miniAsk': case 'finalAsk': case 'tieAsk': return tone([523, 659, 784]);
    case 'steal': return tone([330, 262, 330, 262], 0.13, 'sawtooth', 0.08);
    case 'stealAnswer': return tone([880, 1175], 0.08);
    case 'reveal': return r.turn?.targetRight || r.turn?.thiefAnswer === r.turn?.question?.correct
      ? tone([523, 659, 784, 1047], 0.11) : tone([311, 233, 175], 0.2);
    case 'rolling': return tone(Array.from({ length: 12 }, () => 180 + Math.random() * 200), 0.11, 'square', 0.05);
    case 'landed': return r.move?.icon === 'carbon' || r.move?.icon === 'salida' ? tone([262, 196], 0.2) : tone([659, 880]);
    case 'tieIntro': return tone([330, 330, 330, 262], 0.16, 'sawtooth', 0.08);
    case 'tieResult': return r.tie?.winner ? tone([523, 659, 784, 1047], 0.11) : tone([311, 233, 175], 0.2);
    case 'miniIntro': case 'finalBet': return tone([523, 523, 659, 784, 659, 1047], 0.12);
    case 'podium':
      tone(Array.from({ length: 34 }, () => 140), 0.09, 'square', 0.04);
      return void setTimeout(() => tone([523, 523, 523, 659, 784, 659, 784, 1047], 0.17), 3300);
  }
}
