import { useEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react';
import { CLOCKS, GAMES, GOALS, GOAL_TIME, LETTERS, PACKS, PARCHIS_TIME, ROUNDS, SQUARES, type Game, type Pack } from '../../shared/types.ts';
import { useBar } from './Fondo.tsx';
import { Listo, Volver } from './Iconos.tsx';
import { Abanico, CLOCK_SHADES, GOAL_SHADES, Dial, Esferas, GameArt, HUES, Losetas, Marcos, PackArt, Rondas, SHADES, SQUARE_SHADES, Montoncito, TOKEN_SHADES } from './Laminas.tsx';
import { clocks, goal, game, letters, minutes, pack, rounds, squares, tokens } from './net.ts';
import { tap } from './sound.ts';
import { canMorph, morph } from './transicion.ts';
import './pasos.css';

/**
 * Una decisión por pantalla: se avanza al tocar y se vuelve con la flecha o con «atrás» del teléfono.
 * `root` es la pantalla de la que se parte.
 */
export function useSteps<T extends string>(root: T) {
  const [[step, way], set] = useState<[T, 'va' | 'vuelve' | '']>([root, '']);
  const depth = useRef(0);
  const now = useRef(step);
  now.current = step;
  /** Donde el navegador hace la transición, la pantalla no se anima otra vez por su cuenta. */
  const turn = (to: T, how: 'va' | 'vuelve', plain?: boolean) => {
    if (plain || !canMorph()) return set([to, how]);
    const kind = to === root ? 'cierra' : how === 'vuelve' ? 'vuelve' : now.current === root ? 'abre' : 'va';
    morph(kind, () => set([to, '']), to === root ? now.current : to);
  };
  useEffect(() => {
    const back = (e: PopStateEvent) => {
      const to = (e.state?.paso?.[0] === root ? e.state.paso[1] : root) as T;
      depth.current = e.state?.paso?.[2] ?? 0;
      // Si el teléfono ya la animó al deslizar el dedo, no se repite.
      if (to !== now.current) turn(to, 'vuelve', (e as { hasUAVisualTransition?: boolean }).hasUAVisualTransition);
    };
    addEventListener('popstate', back);
    return () => removeEventListener('popstate', back);
  }, [root]);
  return {
    step, way,
    /** `plain`: al momento, sin transición. Hace falta cuando hay que sacar el teclado dentro del mismo toque. */
    go: (to: T, plain?: boolean) => { depth.current++; history.pushState({ paso: [root, to, depth.current] }, ''); turn(to, 'va', plain); },
    back: () => { tap(); if (depth.current) history.back(); else turn(root, 'vuelve'); },
  };
}

/** Una pantalla del recorrido: llena el móvil, nunca se desplaza. `quiet`: no se lleva el foco, porque hay algo que escribir. */
export function Step({ title, way, back, at, of, quiet, children }: { title: string; way: string; back: () => void; at?: number; of?: number; quiet?: boolean; children: ReactNode }) {
  const head = useRef<HTMLHeadingElement>(null);
  useBar('#4b48c9');
  useEffect(() => { if (!quiet) head.current?.focus({ preventScroll: true }); }, []);
  return (
    <section className={`paso piel ${way}`}>
      <header><button className="redondo" aria-label="Volver" onClick={back}><Volver /></button>{of ? <i className="puntos" role="img" aria-label={`Paso ${at} de ${of}`}>{Array.from({ length: of }, (_, i) => <b key={i} className={i < at! ? 'ya' : ''} />)}</i> : <span />}<span className="igual" /></header>
      <h2 ref={head} tabIndex={-1}>{title}</h2>
      {children}
    </section>
  );
}

/** Se marca lo elegido, se deja ver un instante y se avanza. */
function useStamp<T>(done: (v: T) => void): [T | undefined, (v: T) => void] {
  const [hit, set] = useState<T>();
  return [hit, (v: T) => {
    if (hit !== undefined) return;
    tap();
    set(v);
    setTimeout(() => { done(v); set(undefined); }, 240);
  }];
}

export function PickGame({ value, pick }: { value: Game; pick: (g: Game) => void }) {
  const [hit, choose] = useStamp<Game>((k) => { game.set(k); pick(k); });
  const on = hit ?? value;
  return (
    <div className={`juegos ${hit ? 'ya' : ''}`} role="group" aria-label="Juegos">
      {(Object.keys(GAMES) as Game[]).map((k) => <button key={k} aria-pressed={on === k} onClick={() => choose(k)}><GameArt k={k} /><b>{GAMES[k].name}</b><i className="sello"><Listo /></i></button>)}
    </div>
  );
}
export function PickPack({ value, pick }: { value: Pack; pick: (p: Pack) => void }) {
  const [hit, choose] = useStamp<Pack>((k) => { pack.set(k); pick(k); });
  const on = hit ?? value;
  return (
    <div className={`temas ${hit ? 'ya' : ''}`} role="group" aria-label="Preguntas">
      {(Object.keys(PACKS) as Pack[]).map((k) => <button key={k} aria-pressed={on === k} onClick={() => choose(k)}><PackArt k={k} /><b>{PACKS[k].name}</b><i className="sello"><Listo /></i></button>)}
    </div>
  );
}
export function PickTime({ value, pick, busy }: { value: number; pick: (m: number) => void; busy?: boolean }) {
  const [hit, choose] = useStamp<number>((m) => { minutes.set(m); pick(m); });
  const on = hit ?? value;
  return (
    <div className={`ratos ${hit || busy ? 'ya' : ''}`} role="group" aria-label="Duración">
      {[15, 30, 45, 60].map((m) => <button key={m} disabled={busy} aria-pressed={on === m} style={{ '--luz': HUES[m][0], '--cara': HUES[m][1] } as CSSProperties} onClick={() => choose(m)}><Dial m={m} big /><b>{m}<small>min</small></b><i className="sello"><Listo /></i></button>)}
    </div>
  );
}
/** Las letras que se juegan, y lo que se tarda. */
export function PickLetters({ value, pick, busy }: { value: number; pick: (n: number) => void; busy?: boolean }) {
  const [hit, choose] = useStamp<number>((n) => { letters.set(n); pick(n); });
  const on = hit ?? value;
  return (
    <div className={`ratos cuantas ${hit || busy ? 'ya' : ''}`} role="group" aria-label="Letras">
      {Object.keys(LETTERS).map(Number).map((n) => <button key={n} disabled={busy} aria-pressed={on === n} aria-label={`${n} letras, unos ${LETTERS[n]} minutos`} style={{ '--luz': SHADES[n][0], '--cara': SHADES[n][1] } as CSSProperties} onClick={() => choose(n)}><Losetas n={n} /><b>{n}<small>{LETTERS[n]} min</small></b><i className="sello"><Listo /></i></button>)}
    </div>
  );
}
/** A cuántos puntos se juega el dominó, y lo que se tarda. */
export function PickGoal({ value, pick, busy }: { value: number; pick: (n: number) => void; busy?: boolean }) {
  const [hit, choose] = useStamp<number>((n) => { goal.set(n); pick(n); });
  const on = hit ?? value;
  return (
    <div className={`ratos cuantas tres ${hit || busy ? 'ya' : ''}`} role="group" aria-label="Puntos">
      {GOALS.map((n, i) => <button key={n} disabled={busy} aria-pressed={on === n} aria-label={`A ${n} puntos, unos ${GOAL_TIME[n]} minutos`} style={{ '--luz': GOAL_SHADES[i][0], '--cara': GOAL_SHADES[i][1] } as CSSProperties} onClick={() => choose(n)}><Abanico n={i + 1} /><b>{n}<small>{GOAL_TIME[n]} min</small></b><i className="sello"><Listo /></i></button>)}
    </div>
  );
}
/** Cuántos cuadrados hay que cerrar para ganar, y lo que se tarda. */
export function PickSquares({ value, pick, busy }: { value: number; pick: (n: number) => void; busy?: boolean }) {
  const [hit, choose] = useStamp<number>((n) => { squares.set(n); pick(n); });
  const on = hit ?? value;
  return (
    <div className={`ratos cuantas tres ${hit || busy ? 'ya' : ''}`} role="group" aria-label="Cuadrados">
      {Object.keys(SQUARES).map(Number).map((n, i) => <button key={n} disabled={busy} aria-pressed={on === n} aria-label={`${n} cuadrado${n > 1 ? 's' : ''}, unos ${SQUARES[n]} minutos`} style={{ '--luz': SQUARE_SHADES[i][0], '--cara': SQUARE_SHADES[i][1] } as CSSProperties} onClick={() => choose(n)}><Marcos n={n} /><b>{n}<small>{SQUARES[n]} min</small></b><i className="sello"><Listo /></i></button>)}
    </div>
  );
}
/** Con cuántas fichas se juega al parchís, y lo que se tarda siendo tantos. */
export function PickTokens({ value, dice, people = 4, pick, busy }: { value: number; dice: number; people?: number; pick: (n: number) => void; busy?: boolean }) {
  const [hit, choose] = useStamp<number>((n) => { tokens.set(n); pick(n); });
  const on = hit ?? value;
  return (
    <div className={`ratos cuantas dos ${hit || busy ? 'ya' : ''}`} role="group" aria-label="Fichas">
      {[2, 4].map((n, i) => { const min = PARCHIS_TIME(n, dice, people); return <button key={n} disabled={busy} aria-pressed={on === n} aria-label={`${n} fichas cada quien, unos ${min} minutos`} style={{ '--luz': TOKEN_SHADES[i][0], '--cara': TOKEN_SHADES[i][1] } as CSSProperties} onClick={() => choose(n)}><Montoncito n={n} /><b>{n}<small>{min} min</small></b><i className="sello"><Listo /></i></button>; })}
    </div>
  );
}
/** Los minutos que tiene cada quien en las damas o el ajedrez, y los segundos que gana en cada jugada. */
export function PickClock({ game: k, value, pick, busy }: { game: Game; value: number; pick: (n: number) => void; busy?: boolean }) {
  const [hit, choose] = useStamp<number>((n) => { clocks.set(k, n); pick(n); });
  const on = hit ?? value;
  return (
    <div className={`ratos cuantas ${hit !== undefined || busy ? 'ya' : ''}`} role="group" aria-label="Reloj">
      {[3, 5, 10, 0].map((n) => <button key={n} disabled={busy} aria-pressed={on === n} aria-label={n ? `${n} minutos cada quien, y ${CLOCKS[n]} segundos más por jugada` : 'Sin reloj'} style={{ '--luz': CLOCK_SHADES[n][0], '--cara': CLOCK_SHADES[n][1] } as CSSProperties} onClick={() => choose(n)}><Esferas m={n} k={k} />{n ? <b>{n}<small>min, +{CLOCKS[n]} s</small></b> : <b>Libre<small>sin reloj</small></b>}<i className="sello"><Listo /></i></button>)}
    </div>
  );
}
/** Las rondas que se juegan, y lo que se tarda. */
export function PickRounds({ value, pick, busy }: { value: number; pick: (n: number) => void; busy?: boolean }) {
  const [hit, choose] = useStamp<number>((n) => { rounds.set(n); pick(n); });
  const on = hit ?? value;
  return (
    <div className={`ratos cuantas ${hit || busy ? 'ya' : ''}`} role="group" aria-label="Rondas">
      {Object.keys(ROUNDS).map(Number).map((n) => <button key={n} disabled={busy} aria-pressed={on === n} aria-label={`${n} rondas, unos ${ROUNDS[n]} minutos`} style={{ '--luz': SHADES[n][0], '--cara': SHADES[n][1] } as CSSProperties} onClick={() => choose(n)}><Rondas n={n} /><b>{n}<small>{ROUNDS[n]} min</small></b><i className="sello"><Listo /></i></button>)}
    </div>
  );
}
