import { useEffect, useState, type CSSProperties, type ReactNode } from 'react';
import type { RoomView } from '../../shared/types.ts';
import { Hoja } from './Hoja.tsx';
import { Cerrar, Trofeo, Volver } from './Iconos.tsx';
import { Altavoz, Esquinas, Libro, Otra, Pausa, Puerta, Rayas, Sacar, Saltar, Seguir } from './IconosJuego.tsx';
import { Cuelga } from './Microfono.tsx';
import { hangUp, useMic } from './microfono.ts';
import { act, askLeave, quit } from './net.ts';
import { Help } from './Reglas.tsx';
import { setSound, soundOn, tap } from './sound.ts';
import { ifSure } from './sure.tsx';
import { Avatar, brief, Clave } from './ui.tsx';
import { EnElMenu, Miran } from './Vivo.tsx';
import { stopWatching } from './vivo.ts';

export const leave = () => void askLeave().then((ok) => { if (ok) void quit(); });

/** El menú: el código para quien llega tarde y todo lo que se puede hacer, en losas iguales. */
export function Menu({ r }: { r: RoomView }) {
  const [open, setOpen] = useState(false);
  const [out, setOut] = useState(false);
  const [sound, set] = useState(soundOn());
  const { call } = useMic();
  // También se enciende al abrir el micrófono.
  useEffect(() => { const f = () => set(soundOn()); addEventListener('sonido', f); return () => removeEventListener('sonido', f); }, []);
  const host = !!r.me && r.me === r.hostId;
  const playing = r.phase !== 'podium' && r.phase !== 'lobby';
  const close = () => { setOpen(false); setOut(false); };
  const basta = r.game === 'basta';
  const spy = r.game === 'impostor';
  const tiles = r.game === 'domino', cards = r.game === 'cuadrado', ludo = r.game === 'parchis', duel = r.duelo;
  // En una mesa de dos, quien juega pide que le devuelvan la jugada; solo quien mira puede devolverla por su cuenta.
  const plays = !!duel && !!r.me && duel.seats.includes(r.me);
  const annul = duel ? r.phase === 'think' && duel.n > 0 : ludo ? ['first', 'throw', 'tumble', 'move', 'walk', 'stuck', 'burn'].includes(r.phase) : cards ? ['sign', 'swap', 'show'].includes(r.phase) : tiles ? ['deal', 'tile', 'draw', 'pass'].includes(r.phase) : spy ? ['secret', 'clue', 'vote', 'tally', 'unmask', 'guess', 'verdict'].includes(r.phase) : basta ? ['letter', 'write', 'stop', 'check', 'marks', 'round', 'sudden', 'suddenEnd'].includes(r.phase) : ['bet', 'answer', 'steal', 'stealAnswer', 'reveal', 'finalAsk', 'finalResult', 'tieAsk', 'tieResult'].includes(r.phase);
  const held = r.paused !== null;
  const item = (icon: ReactNode, name: string, fn: () => void, off = false, more?: { label?: string; stay?: boolean; className?: string }) => (
    <button className={more?.className} disabled={off} aria-label={more?.label} onClick={() => { tap(); fn(); if (!more?.stay) close(); }}>{icon}<span>{name}</span></button>
  );
  const others = r.players.filter((p) => p.id !== r.me);
  // Quien mira no tiene nada que decidir aquí: solo irse.
  if (r.mira) return <button className="redondo" aria-label="Dejar de mirar" onClick={() => { tap(); stopWatching(); }}><Cerrar /></button>;
  return (
    <>
      <button className="redondo" onClick={() => { tap(); setOpen(true); }} aria-label="Menú"><Rayas />{r.me && <Miran r={r} />}</button>
      {!r.me && <button className="redondo" onClick={quit} aria-label="Salir de esta sala"><Cerrar /></button>}
      <Hoja open={open} close={close} title={out ? '¿A quién sacas?' : 'Sala'} className={`menu-sala ${call && !out ? 'ch-menu' : ''}`} left={out ? <button className="redondo" aria-label="Volver" onClick={() => setOut(false)}><Volver /></button> : undefined}>
        {out ? (
          <div className="gentio">{others.map((p) => <button key={p.id} style={{ '--c': p.color } as CSSProperties} onClick={() => { close(); ifSure(`¿Sacar a ${p.name} de la partida?`, 'Sacar', true, () => act({ type: 'kick', id: p.id })); }}><Avatar r={r} p={p} /><span>{brief(r, p)}</span></button>)}</div>
        ) : (
          <>
            <Clave code={r.code} />
            {r.me && <EnElMenu r={r} close={close} />}
            <div className={`losas ${(host && playing && !plays) || !r.me ? 'cuatro' : ''}`}>
              {item(<Altavoz on={sound} />, 'Sonido', () => set(setSound(!sound)), false, { stay: true, className: sound ? '' : 'apagado', label: sound ? 'Quitar el sonido' : 'Poner el sonido' })}
              {!r.me && item(<Esquinas />, 'Agrandar', () => void document.documentElement.requestFullscreen?.(), false, { label: 'Pantalla completa' })}
              <Help game={r.game}><Libro /><span>Reglas</span></Help>
              {host && playing && (
                <>
                  {item(held ? <Seguir /> : <Pausa />, held ? 'Seguir' : 'Pausa', () => act({ type: 'pause' }), false, { className: held ? 'verde' : '' })}
                  {!plays && item(<Otra />, duel ? 'Devolver' : 'Anular', () => act({ type: 'annul' }), !annul || held, { label: duel ? 'Devolver la última jugada' : ludo ? 'Anular esta tirada y tirar otra vez' : tiles ? 'Anular la mano y repartir otra vez' : cards ? 'Anular la ronda y repartir otra vez' : spy ? 'Anular la ronda y repartir otra palabra' : basta ? 'Anular esta letra y tirar otra' : 'Anular la pregunta y sacar otra' })}
                  {!plays && item(<Saltar />, 'Saltar', () => act({ type: 'skip' }), held || r.phase === 'think', { label: 'Saltar esta espera' })}
                  {r.game !== 'preguntas' ? item(<Trofeo />, 'Terminar', () => ifSure('¿Terminar ya la partida?', 'Terminar', false, () => act({ type: 'finish' })), !!r.basta?.sudden, { label: 'Terminar la partida' })
                    : item(<Trofeo />, 'Final', () => ifSure('¿Ir ya a la gran final?', 'Vamos', false, () => act({ type: 'finish' })), !!r.final, { label: 'Ir a la gran final' })}
                  {item(<Sacar />, 'Sacar', () => setOut(true), !others.length, { stay: true, label: 'Sacar a alguien' })}
                </>
              )}
              {item(<Puerta />, r.stake ? 'Abandonar' : 'Salir', () => (r.me ? leave() : quit()), false, { label: r.stake ? 'Abandonar la partida' : 'Salir de la sala' })}
            </div>
            {call && <button className="btn grande ch-cuelga" aria-label="Colgar la charla" onClick={() => { tap(); hangUp(); close(); }}><Cuelga />Colgar</button>}
          </>
        )}
      </Hoja>
    </>
  );
}
