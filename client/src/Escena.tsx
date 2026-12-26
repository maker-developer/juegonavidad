import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import type { LandIcon } from '../../shared/types.ts';
import { Cube } from './Dice.tsx';
import { ART } from './tiles.tsx';
import ave from './ave.svg';
import feliz from './ave-feliz.svg';
import mal from './ave-mal.svg';

const RING: LandIcon[] = ['salida', 'normal', 'estrella', 'robo', 'normal', 'cohete', 'sorpresa', 'normal', 'regalo', 'carbon', 'fiesta', 'normal', 'doble', 'duelo', 'normal', 'escudo'];
const GOOD: LandIcon[] = ['estrella', 'cohete', 'sorpresa', 'regalo', 'fiesta', 'doble', 'escudo', 'salida'];
const BAD: LandIcon[] = ['robo', 'carbon'];
const calm = () => matchMedia('(prefers-reduced-motion: reduce)').matches;

/** La mesa del juego, viva: se tira el dado, la ficha avanza y la cotorra reacciona. Enseña de qué va sin una palabra. */
export function Escena({ face, children }: { face?: ReactNode; children?: ReactNode }) {
  const [step, setStep] = useState(0);
  const [die, setDie] = useState(5);
  const [rolling, setRolling] = useState(false);
  const [rest, setRest] = useState(true);
  const pawn = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (calm()) return;
    let live = true;
    let t: ReturnType<typeof setTimeout>;
    const wait = (ms: number) => new Promise<void>((ok) => { t = setTimeout(ok, ms); });
    void (async () => {
      await wait(1200);
      while (live) {
        // Nada se mueve detrás de otra pantalla.
        if (document.hidden || document.querySelector('dialog[open]')) { await wait(800); continue; }
        const n = 1 + Math.floor(Math.random() * 6);
        setRest(false); setDie(n); setRolling(true);
        await wait(1500);
        if (live) setRolling(false);
        for (let i = 0; i < n && live; i++) { setStep((s) => s + 1); await wait(310); }
        if (live) setRest(true);
        await wait(2700);
      }
    })();
    return () => { live = false; clearTimeout(t); };
  }, []);
  useLayoutEffect(() => {
    if (!step) return;
    pawn.current?.animate?.([
      { transform: 'translateY(0) scale(1.08, .92)' }, { transform: 'translateY(-2.5em) scale(.96, 1.05)', offset: 0.45, easing: 'cubic-bezier(.5,0,.9,.6)' },
      { transform: 'translateY(0) scale(1.1, .88)', offset: 0.88 }, { transform: 'none' },
    ], { duration: 290, easing: 'cubic-bezier(.1,.6,.4,1)' });
  }, [step]);
  const here = step % RING.length;
  const on = RING[here];
  const mood = !rest || !step ? ave : GOOD.includes(on) ? feliz : BAD.includes(on) ? mal : ave;
  return (
    <div className="escena">
      <div className="pared" aria-hidden />
      {children}
      <div className="mesa" aria-hidden>
        <div className="plato"><div className="aro" style={{ transform: `rotate(${(-360 / RING.length) * step}deg)` }}>
          {RING.map((k, i) => <span key={i} className="puesto" style={{ transform: `rotate(${(360 / RING.length) * i}deg) translateY(17.6em)` }}><span className={`cell ${k} ${rest && step > 0 && i === here ? 'aqui' : ''}`}>{ART[k]}</span></span>)}
        </div><i className="hueco" /></div>
        <div className={`cotorra ${mood === ave ? '' : 'salta'}`} key={mood}><img src={mood} alt="" /></div>
        <div className="dado"><Cube value={die} fly={rolling} i={1} quiet /></div>
        <div className="ficha3d" ref={pawn}>{face ?? <span className="avatar"><b>?</b></span>}<i /></div>
      </div>
    </div>
  );
}
