import { useEffect, useLayoutEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react';
import { ArrowLeftRight, Bandage, Brain, Check, Flag, Footprints, Gift, House, PartyPopper, Shield, Sparkles, Star, Utensils, VenetianMask } from 'lucide-react';
import { BOARD, type Award, type LandIcon, type PlayerView, type RoomView, type Square } from '../../shared/types.ts';
import { serverNow } from './net.ts';

export const byId = (r: RoomView, id: string | null | undefined) => r.players.find((p) => p.id === id);
export const nameOf = (r: RoomView, id: string | null | undefined) => byId(r, id)?.name ?? 'Alguien';
export const ranked = (r: RoomView) => [...r.players].sort((a, b) => a.place - b.place);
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
    <ol className={`ranking ${tv ? 'tall' : ''}`} ref={box} aria-label="Ranking">
      {list.map((p) => {
        const gain = r.deltas.filter((d) => d.id === p.id).reduce((n, d) => n + d.amount, 0);
        return (
          <li key={p.id} data-id={p.id}
            className={`${p.id === r.me ? 'me' : ''} ${p.id === r.turn?.targetId && r.phase !== 'spin' ? 'turn' : ''} ${p.connected ? '' : 'gone'}`}>
            <em>{p.place}</em>
            <Avatar r={r} p={p} />
            <span className="who">{p.name}{p.shield && <Shield aria-label="escudo" />}{p.double && <small>×2</small>}</span>
            <strong className={p.score < 0 ? 'neg' : ''}><Num value={p.score} /></strong>
            {gain !== 0 && <span key={`${r.phase}${r.turn?.n}${gain}`} className={`gain ${gain < 0 ? 'neg' : ''}`}>{gain > 0 ? '+' : ''}{fmt(gain)}</span>}
            {p.done && <span className="done" aria-label="listo"><Check /></span>}
          </li>
        );
      })}
    </ol>
  );
}

const ICON: Record<LandIcon, ReactNode> = {
  salida: <House />, normal: null, estrella: <Star />, regalo: <Gift />, carbon: <b>−50</b>,
  escudo: <Shield />, robo: <VenetianMask />, doble: <b>×2</b>, cambio: <ArrowLeftRight />, fiesta: <PartyPopper />,
  pasos: <Footprints />, vuelta: <Flag />, comer: <Utensils />,
};
export const AWARD: Record<Award['icon'], ReactNode> = {
  acierto: <Brain />, robo: <VenetianMask />, adivino: <Sparkles />, comer: <Utensils />, comido: <Bandage />,
};
export const LandMark = ({ icon }: { icon: LandIcon }) => <span className={`mark ${icon}`}>{ICON[icon]}</span>;
const MEANING: [Square, string][] = [
  ['salida', 'Salida: +200 al dar la vuelta'], ['estrella', 'Seguro: nadie te come'], ['regalo', 'Regalo: 50, 100 o 150'],
  ['carbon', 'Carbón: −50'], ['escudo', 'Escudo: te protege una vez'], ['robo', 'Robas 50 a quien quieras'],
  ['doble', 'Tu próxima pregunta vale doble'], ['cambio', 'Cambias de puesto con alguien'], ['fiesta', 'Minijuego: juegan todos'],
];
/** La casilla 0 está abajo a la izquierda y se avanza como el reloj. */
function cell(i: number): [col: number, row: number] {
  if (i < 7) return [0, 7 - i];
  if (i < 14) return [i - 7, 0];
  if (i < 21) return [7, i - 14];
  return [28 - i, 7];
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

export function Board({ r, children }: { r: RoomView; children: ReactNode }) {
  const walk = useWalk(r);
  const posOf = (p: PlayerView) => {
    if (walk?.id === p.id) return walk.pos;
    return p.pos;
  };
  const crowd = new Map<number, string[]>();
  for (const p of r.players) crowd.set(posOf(p), [...(crowd.get(posOf(p)) ?? []), p.id]);
  return (
    <div className="board">
      {BOARD.map((sq, i) => {
        const [c, row] = cell(i);
        return (
          <div key={i} className={`cell ${sq} ${r.phase === 'landed' && r.move?.to === i ? 'hit' : ''}`} style={{ gridColumn: c + 1, gridRow: row + 1 }}>
            {ICON[sq]}
          </div>
        );
      })}
      <div className="center">{children}</div>
      {r.players.map((p) => {
        const here = crowd.get(posOf(p))!;
        const k = here.indexOf(p.id);
        const per = here.length === 1 ? 1 : here.length <= 4 ? 2 : here.length <= 9 ? 3 : 4;
        const size = per === 1 ? 9 : 11 / per;
        const [c, row] = cell(posOf(p));
        const left = c * 12.5 + 6.25 + ((k % per) - (per - 1) / 2) * (11.5 / per) - size / 2;
        const top = row * 12.5 + 6.25 + (Math.floor(k / per) - (Math.ceil(here.length / per) - 1) / 2) * (11.5 / per) - size / 2;
        return (
          <div key={p.id} className={`token ${p.id === r.turn?.targetId ? 'active' : ''} ${walk?.id === p.id ? 'walking' : ''}`}
            style={{ left: `${left}%`, top: `${top}%`, width: `${size}%`, height: `${size}%` }}>
            <Avatar r={r} p={p} />
          </div>
        );
      })}
    </div>
  );
}

export function Rules() {
  return (
    <details className="rules">
      <summary>Reglas y casillas</summary>
      <ol>
        <li>La ruleta elige a alguien, que escoge la dificultad: 100, 200 o 300 puntos.</li>
        <li>Los demás ven la pregunta y apuestan si la sabe o no (+20 si aciertan). ¡Sin decirla en voz alta!</li>
        <li>Le sale la pregunta y tiene 20 segundos. Si falla, el primero en pulsar puede robar: gana la mitad o pierde 50.</li>
        <li>Tira 2 dados si acertó y 1 si falló. Con dobles repite; al tercer doble vuelve a la salida.</li>
        <li>Si caes sobre alguien, te lo comes: le quitas 50 y vuelve a la salida.</li>
        <li>Se puede bajar de cero. Al final, todos apuestan en una última pregunta, y los tres primeros en acertar suman 15, 10 y 5 extra.</li>
        <li>Si hay empate en el primer lugar, muerte súbita: gana la primera respuesta correcta. En los demás puestos decide quién acertó, robó y apostó mejor.</li>
      </ol>
      <ul>{MEANING.map(([s, t]) => <li key={s}><span className={`cell ${s}`}>{ICON[s]}</span>{t}</li>)}</ul>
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

export function Wheel({ r }: { r: RoomView }) {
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
  const tone = (i: number) => (ids.length % 2 && i === ids.length - 1 ? '#0b8f63' : i % 2 ? '#fff' : '#d6293e');
  const colors = ids.map((_, i) => `${tone(i)} ${i * seg}deg ${(i + 1) * seg}deg`).join(',');
  return (
    <div className="wheel">
      <div className="pointer" />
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
