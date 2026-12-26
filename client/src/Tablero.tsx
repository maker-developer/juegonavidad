import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import { BOARD, type LandIcon, type MiniKind, type PlayerView, type RoomView } from '../../shared/types.ts';
import { Figura, LABEL } from './tiles.tsx';
import { Avatar, onTurn } from './ui.tsx';
import './tablero.css';
import './tele.css';

/** Ficha grande con el dibujo de lo que pasó o del minijuego que empieza. */
export const LandMark = ({ icon }: { icon: LandIcon | MiniKind }) => <span className={`cell gorda ${icon}`}><Figura k={icon} big /></span>;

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

/** En el móvil es cuadrado y llena el sitio que haya; en la TV (`wide`) rodea toda la pantalla y lleva el nombre de cada casilla. */
export function Board({ r, children, wide }: { r: RoomView; children: ReactNode; wide?: boolean }) {
  const walk = useWalk(r);
  const box = useRef<HTMLDivElement>(null);
  const [cols, rows] = wide ? [11, 7] : [9, 9];
  // --u es el lado corto de una casilla. Se mide: así el tablero encaja igual en cualquier pantalla.
  useLayoutEffect(() => {
    const el = box.current!;
    const room = wide ? el : el.parentElement!;
    const fit = () => {
      const [w, h] = [room.clientWidth, room.clientHeight];
      if (wide) el.style.setProperty('--u', `${Math.min(w / cols, h / rows)}px`);
      else el.style.setProperty('--u', `${Math.max(24, Math.floor(Math.min(w - 28, h - 40) / cols))}px`);
    };
    fit();
    const o = 'ResizeObserver' in window ? new ResizeObserver(fit) : null;
    o?.observe(room);
    addEventListener('resize', fit);
    return () => { o?.disconnect(); removeEventListener('resize', fit); };
  }, [wide]);
  const posOf = (p: PlayerView) => (walk?.id === p.id ? walk.pos : p.pos);
  const crowd = new Map<number, string[]>();
  for (const p of r.players) crowd.set(posOf(p), [...(crowd.get(posOf(p)) ?? []), p.id]);
  const hit = r.phase === 'landed' ? r.move?.to : null;
  const quake = r.phase === 'card' && r.move?.card?.id === 'terremoto';
  return (
    <div ref={box} className={`tablero ${wide ? 'ancho' : ''} ${quake ? 'tiembla' : ''}`}>
      {BOARD.map((sq, i) => {
        const [c, row] = ring(i, cols, rows);
        return (
          <div key={i} className={`cell ${sq} ${hit === i ? 'llego' : ''} ${walk?.pos === i ? 'pisada' : ''}`} style={{ gridColumn: c + 1, gridRow: row + 1 }}>
            <Figura k={sq} />{wide && LABEL[sq] && <small>{LABEL[sq]}</small>}
          </div>
        );
      })}
      <div className={`centro ${r.phase === 'lobby' ? 'vacio' : ''}`}>{children}</div>
      {r.phase !== 'lobby' && r.players.map((p) => {
        const here = crowd.get(posOf(p))!;
        const k = here.indexOf(p.id);
        const per = here.length === 1 ? 1 : here.length <= 4 ? 2 : here.length <= 9 ? 3 : 4;
        const size = per === 1 ? (wide ? 0.6 : 0.82) : 0.94 / per;
        const [c, row] = ring(posOf(p), cols, rows);
        // Las filas incompletas también quedan centradas.
        const line = Math.floor(k / per);
        const inLine = Math.min(per, here.length - line * per);
        const shift = (at: number, of: number) => `calc(var(--u) * ${(((at - (of - 1) / 2) * 0.94) / per - size / 2).toFixed(3)})`;
        return (
          <div key={p.id} className={`peon ${p.id === onTurn(r) && r.phase !== 'spin' ? 'activo' : ''} ${walk?.id === p.id ? 'anda' : ''} ${p.jail ? 'preso' : ''}`}
            style={{
              // En la TV la ficha sube un poco para dejar leer el nombre de la casilla.
              left: `${((c + 0.5) / cols) * 100}%`, top: `${((row + (wide ? 0.4 : 0.47)) / rows) * 100}%`,
              marginLeft: shift(k % per, inLine), marginTop: shift(line, Math.ceil(here.length / per)),
              width: `calc(var(--u) * ${size.toFixed(3)})`, height: `calc(var(--u) * ${size.toFixed(3)})`,
              fontSize: `calc(var(--u) * ${(size / 2.2).toFixed(3)})`,
            }}>
            <Avatar r={r} p={p} />
          </div>
        );
      })}
    </div>
  );
}
