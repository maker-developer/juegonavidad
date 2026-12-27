import { useEffect, useRef, useState, type CSSProperties, type KeyboardEvent, type ReactNode } from 'react';
import { CLUE_MAX, clueFault, GUESS_MAX, THEME_ICONS, type ClueFault } from '../../shared/pistas.ts';
import type { ImpostorView, RoomView } from '../../shared/types.ts';
import { PLAIN, touch, useKeys } from './Basta.tsx';
import { show } from './chat.ts';
import { Backdrop } from './Fondo.tsx';
import { Pieza } from './Horno.tsx';
import { Listo } from './Iconos.tsx';
import { Espia, Mirilla } from './IconosJuego.tsx';
import { Clock, Tiempo, timed } from './Marcador.tsx';
import { Micro } from './Microfono.tsx';
import { act } from './net.ts';
import { ding, tap } from './sound.ts';
import { Head, Results } from './Stage.tsx';
import { Avatar, brief, byId, nameOf, names } from './ui.tsx';
import './impostor.css';

/** El dibujo de la categoría. */
const Asunto = ({ k, big }: { k: string; big?: boolean }) => <Pieza k={k} big={big} plan={<Mirilla />} />;
const Rotulo = ({ v, right }: { v: ImpostorView; right?: ReactNode }) => (
  <div className="cabeza asunto"><Asunto k={v.theme!.icon} big /><h2 style={{ '--l': v.theme!.name.length } as CSSProperties}>{v.theme!.name}</h2>{right}</div>
);

// ───────── El secreto ─────────

const Cara = ({ r, v }: { r: RoomView; v: ImpostorView }) => (v.mine!.guilty
  ? <><Espia big /><b>¡Eres el impostor!</b>{v.mine!.mates.length > 0 && <span className="complices">Con{v.mine!.mates.map((id) => <Avatar key={id} r={r} p={byId(r, id)} />)}{names(r, v.mine!.mates)}</span>}</>
  : <><small>La palabra es</small><strong style={{ '--l': Math.max(5, ...v.mine!.names![0].split(' ').map((w) => w.length)) } as CSSProperties}>{v.mine!.names![0]}</strong></>);

/** La carta sale boca abajo: se le da la vuelta cuando nadie más mira. */
function Reparto({ r, v }: { r: RoomView; v: ImpostorView }) {
  const [up, setUp] = useState(false);
  const did = !!byId(r, r.me)?.done;
  const flip = () => { tap(); if (!up) ding(); setUp(!up); };
  return (
    <>
      <Rotulo v={v} />
      <button className={`naipe ${up ? 'volteada' : ''} ${v.mine!.guilty ? 'culpable' : ''}`} aria-label={up ? 'Tapar la carta' : 'Ver mi carta'} onClick={flip}>
        <span className="reves" aria-hidden={up}><i /><Espia big /><b>Toca para ver</b></span>
        {/* Boca abajo, la palabra ni siquiera está en la página. */}
        <span className="derecho" aria-live="polite">{up && <Cara r={r} v={v} />}</span>
      </button>
      {did ? <p className="susurro">Falta gente por mirar…</p> : <button className="btn grande" disabled={!up} onClick={() => { tap(); setUp(false); act({ type: 'seen' }); }}>Listo</button>}
    </>
  );
}

/** Para volver a mirarla durante la ronda. Se tapa sola: en una sala llena de gente, cualquiera la vería. */
function Chuleta({ v }: { v: ImpostorView }) {
  const [up, setUp] = useState(0);
  useEffect(() => { if (!up) return; const t = setTimeout(() => setUp(0), 3000); return () => clearTimeout(t); }, [up]);
  if (!v.mine) return null;
  const text = v.mine.guilty ? 'Impostor' : v.mine.names![0];
  return <button className={`chuleta ${up ? 'abierta' : ''}`} aria-label={up ? text : 'Ver mi palabra'} onClick={() => { tap(); setUp(up ? 0 : Date.now()); }}>{up ? <b>{text}</b> : <Mirilla />}</button>;
}

// ───────── La mesa ─────────

/** Todo el mundo con sus pistas. Es la misma mesa mientras se habla, se vota y se cuentan los votos: nada cambia de sitio. */
function Mesa({ r, v, pick, onPick }: { r: RoomView; v: ImpostorView; pick?: string[]; onPick?: (id: string) => void }) {
  const got = (id: string) => (v.votes ? Object.keys(v.votes).filter((x) => v.votes![x].includes(id)) : []);
  const top = Math.max(0, ...v.order.map((id) => got(id).length));
  // En la TV la mesa es apaisada: antes en columnas.
  const many = v.order.length > (r.me ? 7 : 4), three = !r.me && v.order.length > 6;
  return (
    <div className={`tertulia ${many ? 'parejas' : ''} ${three ? 'trios' : ''} ${v.votes ? 'recuento' : ''}`}>
      {v.order.map((id, i) => {
        const p = byId(r, id), on = pick?.includes(id), votes = got(id), bad = v.impostors?.includes(id);
        const said = Array.from({ length: v.laps }, (_, k) => v.clues.find((c) => c.id === id && c.lap === k + 1));
        const now = v.speaker === id;
        const long = Math.max(6, ...said.map((c) => c?.text?.length ?? 0));
        return (
          <button key={id} className={`silla ${now ? 'habla' : ''} ${on ? 'senalada' : ''} ${bad ? 'mala' : v.impostors ? 'buena' : v.votes && top > 0 && votes.length === top ? 'lider' : ''}`} style={{ '--l': long, '--i': i } as CSSProperties}
            disabled={!onPick || id === r.me} aria-pressed={onPick && id !== r.me ? !!on : undefined} aria-label={onPick ? `Señalar a ${nameOf(r, id)}` : undefined} onClick={() => onPick?.(id)}>
            {/* La rejilla va dentro: en las teles de hace años un botón no puede serlo. */}
            <span className="fila-silla"><span className="sentado"><Avatar r={r} p={p} /><b>{p ? brief(r, p, many ? 8 : 7) : ''}</b></span>
            {said.map((c, k) => <span key={k} className={`dicho ${c ? (c.text ? 'dicha' : 'muda') : ''}`}>{c ? c.text ?? '—' : now && k === v.lap - 1 ? <i className="pensando"><u /><u /><u /></i> : ''}</span>)}</span>
            {bad ? <em className="sello-malo"><Espia /></em> : on && <em className="sello-voto"><Listo /></em>}
            {votes.length > 0 && <span className="dedos" aria-label={`${votes.length} votos`}>{votes.map((x, n) => <i key={x} style={{ '--n': n } as CSSProperties}><Avatar r={r} p={byId(r, x)} /></i>)}</span>}
          </button>
        );
      })}
    </div>
  );
}

function Votacion({ r, v }: { r: RoomView; v: ImpostorView }) {
  const [pick, setPick] = useState<string[]>([]);
  const sent = !!r.me && v.sealed.includes(r.me);
  const can = !!v.mine && !sent;
  const list = (sent ? v.myVote : pick.filter((id) => v.order.includes(id))) ?? [];
  // Con uno solo, tocar a otra persona cambia el voto. Con dos, sale la que se marcó primero.
  const touchOne = (id: string) => { tap(); setPick(list.includes(id) ? list.filter((x) => x !== id) : [...list, id].slice(-v.count)); };
  const full = list.length === v.count;
  return (
    <>
      <h2 className="titular">{v.count > 1 ? '¿Quiénes son?' : '¿Quién es?'}</h2>
      <Mesa r={r} v={v} pick={list} onPick={can ? touchOne : undefined} />
      <div className="urna">{can && <Micro r={r} como="junto" />}<Chuleta v={v} />{can ? <button className={`btn grande ${full ? 'brilla' : ''}`} disabled={!full} onClick={() => { tap(); act({ type: 'accuse', ids: list }); }}>{v.count > 1 && !full ? `Señala a ${v.count - list.length}` : 'Votar'}</button>
        : <p className="susurro">{v.sealed.length} de {v.order.length} ya votaron</p>}</div>
    </>
  );
}

// ───────── Escribir ─────────

const FAULT: Record<ClueFault, string> = { vacia: 'Escribe una palabra', varias: 'Una sola palabra', palabra: '¡Esa no se puede!', repetida: 'Ya la dijeron' };

/** Una sola casilla, con el teclado abierto o sin él: la pista de quien habla, o la palabra que cree quien cayó. */
export function Susurro({ r, menu }: { r: RoomView; menu: ReactNode }) {
  const v = r.impostor!, guess = r.phase === 'guess';
  const box = useRef<HTMLElement>(null);
  const [text, setText] = useState('');
  const [miss, setMiss] = useState(0);
  const open = r.paused === null;
  useKeys(box);
  useEffect(() => { show(null); navigator.vibrate?.([90, 60, 90]); if (!touch()) box.current!.querySelector('input')?.focus({ preventScroll: true }); }, []);
  const said = v.clues.flatMap((c) => c.text ?? []);
  const fault = guess ? (text.trim() ? null : 'vacia') : clueFault(text, v.mine!.names, said);
  const send = () => {
    if (!open) return;
    if (!fault) { tap(.2); return act({ type: guess ? 'guess' : 'clue', value: text.trim() }); }
    setMiss((x) => x + 1);
    navigator.vibrate?.([20, 40, 20]);
    box.current!.querySelector('input')?.focus({ preventScroll: true });
  };
  const ask = guess ? v.theme!.name : v.mine!.guilty ? `Disimula: ${v.theme!.name}` : `Pista de «${v.mine!.names![0]}»`;
  const wrong = !!text.trim() && !!fault;
  return (
    <main ref={box} className="hojaletra una pistero piel oscura">
      <Backdrop tone={guess ? 'guayaba' : 'cielo'} bar="#17113a" />
      <header className="carril"><div className="hud-fila"><div className="esquina">{menu}</div><div>{timed(r) ? <Clock r={r} /> : <Tiempo r={r} />}</div><div className="esquina"><Avatar r={r} p={byId(r, r.me)} /></div></div></header>
      <div className="dichas">{v.clues.filter((c) => c.text).slice(-10).map((c) => <span key={`${c.id}${c.lap}`}><Avatar r={r} p={byId(r, c.id)} />{c.text}</span>)}{!said.length && <h2 className="titular">{guess ? '¿Qué palabra era?' : 'Abres tú'}</h2>}</div>
      <div className="casillas-letra">
        <div className={`casillero ${v.mine!.guilty ? 'especial' : ''} ${wrong ? 'ajena' : !fault ? 'llena' : ''} ${text ? '' : 'toca'}`}>
          <span key={miss} className={miss ? 'falta' : ''}>{v.mine!.guilty ? <Espia big /> : <Asunto k={v.theme!.icon} big />}</span>
          <small style={{ '--l': wrong ? 20 : ask.length } as CSSProperties}>{wrong ? FAULT[fault!] : ask}</small>
          <input {...PLAIN} maxLength={guess ? GUESS_MAX : CLUE_MAX} name="pista" aria-label={ask} aria-invalid={wrong} placeholder={guess ? '¿Cuál era?' : 'Una palabra…'} enterKeyHint="send" readOnly={!open} value={text} onChange={(e) => setText(e.target.value)}
            onKeyDown={(e: KeyboardEvent) => { if (e.key === 'Enter' && !e.nativeEvent.isComposing) { e.preventDefault(); send(); } }} />
        </div>
      </div>
      <button className={`btn grande mango grito ${fault ? '' : 'brilla'}`} aria-disabled={!!fault} style={{ '--n': fault ? 0 : 6 } as CSSProperties}
        onPointerDown={(e) => { if (e.button) return; e.preventDefault(); send(); }} onMouseDown={(e) => e.preventDefault()} onClick={(e) => { if (!e.detail) send(); }}><span>{guess ? '¡Es esa!' : 'Decirla'}</span></button>
    </main>
  );
}
/** ¿Le toca escribir ahora a esta persona? */
export const whispers = (r: RoomView) => {
  const v = r.impostor;
  return !!v?.mine && ((r.phase === 'clue' && v.speaker === r.me) || (r.phase === 'guess' && !!v.caught?.includes(r.me!) && !v.guesses[r.me!]));
};

// ───────── Lo demás ─────────

function Cierre({ r, v }: { r: RoomView; v: ImpostorView }) {
  const rows = v.order.map((id) => ({ id, n: v.gains?.[id] ?? 0 })).sort((a, b) => b.n - a.n);
  const free = v.impostors!.filter((id) => !v.caught!.includes(id));
  const tries = v.caught!.filter((id) => v.guesses[id]);
  return (
    <>
      <div className="naipe naipe-fijo volteada"><span className="derecho"><small>La palabra era</small><strong style={{ '--l': Math.max(5, ...v.word!.split(' ').map((w) => w.length)) } as CSSProperties}>{v.word}</strong></span></div>
      {tries.map((id) => <p key={id} className={`ficha intento ${v.guesses[id].ok ? 'dio' : ''}`}><Avatar r={r} p={byId(r, id)} />{v.guesses[id].ok ? '¡La adivinó!' : 'Dijo'} «{v.guesses[id].text}»</p>)}
      {free.length > 0 && <p className="ficha intento dio">{free.map((id) => <Avatar key={id} r={r} p={byId(r, id)} />)}{free.length > 1 ? '¡Se escaparon!' : '¡Se escapó!'}</p>}
      <Results r={r} rows={rows.map((x) => ({ id: x.id, text: x.n ? `+${x.n}` : '0', win: x.n > 0 }))} />
    </>
  );
}

/** En la TV el marco son las categorías: se enciende la de ahora. */
export function Vitrina({ r, children }: { r: RoomView; children: ReactNode; wide?: boolean }) {
  const now = r.phase === 'lobby' ? undefined : r.impostor?.theme?.icon;
  return (
    <div className="tablero ancho abecedario vitrina">
      {THEME_ICONS.map((k, i) => <div key={k} className={`cell tecla t${i % 6} ${k === now ? 'prendida' : ''}`} style={{ gridColumn: (i % 9) + 1, gridRow: i < 9 ? 1 : 7 }}><Asunto k={k} /></div>)}
      <div className={`centro ${r.phase === 'lobby' ? 'vacio' : ''}`}>{children}</div>
    </div>
  );
}

export function ImpostorStage({ r }: { r: RoomView }) {
  const v = r.impostor!;
  if (!v.theme) return <><Espia big /><h2 className="titular">Volviendo…</h2></>;
  switch (r.phase) {
    case 'secret': return v.mine ? <Reparto key={v.key} r={r} v={v} />
      : <><Asunto k={v.theme.icon} big /><h2 className="titular grande">{v.theme.name}</h2><p className="susurro">{r.me ? 'Entras en la próxima ronda' : v.count > 1 ? 'Mira tu móvil: hay dos impostores' : 'Mira tu móvil: hay un impostor'}</p></>;
    case 'clue': return <><Rotulo v={v} right={v.mine ? <Chuleta v={v} /> : undefined} /><Mesa r={r} v={v} /></>;
    case 'vote': return <Votacion r={r} v={v} />;
    case 'tally': return <><h2 className="titular">Los votos</h2><Mesa r={r} v={v} /></>;
    case 'unmask': return <><h2 className="titular">{v.impostors!.length > 1 ? 'Eran' : 'Era'} {names(r, v.impostors!)}</h2><Mesa r={r} v={v} /></>;
    case 'guess': {
      const [first] = v.caught!;
      return v.caught!.length > 1 ? <><div className="empate">{v.caught!.map((id) => <Avatar key={id} r={r} p={byId(r, id)} />)}</div><h2 className="titular">Última oportunidad</h2><p className="susurro">Si adivinan la palabra, se llevan la ronda</p></>
        : <><Head r={r} id={first} big>{first === r.me ? 'A ver…' : 'Última oportunidad'}</Head><p className="susurro">{first === r.me ? 'Ya la dijiste' : 'Si adivina la palabra, se lleva la ronda'}</p></>;
    }
    case 'close': return <Cierre r={r} v={v} />;
    default: return null;
  }
}
