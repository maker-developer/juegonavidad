import { useEffect, type ReactNode } from 'react';
import { warmCup } from './cubilete.ts';
import { warmWheel } from './Rueda.tsx';
import type { RoomView } from '../../shared/types.ts';
import { Fit, Phone, toneOf } from './Phone.tsx';
import { Backdrop, isDark, TONES } from './Fondo.tsx';
import { Burst, Grada, Splash } from './fx.tsx';
import { Pausa } from './IconosJuego.tsx';
import { Clock, Ranking, Tiempo, timed } from './Marcador.tsx';
import { Menu } from './Menu.tsx';
import { act } from './net.ts';
import { Podio, PodioTv } from './Podio.tsx';
import { play, tap } from './sound.ts';
import { Stage } from './Stage.tsx';
import { Board } from './Tablero.tsx';
import { Clave, crew } from './ui.tsx';
import './juego.css';

/** La TV: el tablero rodea la pantalla. En el centro, lo que pasa; a la derecha, el ranking. */
function Tele({ r, stage, cheer }: { r: RoomView; stage: ReactNode; cheer: ReactNode }) {
  const tone = toneOf(r);
  return (
    <main className="tvgame piel">
      <Backdrop tone="anil" bar="#17113a" />
      <Board r={r} wide>
        <section className={`foro ${isDark(tone) ? 'oscura' : 'clara'}`} style={{ backgroundColor: TONES[tone] }}>
          {timed(r) && <Clock r={r} />}
          <Fit>{stage}</Fit>
        </section>
        <aside>
          <header><Clave code={r.code} /><Menu r={r} /></header>
          <Tiempo r={r} />
          <Ranking r={r} tv />
        </aside>
      </Board>
      {cheer}
      <Splash r={r} />
      <Grada r={r} tv />
    </main>
  );
}

/** La pausa se ve en todas las pantallas; seguir, solo quien creó la sala. */
const EnPausa = ({ r }: { r: RoomView }) => (
  <div className="en-pausa piel" role="status"><div><Pausa /><b>En pausa</b>{r.me === r.hostId && <button className="btn mango" onClick={() => { tap(); act({ type: 'pause' }); }}>Seguir</button>}</div></div>
);

export function Game({ r }: { r: RoomView }) {
  useEffect(() => { void warmCup(); }, []);
  useEffect(() => { if (!r.tv || !r.me) void warmWheel(r); }, [crew(r), r.tv]);
  const key = `${r.phase}-${r.turn?.n}-${r.move?.count}-${r.mini?.round}-${r.mini?.step}-${r.tie?.round}-${r.final?.question?.text}`;
  useEffect(() => {
    play(r);
    scrollTo(0, 0);
  }, [key]);
  if (r.phase === 'podium') return r.me ? <Podio r={r} menu={<Menu r={r} />} /> : <PodioTv r={r} menu={<Menu r={r} />} />;
  const t = r.turn;
  const cheer = r.phase === 'reveal' && t && (t.targetRight || (t.thiefId && t.thiefAnswer === t.question?.correct)) ? <Burst key={t.n} />
    : r.phase === 'tieResult' && r.tie?.winner ? <Burst key="empate" /> : null;
  // La pregunta que ya estaba en pantalla no vuelve a entrar: solo cambia lo que pasó con ella.
  const kept = ['steal', 'stealAnswer', 'reveal', 'miniResult', 'finalResult', 'tieResult'].includes(r.phase) || (r.phase === 'answer' && !!r.me && r.me !== t?.targetId);
  const stage = <div className={`stage ph-${r.phase} ${kept ? 'fija' : ''}`} key={key}><Stage r={r} /></div>;
  return <>{r.me ? <Phone r={r} stage={stage} menu={<Menu r={r} />} cheer={cheer} /> : <Tele r={r} stage={stage} cheer={cheer} />}{r.paused !== null && <EnPausa r={r} />}</>;
}
