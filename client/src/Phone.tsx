import { useEffect, useLayoutEffect, useRef, type ReactNode } from 'react';
import type { RoomView } from '../../shared/types.ts';
import { Cotorra, type Mood } from './Cotorra.tsx';
import { Backdrop, busy, isDark, type Tone } from './Fondo.tsx';
import { ReactionBar, Splash } from './fx.tsx';
import { Hud } from './Marcador.tsx';
import { Board } from './Tablero.tsx';
import { nameOf } from './ui.tsx';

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
    case 'tieIntro': case 'tieAsk': case 'tieResult': return 'guayaba';
    default: return 'anil';
  }
}

/**
 * Nada se desplaza. Si algo no cabe, se va cediendo por orden de importancia: primero el aire,
 * luego la cotorra, luego las respuestas en dos columnas, y solo al final la letra.
 */
export function Fit({ children, className = '', steps }: { children: ReactNode; className?: string; steps?: boolean }) {
  const box = useRef<HTMLDivElement>(null);
  const fit = () => {
    const room = box.current;
    const stage = room?.firstElementChild as HTMLElement | null;
    if (!room || !stage) return;
    const page = room.parentElement!;
    const pad = getComputedStyle(room);
    const over = () => stage.offsetHeight > room.clientHeight - parseFloat(pad.paddingTop) - parseFloat(pad.paddingBottom);
    stage.style.fontSize = '';
    if (steps) {
      delete stage.dataset.fit;
      delete page.dataset.quiet;
      if (over()) stage.dataset.fit = 'tight';
      if (over()) page.dataset.quiet = '';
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
  useEffect(() => () => { delete box.current?.parentElement?.dataset.quiet; }, []);
  return <div className={`escenario ${className}`} ref={box}>{children}</div>;
}

/** Lo que dice la cotorra. Sale del turno, así que en todos los móviles dice lo mismo. */
function line(r: RoomView): [Mood, string] | null {
  const t = r.turn;
  const m = r.move;
  const g = r.mini;
  const mine = !!t && t.targetId === r.me;
  const who = nameOf(r, t?.targetId);
  const n = (t?.n ?? 0) + (m?.count ?? 0) + (g?.round ?? 0);
  const one = (mood: Mood, ...list: string[]): [Mood, string] => [mood, list[n % list.length]];
  switch (r.phase) {
    case 'spin': return one('pilla', '¡Aquí vamos!', '¡Prepárense!', 'Que no me toque a mí…');
    case 'difficulty': return one('pilla', '¿Se atreverá con la de 300?', 'A ver qué escoge…', '¿La fácil o la que duele?');
    case 'bet': return mine ? one('pilla', 'Respira. Todo va a salir bien', 'Hay quien confía en ti. Y hay quien no', 'Yo también aposté') : one('pilla', '¡Sin soplar!', `Mírale la cara a ${who}`, 'Yo ya aposté');
    case 'answer':
      if (t!.answer !== null) return null;
      return one('pilla', 'Shhh… está pensando', 'Yo me la sé, pero no puedo hablar', '¡Se acaba el tiempo!');
    case 'steal': return one('susto', '¡Vienen por ella!', '¡Se te escapó!');
    case 'stealAnswer': return t!.thiefAnswer !== null ? null : one('pilla', '¡Qué rapidez!', 'Ojo: si falla, paga');
    case 'reveal':
      if (t!.targetRight) return one('feliz', '¡Eso es saber!', '¡Vaya cerebro!', 'Casi me gana a mí');
      if (stolen(r)) return one('feliz', '¡Se la quitó de las manos!', '¡Robo limpio!', '¡No perdonó!');
      return one('susto', 'Esa me la sabía yo…', '¡Qué dolor!', 'Hay que repasar');
    case 'roll': return t!.targetRight ? one('pilla', `¡Vamos, ${who}!`, 'Que salgan dobles', 'Sopla los dados') : one('pilla', `¡Vamos, ${who}!`, 'Que salga un seis', 'Sopla el dado');
    case 'rolling': return m!.dice.length > 1 ? one('feliz', '¡Ruedan los dados!', '¡Doble, doble, doble!') : one('feliz', '¡Rueda el dado!', '¡Un seis, un seis!');
    case 'moving': return ['pilla', m!.steps === 1 ? '¡Una casilla!' : `¡${m!.steps} casillas!`];
    case 'landed':
      switch (m?.icon) {
        case 'carbon': return one('susto', 'Eso va para el bote', 'Duele, pero se pasa');
        case 'carcel': return ['susto', '¡Qué mala suerte!'];
        case 'salida': return ['susto', 'De vuelta al principio…'];
        case 'comer': return one('feliz', '¡Buen provecho!', '¡De un bocado!');
        case 'robo': case 'cambio': return one('feliz', '¡Qué atrevimiento!', 'Eso no se hace… o sí');
        case 'cohete': return ['feliz', '¡Despegamos!'];
        case 'vuelta': case 'regalo': case 'doble': case 'escudo': return one('feliz', '¡Así se juega!', '¡Qué suerte!');
        default: return one('pilla', 'Todo tranquilo por aquí', 'Sigan, sigan…');
      }
    case 'pick': return one('susto', '¿A quién irá a mirar?', '¡Pónganse a cubierto!');
    case 'card': return one('feliz', '¡Esto se pone bueno!', '¡Carta sorpresa!');
    case 'miniIntro': return one('feliz', '¡A jugar!', '¡Esto me encanta!');
    case 'miniShow': case 'miniAsk': return one('pilla', 'A ver quién falta…', 'Esto está reñido');
    case 'miniResult': return g!.kind === 'bomba' ? ['susto', 'Me agaché a tiempo'] : g!.winners.length ? one('feliz', '¡Qué nivel!', '¡Bien jugado!') : ['susto', 'Aquí no ganó nadie'];
    case 'finalBet': return ['pilla', 'Todo se decide ahora'];
    case 'finalAsk': return ['pilla', 'Me comen los nervios'];
    case 'finalResult': return ['feliz', '¡Qué final!'];
    case 'tieIntro': case 'tieAsk': return ['pilla', 'Un empate… ¡me encanta!'];
    case 'tieResult': return r.tie?.winner ? ['feliz', '¡Se acabó el empate!'] : ['susto', '¡Ay, mis nervios!'];
    default: return null;
  }
}

/** La cotorra asoma por encima del muelle de abajo y comenta. */
function Presenta({ r }: { r: RoomView }) {
  const l = line(r);
  if (!l) return null;
  return <div className="presenta" key={`${r.phase}${l[1]}`}><div><Cotorra mood={l[0]} look={[0, -1]} /></div><p>{l[1]}</p></div>;
}

const ON_BOARD = ['roll', 'rolling', 'moving', 'landed', 'pick', 'card'];

/** La partida en el móvil, en una sola pantalla. Con TV, el tablero y el ranking quedan allá. */
export function Phone({ r, stage, menu, cheer }: { r: RoomView; stage: ReactNode; menu: ReactNode; cheer: ReactNode }) {
  const tone = toneOf(r);
  const mine = r.turn?.targetId === r.me;
  const taps = busy(r);
  // El tablero sale cuando alguien se mueve. Para tirar y para escoger a alguien hace falta todo el sitio.
  const board = !r.tv && ON_BOARD.includes(r.phase) && !(mine && (r.phase === 'pick' || r.phase === 'roll'));
  return (
    <main className={`partida piel ${isDark(tone) ? 'oscura' : 'clara'} ${r.tv ? 'mando' : ''} ${r.paused !== null ? 'parada' : ''}`}>
      <Backdrop tone={tone} rays={tone === 'mango' && (r.phase === 'difficulty' || r.phase === 'finalBet')} bar="#17113a" />
      <Hud r={r} menu={menu} />
      {board ? <div className="escenario"><Board r={r}>{stage}</Board></div> : <Fit steps>{stage}</Fit>}
      {!taps && <footer className="grada">{!r.tv && <Presenta r={r} />}<ReactionBar r={r} /></footer>}
      {cheer}
      {!r.tv && <Splash r={r} />}
    </main>
  );
}
