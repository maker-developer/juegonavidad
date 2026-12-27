import { useEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react';
import type { PlayerView, RoomView } from '../../shared/types.ts';
import { toast } from './cuenta.ts';
import { Micro as Signo, Mudo, Pausa } from './Figuras.tsx';
import { useTalking } from './hablan.ts';
import { Hoja } from './Hoja.tsx';
import { pieza } from './Horno.tsx';
import { I, Listo } from './Iconos.tsx';
import { setBeside, setMic, setQuiet, useMic, useVoice } from './microfono.ts';
import { soundOn, tap } from './sound.ts';
import { Avatar, brief, byId, nameOf } from './ui.tsx';

/*
 * La voz en vivo, lo que se ve: el botón del micrófono, a quién se deja de oír y quién está en el mismo cuarto.
 * El motor es `microfono.ts` y el aro de quien habla, `hablan.ts`.
 */
const cuerpo = (a: string, b: string, c: string) => (
  <><path fill="none" stroke={b} strokeWidth="4.5" strokeLinecap="round" d="M11.500 22v2.500a12.500 12.500 0 0 0 25 0V22M24 37v6.500M16.500 43.500h15" /><rect x="15.500" y="3.500" width="17" height="28" rx="8.500" fill={a} /><path fill={c} d="M20 11.500a4 4 0 0 1 4-4v5.500a4 4 0 0 1-4 4z" /></>
);
const Abierto = pieza('micro', <I>{cuerpo('#fb4b61', '#ffc42e', '#ffb3bc')}</I>);
const Cerrado = pieza('micro_no', <I>{cuerpo('#aba6d6', '#7d78b4', '#d9d6f2')}<path stroke="#fb4b61" strokeWidth="5.500" strokeLinecap="round" d="M9 7.500l30 33" /></I>);

/** Las demás personas de la sala. Con robots no hay a quién hablarle. */
export const company = (r: RoomView) => (r.me ? r.players.filter((p) => p.id !== r.me && !(r.robots && p.name.endsWith('(robot)'))) : []);
/** Con el micrófono abierto, su botón no se quita de la vista en ningún momento. */
export const useOpenMic = () => useMic().mic !== 'cerrado';

/** Lo que se ve en lugar de la voz de alguien cuando no la va a haber: tiene el micrófono cerrado y no está en mi cuarto. */
export function Callado({ r, id, children }: { r: RoomView; id: string; children: ReactNode }) {
  const v = useMic();
  const mute = !!r.me && id !== r.me && company(r).some((p) => p.id === id) && !v.open.includes(id) && !v.near.includes(id);
  return mute ? <i className="callado" role="img" aria-label="Micrófono cerrado"><Cerrado /></i> : <>{children}</>;
}

/** Abrir y cerrar el micrófono, con la pregunta de quién está al lado si hace falta. */
function useToque(r: RoomView) {
  const v = useMic();
  const [ask, setAsk] = useState(false);
  const people = company(r);
  const press = () => {
    tap();
    if (v.mic !== 'cerrado') return setMic(false);
    if (!soundOn()) toast('Sonido encendido');
    // Entre dos no hay nada que preguntar: si lo abre, es que no están juntos.
    if (people.length === 1) { if (v.ask || v.near.length) setBeside([]); return setMic(true); }
    // Si todos están al lado, no hay a quién hablarle por aquí: o se marcó mal, o sobra.
    if (v.ask || people.every((p) => v.near.includes(p.id))) setAsk(true); else setMic(true);
  };
  return { v, people, press, sheet: <Cerca r={r} open={ask} close={() => setAsk(false)} /> };
}

/** ¿Hace falta el micrófono para que te oigan? Si toda la gente está al lado, o ya se vio que este teléfono no puede, no se pide. */
export function useFalta(r: RoomView) {
  const v = useMic();
  return v.mic === 'cerrado' && !v.no && company(r).some((p) => !v.near.includes(p.id));
}
/** Donde se juega hablando, abrirlo es parte del turno: un botón con todas las letras. */
export function Abre({ r }: { r: RoomView }) {
  const { press, sheet } = useToque(r);
  return <><button className="btn verde abre-micro" onClick={press}><Abierto />Abrir micrófono</button>{sheet}</>;
}

/** En el centro de la barra de abajo, sobresaliendo. `junto`: al lado del botón grande de la pantalla. `chico`: un redondo más, en una cabecera. */
export function Micro({ r, como = '' }: { r: RoomView; como?: '' | 'junto' | 'chico' }) {
  const { v, people, press, sheet } = useToque(r);
  const talking = useTalking();
  if (!people.length) return null;
  const on = v.mic !== 'cerrado';
  const face = v.hush ? undefined : byId(r, [...talking].reverse().find((id) => id !== r.me && !v.off.includes(id) && !v.lost.includes(id)));
  return (
    <>
      <button className={`micro ${como} ${v.mic} ${v.hush === 'todos' ? 'espera-voz' : ''} ${!on && v.open.length ? 'invita' : ''}`} data-quien={r.me} aria-pressed={on} aria-label={on ? 'Cerrar el micrófono' : 'Abrir el micrófono'} onClick={press}>
        <i key={String(on)}>{on ? <Abierto /> : <Cerrado />}</i>
        {on && v.hush ? <em key={v.hush} className={v.hush}>{v.hush === 'yo' ? <Mudo /> : <Pausa />}</em> : face && <span key={face.id} className="ese"><Avatar r={r} p={face} /></span>}
      </button>
      {sheet}
    </>
  );
}

/** Quienes están en el mismo cuarto ya se oyen en persona: su teléfono no repite tu voz. */
function Cerca({ r, open, close }: { r: RoomView; open: boolean; close: () => void }) {
  const { near } = useMic();
  const [picked, pick] = useState<string[]>([]);
  useEffect(() => { if (open) pick(near); }, [open]);
  const people = company(r);
  const all = people.every((p) => picked.includes(p.id));
  // Caben todas las personas sin desplazar: más columnas cuantas más haya, y más todavía con el teléfono acostado.
  const [n, m] = [people.length > 6 ? 4 : 3, Math.min(6, Math.max(3, people.length))];
  const done = () => {
    tap();
    setBeside(picked);
    if (all) toast('Ya se oyen en persona'); else setMic(true);
    close();
  };
  return (
    <Hoja open={open} close={close} title="¿Quién está contigo?" className="cerca">
      <p>En el mismo cuarto</p>
      <div className="gentio" style={{ '--n': n, '--f': Math.ceil(people.length / n), '--m': m, '--g': Math.ceil(people.length / m) } as CSSProperties}>
        {people.map((p) => { const on = picked.includes(p.id); return <button key={p.id} aria-pressed={on} style={{ '--c': p.color } as CSSProperties} onClick={() => { tap(); pick(on ? picked.filter((x) => x !== p.id) : [...picked, p.id]); }}><Avatar r={r} p={p} /><i className="sello"><Listo /></i><span>{brief(r, p, n > 3 ? 7 : undefined)}</span></button>; })}
      </div>
      <button className="btn grande" onClick={done}>{picked.length ? 'Listo' : 'Nadie'}</button>
    </Hoja>
  );
}

/** Sobre la foto de alguien: si tiene el micrófono abierto. Al tocarla se le deja de oír, y al volver a tocarla se le oye. `fila`: en una lista, y se toca el renglón entero. */
export function Oido({ r, p, fila }: { r: RoomView; p: PlayerView; fila?: boolean }) {
  const v = useMic();
  if (!r.me) return null;
  const how = fila ? 'fila' : '';
  if (p.id === r.me) return v.mic === 'abierto' ? <span className={`oido ${how}`}><i><Signo /></i></span> : null;
  if (!v.open.includes(p.id)) return null;
  const [off, lost] = [v.off.includes(p.id), v.lost.includes(p.id)];
  const press = () => {
    tap();
    if (lost) return toast(`La voz de ${p.name} no llega a este teléfono`);
    setQuiet(p.id, !off);
    toast(off ? `Oyes a ${p.name}` : `Ya no oyes a ${p.name}`);
  };
  return <button className={`oido ${how} ${off ? 'mudo' : lost ? 'perdido' : ''}`} aria-label={off ? `Volver a oír a ${p.name}` : `Dejar de oír a ${p.name}`} onClick={press}><i key={String(off)}>{off ? <Mudo /> : lost ? <b>!</b> : <Signo />}</i></button>;
}

const told = new Set<string>();
/** Una explicación se da una sola vez. `keep`: en este teléfono; si no, mientras la página esté abierta. */
function once(key: string, text: string, keep = false) {
  try { if (keep) { if (localStorage.getItem('supo')?.includes(key)) return; localStorage.setItem('supo', `${localStorage.getItem('supo') ?? ''} ${key}`); } } catch { /* modo privado */ }
  if (told.has(key)) return;
  told.add(key);
  toast(text);
}
/** Lo que vive siempre, esté la pantalla que esté: oír a la sala y contar por qué a veces no se oye. */
export function useVoz(r: RoomView | null) {
  useVoice(r);
  const v = useMic();
  const was = useRef(v.hush);
  useEffect(() => {
    const before = was.current;
    was.current = v.hush;
    // Al terminar, y no mientras responde: ahí no se le tapa nada.
    if (before === 'yo' && !v.hush && v.open.some((id) => !v.off.includes(id))) once('silencio', 'Mientras respondes, no oyes a los demás', true);
  }, [v.hush]);
  useEffect(() => { if (v.by && r) once(v.by, `Se oye por el teléfono de ${nameOf(r, v.by)}`); }, [v.by]);
}
