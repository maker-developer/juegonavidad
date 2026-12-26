import { useEffect, useState } from 'react';
import type { RoomView } from '../../shared/types.ts';

export const TONES = { anil: '#2b2a8c', mango: '#ffc42e', guayaba: '#d42f4b', palma: '#0e8450', cielo: '#2f6bff', uva: '#7a4df0' };
export type Tone = keyof typeof TONES;
/** Solo el mango pide letra oscura: es el color de «te toca a ti». */
export const isDark = (t: Tone) => t !== 'mango';

/** El color de cada momento llena la pantalla desde el centro. */
export function Backdrop({ tone, rays, bar = TONES[tone] }: { tone: Tone; rays?: boolean; /** Color de la barra del teléfono, si arriba no se ve el del fondo. */ bar?: string }) {
  const [[under, over], set] = useState<[Tone, Tone]>([tone, tone]);
  if (over !== tone) set([over, tone]);
  useEffect(() => {
    const meta = document.querySelector('meta[name=theme-color]');
    const was = meta?.getAttribute('content') ?? '';
    meta?.setAttribute('content', bar);
    document.documentElement.style.background = TONES[tone];
    return () => { meta?.setAttribute('content', was); document.documentElement.style.background = ''; };
  }, [tone, bar]);
  return <div className="backdrop" style={{ background: TONES[under] }} aria-hidden><i key={over} style={{ background: TONES[over] }} />{rays && <u />}<s /></div>;
}

/** ¿Tiene algo que tocar? Entonces la cotorra y los emojis dejan todo el sitio a los botones. */
export function busy(r: RoomView): boolean {
  const t = r.turn;
  const g = r.mini;
  const mine = t?.targetId === r.me;
  switch (r.phase) {
    case 'difficulty': case 'roll': case 'pick': return mine;
    case 'answer': return mine && t!.answer === null;
    case 'bet': return !!t!.question && t!.myBet === null;
    case 'steal': return !mine;
    case 'stealAnswer': return t!.thiefId === r.me && t!.thiefAnswer === null;
    case 'miniShow': return g!.duel ? !g!.duel.includes(r.me!) && g!.mine === null : g!.kind === 'reflejos';
    case 'miniAsk': return g!.kind === 'reflejos' || (g!.mine === null && (g!.holder ? g!.holder === r.me : !g!.duel || g!.duel.includes(r.me!)));
    case 'finalBet': return r.final!.myBet === null;
    case 'finalAsk': return r.final!.mine === null;
    case 'tieAsk': return r.tie!.ids.includes(r.me!) && r.tie!.mine === null;
    default: return false;
  }
}
