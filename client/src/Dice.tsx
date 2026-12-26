import { useLayoutEffect, useRef, useState, type PointerEvent } from 'react';
import { FlatDice, FlatThrow } from './Cubo.tsx';
import { can3d, cup } from './cubilete.ts';
import { act } from './net.ts';
import './dados.css';

/** Los dados: rodando con lo que decidió el servidor, o quietos como cayeron. */
export function Dice({ values, rolling, held }: { values: number[]; rolling?: boolean; /** En la mano de quien va a tirar. */ held?: boolean }) {
  const box = useRef<HTMLDivElement>(null);
  const [real, setReal] = useState(can3d);
  useLayoutEffect(() => (real ? cup.show(box.current!, held ? 'mano' : rolling ? 'rueda' : 'quieto', values, () => setReal(false)) : undefined), [real]);
  return <div className={`dice ${real ? 'real' : ''} ${values.length > 1 ? 'dos' : ''}`} ref={box} role="img" aria-label={rolling ? 'Tirando' : held ? 'Dados' : `Dados: ${values.join(' y ')}`}>{!real && <FlatDice values={values} rolling={rolling} />}</div>;
}

/** Los dados en la mano: se agitan y se lanzan con el dedo, con un toque o con el botón. */
export function Throw({ count }: { count: number }) {
  const [real] = useState(can3d);
  const [gone, setGone] = useState(false);
  const from = useRef<{ x: number; y: number; trail: { x: number; y: number; t: number }[] } | null>(null);
  if (!real) return <FlatThrow count={count} />;
  const roll = (vx: number, vy: number) => {
    if (gone) return;
    setGone(true);
    cup.toss(vx, vy);
    act({ type: 'roll' });
  };
  const move = (e: PointerEvent) => {
    const s = from.current;
    if (!s || gone) return;
    s.trail = [...s.trail.filter((p) => e.timeStamp - p.t < 80), { x: e.clientX, y: e.clientY, t: e.timeStamp }];
    cup.hold(e.clientX - s.x, e.clientY - s.y);
  };
  const drop = (e: PointerEvent) => {
    const s = from.current;
    from.current = null;
    if (!s || gone) return;
    const p = s.trail[0], dt = Math.max(16, e.timeStamp - p.t) / 1000;
    roll((e.clientX - p.x) / dt, (e.clientY - p.y) / dt);
  };
  return (
    <>
      <div className={`hand real ${gone ? 'gone' : ''}`} onPointerDown={(e) => {
        if (gone) return;
        try { e.currentTarget.setPointerCapture(e.pointerId); } catch { /* sin captura */ }
        from.current = { x: e.clientX, y: e.clientY, trail: [{ x: e.clientX, y: e.clientY, t: e.timeStamp }] };
        cup.hold(0, 0);
      }} onPointerMove={move} onPointerUp={drop} onPointerCancel={() => { from.current = null; cup.hold(null); }}>
        <Dice values={count === 2 ? [5, 6] : [6]} held />
      </div>
      <button className="btn grande tirar" disabled={gone} onClick={() => roll(0, 0)}>¡Tirar!</button>
    </>
  );
}
