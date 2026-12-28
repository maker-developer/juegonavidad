import { useEffect, useState } from 'react';
import type { RoomView } from '../../shared/types.ts';

export const TONES = { anil: '#2b2a8c', mango: '#ffc42e', guayaba: '#d42f4b', palma: '#0e8450', cielo: '#2f6bff', uva: '#7a4df0' };
export type Tone = keyof typeof TONES;
/** Solo el mango pide letra oscura: es el color de «te toca a ti». */
export const isDark = (t: Tone) => t !== 'mango';

/** El color de la barra del teléfono mientras esta pantalla esté delante: el que tenga arriba del todo. */
export function useBar(color: string) {
  useEffect(() => {
    const meta = document.querySelector('meta[name=theme-color]');
    const was = meta?.getAttribute('content') ?? '';
    meta?.setAttribute('content', color);
    return () => meta?.setAttribute('content', was);
  }, [color]);
}
/** Una hoja oscurece lo que tiene detrás, y la barra del teléfono con ello. El velo es `#0e0a26` al 70 %. */
export function useDim(on: boolean) {
  useEffect(() => {
    const meta = document.querySelector('meta[name=theme-color]');
    const was = meta?.getAttribute('content') ?? '';
    if (!on || !/^#[\da-f]{6}$/i.test(was)) return;
    const mix = `#${[14, 10, 38].map((v, i) => Math.round(v * 0.7 + parseInt(was.slice(1 + i * 2, 3 + i * 2), 16) * 0.3).toString(16).padStart(2, '0')).join('')}`;
    meta!.setAttribute('content', mix);
    return () => { if (meta!.getAttribute('content') === mix) meta!.setAttribute('content', was); };
  }, [on]);
}

/** El color de cada momento llena la pantalla desde el centro. */
export function Backdrop({ tone, rays, bar = TONES[tone] }: { tone: Tone; rays?: boolean; /** Color de la barra del teléfono, si arriba no se ve el del fondo. */ bar?: string }) {
  const [[under, over], set] = useState<[Tone, Tone]>([tone, tone]);
  if (over !== tone) set([over, tone]);
  useBar(bar);
  return <div className="backdrop" style={{ background: TONES[under] }} aria-hidden><i key={over} style={{ background: TONES[over] }} />{rays && <u />}<s /><b style={{ background: `linear-gradient(${TONES[over]}, ${TONES[over]}00)` }} /></div>;
}

/** En el repaso de ¡Basta!: ¿hay alguna palabra de otra persona sobre la que decidir, y no ha dicho ya que está todo bien? */
export const judging = (r: RoomView) => r.phase === 'check' && !!r.me && !r.players.find((p) => p.id === r.me)?.done && r.basta!.words!.some((w) => w.ok === null && !w.ids.includes(r.me!));
/** ¿Tiene algo que tocar? Entonces los emojis dejan todo el sitio a los botones. */
export function busy(r: RoomView): boolean {
  if (!r.me) return false;
  const t = r.turn;
  const g = r.mini;
  const mine = t?.targetId === r.me;
  switch (r.phase) {
    case 'difficulty': case 'roll': case 'pick': return mine;
    case 'answer': return mine && t!.answer === null;
    case 'bet': return !!r.me && !mine && t!.myBet === null;
    case 'steal': return !mine;
    case 'stealAnswer': return t!.thiefId === r.me && t!.thiefAnswer === null;
    case 'miniShow': return g!.duel ? !g!.duel.includes(r.me!) && g!.mine === null : g!.kind === 'reflejos';
    case 'miniAsk': return g!.kind === 'reflejos' || (g!.mine === null && (g!.holder ? g!.holder === r.me : !g!.duel || g!.duel.includes(r.me!)));
    case 'finalBet': return r.final!.myBet === null;
    case 'finalAsk': return r.final!.mine === null;
    case 'tieAsk': return r.tie!.ids.includes(r.me!) && r.tie!.mine === null;
    case 'toss': return r.basta!.thrower === r.me;
    case 'write': case 'stop': return true;
    case 'check': return judging(r);
    case 'secret': return !!r.impostor!.mine && !r.players.find((p) => p.id === r.me)?.done;
    case 'clue': return r.impostor!.speaker === r.me;
    case 'vote': return !!r.impostor!.mine && !r.impostor!.sealed.includes(r.me!);
    case 'guess': return !!r.impostor!.caught!.includes(r.me!);
    case 'verdict': return r.impostor!.judges.includes(r.me!) && r.impostor!.verdict[r.me!] === undefined;
    case 'sudden': return r.basta!.sudden!.ids.includes(r.me!);
    case 'tile': return r.domino!.seats[r.domino!.turn!] === r.me;
    case 'sign': return r.cuadrado!.pairs && r.cuadrado!.seats.includes(r.me!) && !r.players.find((p) => p.id === r.me)?.done;
    case 'swap': return r.cuadrado!.seats.includes(r.me!);
    case 'throw': case 'move': return r.parchis!.seats[r.parchis!.turn!] === r.me;
    case 'fists': return r.duelo!.picker === r.me;
    case 'think': return r.duelo!.seats[r.duelo!.turn!] === r.me;
    default: return false;
  }
}
