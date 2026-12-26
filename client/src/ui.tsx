import { useEffect, useLayoutEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react';
import { Bandage, BookOpen, Brain, Check, Lock, PartyPopper, Shield, Sparkles, Utensils, VenetianMask } from 'lucide-react';
import { BOARD, type Award, type LandIcon, type MiniKind, type PlayerView, type RoomView } from '../../shared/types.ts';
import { serverNow } from './net.ts';
import { ART, LABEL, MEANING } from './tiles.tsx';

export const byId = (r: RoomView, id: string | null | undefined) => r.players.find((p) => p.id === id);
export const nameOf = (r: RoomView, id: string | null | undefined) => byId(r, id)?.name ?? 'Alguien';
/** «Ana, Leo y Papo». */
export const names = (r: RoomView, ids: string[]) => ids.map((id) => nameOf(r, id)).join(', ').replace(/, ([^,]*)$/, ' y $1');
/** En la tira del móvil solo cabe el primer nombre, si con él basta para saber quién es. */
export function brief(r: RoomView, p: PlayerView | undefined): string {
  if (!p) return 'Alguien';
  const first = p.name.split(' ')[0];
  if (p.name.length <= 9 || first.length < 4) return p.name;
  return r.players.some((q) => q !== p && q.name.split(' ')[0] === first) ? p.name : first;
}
export const ranked = (r: RoomView) => [...r.players].sort((a, b) => a.place - b.place);
/** De quién es el momento: el turno o, en la bomba, quien la tiene. */
const onTurn = (r: RoomView) => (r.mini ? r.mini.holder : r.turn?.targetId);
export const fmt = (n: number) => String(n).replace('-', '−');

/** Número que sube o baja contando hasta el nuevo valor. */
export function Num({ value }: { value: number }) {
  const [shown, setShown] = useState(value);
  const from = useRef(value);
  useEffect(() => {
    const start = from.current;
    if (start === value) return;
    const t0 = performance.now();
    let raf = 0;
    const step = (t: number) => {
      const k = Math.min(1, Math.max(0, (t - t0) / 900));
      from.current = Math.round(start + (value - start) * (1 - (1 - k) ** 3));
      setShown(from.current);
      if (k < 1) raf = requestAnimationFrame(step);
    };
    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
  }, [value]);
  return <>{fmt(shown)}</>;
}

export function Avatar({ r, p, className = '' }: { r: RoomView; p: PlayerView | undefined; className?: string }) {
  if (!p) return <span className={`avatar ${className}`}>?</span>;
  return (
    <span className={`avatar ${className} ${p.connected ? '' : 'off'}`} style={{ '--c': p.color } as CSSProperties}>
      {p.photo ? <img src={`/foto/${r.code}/${p.id}?v=${p.photo}`} alt="" /> : <b>{[...p.name][0]?.toUpperCase()}</b>}
    </span>
  );
}

export function Clock({ r }: { r: RoomView }) {
  const [left, setLeft] = useState(0);
  useEffect(() => {
    const tick = () => setLeft(Math.max(0, r.paused ?? r.endsAt - serverNow()));
    tick();
    const t = setInterval(tick, 100);
    return () => clearInterval(t);
  }, [r.endsAt, r.paused]);
  const s = Math.ceil(left / 1000);
  return (
    <div className={`clock ${s <= 5 ? 'hot' : ''}`} role="timer" aria-label={`${s} segundos`}>
      <span><i style={{ transform: `scaleX(${r.total ? Math.min(1, left / r.total) : 0})` }} /></span>
      <b>{s}</b>
    </div>
  );
}

/** Ranking que se reordena solo cuando cambian los puntos. */
export function Ranking({ r, tv }: { r: RoomView; tv?: boolean }) {
  const list = ranked(r);
  const box = useRef<HTMLOListElement>(null);
  const old = useRef(new Map<string, { x: number; y: number }>());
  const order = list.map((p) => p.id).join();
  // En el móvil no caben todos si son muchos: la tira se corre sola hasta quien importa ahora.
  const focus = onTurn(r) && r.phase !== 'spin' ? onTurn(r) : r.me;
  useEffect(() => {
    const ol = box.current;
    const li = ol && ([...ol.children] as HTMLElement[]).find((x) => x.dataset.id === focus);
    if (tv || !li) return;
    const left = li.offsetLeft - (ol!.clientWidth - li.offsetWidth) / 2;
    ol!.scrollTo({ left, behavior: 'smooth' });
  }, [order, focus]);
  useLayoutEffect(() => {
    const next = new Map<string, { x: number; y: number }>();
    for (const el of box.current?.children ?? []) {
      const li = el as HTMLElement;
      const id = li.dataset.id!;
      const at = { x: li.offsetLeft, y: li.offsetTop };
      const was = old.current.get(id);
      if (was && (was.x !== at.x || was.y !== at.y)) {
        li.animate([{ transform: `translate(${was.x - at.x}px,${was.y - at.y}px)` }, { transform: 'none' }],
          { duration: 600, easing: 'cubic-bezier(.2,.8,.2,1)' });
      }
      next.set(id, at);
    }
    old.current = next;
  }, [order]);
  return (
    <ol className={`ranking ${tv ? 'tall' : ''}`} ref={box} style={tv ? { fontSize: `${Math.min(2.7, 22 / list.length).toFixed(2)}vh` } : { '--n': Math.min(7, list.length) } as CSSProperties} aria-label="Ranking">
      {list.map((p) => {
        const gain = r.deltas.filter((d) => d.id === p.id).reduce((n, d) => n + d.amount, 0);
        return (
          <li key={p.id} data-id={p.id}
            className={`${p.id === r.me ? 'me' : ''} ${p.id === onTurn(r) && r.phase !== 'spin' ? 'turn' : ''} ${p.connected ? '' : 'gone'}`}>
            <em>{p.place}</em>
            <Avatar r={r} p={p} />
            <span className="who">{tv ? p.name : brief(r, p)}{p.shield && <Shield aria-label="escudo" />}{p.jail && <Lock aria-label="en la cárcel" />}{p.double && <small>×2</small>}</span>
            <strong className={p.score < 0 ? 'neg' : ''}><Num value={p.score} /></strong>
            {gain !== 0 && <span key={`${r.phase}${r.turn?.n}${gain}`} className={`gain ${gain < 0 ? 'neg' : ''}`}>{gain > 0 ? '+' : ''}{fmt(gain)}</span>}
            {p.done && <span className="done" aria-label="listo"><Check /></span>}
          </li>
        );
      })}
    </ol>
  );
}

export const AWARD: Record<Award['icon'], ReactNode> = {
  acierto: <Brain />, robo: <VenetianMask />, adivino: <Sparkles />, comer: <Utensils />, comido: <Bandage />, fiesta: <PartyPopper />,
};
/** Ficha grande con el dibujo de lo que pasó o del minijuego que empieza. */
export const LandMark = ({ icon }: { icon: LandIcon | MiniKind }) => <span className={`mark ${icon}`}>{ART[icon]}</span>;

/** El borde de la cuadrícula: la casilla 0 está abajo a la izquierda y se avanza como el reloj. */
function ring(i: number, cols: number, rows: number): [col: number, row: number] {
  const [up, across] = [rows - 1, cols - 1];
  if (i < up) return [0, up - i];
  if (i < up + across) return [i - up, 0];
  if (i < 2 * up + across) return [across, i - up - across];
  return [BOARD.length - i, up];
}

function useWalk(r: RoomView) {
  const [walk, setWalk] = useState<{ id: string; pos: number } | null>(null);
  const m = r.move;
  const id = r.turn?.targetId;
  useEffect(() => {
    if (r.phase !== 'moving' || !m || !id) return setWalk(null);
    const steps = (m.to - m.from + BOARD.length) % BOARD.length;
    let n = 0;
    setWalk({ id, pos: m.from });
    const t = setInterval(() => {
      n++;
      setWalk({ id, pos: (m.from + n) % BOARD.length });
      if (n >= steps) clearInterval(t);
    }, 230);
    return () => clearInterval(t);
  }, [r.phase, r.turn?.n, m?.count, id]);
  return walk;
}

/** En el móvil es cuadrado; en la TV (`wide`) rodea toda la pantalla y lleva el nombre de cada casilla. */
export function Board({ r, children, wide }: { r: RoomView; children: ReactNode; wide?: boolean }) {
  const walk = useWalk(r);
  const [cols, rows] = wide ? [11, 7] : [9, 9];
  const posOf = (p: PlayerView) => (walk?.id === p.id ? walk.pos : p.pos);
  const crowd = new Map<number, string[]>();
  for (const p of r.players) crowd.set(posOf(p), [...(crowd.get(posOf(p)) ?? []), p.id]);
  const hit = r.phase === 'landed' ? r.move?.to : null;
  const quake = r.phase === 'card' && r.move?.card?.id === 'terremoto';
  return (
    <div className={`board ${wide ? 'wide' : ''} ${quake ? 'quake' : ''}`}>
      {BOARD.map((sq, i) => {
        const [c, row] = ring(i, cols, rows);
        return (
          <div key={i} className={`cell ${sq} ${hit === i ? 'hit' : ''} ${walk?.pos === i ? 'pisada' : ''}`} style={{ gridColumn: c + 1, gridRow: row + 1 }}>
            {ART[sq]}{wide && LABEL[sq] && <small>{LABEL[sq]}</small>}
          </div>
        );
      })}
      <div className="center">{children}</div>
      {r.phase !== 'lobby' && r.players.map((p) => {
        const here = crowd.get(posOf(p))!;
        const k = here.indexOf(p.id);
        const per = here.length === 1 ? 1 : here.length <= 4 ? 2 : here.length <= 9 ? 3 : 4;
        const size = per === 1 ? (wide ? 0.6 : 0.8) : 0.9 / per;
        const [c, row] = ring(posOf(p), cols, rows);
        // --u es el lado corto de una casilla.
        const shift = (at: number, of: number) => `calc(var(--u) * ${(((at - (of - 1) / 2) * 0.92) / per - size / 2).toFixed(3)})`;
        return (
          <div key={p.id} className={`token ${p.id === onTurn(r) ? 'active' : ''} ${walk?.id === p.id ? 'walking' : ''} ${p.jail ? 'jailed' : ''}`}
            style={{
              // En la TV la ficha sube un poco para dejar leer el nombre de la casilla.
              left: `${((c + 0.5) / cols) * 100}%`, top: `${((row + (wide ? 0.39 : 0.5)) / rows) * 100}%`,
              marginLeft: shift(k % per, per), marginTop: shift(Math.floor(k / per), Math.ceil(here.length / per)),
              width: `calc(var(--u) * ${size.toFixed(3)})`, height: `calc(var(--u) * ${size.toFixed(3)})`,
            }}>
            <Avatar r={r} p={p} />
          </div>
        );
      })}
    </div>
  );
}

/** Lo acumulado en el tablero, que se lleva quien complete la vuelta. */
export const Pot = ({ r }: { r: RoomView }) => (r.pot && !r.final ? <span className="pot">Bote <b><Num value={r.pot} /></b></span> : null);

export function Rules() {
  return (
    <details className="rules">
      <summary><BookOpen /> Reglas y casillas</summary>
      <ol>
        <li>La ruleta elige a alguien, que escoge la dificultad: 100, 200 o 300 puntos.</li>
        <li>Los demás ven la pregunta y apuestan si la sabe o no (+20 si aciertan). ¡Sin decirla en voz alta!</li>
        <li>Le sale la pregunta y tiene 20 segundos. Si falla, el primero en pulsar puede robar: gana la mitad o pierde 50.</li>
        <li>Tira 2 dados si acertó y 1 si falló. Con dobles repite; al tercer doble vuelve a la salida.</li>
        <li>Si caes sobre alguien, te lo comes: le quitas 50 y vuelve a la salida.</li>
        <li>Lo que se pierde en el tablero va al bote. Quien complete la vuelta gana 200 y se lo lleva.</li>
        <li>De repente puede saltar un minijuego para todos, aunque nadie caiga en la casilla de fiesta.</li>
        <li>Se puede bajar de cero. Al final, todos apuestan en una última pregunta, y los tres primeros en acertar suman 15, 10 y 5 extra.</li>
        <li>Si hay empate en el primer lugar, muerte súbita: gana la primera respuesta correcta. En los demás puestos decide quién acertó, robó y apostó mejor.</li>
      </ol>
      <ul>{MEANING.map(([s, t]) => <li key={s}><span className={`cell ${s}`}>{ART[s]}</span>{t}</li>)}</ul>
    </details>
  );
}

const PIPS: Record<number, number[]> = { 1: [5], 2: [1, 9], 3: [1, 5, 9], 4: [1, 3, 7, 9], 5: [1, 3, 5, 7, 9], 6: [1, 3, 4, 6, 7, 9] };
export function Dice({ values, rolling }: { values: number[]; rolling: boolean }) {
  const [face, setFace] = useState(values);
  useEffect(() => {
    if (!rolling) return setFace(values);
    const t = setInterval(() => setFace(values.map(() => 1 + Math.floor(Math.random() * 6))), 90);
    return () => clearInterval(t);
  }, [rolling, values.join()]);
  return (
    <div className={`dice ${rolling ? 'rolling' : ''}`} aria-label={rolling ? 'Tirando' : `Dados: ${values.join(' y ')}`}>
      {face.map((v, i) => (
        <div key={i} className="die">{PIPS[v].map((n) => <i key={n} style={{ gridArea: `${Math.ceil(n / 3)} / ${((n - 1) % 3) + 1}` }} />)}</div>
      ))}
    </div>
  );
}

export function Wheel({ r, children }: { r: RoomView; children?: ReactNode }) {
  const t = r.turn!;
  const ids = t.wheel;
  const seg = 360 / ids.length;
  const idx = Math.max(0, ids.indexOf(t.targetId));
  const disc = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const end = 360 * 6 - (idx + 0.5) * seg;
    const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
    // Si alguien entra tarde, la ruleta va por donde toca.
    const gone = Math.max(0, r.total - (r.endsAt - serverNow()));
    const a = disc.current!.animate([{ transform: 'rotate(0deg)' }, { transform: `rotate(${end}deg)` }],
      { duration: calm ? 1 : 4300, easing: 'cubic-bezier(.12,.75,.12,1)', fill: 'forwards' });
    a.currentTime = calm ? 1 : Math.min(gone, 4300);
    return () => a.cancel();
  }, [t.n]);
  // Caramelo de menta: rojo y blanco, con un gajo verde si son impares.
  // En el móvil, los colores de Sabichoso y la cotorra en el centro.
  const vivid = ['#ff6675', '#ffc42e', '#2f6bff', '#2cc67c'];
  const tone = (i: number) => (r.me ? vivid[ids.length % 4 === 1 && i === ids.length - 1 ? 1 : i % 4] : ids.length % 2 && i === ids.length - 1 ? '#0b8f63' : i % 2 ? '#fff' : '#d6293e');
  const colors = ids.map((_, i) => `${tone(i)} ${i * seg}deg ${(i + 1) * seg}deg`).join(',');
  return (
    <div className="wheel">
      <div className="pointer" />{children}
      <div className="disc" ref={disc} style={{ background: `conic-gradient(${colors})` }}>
        {ids.map((id, i) => (
          <div key={id} className={`slot ${t.pool.includes(id) ? '' : 'played'}`} style={{ transform: `rotate(${(i + 0.5) * seg}deg)` }}>
            <Avatar r={r} p={byId(r, id)} />
          </div>
        ))}
      </div>
    </div>
  );
}
