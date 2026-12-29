import { useEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react';
import { THEME_ICONS } from '../../shared/impostor.ts';
import type { ImpostorView, RoomView } from '../../shared/types.ts';
import { NAIPE, type Caja, type Corro } from './corro.ts';
import { Pieza } from './Horno.tsx';
import { Cerrar, Listo } from './Iconos.tsx';
import { Espia, Mirilla } from './IconosJuego.tsx';
import { Abre, Callado, useFalta } from './Microfono.tsx';
import { act } from './net.ts';
import { bop, ding, tap } from './sound.ts';
import { alrededor, Tertulia, type Asiento } from './Tertulia.tsx';
import { calm } from './transicion.ts';
import { Avatar, byId, nameOf, names } from './ui.tsx';
import { Ultima } from './Ultima.tsx';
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
    : <><Asunto k={v.theme!.icon} big /><small>{v.theme!.name}</small><strong style={{ fontSize: talla(word![0], w - 44, w * 0.2) }}>{word![0]}</strong></>;
};

/** Mi carta en la mano: grande y por delante de todo. La primera vez, con su botón debajo; con la mesa acostada, a su lado. */
function enMano(c: Corro, first: boolean) {
  const flat = c.ancho > c.alto, pie = flat || !first ? 0 : 78;
  // Mi foto no se tapa.
  const fin = flat ? c.alto - 6 : c.amplio.y + c.amplio.h / 2;
  const tall = Math.min(Math.min(236, c.ancho * (flat ? 0.4 : 0.62)) * 1.24, fin - 4 - pie);
  const w = Math.round(Math.min(236, c.ancho * (flat ? 0.4 : 0.62), tall / 1.1)), h = Math.round(tall);
  const top = Math.max(4, Math.min(fin - h - pie, (flat ? c.alto / 2 : c.amplio.y) - (h + pie) / 2));
  const x = c.ancho / 2 - (flat && first ? 88 : 0);
  return { w, h, x, y: top + h / 2, boton: flat ? { left: x + w / 2 + 20, top: top + h / 2 - 34, width: 156 } : { left: x - 100, top: top + h + 14, width: 200 } };
}
/**
 * Mi carta. Es siempre la misma: llega boca abajo, se mira, se deja delante y se puede volver a levantar.
 * Se tapa sola: en una sala llena de gente, cualquiera la vería.
 */
function MiCarta({ r, v, c, first, up, flip, done }: { r: RoomView; v: ImpostorView; c: Corro; first: boolean; up: boolean; flip: () => void; done: () => void }) {
  const [seen, see] = useState(false);
  useEffect(() => { if (up) see(true); }, [up]);
  const big = first || up, { w, h, x, y, boton } = enMano(c, first), s = c.carta.w / w;
  return (
    <>
      <i className={`velo-mesa ${big ? 'tapa-mesa' : ''}`} onClick={up && !first ? flip : undefined} aria-hidden />
      <div className={`naipe ${up ? 'volteada' : ''} ${big ? 'en-mano' : ''} ${first && !seen ? 'espera-toque' : ''} ${v.mine!.guilty ? 'culpable' : ''}`} aria-hidden={!up}
        style={{ width: w, height: h, transform: big ? `translate(${x - w / 2}px, ${y - h / 2}px)` : `translate(${c.carta.x - (w * s) / 2}px, ${c.carta.y - (h * s) / 2}px) scale(${s})`, fontSize: Math.min(w / 14.5, h / 17) }}>
        <span><span className="reves"><i /><Asunto k={v.theme!.icon} big /><b style={{ fontSize: talla(v.theme!.name, w - 40, w * 0.115) }}>{v.theme!.name}</b><Mirilla /></span>
          {/* Boca abajo, la palabra ni siquiera está en la página. */}
          <span className="derecho"><i />{up && <Cara r={r} v={v} w={w} />}</span></span>
      </div>
      <button className="tocar-naipe" aria-label={up ? `Tapar la carta. ${v.mine!.guilty ? 'Eres el impostor' : v.mine!.names![0]}` : 'Ver mi carta'} aria-live="polite" onClick={flip}
        style={big ? { left: x - w / 2, top: y - h / 2, width: w, height: h } : { left: c.carta.x - 28, top: c.carta.y + c.carta.h / 2 - 58, width: 56, height: 58 }} />
      {first && <div className="pie-carta" style={boton}>{seen ? <Boton onPress={done}>Listo</Boton> : <p className="quedan">Toca tu carta</p>}</div>}
    </>
  );
}

/** Las de los demás, delante de cada quien. Cuando se sabe quién era, todas se dan la vuelta, también la mía; luego se recogen y la mesa queda libre. */
function Cartas({ v, c, ids, me, away }: { v: ImpostorView; c: Corro; ids: string[]; me: string | null; away: boolean }) {
  return ids.map((id, i) => {
    const mine = id === me;
    if (mine && !v.impostors) return null;
    const s = c.sitios[i], w = mine ? c.carta.w : Math.round(c.u * NAIPE.w), h = mine ? c.carta.h : Math.round(c.u * NAIPE.h);
    const [x, y] = mine ? [c.carta.x, c.carta.y] : [s.x + s.dx * (s.fin + NAIPE.sale * c.u), s.y + s.dy * (s.fin + NAIPE.sale * c.u)];
    const bad = v.impostors?.includes(id);
    return (
      <i key={`${v.key}${id}`} className={`cartita ${mine ? 'mia' : ''} ${v.impostors ? 'volteada' : ''} ${away ? 'guardada' : ''} ${bad ? 'culpable' : ''}`} aria-hidden
        style={{ left: x - w / 2, top: y - h / 2, width: w, height: h, '--fx': `${c.x + c.w / 2 - x}px`, '--fy': `${c.y + c.h / 2 - y}px`, '--n': i, '--g': `${mine ? 0 : Math.atan2(s.dx, -s.dy)}rad` } as CSSProperties}>
        <span><span className="reves" /><span className="derecho">{v.impostors && (bad ? <Espia /> : <Asunto k={v.theme!.icon} />)}</span></span>
      </i>
    );
  });
}

// ───────── Los votos ─────────

interface Voto { who: string; id: string; from: { x: number; y: number }; to: { x: number; y: number }; at: { x: number; y: number }; wait: number }
/** Cada voto es una ficha con la foto de quien lo da: sale de su sitio, cruza la mesa y cae delante de quien señala. Aquí, de dónde a dónde. */
function tiros(r: RoomView, v: ImpostorView, c: Corro, ids: string[], votes: Record<string, string[]>): { k: number; list: Voto[] } {
  const k = Math.max(20, Math.round(c.u * 0.36)), step = k * 0.76;
  const turn = v.order.filter((id) => votes[id]);
  return { k, list: ids.flatMap((id, i) => {
    const by = turn.filter((x) => votes[x].includes(id)), s = c.sitios[i];
    const cols = Math.min(by.length, by.length > 6 ? 4 : 3), rows = Math.ceil(by.length / cols), w = (cols - 1) * step + k, h = (rows - 1) * step + k;
    // Pegadas a la foto, por dentro de la mesa y encima de su carta. A mí, por encima de la mía. Abajo, dejan sitio al número, que va en esa esquina.
    const libre = s.dy < -0.5 && by.length - (rows - 1) * cols > 1 ? c.u * 0.12 + 5 : 0;
    const t = id === r.me && c.carta.h && c.carta.x === s.x ? s.y - c.carta.y + c.carta.h / 2 + h / 2 + 3 : s.fin + libre + (Math.abs(s.dx) * w + Math.abs(s.dy) * h) / 2 - 3;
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

const Palabra = ({ v, box }: { v: ImpostorView; box: Caja }) => {
  const w = Math.min(box.w - 6, 300);
  return <div className="destapada" style={{ width: w }}><small>La palabra era</small><strong style={{ fontSize: talla(v.word!, w - 30, Math.min(w * 0.17, box.h * 0.16)) }}>{v.word}</strong></div>;
};

function Centro({ r, v, box, bajo, pick }: { r: RoomView; v: ImpostorView; box: Caja; bajo: boolean; pick: string[] }) {
  const falta = useFalta(r);
  const me = r.me && v.order.includes(r.me) ? r.me : null;
  const did = !!byId(r, r.me)?.done;
  const rest = v.order.filter((id) => { const p = byId(r, id); return p?.connected && !p.done; });
  const faltan = rest.length === 1 ? `Falta ${nameOf(r, rest[0]).split(' ')[0]}` : `Faltan ${rest.length}`;
  const titulo = (text: string, max = 0.2) => <h2 key={text} style={{ fontSize: talla(text, box.w, Math.min(box.w * max, box.h * 0.24), text.length < 14) }}>{text}</h2>;
  const rubro = <p className="asunto"><Asunto k={v.theme!.icon} />{v.theme!.name}</p>;
  // Me toca hablar y tengo el micrófono cerrado: abrirlo y seguir. Uno al lado del otro si la mesa es ancha; con poco alto, solo lo imprescindible.
  const sordo = (hint: string, short: string, done: ReactNode) => {
    const fila = box.w > 270, alto = box.h / 16, cabe = alto > (fila ? 8 : 12.5);
    return <>{r.phase === 'clue' && alto > (fila ? 10.5 : 15) && rubro}{titulo(cabe ? 'Te toca' : short)}{cabe && <p className="susurro">{hint}</p>}<div className={`sordo ${fila ? 'en-fila' : alto < 9 ? 'justo' : ''}`}><Abre r={r} />{done}</div></>;
  };
  switch (r.phase) {
    case 'secret':
      if (me && !did) return null;
      if (me) return falta ? <>{titulo('Se juega hablando', 0.15)}<Abre r={r} /></> : <>{rubro}{titulo(faltan)}</>;
      return <><Asunto k={v.theme!.icon} big />{titulo(v.theme!.name)}<p className="susurro">{r.me ? 'Entras en la próxima ronda' : v.count > 1 ? 'Hay dos impostores' : 'Hay un impostor'}</p></>;
    case 'clue': {
      const mine = v.speaker === r.me;
      if (mine && falta) return sordo('Di una palabra', 'Te toca', <Boton key={`${v.key}${v.lap}`} onPress={() => act({ type: 'clue' })}>Listo</Boton>);
      return (
        <>
          {rubro}
          {titulo(mine ? 'Te toca' : nameOf(r, v.speaker).split(' ')[0])}
          <p className="susurro">{mine ? 'Di una palabra' : v.lap === v.laps ? 'Última vuelta' : 'Primera vuelta'}</p>
          {(!mine || !bajo) && <div className="ranura"><Voz r={r} id={v.speaker!} /></div>}
          {mine && <Boton key={`${v.key}${v.lap}`} onPress={() => act({ type: 'clue' })}>Listo</Boton>}
        </>
      );
    }
    case 'vote': {
      const left = v.count - pick.length;
      return (
        <>
          {titulo(v.count > 1 ? '¿Quiénes son?' : '¿Quién es?')}
          <div className="ranura alta">{!me || v.sealed.includes(me) ? <p className="quedan" key={faltan}>{faltan}</p> : left ? <p className="quedan" key={left}>{v.count === 1 ? 'Toca una foto' : left > 1 ? 'Toca dos fotos' : 'Falta otra'}</p> : <Boton onPress={() => act({ type: 'accuse', ids: pick })}>Votar</Boton>}</div>
        </>
      );
    }
    // Los votos cruzan la mesa: el centro queda libre.
    case 'tally': return null;
    case 'unmask': return <><Espia big />{titulo(`${v.impostors!.length > 1 ? 'Eran' : 'Era'} ${names(r, v.impostors!)}`, 0.17)}</>;
    case 'guess': {
      const mine = v.caught!.includes(r.me!);
      if (mine && falta) return sordo('Di cuál era la palabra', 'Di la palabra', <Boton key={v.key} onPress={() => act({ type: 'guess' })}>Listo</Boton>);
      return (
        <>
          {titulo(mine ? 'Te toca' : names(r, v.caught!))}
          <p className="susurro">{mine ? 'Di cuál era la palabra' : '¿Sabrá la palabra?'}</p>
          <div className="ranura">{v.caught!.map((id) => <Voz key={id} r={r} id={id} />)}</div>
          {mine && <Boton key={v.key} onPress={() => act({ type: 'guess' })}>Listo</Boton>}
        </>
      );
    }
    case 'verdict': {
      const judge = !!r.me && v.judges.includes(r.me), own = judge && v.caught!.includes(r.me!), said = r.me ? v.verdict[r.me] : undefined;
      return (
        <>
          <Palabra v={v} box={box} />
          <p className="pregunta">{own ? '¿La dijiste?' : v.caught!.length > 1 ? '¿La dijeron?' : `¿La dijo ${nameOf(r, v.caught![0]).split(' ')[0]}?`}</p>
          {judge ? <div className="dupla">{[false, true].map((ok) => <button key={String(ok)} className={`btn ${ok ? 'verde' : ''} ${said === !ok ? 'no-esa' : ''}`} aria-pressed={said === ok} onClick={() => { tap(); act({ type: 'judge', value: ok }); }}>{ok ? 'Sí' : 'No'}</button>)}</div>
            : <p className="susurro">El grupo decide</p>}
        </>
      );
    }
    case 'close': {
      const [bad, caught] = [v.impostors!, v.caught!], free = bad.filter((id) => !caught.includes(id)), many = caught.length > 1;
      const ok = caught.some((id) => v.guesses[id]);
      return (
        <>
          <Palabra v={v} box={box} />
          {titulo(!caught.length ? (free.length > 1 ? '¡Se escaparon!' : '¡Se escapó!') : ok ? (many ? '¡La adivinaron!' : '¡La adivinó!') : many ? '¡Cayeron!' : '¡Cayó!', 0.17)}
          {caught.length > 0 && free.length > 0 && <p className="susurro">{`${names(r, free)} se escapó`}</p>}
          <Ultima r={r} at={v.round} of={v.total} />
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

  // Con las cartas recogidas, el centro es todo lo que hay entre las fotos.
  const away = !!v.impostors && r.phase !== 'unmask';
  const asiento = (id: string): Asiento => {
    const p = byId(r, id)!, bad = v.impostors?.includes(id), n = got(id), gain = v.gains?.[id] ?? 0, said = v.verdict[id];
    return {
      className: `${can && id !== r.me ? 'a-tiro' : ''} ${pick.includes(id) && r.phase === 'vote' ? 'senalada' : ''} ${bad ? 'culpable' : v.impostors ? 'inocente' : ''} ${r.phase === 'tally' && n > 0 && n === top ? 'lider' : ''}`,
      marca: r.phase === 'verdict' && said !== undefined ? <i key={String(said)} className={`hecho ${said ? '' : 'nones'}`}>{said ? <Listo /> : <Cerrar />}</i>
        : ['secret', 'clue', 'vote'].includes(r.phase) && p.done ? <i className="hecho"><Listo /></i> : undefined,
      encima: <>
        {bad && <i className="careta"><Espia /></i>}
        {r.phase === 'tally' && n > 0 && <b className="cuenta" style={{ animationDelay: slow }}>{n}</b>}
        {r.phase === 'close' && gain > 0 && <b className="cobra">+{gain}</b>}
      </>,
      toca: can && id !== r.me ? { label: `Señalar a ${p.name}`, on: pick.includes(id), press: () => point(id) } : undefined,
    };
  };

  return (
    <Tertulia r={r} ids={ids} luz={luz} carta={!!me} asiento={asiento}
      mantel={(c) => <><Cartas v={v} c={c} ids={ids} me={me} away={away} />{votes && <Rayas r={r} list={tiros(r, v, c, ids, votes).list} />}</>}
      encima={(c) => <>
        {votes && <Fichas r={r} {...tiros(r, v, c, ids, votes)} all={!!v.votes} />}
        {me && !v.impostors && <MiCarta key={v.key} r={r} v={v} c={c} first={first} up={!!up} flip={flip} done={() => { setUp(0); act({ type: 'seen' }); }} />}
      </>}>
      {(c) => {
        // El sombrero de la careta de quien está abajo asoma por encima de su foto: ese trozo no es del centro.
        const full = away ? c.amplio : c.centro, hat = away && v.impostors!.includes(ids[0]) ? c.u * 0.3 : 0;
        const box = { ...full, y: full.y - hat / 2, h: full.h - hat }, bajo = box.h < c.em * 11.9;
        return (
          <div className={`nucleo ph-${r.phase} ${bajo ? 'bajo' : ''}`} key={`${r.phase}${v.key}`} style={{ left: box.x - box.w / 2, top: box.y - box.h / 2, width: box.w, height: box.h }}>
            <Centro r={r} v={v} box={box} bajo={bajo} pick={pick} />
          </div>
        );
      }}
    </Tertulia>
  );
}
