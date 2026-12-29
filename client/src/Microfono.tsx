import { useEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react';
import type { PlayerView, RoomView } from '../../shared/types.ts';
import { useCalls } from './charla.ts';
import { rowOf } from './chat.ts';
import { toast, useAccount } from './cuenta.ts';
import { Micro as Signo, Mudo } from './Figuras.tsx';
import { useTalking } from './hablan.ts';
import { Hoja } from './Hoja.tsx';
import { pieza } from './Horno.tsx';
import { I, Listo } from './Iconos.tsx';
import { enterCall, hangUp, hears, inRoom, setBeside, setMic, setQuiet, useMic, useVoice, type Look } from './microfono.ts';
import { useOyente } from './oyente.ts';
import { soundOn, tap } from './sound.ts';
import { sure } from './sure.tsx';
import { Avatar, brief, byId, nameOf } from './ui.tsx';

/*
 * La voz en vivo, lo que se ve: el botón del micrófono, a quién se deja de oír y quién está en el mismo cuarto.
 * El motor es `microfono.ts` y el aro de quien habla, `hablan.ts`.
 */
const cuerpo = (a: string, b: string, c: string) => (
  <><path fill="none" stroke={b} strokeWidth="4.5" strokeLinecap="round" d="M11.500 22v2.500a12.500 12.500 0 0 0 25 0V22M24 37v6.500M16.500 43.500h15" /><rect x="15.500" y="3.500" width="17" height="28" rx="8.500" fill={a} /><path fill={c} d="M20 11.500a4 4 0 0 1 4-4v5.500a4 4 0 0 1-4 4z" /></>
);
export const Abierto = pieza('micro', <I>{cuerpo('#fb4b61', '#ffc42e', '#ffb3bc')}</I>);
export const Cerrado = pieza('micro_no', <I>{cuerpo('#aba6d6', '#7d78b4', '#d9d6f2')}<path stroke="#fb4b61" strokeWidth="5.500" strokeLinecap="round" d="M9 7.500l30 33" /></I>);

export const Cuelga = pieza('auricular', <I><path fill="#fff" d="M5.500 29.500c0-9 8.500-15 18.500-15s18.500 6 18.500 15c0 4.500-2 5.500-5.500 5.500h-3c-3 0-4-1.500-4-4.500v-3c-4-1.500-8-1.500-12 0v3c0 3-1 4.500-4 4.500h-3c-3.500 0-5.500-1-5.500-5.500z" /></I>);

/** La voz tal como se ve en la sala. Si se está hablando en la charla de un chat, es esa: de ella cuentan quienes también juegan aquí. */
function useSala(): Look {
  const v = useMic();
  useCalls();
  if (!v.call) return v;
  const here = (ids: string[]) => ids.flatMap((id) => inRoom(id) ?? []);
  return { ...v, open: here(v.open), off: here(v.off), lost: here(v.lost), near: [], by: null, ask: false, air: '' };
}
/** Las demás personas de la sala. */
export const company = (r: RoomView) => (r.me ? r.players.filter((p) => p.id !== r.me) : []);
/** ¿Hay con quién hablar? También a solas, si se está en una charla. */
export const useCompany = (r: RoomView) => { const v = useMic(); return !!v.call || company(r).length > 0; };
/** Con el micrófono abierto, o en una charla, su botón no se quita de la vista en ningún momento. */
export const useOpenMic = () => { const v = useMic(); return !!v.call || v.mic !== 'cerrado'; };
/** Quienes juegan aquí ya están hablando en un chat que compartimos: para oírse, se entra con ellos. */
function useAlli(r: RoomView) {
  const { lives } = useCalls();
  const v = useMic();
  if (v.call) return null;
  const count = (id: string) => rowOf(id)?.members.filter((m) => lives[id].people.includes(m.id) && r.players.some((p) => p.id !== r.me && p.alias === m.alias)).length ?? 0;
  const [best, n] = Object.keys(lives).map((id) => [id, count(id)] as const).sort((a, b) => b[1] - a[1])[0] ?? ['', 0];
  return n > v.open.length ? rowOf(best)! : null;
}

/** Lo que se ve en lugar de la voz de alguien cuando no la va a haber: tiene el micrófono cerrado y no está en mi cuarto. */
export function Callado({ r, id, children }: { r: RoomView; id: string; children: ReactNode }) {
  const v = useSala();
  const mute = !!r.me && id !== r.me && company(r).some((p) => p.id === id) && !v.open.includes(id) && !v.near.includes(id);
  return mute ? <i className="callado" role="img" aria-label="Micrófono cerrado"><Cerrado /></i> : <>{children}</>;
}

/** Abrir y cerrar el micrófono, con la pregunta de quién está al lado si hace falta. */
function useToque(r: RoomView) {
  const v = useSala();
  const [ask, setAsk] = useState(false);
  const people = company(r);
  const alli = useAlli(r);
  const { session } = useAccount();
  const press = () => {
    tap();
    if (v.call) return setMic(v.mic === 'cerrado');
    if (v.mic !== 'cerrado') return setMic(false);
    if (alli && session?.me) {
      toast(alli.kind === 'dm' ? `Hablas con ${alli.name}` : `Hablas en ${alli.name}`);
      return void enterCall(alli.id, session.me.id, { off: alli.members.filter((m) => m.blocked).map((m) => m.id) });
    }
    if (!soundOn()) toast('Sonido encendido');
    // Entre dos no hay nada que preguntar: si lo abre, es que no están juntos. A solas en la sala, se queda abierto para quien llegue.
    if (people.length < 2) { if (v.ask || v.near.length) setBeside([]); return setMic(true); }
    // Si todos están al lado, no hay a quién hablarle por aquí: o se marcó mal, o sobra.
    if (v.ask || people.every((p) => v.near.includes(p.id))) setAsk(true); else setMic(true);
  };
  return { v, people, press, sheet: <Cerca r={r} open={ask} close={() => setAsk(false)} /> };
}

/** ¿Hace falta el micrófono para que te oigan? Si toda la gente está al lado, o ya se vio que este teléfono no puede, no se pide. */
export function useFalta(r: RoomView) {
  const v = useSala();
  // En una charla con gente de fuera, a quienes juegan aquí no les llega nada.
  if (v.call) return !v.no && company(r).length > 0 && (v.mic === 'cerrado' || !company(r).some((p) => hears(p.id)));
  return v.mic === 'cerrado' && !v.no && company(r).some((p) => !v.near.includes(p.id));
}
/** Donde se juega hablando, abrirlo es parte del turno: un botón con todas las letras. */
export function Abre({ r }: { r: RoomView }) {
  const { v, people, press, sheet } = useToque(r);
  const go = async () => {
    if (!v.call || people.some((p) => hears(p.id))) return press();
    if (await sure('¿Colgar la charla para hablar aquí?', 'Colgar', true)) { hangUp(); setMic(true); }
  };
  return <><button className="btn verde abre-micro" onClick={() => void go()}><Abierto />Abrir micrófono</button>{sheet}</>;
}

/** En el centro de la barra de abajo, sobresaliendo. `junto`: al lado del botón grande de la pantalla; en la sala sale desde el principio, aunque todavía no haya llegado nadie. `chico`: un redondo más, en una cabecera. */
export function Micro({ r, como = '' }: { r: RoomView; como?: '' | 'junto' | 'chico' }) {
  const { v, people, press, sheet } = useToque(r);
  const talking = useTalking();
  if (!people.length && !v.call && como !== 'junto') return null;
  const on = v.mic !== 'cerrado';
  const face = byId(r, talking.flatMap((id) => (v.call ? inRoom(id) ?? [] : id)).reverse().find((id) => id !== r.me && !v.off.includes(id) && !v.lost.includes(id)));
  return (
    <>
      <button className={`micro ${como} ${v.mic} ${v.air === 'si' ? 'aire' : ''} ${!on && v.open.length ? 'invita' : ''}`} data-quien={r.me} aria-pressed={on} aria-label={on ? `Cerrar el micrófono${v.air === 'si' ? '. Te oye el público' : ''}` : 'Abrir el micrófono'} onClick={press}>
        <i key={String(on)}>{on ? <Abierto /> : <Cerrado />}</i>
        {face && <span key={face.id} className="ese"><Avatar r={r} p={face} /></span>}
      </button>
      {sheet}
    </>
  );
}

/** En la sala, colgar la charla del chat. En la partida está en el menú. */
export function Colgar() {
  const { call } = useMic();
  return call ? <button className="micro chico ch-coral" aria-label="Colgar la charla" onClick={() => { tap(); hangUp(); }}><i><Cuelga /></i></button> : null;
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
  const v = useSala(), { open } = useOyente();
  const how = fila ? 'fila' : '', suyo = <span className={`oido ${how}`}><i><Signo /></i></span>;
  // El público ve quién lo tiene abierto para él, y no toca nada.
  if (r.mira) return open.includes(p.id) ? suyo : null;
  if (!r.me) return null;
  if (p.id === r.me) return v.mic === 'abierto' ? suyo : null;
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
/** Una explicación se da una sola vez mientras la página esté abierta. */
function once(key: string, text: string) {
  if (told.has(key)) return;
  told.add(key);
  toast(text);
}
/** Lo que vive siempre, esté la pantalla que esté: oír a la sala y contar por qué a veces no se oye. */
export function useVoz(r: RoomView | null) {
  useVoice(r);
  const v = useMic();
  useEffect(() => { if (v.by && r) once(v.by, `Se oye por el teléfono de ${nameOf(r, v.by)}`); }, [v.by]);
  // Lo abrió antes de que llegara nadie. Con la primera persona vale lo mismo que si lo abriera ahora: no están juntos, así que se oyen.
  const early = useRef(false), n = r ? company(r).length : 0;
  useEffect(() => {
    if (v.call || v.mic === 'cerrado' || n > 1) early.current = false;
    else if (!n) early.current = true;
    else if (early.current && (v.ask || v.near.length)) { early.current = false; setBeside([]); }
  }, [v, n]);
  // Juega con gente de su charla y con gente de fuera: que sepa quién le oye.
  useCalls();
  const some = v.call && r ? company(r).filter((p) => hears(p.id)).length : 0, mixed = some > 0 && some < company(r!).length;
  useEffect(() => { if (mixed) once(`${v.call}${r!.code}`, 'Te oyen en la charla, no en toda la sala'); }, [mixed]);
}
