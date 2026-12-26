import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import { ChatButton } from './Chat.tsx';
import type { RoomView } from '../../shared/types.ts';
import normal from './ave.svg';
import happy from './ave-feliz.svg';
import sad from './ave-mal.svg';
import { MyBar, ReactionBar, Reactions, Splash } from './fx.tsx';
import { Avatar, Board, byId, nameOf, Pot, Ranking } from './ui.tsx';

/** Cada momento tiene su color, igual que en la app: se nota lo que pasa sin leer. */
const TONES = { anil: '#2b2a8c', mango: '#ffc42e', guayaba: '#ff6675', palma: '#2cc67c', cielo: '#2f6bff', uva: '#7a4df0' };
export type Tone = keyof typeof TONES;

const stolen = (r: RoomView) => !!r.turn?.thiefId && r.turn.thiefAnswer === r.turn.question?.correct;
export function toneOf(r: RoomView): Tone {
  const t = r.turn;
  const mine = t?.targetId === r.me;
  const g = r.mini;
  switch (r.phase) {
    case 'difficulty': return mine ? 'mango' : 'anil';
    // Ya contestó: se oscurece todo mientras dura el suspenso.
    case 'answer': return mine && t!.answer === null ? 'mango' : 'anil';
    case 'bet': return mine ? 'anil' : 'uva';
    case 'steal': return 'guayaba';
    case 'stealAnswer': return t!.thiefAnswer !== null ? 'anil' : t!.thiefId === r.me ? 'mango' : 'guayaba';
    case 'reveal': return t!.targetRight || stolen(r) ? 'palma' : 'guayaba';
    case 'roll': case 'pick': return mine ? 'mango' : 'anil';
    case 'miniIntro': return 'cielo';
    case 'miniShow': return g!.kind === 'reflejos' ? 'guayaba' : 'cielo';
    case 'miniAsk': return g!.kind === 'reflejos' ? 'palma' : g!.holder && g!.holder === r.me ? 'guayaba' : 'cielo';
    case 'miniResult': return g!.kind === 'bomba' ? 'guayaba' : 'cielo';
    case 'finalBet': case 'finalAsk': case 'finalResult': case 'podium': return 'mango';
    case 'tieIntro': case 'tieAsk': case 'tieResult': return 'guayaba';
    default: return 'anil';
  }
}
export const isDark = (t: Tone) => t === 'anil' || t === 'uva' || t === 'cielo';

/** Fondo de losa: el color nuevo estalla desde el centro encima del anterior. */
export function Backdrop({ tone, rays }: { tone: Tone; rays?: boolean }) {
  const [[under, over], set] = useState<[Tone, Tone]>([tone, tone]);
  if (over !== tone) set([over, tone]);
  useEffect(() => {
    const meta = document.querySelector('meta[name=theme-color]');
    const was = meta?.getAttribute('content') ?? '';
    meta?.setAttribute('content', TONES[tone]);
    document.documentElement.style.background = TONES[tone];
    return () => { meta?.setAttribute('content', was); document.documentElement.style.background = ''; };
  }, [tone]);
  return <div className="backdrop" style={{ background: TONES[under] }} aria-hidden><i key={over} style={{ background: TONES[over] }} />{rays && <u />}<s /></div>;
}

/**
 * Nada se desplaza. Si algo no cabe, se va cediendo por orden de importancia: primero el aire,
 * luego la cotorra, luego las respuestas en dos columnas, y solo al final la letra.
 */
export function Fit({ children, className = 'show', steps }: { children: ReactNode; className?: string; steps?: boolean }) {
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
    for (let i = 0; i < 12 && over() && (!steps || size > 11.5); i++) stage.style.fontSize = `${(size *= 0.95)}px`;
  };
  useLayoutEffect(fit);
  useEffect(() => {
    addEventListener('resize', fit);
    return () => removeEventListener('resize', fit);
  }, []);
  useEffect(() => () => { delete box.current?.parentElement?.dataset.quiet; }, []);
  return <div className={className} ref={box}>{children}</div>;
}

type Face = 'normal' | 'feliz' | 'mal';
const FACE: Record<Face, string> = { normal, feliz: happy, mal: sad };

/** Lo que dice la cotorra. Sale del turno, así que en todos los móviles dice lo mismo. */
function line(r: RoomView): [Face, string] | null {
  const t = r.turn;
  const m = r.move;
  const g = r.mini;
  const mine = !!t && t.targetId === r.me;
  const who = nameOf(r, t?.targetId);
  const n = (t?.n ?? 0) + (m?.count ?? 0) + (g?.round ?? 0);
  const one = (face: Face, ...list: string[]): [Face, string] => [face, list[n % list.length]];
  switch (r.phase) {
    case 'spin': return one('normal', 'Gira, gira… ¿a quién le toca?', '¡Agárrense, que viene!', 'Que no me toque a mí…');
    case 'difficulty': return one('normal', `${who}, coge la de 300 si te atreves`, `A ver qué escoge ${who}…`, '¿La fácil o la que duele?');
    case 'bet': return mine ? one('normal', 'Respira. Están apostando por ti', 'Hay quien confía en ti. Y hay quien no', 'Yo también aposté, pero no digo a qué')
      : one('normal', '¡Sin soplar, que los oigo!', `Mírale la cara a ${who} y decide`, 'Yo ya aposté');
    case 'answer':
      if (t!.answer !== null) return ['normal', '¿Será…?'];
      return one('normal', `Silencio, que ${who} está pensando`, 'Yo me la sé, pero no puedo hablar', '¡Que se acaba el tiempo!');
    case 'steal': return one('mal', '¡Ay! ¿Quién la quiere?', 'Se le escapó. ¡Corran!', '¡A robar se ha dicho!');
    case 'stealAnswer': return t!.thiefAnswer !== null ? ['normal', '¿Será…?'] : one('normal', '¡Qué mano más rápida!', 'Ojo, que si falla paga');
    case 'reveal':
      if (t!.targetRight) return one('feliz', '¡Eso es saber!', '¡Qué clase de cerebro!', 'Casi me gana a mí');
      if (stolen(r)) return one('feliz', '¡Se la quitó en la cara!', '¡Robo limpio!', 'Ahí sí que no perdonó');
      return one('mal', 'Esa sí la sabía yo…', 'Nadie. Qué dolor', 'Hay que repasar, mi gente');
    case 'roll': return one('normal', `¡Dale, ${who}, tira!`, 'Que salgan dobles', 'Sopla los dados primero');
    case 'rolling': return one('normal', '¡Ruedan los dados!', '¡Doble, doble, doble!');
    case 'moving': return ['normal', `Cuenten conmigo: ${m!.steps}`];
    case 'landed':
      switch (m?.icon) {
        case 'carbon': return one('mal', 'Eso va para el bote', 'Duele, pero se pasa');
        case 'carcel': return ['mal', '¡A la sombra!'];
        case 'salida': return ['mal', 'De vuelta al principio…'];
        case 'comer': return one('feliz', '¡Buen provecho!', 'Se lo comió con papa y todo');
        case 'robo': case 'cambio': return one('feliz', 'Qué cara más dura', 'Eso no se hace… o sí');
        case 'cohete': return ['feliz', '¡Despegamos!'];
        case 'vuelta': case 'regalo': case 'doble': case 'escudo': return one('feliz', '¡Así se juega!', '¡Suerte de campeonato!');
        default: return one('normal', 'Por aquí todo tranquilo', 'Sigan, sigan…');
      }
    case 'pick': return one('normal', `¿A quién irá a mirar ${who}?`, 'Pónganse a cubierto');
    case 'card': return one('feliz', '¡Esto se pone bueno!', '¡Carta sorpresa!');
    case 'miniIntro': return one('feliz', '¡Todo el mundo a jugar!', '¡Esto me encanta!');
    case 'miniShow': case 'miniAsk': return one('normal', 'A ver quién falta…', 'Esto está reñido');
    case 'miniResult': return g!.kind === 'bomba' ? ['mal', 'Yo me agaché a tiempo'] : g!.winners.length ? one('feliz', '¡Qué nivel!', '¡Bien jugado!') : ['mal', 'Aquí no ganó nadie'];
    case 'finalBet': return ['normal', 'Todo se decide ahora'];
    case 'finalAsk': return ['normal', 'Me comen los nervios'];
    case 'finalResult': return ['feliz', '¡Qué final!'];
    case 'tieIntro': case 'tieAsk': return ['normal', 'Empate… esto sí me gusta'];
    case 'tieResult': return r.tie?.winner ? ['feliz', '¡Tenemos campeonato!'] : ['mal', '¡Ay, mis nervios!'];
    default: return null;
  }
}
function Parrot({ r }: { r: RoomView }) {
  const l = line(r);
  if (!l) return null;
  return (
    <div className="parrot" key={`${r.phase}${l[1]}`}>
      <img src={FACE[l[0]]} alt="" className={l[0]} />
      <p>{l[1]}</p>
    </div>
  );
}

/** «¡Pasaste a Leo!»: lo que cambió en el ranking, contado desde tu puesto. */
function Passed({ r }: { r: RoomView }) {
  const old = useRef(new Map<string, number>());
  const [note, setNote] = useState<{ id: string; up: boolean; n: number } | null>(null);
  const places = r.players.map((p) => `${p.id}${p.place}`).join();
  useEffect(() => {
    const was = old.current;
    const me = byId(r, r.me);
    old.current = new Map(r.players.map((p) => [p.id, p.place]));
    const mine = me && was.get(me.id);
    if (!me || !mine) return;
    const others = r.players.filter((p) => p !== me && was.has(p.id)).sort((a, b) => a.place - b.place);
    const down = others.filter((p) => was.get(p.id)! < mine && p.place > me.place);
    const above = others.filter((p) => was.get(p.id)! > mine && p.place < me.place);
    const hit = down[0] ?? above[0];
    if (hit) setNote({ id: hit.id, up: !!down[0], n: (down[0] ? down : above).length - 1 });
  }, [places]);
  useEffect(() => {
    if (!note) return;
    const t = setTimeout(() => setNote(null), 2800);
    return () => clearTimeout(t);
  }, [note]);
  if (!note) return null;
  const more = note.n ? ` y a ${note.n} más` : '';
  return (
    <p className={`passed ${note.up ? '' : 'down'}`} role="status">
      <Avatar r={r} p={byId(r, note.id)} />{note.up ? `¡Pasaste a ${nameOf(r, note.id)}${more}!` : `¡${nameOf(r, note.id)} te pasó!`}
    </p>
  );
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

const ON_BOARD = ['roll', 'rolling', 'moving', 'landed', 'pick', 'card'];

/** La partida en el móvil, en una sola pantalla. Con TV, el tablero y el ranking quedan allá. */
export function Phone({ r, stage, status, menu, cheer }: { r: RoomView; stage: ReactNode; status: ReactNode; menu: ReactNode; cheer: ReactNode }) {
  const tone = toneOf(r);
  const mine = r.turn?.targetId === r.me;
  const taps = busy(r);
  // El tablero sale cuando alguien se mueve; para escoger a alguien hace falta sitio.
  const board = !r.tv && ON_BOARD.includes(r.phase) && !(r.phase === 'pick' && mine);
  return (
    <main className={`phone ${isDark(tone) ? 'dark' : 'light'} ${r.tv ? 'remote' : 'solo'} ${taps ? 'taps' : ''} ${r.paused !== null ? 'still' : ''}`}>
      <Backdrop tone={tone} rays={tone === 'mango' && mine && r.phase === 'difficulty'} />
      <header className="top">
        <div className={`bar${r.pot && !r.final ? ' haspot' : ''}`}><span>{r.code}</span><span>{status}</span><Pot r={r} /><span className="tools"><ChatButton room write />{menu}</span></div>
        {r.tv ? <MyBar r={r} /> : <Ranking r={r} />}
        <Passed r={r} />
      </header>
      {board ? <div className="scene"><Board r={r}>{stage}</Board></div> : <Fit className={`scene ${r.phase === 'roll' || r.phase === 'rolling' ? 'open' : ''}`} steps>{stage}</Fit>}
      {!taps && <footer>{!r.tv && !(r.phase === 'bet' && !mine) && <Parrot r={r} />}<ReactionBar /></footer>}
      {cheer}
      {!r.tv && <><Splash r={r} /><Reactions r={r} /></>}
    </main>
  );
}
