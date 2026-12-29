import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { Cotorra, type Mood } from './Cotorra.tsx';
import { Cube } from './Cubo.tsx';
import { BAD, GOOD, RING, busy, cradle, type MesaProps } from './Escena.tsx';
import { useAsleep } from './net.ts';
import { pop, tap } from './sound.ts';
import { ART } from './tiles.tsx';
import { calm } from './transicion.ts';

const SLICE = 360 / RING.length;

/** La misma mesa sin 3D, para los aparatos que no lo tienen: teles de hace años y navegadores que lo bloquean. */
export function Plana({ face, spark }: MesaProps) {
  const [step, setStep] = useState(0);
  const [die, setDie] = useState(5);
  const [act, setAct] = useState<'quieta' | 'dado' | 'anda'>('quieta');
  const [mine, setMine] = useState(false);
  const [tickle, setTickle] = useState(0);
  const [glance, setGlance] = useState<[number, number]>([0, 0.3]);
  const pawn = useRef<HTMLDivElement>(null);
  const bird = useRef<HTMLDivElement>(null);
  const hurry = useRef<() => void>(() => {});
  const asleep = useAsleep();
  const dozing = useRef(asleep);
  // Al despertar, da un salto.
  useEffect(() => { if (dozing.current && !asleep) setTickle((n) => n + 1); dozing.current = asleep; }, [asleep]);
  useEffect(() => {
    if (calm()) return;
    let live = true;
    let t: ReturnType<typeof setTimeout>;
    const wait = (ms: number) => new Promise<void>((ok) => { t = setTimeout(ok, ms); });
    /** Una espera que se corta si alguien toca el dado. */
    const rest = (ms: number) => new Promise<boolean>((ok) => {
      t = setTimeout(() => ok(false), ms);
      hurry.current = () => { clearTimeout(t); hurry.current = () => {}; ok(true); };
    });
    void (async () => {
      let hand = await rest(1300);
      while (live) {
        // Nada se mueve detrás de otra pantalla.
        if (busy() || dozing.current) { await wait(700); continue; }
        const n = 1 + Math.floor(Math.random() * 6);
        setMine(hand); setDie(n); setAct('dado');
        await wait(1500);
        if (live) setAct('anda');
        for (let i = 0; i < n && live; i++) { setStep((s) => s + 1); await wait(300); }
        if (!live) return;
        setAct('quieta'); setGlance([0, 0.3]);
        hand = await rest(1500);
        if (!hand) { setGlance([Math.random() * 1.6 - 0.8, Math.random() * 0.7 - 0.2]); hand = await rest(1500); }
      }
    })();
    return () => { live = false; clearTimeout(t); };
  }, []);
  // La del arranque salta a su sitio.
  useLayoutEffect(() => {
    const from = cradle.take(), el = bird.current!;
    if (!from || calm() || !el.animate) return;
    const to = el.getBoundingClientRect(), k = from.width / to.width, x = from.left + from.width / 2 - to.left - to.width / 2, y = from.top - to.top;
    el.style.transformOrigin = '50% 0';
    el.animate([
      { transform: `translate(${x}px, ${y}px) scale(${k})`, easing: 'cubic-bezier(.3,0,.5,1)' }, { transform: `translate(${x}px, ${y + 14}px) scale(${k * 1.12}, ${k * 0.86})`, offset: 0.16, easing: 'cubic-bezier(.2,.6,.4,1)' },
      { transform: `translate(${x * 0.4}px, -4em) scale(${(k + 1) / 2 * 0.94}, ${(k + 1) / 2 * 1.1})`, offset: 0.52, easing: 'cubic-bezier(.5,0,.8,.6)' }, { transform: 'translateY(1.6em) scale(1.08, .88)', offset: 0.76, easing: 'cubic-bezier(.2,.6,.4,1)' }, { transform: 'translateY(-.5em) scale(.98, 1.03)', offset: 0.88 }, { transform: 'none' },
    ], { duration: 780 }).onfinish = () => { el.style.transformOrigin = ''; };
  }, []);
  useLayoutEffect(() => {
    if (!step) return;
    pawn.current?.animate?.([
      { transform: 'translateY(0) scale(1.08, .9)' }, { transform: 'translateY(-2.7em) scale(.95, 1.07)', offset: 0.45, easing: 'cubic-bezier(.5,0,.9,.6)' },
      { transform: 'translateY(0) scale(1.12, .86)', offset: 0.86 }, { transform: 'none' },
    ], { duration: 285, easing: 'cubic-bezier(.1,.6,.4,1)' });
  }, [step]);
  useEffect(() => {
    if (!tickle) return;
    const t = setTimeout(() => setTickle(0), 900);
    return () => clearTimeout(t);
  }, [tickle]);
  const here = step % RING.length;
  const on = RING[here];
  const landed = act === 'quieta' && step > 0;
  const mood: Mood = tickle ? (asleep ? 'susto' : 'feliz') : asleep ? 'duerme' : !landed ? 'pilla' : GOOD.includes(on) ? 'feliz' : BAD.includes(on) ? 'susto' : 'pilla';
  useEffect(() => {
    if (mood === 'feliz' || mood === 'susto' || tickle) bird.current?.animate?.([{ transform: 'none' }, { transform: 'translateY(1.4em) scale(1.07, .88)', offset: 0.2 }, { transform: 'translateY(-1.5em) scale(.95, 1.08)', offset: 0.5 }, { transform: 'scale(1.03, .97)', offset: 0.8 }, { transform: 'none' }], { duration: 460, easing: 'ease-out' });
  }, [mood, tickle]);
  const look: [number, number] = act === 'dado' ? [1, 0.35] : act === 'anda' ? [0, 1] : glance;
  const good = landed && GOOD.includes(on);
  useEffect(() => { if (good) spark(); }, [step, good]);
  return (
      <div className="mesa" aria-hidden>
        <i className="penumbra" />
        <div className="plato"><div className="aro" style={{ transform: `rotate(${-SLICE * step}deg)` }}>
          {RING.map((k, i) => <span key={i} className="puesto" style={{ transform: `rotate(${SLICE * i}deg) translateY(17.4em)` }}><span className={`cell ${k} ${landed && i === here ? 'aqui' : ''}`}>{ART[k]}</span></span>)}
          {RING.map((_, i) => <b key={i} style={{ transform: `rotate(${SLICE * (i + 0.5)}deg) translateY(21.75em)` }} />)}
        </div><i className="hueco" /></div>
        <div className="percha" ref={bird} onPointerDown={() => { pop(); setTickle((n) => n + 1); }}><Cotorra mood={mood} look={look} /></div>
        <div className="dado" onPointerDown={() => { tap(); hurry.current(); }}><Cube value={die} fly={act === 'dado'} i={1} quiet={!mine} /></div>
        <div className="ficha3d">
          <i />
          <div ref={pawn}>
            <svg viewBox="0 0 60 46" focusable="false"><path d="M30 0C26 13 12 19 9 32 7.500 40.500 18 45 30 45s22.500-4.500 21-13C48 19 34 13 30 0z" fill="#ff6675" /><path d="M30 0c4 13 18 19 21 32 1.500 8.500-9 13-21 13 9-6 8-29 0-45z" fill="#d93a55" /><path d="M14.500 32c1.800-5.500 5-9 8.500-12.500" fill="none" stroke="#ffc2c8" strokeWidth="3.200" strokeLinecap="round" /></svg>
            {face ?? <span className="avatar"><b>?</b></span>}
          </div>
        </div>
      </div>
  );
}
