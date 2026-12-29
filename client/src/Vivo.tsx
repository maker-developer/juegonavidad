import { useEffect, useRef, useState, type CSSProperties } from 'react';
import type { Door, LiveCard, RoomView, Wisher } from '../../shared/types.ts';
import { Face } from './Cara.tsx';
import { openSheet, toast, useAccount } from './cuenta.ts';
import { Emo } from './Emociones.tsx';
import { Altavoz, AltavozNo, Candado, Ojo, Rodaje } from './Figuras.tsx';
import { busy } from './Fondo.tsx';
import { Avion, Cerrar, Fichas, Jugar, Listo } from './Iconos.tsx';
import { GameArt } from './Laminas.tsx';
import { Abierto, Cerrado } from './Microfono.tsx';
import { setAir, useMic } from './microfono.ts';
import { act, mirando, socket } from './net.ts';
import { hear, leaveStand, useOyente } from './oyente.ts';
import { pop, tap } from './sound.ts';
import { sure } from './sure.tsx';
import { Frame, nameOf } from './ui.tsx';
import { forgive, linkTo, myName, reply, share, useLives, useVivo, watch, wish } from './vivo.ts';

/** El punto encendido y cuánta gente mira. */
const Aire = ({ n }: { n: number }) => <span className="vi-aire" aria-label={n ? `En vivo, ${n} mirando` : 'En vivo'}><i /><span>En vivo</span>{n > 0 && <b><Ojo />{n}</b>}</span>;

/** Manda el enlace para mirar. Sin menú de compartir, lo copia. */
async function send(r: RoomView) {
  tap();
  const how = await share(linkTo(r.air ?? r.code), r.phase === 'lobby' ? 'Mira mi partida en vivo' : `Mira a ${nameOf(r, r.hostId)} jugando en vivo`);
  if (how === 'copiado') toast('Enlace copiado');
}
/** Arriba a la derecha de quien mira, donde quien juega tiene el chat. */
export const Comparte = ({ r }: { r: RoomView }) => <button className="redondo" aria-label="Compartir el enlace para mirar" onClick={() => void send(r)}><Avion /></button>;

// ───────── Quien mira ─────────

/** Qué partida quería jugar cuando le pidieron entrar. Sobrevive a ir a Google y volver: al entrar con la cuenta queda en la lista sin tocar nada más. */
const wanted = (id?: string) => { try { if (id !== undefined) sessionStorage.setItem('quiero', id); return sessionStorage.getItem('quiero') ?? ''; } catch { return ''; } };

/** Oír a quienes juegan. Sale cuando hay a quién oír. */
function Oir({ on }: { on: boolean }) {
  const was = useRef<boolean | null>(null);
  // El primer toque de la página ya deja que suene: cuenta cómo estaba al poner el dedo, para no quitarla en el mismo gesto.
  const press = () => { const v = !(was.current ?? on); was.current = null; tap(); hear(v); };
  return <button className={`btn blanco vi-oir ${on ? '' : 'callada'}`} aria-pressed={on} aria-label={on ? 'Quitar la voz' : 'Oír a quienes juegan'} onPointerDown={() => { was.current = on; }} onClick={press}><i key={String(on)}>{on ? <Altavoz /> : <AltavozNo />}</i></button>;
}

/** Encima de las reacciones: que está en vivo, cuánta gente mira, la voz y el botón para jugar la siguiente. */
export function Butaca() {
  const { n, asked } = useVivo(), { session } = useAccount(), { open, on } = useOyente(), hay = open.length > 0;
  const me = session?.me;
  myName(me?.name ?? '');
  const go = async (on: boolean) => { if (await wish(on) !== 'cuenta') return; wanted(mirando()); openSheet('entrar'); };
  useEffect(() => { if (!me || !wanted()) return; const same = wanted() === mirando(); wanted(''); if (same) { openSheet(null); void go(true); } }, [me?.id]);
  return (
    <div className={`vi-butaca ${hay ? 'vi-con-voz' : ''}`}>
      <Aire n={n} />
      {hay && <Oir on={on} />}
      <button className={`btn ${asked ? 'blanco' : 'mango'}`} aria-pressed={asked} onClick={() => { tap(); void go(!asked); }}>{asked ? <><Listo />En la lista</> : <><Jugar />Quiero jugar</>}</button>
    </div>
  );
}

// ───────── Quienes juegan ─────────

/** Debajo del botón del menú, en los cinco juegos: cuánta gente está mirando. */
export function Miran({ r }: { r: RoomView }) {
  const { n } = useVivo();
  return r.door === 'privada' ? null : <em className="vi-miran" aria-label={`${n} mirando`}><Ojo />{n}</em>;
}

const DOORS: Record<Door, [name: string, text: string, icon: () => React.ReactNode]> = {
  privada: ['Privada', 'Solo quienes juegan', () => <Candado />],
  amistades: ['Amistades', 'También tus amistades', () => <Fichas />],
  publica: ['En vivo', 'Cualquiera puede mirar', () => <Rodaje />],
};
/** En el boleto de la sala, al lado de «Invitar». */
export function Puerta({ r, open }: { r: RoomView; open: () => void }) {
  const { n } = useVivo(), [name, , icon] = DOORS[r.door], host = r.me === r.hostId;
  return <button className={`btn blanco vi-puerta ${r.door === 'publica' ? 'vi-roja' : ''}`} disabled={!host} aria-label={`Quién puede mirar: ${name}`} onClick={open}>{r.door === 'publica' && <i />}{icon()}<span>{name}</span>{r.door !== 'privada' && n > 0 && <em className="vi-miran"><Ojo />{n}</em>}</button>;
}
export function PickDoor({ value, pick }: { value: Door; pick: (d: Door) => void }) {
  const [hit, set] = useState<Door>();
  return (
    <>
      <div className={`vi-puertas ${hit ? 'ya' : ''}`} role="group" aria-label="Quién puede mirar">
        {(Object.keys(DOORS) as Door[]).map((k) => {
          const [name, text, icon] = DOORS[k];
          return <button key={k} className={`vi-${k}`} aria-pressed={(hit ?? value) === k} onClick={() => { if (hit) return; tap(); set(k); setTimeout(() => pick(k), 240); }}>{icon()}<span><b>{name}</b><small>{text}</small></span><i className="sello"><Listo /></i></button>;
        })}
      </div>
      <p className="vi-nota">Quien mira oye a quien lo permita</p>
    </>
  );
}

/** En el menú de la partida: cómo va, si el público me oye, mandar el enlace y dejar de estar en vivo. */
export function EnElMenu({ r, close }: { r: RoomView; close: () => void }) {
  const { n } = useVivo(), { air } = useMic(), oye = air === 'si';
  if (r.door === 'privada') return null;
  return (
    <div className="vi-menu">
      <span><b>{r.door === 'publica' ? 'En vivo' : 'La ven sus amistades'}</b><small>{n} mirando</small></span>
      {(oye || air === 'no') && <button className={`mini vi-voz ${oye ? '' : 'callada'}`} aria-pressed={oye} aria-label="Que el público me oiga" onClick={() => { tap(); setAir(!oye); toast(oye ? 'El público ya no te oye' : 'El público te oye'); }}>{oye ? <Abierto /> : <Cerrado />}</button>}
      <button className="mini vi-manda" aria-label="Compartir el enlace para mirar" onClick={() => void send(r)}><Avion /></button>
      {r.me === r.hostId && <button className="mini" onClick={() => { tap(); act({ type: 'door', door: 'privada' }); close(); }}>Cerrar</button>}
    </div>
  );
}

/** A quien manda: quiénes quieren jugar la siguiente, de uno en uno. */
export function Piden({ r }: { r: RoomView }) {
  const { wishes } = useVivo(), w: Wisher | undefined = wishes[0];
  if (!w || r.me !== r.hostId) return null;
  const say = (yes: boolean) => { tap(); void reply(w.id, yes); };
  return (
    <div className="vi-pide" key={w.id} role="status">
      <Face c={w} /><p><b>{w.name}</b><small>{wishes.length > 1 ? `Quiere jugar, y ${wishes.length - 1} más` : 'Quiere jugar'}</small></p>
      <button className="mini" aria-label={`Que ${w.name} no entre`} onClick={() => say(false)}><Cerrar /></button>
      <button className="mini go" aria-label={`Que entre ${w.name}`} onClick={() => say(true)}><Listo /></button>
    </div>
  );
}

let count = 0;
/** Las reacciones del público suben por el borde. A quien le toca hacer algo no se le enseñan. */
function Aplausos({ off, hand, eye }: { off: boolean; hand: boolean; eye: boolean }) {
  const [list, setList] = useState<{ key: number; e: string; x: number; wait: number }[]>([]);
  const quiet = useRef(off);
  quiet.current = off;
  useEffect(() => {
    const add = (got: Record<string, number>) => {
      if (quiet.current || document.hidden) return;
      // Con mucha gente a la vez salen unas pocas de cada una: se nota el jaleo y no se tapa nada.
      const next = Object.entries(got).flatMap(([e, n]) => Array.from({ length: Math.min(n, 4) }, () => ({ key: ++count, e, x: (count * 0.618034) % 1, wait: 0 }))).slice(0, 8).map((s, i) => ({ ...s, wait: i * 90 }));
      setList((l) => [...l, ...next].slice(-18));
      setTimeout(() => setList((l) => l.filter((x) => !next.includes(x))), 3200);
    };
    socket.on('publico', add);
    return () => { socket.off('publico', add); };
  }, []);
  return <div className={`vi-aplausos ${hand ? 'vi-mano' : ''} ${eye ? 'vi-miro' : ''}`} aria-hidden>{!off && list.map((s) => <span key={s.key} className="vive" style={{ '--x': s.x.toFixed(2), animationDelay: `${s.wait}ms` } as CSSProperties}><Emo e={s.e} borde /></span>)}</div>;
}

/** Lo que vive por encima de una partida que alguien puede mirar. */
export function EnVivo({ r }: { r: RoomView | null }) {
  // Que quien juega sepa siempre que lo miran: al abrirse, y al llegar a una sala que ya lo está.
  const door = r?.me ? r.door : 'privada', was = useRef<Door>('privada');
  useEffect(() => {
    if (r?.me && door !== 'privada' && door !== was.current && r.me !== r.hostId) { pop(); toast(door === 'publica' ? 'Esta partida está en vivo' : `La pueden ver las amistades de ${nameOf(r, r.hostId)}`); }
    was.current = door;
  }, [door, r?.code]);
  // Al abrir el micrófono con público, cada quien dice una vez si le oyen. Cerrar la pregunta es que no.
  const { air } = useMic();
  useEffect(() => {
    if (air === 'pregunta' && r) void sure('¿Dejas que te oiga el público?', 'Que me oiga', false, door === 'publica' ? 'Cualquiera puede mirar esta partida' : r.me === r.hostId ? 'La miran tus amistades' : `La miran las amistades de ${nameOf(r, r.hostId)}`, 'Solo quienes juegan').then(setAir);
  }, [air]);
  useEffect(() => { if (!r?.mira) leaveStand(); }, [!r?.mira]);
  return r && (r.mira || (r.me && r.door !== 'privada')) ? <Aplausos eye={!!r.mira} off={!!r.me && busy(r)} hand={!!r.me && r.phase !== 'lobby' && r.phase !== 'podium' && !!(r.domino ?? r.cuadrado)} /> : null;
}

// ───────── El inicio ─────────

/** Las partidas que se pueden mirar ahora. Si no hay ninguna, no se enseña nada. */
export function Cartelera() {
  const list = useLives(), { over } = useVivo();
  const [going, setGoing] = useState('');
  // Se abrió un enlace que ya no vale, o se acabó lo que miraba.
  useEffect(() => { if (!over) return; const t = setTimeout(() => { toast(over); forgive(); }, 350); return () => clearTimeout(t); }, [over]);
  if (!list.length) return null;
  const names = (x: LiveCard) => { const all = x.people.map((p) => p.name); return x.count > 2 ? `${all[0]} y ${x.count - 1} más` : all.join(' y '); };
  return (
    <section className={`vi-cartelera ${list.length > 1 ? 'varias' : ''}`} aria-label="En vivo">
      {list.map((x) => (
        <button key={x.id} disabled={!!going} aria-label={`Mirar a ${names(x)}`} onClick={() => { tap(); setGoing(x.id); void watch(x.id).finally(() => setGoing('')); }}>
          <GameArt k={x.game} chico />
          <span><b>{names(x)}</b><Aire n={x.watching} /></span>
          <i className="vi-caras">{x.people.slice(0, 3).map((p) => <span key={p.id} className={`avatar ${p.frame ? 'framed' : ''}`} style={{ '--c': p.color } as CSSProperties}>{p.photo ? <img src={`/foto/${x.id}/${p.id}?v=${p.photo}`} alt="" /> : <b>{[...p.name][0]?.toUpperCase()}</b>}<Frame id={p.frame} /></span>)}</i>
        </button>
      ))}
    </section>
  );
}
