import { useEffect, useLayoutEffect, useRef, type ReactNode } from 'react';
import type { RoomView } from '../../shared/types.ts';
import { Sello } from './Basta.tsx';
import { Backdrop, busy, isDark, type Tone } from './Fondo.tsx';
import { ReactionBar, Splash } from './fx.tsx';
import { Hud } from './Marcador.tsx';
import { Micro, useOpenMic } from './Microfono.tsx';
import { Board } from './Tablero.tsx';

const stolen = (r: RoomView) => !!r.turn?.thiefId && r.turn.thiefAnswer === r.turn.question?.correct;
/** Cada momento tiene su color: se nota lo que pasa sin leer. Mango es siempre «te toca a ti». */
export function toneOf(r: RoomView): Tone {
  const t = r.turn;
  const mine = !!r.me && t?.targetId === r.me;
  const g = r.mini;
  switch (r.phase) {
    case 'difficulty': return mine ? 'mango' : 'anil';
    // Ya contestó: se oscurece todo mientras dura el suspenso.
    case 'answer': return mine && t!.answer === null ? 'mango' : 'anil';
    case 'bet': return mine ? 'anil' : 'uva';
    case 'steal': return 'guayaba';
    case 'stealAnswer': return t!.thiefAnswer !== null ? 'anil' : r.me && t!.thiefId === r.me ? 'mango' : 'guayaba';
    case 'reveal': return t!.targetRight || stolen(r) ? 'palma' : 'guayaba';
    case 'roll': case 'pick': return mine ? 'mango' : 'anil';
    case 'miniIntro': return g!.duel ? 'uva' : 'cielo';
    case 'miniShow': return g!.duel ? 'uva' : g!.kind === 'reflejos' ? 'guayaba' : 'cielo';
    case 'miniAsk': return g!.duel ? 'uva' : g!.kind === 'reflejos' ? 'palma' : g!.holder && g!.holder === r.me ? 'guayaba' : 'cielo';
    case 'miniResult': return g!.duel ? 'uva' : g!.kind === 'bomba' ? 'guayaba' : 'cielo';
    case 'finalBet': case 'finalAsk': case 'finalResult': case 'podium': return 'mango';
    case 'tieIntro': case 'tieAsk': case 'tieResult': case 'suddenIntro': case 'sudden': return 'guayaba';
    case 'toss': return r.me && r.basta!.thrower === r.me ? 'mango' : 'anil';
    case 'write': case 'stop': return 'cielo';
    case 'check': case 'marks': return 'uva';
    case 'round': return 'palma';
    case 'suddenEnd': return r.basta!.sudden!.winner ? 'palma' : 'guayaba';
    case 'clue': return r.me && r.impostor!.speaker === r.me ? 'mango' : 'anil';
    case 'vote': case 'verdict': return 'uva';
    case 'unmask': return r.impostor!.caught!.length ? 'palma' : 'guayaba';
    case 'guess': return r.me && r.impostor!.caught!.includes(r.me) ? 'mango' : 'guayaba';
    case 'close': return 'palma';
    default: return 'anil';
  }
}

/** Nada se desplaza. Si algo no cabe, se va cediendo por orden: primero el aire, luego las respuestas en dos columnas, y solo al final la letra. */
export function Fit({ children, className = '', steps }: { children: ReactNode; className?: string; steps?: boolean }) {
  const box = useRef<HTMLDivElement>(null);
  const fit = () => {
    const room = box.current;
    const stage = room?.firstElementChild as HTMLElement | null;
    if (!room || !stage) return;
    const pad = getComputedStyle(room);
    const over = () => stage.offsetHeight > room.clientHeight - parseFloat(pad.paddingTop) - parseFloat(pad.paddingBottom);
    stage.style.fontSize = '';
    if (steps) {
      delete stage.dataset.fit;
      if (over()) stage.dataset.fit = 'tight';
      if (over()) stage.dataset.fit = 'tight cols';
    }
    let size = parseFloat(getComputedStyle(stage).fontSize);
    for (let i = 0; i < 14 && over() && (!steps || size > 11); i++) stage.style.fontSize = `${(size *= 0.95)}px`;
  };
  useLayoutEffect(fit);
  useEffect(() => {
    addEventListener('resize', fit);
    return () => removeEventListener('resize', fit);
  }, []);
  return <div className={`escenario ${className}`} ref={box}>{children}</div>;
}

const ON_BOARD = ['roll', 'rolling', 'moving', 'landed', 'pick', 'card'];

/** La partida en el móvil, en una sola pantalla. Con TV, el tablero y el ranking quedan allá. */
export function Phone({ r, stage, menu, cheer }: { r: RoomView; stage: ReactNode; menu: ReactNode; cheer: ReactNode }) {
  const tone = toneOf(r);
  const mine = r.turn?.targetId === r.me;
  const taps = busy(r);
  const live = useOpenMic();
  // En la mesa redonda todo se toca en el centro: la barra de abajo no cambia en toda la partida.
  const round = !!r.impostor?.theme;
  // El tablero sale cuando alguien se mueve. Para tirar y para escoger a alguien hace falta todo el sitio.
  const board = !r.tv && ON_BOARD.includes(r.phase) && !(mine && (r.phase === 'pick' || r.phase === 'roll'));
  return (
    <main className={`partida piel ${isDark(tone) ? 'oscura' : 'clara'} ${r.tv && !round ? 'mando' : ''} ${round ? 'redonda' : ''} ${r.paused !== null ? 'parada' : ''} ${r.mira ? 'vi-mira' : ''}`}>
      <Backdrop tone={tone} rays={tone === 'mango' && (r.phase === 'difficulty' || r.phase === 'finalBet')} bar="#17113a" />
      <Hud r={r} menu={menu} />
      {board ? <div className="escenario"><Board r={r}>{stage}</Board></div> : round ? <div className="escenario de-mesa">{stage}</div> : <Fit steps>{stage}</Fit>}
      {(!taps || live || round || r.phase === 'check') && <footer className={`grada ${taps && r.phase === 'check' ? 'con-sello' : ''}`}>{taps && r.phase === 'check' ? <><Micro r={r} como="junto" /><Sello /></> : <ReactionBar r={r} solo={taps && !round} />}</footer>}
      {cheer}
      {!r.tv && <Splash r={r} />}
    </main>
  );
}
