import { useEffect, useRef, useState } from 'react';
import { Ban, BookOpen, Flag, LogOut, Maximize, Menu as MenuIcon, Pause, Play, SkipForward, UserMinus, Volume2, VolumeX, X } from 'lucide-react';
import type { RoomView } from '../../shared/types.ts';
import { ChatButton } from './Chat.tsx';
import { Backdrop } from './Fondo.tsx';
import { Burst, ReactionBar, Reactions, Splash } from './fx.tsx';
import { act, quit } from './net.ts';
import { Fit, Phone } from './Phone.tsx';
import { AfterGame, Toggle } from './Social.tsx';
import { play, setSound, soundOn } from './sound.ts';
import { Help } from './Reglas.tsx';
import { Podium, Stage } from './Stage.tsx';
import { ifSure } from './sure.tsx';
import { ShareResult } from './Tarjeta.tsx';
import { Board, Pot, Ranking } from './ui.tsx';

export const leave = () => ifSure('¿Salir de la sala?', 'Salir', true, () => quit());

export function Menu({ r }: { r: RoomView }) {
  const ref = useRef<HTMLDialogElement>(null);
  const [sound, set] = useState(soundOn());
  const host = r.me === r.hostId;
  const go = (fn: () => void) => () => { fn(); ref.current?.close(); };
  const annul = ['bet', 'answer', 'steal', 'stealAnswer', 'reveal', 'finalAsk', 'finalResult', 'tieAsk', 'tieResult'].includes(r.phase);
  return (
    <>
      <button className="menubtn" onClick={() => ref.current?.showModal()} aria-label="Menú"><MenuIcon /></button>
      {!r.me && <button className="menubtn tvexit" onClick={quit} aria-label="Salir de esta sala"><X /></button>}
      <dialog ref={ref} onClick={(e) => e.target === ref.current && ref.current?.close()}>
        <div className="menu">
          <h3>Sala {r.code}</h3>
          <Toggle on={sound} set={(v) => set(setSound(v))}>{sound ? <Volume2 /> : <VolumeX />} Sonido</Toggle>
          {!r.me && <button onClick={go(() => void document.documentElement.requestFullscreen?.())}><Maximize /> Pantalla completa</button>}
          {host && (
            <>
              <button onClick={go(() => act({ type: 'pause' }))}>{r.paused !== null ? <><Play /> Seguir</> : <><Pause /> Pausar</>}</button>
              <button disabled={!annul || r.paused !== null} onClick={go(() => act({ type: 'annul' }))}><Ban /> Anular pregunta y sacar otra</button>
              <button disabled={r.paused !== null} onClick={go(() => act({ type: 'skip' }))}><SkipForward /> Saltar esta espera</button>
              <button disabled={!!r.final} onClick={go(() => ifSure('¿Ir ya a la gran final?', 'Ir a la final', false, () => act({ type: 'finish' })))}><Flag /> Ir a la final</button>
              <details><summary><UserMinus /> Sacar a alguien</summary>
                {r.players.filter((p) => p.id !== r.me).map((p) => <button key={p.id} onClick={go(() => ifSure(`¿Sacar a ${p.name} de la partida?`, 'Sacar', true, () => act({ type: 'kick', id: p.id })))}>{p.name}</button>)}
              </details>
            </>
          )}
          <Help><BookOpen /> Cómo se juega</Help>
          <button onClick={() => (r.me ? leave() : quit())}><LogOut /> Salir de la sala</button>
          <button className="btn small" onClick={() => ref.current?.close()}>Cerrar</button>
        </div>
      </dialog>
    </>
  );
}

export function Game({ r }: { r: RoomView }) {
  const tv = !r.me;
  const key = `${r.phase}-${r.turn?.n}-${r.move?.count}-${r.mini?.round}-${r.mini?.step}-${r.tie?.round}-${r.final?.question?.text}`;
  useEffect(() => {
    play(r);
    scrollTo(0, 0);
  }, [key]);
  useEffect(() => { scrollTo(0, 0); }, []);
  const left = Math.max(0, Math.ceil(r.gameLeft / 60000));
  const status = r.tie ? 'Desempate' : r.final ? 'Gran final' : left > 0 ? <><i className="extra">Quedan </i>{left} min</> : <>Últimos<i className="extra"> turnos</i></>;
  const t = r.turn;
  const cheer = r.phase === 'reveal' && t && (t.targetRight || (t.thiefId && t.thiefAnswer === t.question?.correct)) ? <Burst key={t.n} />
    : r.phase === 'tieResult' && r.tie?.winner ? <Burst key="empate" /> : null;
  const stage = <div className={`stage ph-${r.phase}`} key={key}><Stage r={r} /></div>;

  if (r.phase === 'podium') return <main className={`end ${tv ? 'tv' : 'mine'}`}>{!tv && <Backdrop tone="mango" />}<Podium r={r}>{!tv && <><ShareResult r={r} /><AfterGame r={r} /></>}</Podium>{!tv && <ChatButton room className="float" />}<Menu r={r} />{(tv || !r.tv) && <Reactions r={r} />}{!tv && <ReactionBar />}</main>;
  if (tv) {
    return (
      <main className="tvgame">
        <Board r={r} wide>
          <Fit>{stage}</Fit>
          <aside>
            <header><span>Sala <b>{r.code}</b></span><Menu r={r} /></header>
            <p className="info"><span>{status}</span><Pot r={r} /></p>
            <Ranking r={r} tv />
          </aside>
        </Board>
        {cheer}
        <Splash r={r} />
        <Reactions r={r} />
      </main>
    );
  }
  return <Phone r={r} stage={stage} status={status} menu={<Menu r={r} />} cheer={cheer} />;
}
