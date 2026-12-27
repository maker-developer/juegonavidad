import { useEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react';
import { THEME_ICONS } from '../../shared/pistas.ts';
import type { ImpostorView, RoomView } from '../../shared/types.ts';
import { ROTULO, type Corro } from './corro.ts';
import { Pieza } from './Horno.tsx';
import { Cerrar, Listo } from './Iconos.tsx';
import { Espia, Mirilla } from './IconosJuego.tsx';
import { Abre, Callado, useFalta } from './Microfono.tsx';
import { act } from './net.ts';
import { bop, ding, tap } from './sound.ts';
import { alrededor, Tertulia, type Asiento } from './Tertulia.tsx';
import { calm } from './transicion.ts';
import { Avatar, byId, nameOf, names } from './ui.tsx';
import './impostor.css';

/*
 * El impostor se juega hablando. Toda la partida pasa en una mesa redonda: se reparten las cartas, la luz corre de quien habla
 * a la siguiente persona, los votos cruzan la mesa y el grupo decide. No se escribe nada.
 */

/** El dibujo de la categoría. */
const Asunto = ({ k, big }: { k: string; big?: boolean }) => <Pieza k={k} big={big} plan={<Mirilla />} />;
/** Lo más grande que cabe un texto en `w` píxeles, sin pasar de `max`. `una`: en una sola línea. */
const talla = (text: string, w: number, max: number, una?: boolean) => Math.min(max, w / Math.max(4, ...(una ? [text.length] : text.split(' ').map((x) => x.length))) / 0.61);

/** El botón de cada momento. Al salir tarda un poco en responder: quien tocó dos veces el anterior no quería tocar este. */
function Boton({ children, off, onPress, className = '' }: { children: ReactNode; off?: boolean; onPress: () => void; className?: string }) {
  const born = useRef(0);
  useEffect(() => { born.current = performance.now(); }, []);
  return <button className={`btn grande ${className}`} disabled={off} onClick={() => { if (performance.now() - born.current < 600) return; tap(); onPress(); }}>{children}</button>;
}
/** La voz de quien habla, en barras. Si su micrófono está cerrado y no está a mi lado, se ve que es por eso. */
const Voz = ({ r, id }: { r: RoomView; id: string }) => <Callado r={r} id={id}><i className="ondas" data-quien={id} aria-hidden><u /><u /><u /><u /><u /></i></Callado>;

// ───────── Las cartas ─────────

const Cara = ({ r, v, w }: { r: RoomView; v: ImpostorView; w: number }) => {
  const { guilty, names: word, mates } = v.mine!;
  return guilty
    ? <><Espia big /><b>¡Eres el impostor!</b>{mates.length > 0 && <span className="complices">Con{mates.map((id) => <Avatar key={id} r={r} p={byId(r, id)} />)}{names(r, mates)}</span>}</>
    : <><small>{v.theme!.name}</small><strong style={{ fontSize: talla(word![0], w - 26, w * 0.2) }}>{word![0]}</strong></>;
};

/** Lo que ocupa «Listo» debajo de la carta. */
const BAJO = 80;
/**
 * Mi carta. Es siempre la misma: llega al centro boca abajo, se mira, se deja delante y se puede volver a levantar.
 * Se tapa sola: en una sala llena de gente, cualquiera la vería.
 */
function MiCarta({ r, v, c, first, up, flip }: { r: RoomView; v: ImpostorView; c: Corro; first: boolean; up: boolean; flip: () => void }) {
  const flat = c.w > c.h, big = first || up, free = c.amplio;
  // La primera vez, el botón va debajo; con la mesa acostada, a su lado.
  const w = Math.round(flat ? Math.min(free.w * 0.5, 190) : Math.min(free.w + 20, 236));
  const h = Math.round(flat ? Math.min(free.h + 16, w * 1.1) : Math.min(w * 1.24, free.h - BAJO));
  const [x, y] = !first ? [free.x, free.y] : flat ? [free.x - free.w * 0.26, free.y] : [free.x, free.y - BAJO / 2];
  const s = c.carta.w / w;
  return (
    <>
      <div className={`naipe ${up ? 'volteada' : ''} ${big ? 'en-mano' : ''} ${first && !up ? 'espera-toque' : ''} ${v.mine!.guilty ? 'culpable' : ''}`} aria-hidden={!up}
        style={{ width: w, height: h, transform: big ? `translate(${x - w / 2}px, ${y - h / 2}px)` : `translate(${c.carta.x - (w * s) / 2}px, ${c.carta.y - (h * s) / 2}px) scale(${s})`, fontSize: w / 14.5 }}>
        <span><span className="reves"><i /><Asunto k={v.theme!.icon} big /><b style={{ fontSize: talla(v.theme!.name, w - 40, w * 0.115) }}>{v.theme!.name}</b><Mirilla /></span>
          {/* Boca abajo, la palabra ni siquiera está en la página. */}
          <span className="derecho">{up && <Cara r={r} v={v} w={w} />}</span></span>
      </div>
      <button className="tocar-naipe" aria-label={up ? `Tapar la carta. ${v.mine!.guilty ? 'Eres el impostor' : v.mine!.names![0]}` : 'Ver mi carta'} aria-live="polite" onClick={flip}
        style={big ? { left: x - w / 2, top: y - h / 2, width: w, height: h } : { left: c.carta.x - 28, top: c.carta.y + c.carta.h / 2 - 58, width: 56, height: 58 }} />
    </>
  );
}

/** Las de los demás, delante de cada quien. Cuando se sabe quién era, todas se dan la vuelta. */
function Cartas({ v, c, ids, me }: { v: ImpostorView; c: Corro; ids: string[]; me: string | null }) {
  const w = Math.round(c.u * 0.42), h = Math.round(w * 1.26), low = c.sitios.length ? c.u / 2 : 0;
  return ids.map((id, i) => {
    if (id === me) return null;
    const s = c.sitios[i], plate = s.dy > 0.3 ? 25 * (c.u / 74) : 0;
    const [x, y] = [s.x + s.dx * (low + h * 0.22), s.y + s.dy * (low + plate + h * 0.22)];
    const bad = v.impostors?.includes(id);
    return (
      <i key={`${v.key}${id}`} className={`cartita ${v.impostors ? 'volteada' : ''} ${bad ? 'culpable' : ''}`} aria-hidden
        style={{ left: x - w / 2, top: y - h / 2, width: w, height: h, '--fx': `${c.x + c.w / 2 - x}px`, '--fy': `${c.y + c.h / 2 - y}px`, '--n': i } as CSSProperties}>
        <span style={{ transform: `rotate(${Math.atan2(s.dx, -s.dy)}rad)` }}><span className="reves" /><span className="derecho">{v.impostors && (bad ? <Espia /> : <Asunto k={v.theme!.icon} />)}</span></span>
      </i>
    );
  });
}

// ───────── Los votos ─────────

interface Voto { who: string; id: string; from: { x: number; y: number }; to: { x: number; y: number }; at: { x: number; y: number }; wait: number }
/** Cada voto es una ficha con la foto de quien lo da: sale de su sitio, cruza la mesa y cae delante de quien señala. Aquí, de dónde a dónde. */
function tiros(r: RoomView, v: ImpostorView, c: Corro, ids: string[], votes: Record<string, string[]>): { k: number; list: Voto[] } {
  const k = Math.max(20, Math.round(c.u * 0.36)), step = k * 0.76, half = c.u / 2;
  const turn = v.order.filter((id) => votes[id]);
  return { k, list: ids.flatMap((id, i) => {
    const by = turn.filter((x) => votes[x].includes(id)), s = c.sitios[i];
    const cols = Math.min(by.length, by.length > 6 ? 4 : 3), rows = Math.ceil(by.length / cols), w = (cols - 1) * step + k, h = (rows - 1) * step + k;
    // Pegadas a la foto por dentro de la mesa. A quien está arriba, debajo de su nombre; a mí, por encima de mi carta.
    const deep = s.dy > 0 ? half + ROTULO + h / 2 : id === r.me && c.carta.h && c.h > c.w ? s.y - c.carta.y + c.carta.h / 2 + h / 2 + 3 : half + h / 2 - 3;
    const t = Math.min(Math.abs(s.dx) > 0.02 ? (half + w / 2 - 3) / Math.abs(s.dx) : 1e9, Math.abs(s.dy) > 0.02 ? deep / Math.abs(s.dy) : 1e9);
    const to = { x: s.x + s.dx * t, y: s.y + s.dy * t };
    return by.flatMap((who, n) => {
      const from = c.sitios[ids.indexOf(who)], row = Math.floor(n / cols), wide = Math.min(cols, by.length - row * cols);
      return from ? [{ who, id, from, to, at: { x: to.x + ((n % cols) - (wide - 1) / 2) * step, y: to.y + (row - (rows - 1) / 2) * step }, wait: who === r.me ? 0 : turn.indexOf(who) * RITMO }] : [];
    });
  }) };
}
/** Segundos entre un voto y el siguiente. */
const RITMO = 0.27;
const Rayas = ({ r, list }: { r: RoomView; list: Voto[] }) => list.map(({ who, id, from, to, wait }) => (
  <i key={`${who}-${id}`} className="traza" aria-hidden style={{ left: from.x, top: from.y, width: Math.hypot(to.x - from.x, to.y - from.y), transform: `rotate(${Math.atan2(to.y - from.y, to.x - from.x)}rad)`, '--d': `${wait}s`, '--c': byId(r, who)?.color } as CSSProperties}><u /></i>
));
function Fichas({ r, list, k, all }: { r: RoomView; list: Voto[]; k: number; all: boolean }) {
  useEffect(() => {
    if (!all || calm()) return;
    const ts = [...new Set(list.map((x) => x.wait))].map((s, i) => setTimeout(() => bop(i), s * 1000 + 520));
    return () => ts.forEach(clearTimeout);
  }, [all]);
  return list.map(({ who, id, from, at, wait }) => (
    <i key={`${who}-${id}`} className="moneda" aria-hidden style={{ transform: `translate(${at.x - k / 2}px, ${at.y - k / 2}px)`, width: k, height: k, '--d': `${wait}s`, '--fx': `${from.x - at.x}px`, '--fy': `${from.y - at.y}px` } as CSSProperties}><u><Avatar r={r} p={byId(r, who)} /></u></i>
  ));
}

// ───────── El centro de la mesa ─────────

const Palabra = ({ v, c }: { v: ImpostorView; c: Corro }) => {
  const w = Math.min(c.centro.w + 10, 280);
  return <div className="destapada" style={{ width: w }}><small>La palabra era</small><strong style={{ fontSize: talla(v.word!, w - 30, w * 0.17) }}>{v.word}</strong></div>;
};

function Centro({ r, v, c, pick }: { r: RoomView; v: ImpostorView; c: Corro; pick: string[] }) {
  const falta = useFalta(r);
  const me = r.me && v.order.includes(r.me) ? r.me : null;
  const did = !!byId(r, r.me)?.done;
  const w = c.centro.w;
  const rest = v.order.filter((id) => { const p = byId(r, id); return p?.connected && !p.done; });
  const faltan = <p className="faltan" key={`faltan${rest.length}`}>{rest.length === 1 ? `Falta ${nameOf(r, rest[0])}` : `Faltan ${rest.length}`}</p>;
  const titulo = (text: string, max = 0.2) => <h2 key={text} style={{ fontSize: talla(text, w, Math.min(w * max, c.centro.h * 0.24), text.length < 14) }}>{text}</h2>;
  const rubro = <p className="asunto"><Asunto k={v.theme!.icon} />{v.theme!.name}</p>;
  switch (r.phase) {
    case 'secret':
      if (me && !did) return null;
      if (me) return falta ? <>{titulo('Se juega hablando', 0.15)}<Abre r={r} /></> : <>{rubro}{faltan}</>;
      return <><Asunto k={v.theme!.icon} big />{titulo(v.theme!.name)}<p className="susurro">{r.me ? 'Entras en la próxima ronda' : v.count > 1 ? 'Hay dos impostores' : 'Hay un impostor'}</p></>;
    case 'clue': {
      const mine = v.speaker === r.me;
      return (
        <>
          {rubro}
          {titulo(mine ? 'Te toca' : nameOf(r, v.speaker).split(' ')[0])}
          <p className="susurro">{mine ? 'Di una palabra' : v.lap === v.laps ? 'Última vuelta' : 'Primera vuelta'}</p>
          {(!mine || falta || c.centro.h > 190) && <div className="ranura">{mine && falta ? <Abre r={r} /> : <Voz r={r} id={v.speaker!} />}</div>}
          {mine && <Boton key={`${v.key}${v.lap}`} onPress={() => act({ type: 'clue' })}>Listo</Boton>}
        </>
      );
    }
    case 'vote': {
      const left = v.count - pick.length;
      return (
        <>
          {titulo(v.count > 1 ? '¿Quiénes son?' : '¿Quién es?')}
          <div className="ranura alta">{!me || v.sealed.includes(me) ? faltan : left ? <p className="faltan" key={left}>{v.count === 1 ? 'Toca una foto' : left > 1 ? 'Toca dos fotos' : 'Falta otra'}</p> : <Boton onPress={() => act({ type: 'accuse', ids: pick })}>Votar</Boton>}</div>
        </>
      );
    }
    // Los votos cruzan la mesa: el centro queda libre.
    case 'tally': return null;
    case 'unmask': return <><Espia big />{titulo(`${v.impostors!.length > 1 ? 'Eran' : 'Era'} ${names(r, v.impostors!)}`, 0.17)}</>;
    case 'guess': {
      const mine = v.caught!.includes(r.me!);
      return (
        <>
          {titulo(mine ? 'Te toca' : names(r, v.caught!))}
          <p className="susurro">{mine ? 'Di cuál era la palabra' : '¿Sabrá la palabra?'}</p>
          <div className="ranura">{mine && falta ? <Abre r={r} /> : v.caught!.map((id) => <Voz key={id} r={r} id={id} />)}</div>
          {mine && <Boton key={v.key} onPress={() => act({ type: 'guess' })}>Listo</Boton>}
        </>
      );
    }
    case 'verdict': {
      const judge = !!r.me && v.judges.includes(r.me), own = judge && v.caught!.includes(r.me!), said = r.me ? v.verdict[r.me] : undefined;
      return (
        <>
          <Palabra v={v} c={c} />
          <p className="pregunta">{own ? '¿La dijiste?' : v.caught!.length > 1 ? '¿La dijeron?' : `¿La dijo ${nameOf(r, v.caught![0]).split(' ')[0]}?`}</p>
          {judge ? <div className="dupla">{[false, true].map((ok) => <button key={String(ok)} className={`btn ${ok ? 'verde' : ''} ${said === !ok ? 'no-esa' : ''}`} aria-pressed={said === ok} onClick={() => { tap(); act({ type: 'judge', value: ok }); }}>{ok ? 'Sí' : 'No'}</button>)}</div>
            : <p className="susurro">El grupo decide</p>}
        </>
      );
    }
    case 'close': {
      const [bad, caught] = [v.impostors!, v.caught!], free = bad.filter((id) => !caught.includes(id)), many = caught.length > 1;
      const ok = caught.some((id) => v.guesses[id]?.ok), tried = caught.map((id) => v.guesses[id]).find((g) => g?.text && !g.ok);
      return (
        <>
          <Palabra v={v} c={c} />
          {titulo(!caught.length ? (free.length > 1 ? '¡Se escaparon!' : '¡Se escapó!') : ok ? (many ? '¡La adivinaron!' : '¡La adivinó!') : many ? '¡Cayeron!' : '¡Cayó!', 0.17)}
          {caught.length > 0 && free.length > 0 ? <p className="susurro">{`${names(r, free)} se escapó`}</p> : tried && <p className="susurro">{`Dijo «${tried.text}»`}</p>}
        </>
      );
    }
    default: return null;
  }
}

// ───────── La mesa ─────────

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
  const me = v.mine ? r.me! : null, did = !!byId(r, r.me)?.done;
  const first = r.phase === 'secret' && !!me && !did;
  // La carta que levanto y a quién señalo, en esta ronda.
  const [up, setUp] = useState(0);
  const [mark, setMark] = useState<{ key: number; ids: string[] }>({ key: 0, ids: [] });
  useEffect(() => { setUp(0); }, [v.key, first]);
  useEffect(() => { if (!up || first) return; const t = setTimeout(() => setUp(0), 3000); return () => clearTimeout(t); }, [up, first]);
  if (!v.theme) return <div className="stage"><Espia big /><h2 className="titular">Volviendo…</h2></div>;

  const ids = alrededor(r, v.order);
  const flip = () => { tap(); if (!up) ding(); setUp(up ? 0 : Date.now()); };
  const sealed = !!me && v.sealed.includes(me), can = r.phase === 'vote' && !!me && !sealed;
  const pick = (sealed ? v.myVote : mark.key === v.key ? mark.ids.filter((id) => v.order.includes(id)) : null) ?? [];
  // Con uno solo, tocar a otra persona cambia el voto. Con dos, sale la que se marcó primero.
  const point = (id: string) => { tap(); setMark({ key: v.key, ids: pick.includes(id) ? pick.filter((x) => x !== id) : [...pick, id].slice(-v.count) }); };
  const votes = r.phase === 'tally' ? v.votes : r.phase === 'vote' && me && pick.length ? { [me]: pick } : null;
  const got = (id: string) => (v.votes ? Object.values(v.votes).filter((x) => x.includes(id)).length : 0);
  const top = Math.max(0, ...ids.map(got)), slow = `${Object.keys(v.votes ?? {}).length * RITMO + 0.5}s`;
  const luz = r.phase === 'clue' ? [v.speaker!] : r.phase === 'guess' ? v.caught! : [];

  const asiento = (id: string): Asiento => {
    const p = byId(r, id)!, bad = v.impostors?.includes(id), n = got(id), gain = v.gains?.[id] ?? 0, said = v.verdict[id];
    const words = v.clues.filter((x) => x.id === id && x.text).map((x) => x.text!);
    return {
      className: `${can && id !== r.me ? 'a-tiro' : ''} ${pick.includes(id) && r.phase === 'vote' ? 'senalada' : ''} ${bad ? 'culpable' : v.impostors ? 'inocente' : ''} ${r.phase === 'tally' && n > 0 && n === top ? 'lider' : ''}`,
      marca: r.phase === 'verdict' && said !== undefined ? <i key={String(said)} className={`hecho ${said ? '' : 'nones'}`}>{said ? <Listo /> : <Cerrar />}</i>
        : ['secret', 'clue', 'vote'].includes(r.phase) && p.done ? <i className="hecho"><Listo /></i> : undefined,
      encima: <>
        {bad && <i className="careta"><Espia /></i>}
        {r.phase === 'tally' && n > 0 && <b className="cuenta" style={{ animationDelay: slow }}>{n}</b>}
        {r.phase === 'close' && gain > 0 && <b className="gana">+{gain}</b>}
        {words.length > 0 && ['clue', 'vote'].includes(r.phase) && <span className="globos">{words.map((x) => <b key={x}>{x}</b>)}</span>}
      </>,
      toca: can && id !== r.me ? { label: `Señalar a ${p.name}`, on: pick.includes(id), press: () => point(id) } : undefined,
    };
  };

  return (
    <Tertulia r={r} ids={ids} luz={luz} carta={!!me} asiento={asiento}
      mantel={(c) => <><Cartas v={v} c={c} ids={ids} me={me} />{votes && <Rayas r={r} list={tiros(r, v, c, ids, votes).list} />}</>}
      encima={(c) => <>
        {votes && <Fichas r={r} {...tiros(r, v, c, ids, votes)} all={!!v.votes} />}
        {me && <MiCarta key={v.key} r={r} v={v} c={c} first={first} up={!!up} flip={flip} />}
      </>}>
      {(c) => {
        const box = first ? c.amplio : c.centro;
        return (
          <div className={`nucleo ph-${r.phase} ${box.h < 190 ? 'bajo' : ''}`} key={`${r.phase}${v.key}`} style={{ left: box.x - box.w / 2, top: box.y - box.h / 2, width: box.w, height: box.h }}>
            <Centro r={r} v={v} c={c} pick={pick} />
            {first && <div className="abajo-carta"><Boton key={v.key} off={!up} onPress={() => { setUp(0); act({ type: 'seen' }); }}>Listo</Boton></div>}
          </div>
        );
      }}
    </Tertulia>
  );
}
