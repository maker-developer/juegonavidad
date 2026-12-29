import { useEffect, useLayoutEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react';
import type { PlayerView, RoomView } from '../../shared/types.ts';
import { ChatButton } from './Chat.tsx';
import { busy } from './Fondo.tsx';
import { useFaces } from './fx.tsx';
import { Hoja } from './Hoja.tsx';
import { Bote, Corona, Listo } from './Iconos.tsx';
import { Crono, DadoLetra, Espia, Puerta } from './IconosJuego.tsx';
import { Oido } from './Microfono.tsx';
import { serverNow } from './net.ts';
import { tap } from './sound.ts';
import { Figura } from './tiles.tsx';
import { Avatar, brief, byId, fmt, leavers, nameOf, Num, onTurn, outcome, ranked, table } from './ui.tsx';
import { Comparte } from './Vivo.tsx';

/** ¿Corre el tiempo para alguien? Mientras dura el suspenso se esconde. */
export function timed(r: RoomView): boolean {
  const [t, g] = [r.turn, r.mini];
  switch (r.phase) {
    case 'answer': return t!.answer === null;
    case 'stealAnswer': return t!.thiefAnswer === null;
    case 'miniShow': return g!.kind === 'memoria' || !!g!.duel;
    case 'miniAsk': return g!.kind !== 'reflejos' && g!.kind !== 'bomba';
    case 'difficulty': case 'bet': case 'steal': case 'roll': case 'pick': case 'finalBet': case 'finalAsk': case 'tieAsk': case 'write': case 'check': case 'sudden': return true;
    case 'toss': return !!r.basta!.thrower;
    case 'secret': return !!r.impostor!.theme;
    case 'clue': case 'vote': case 'guess': case 'verdict': return true;
    default: return false;
  }
}

/** El número en el centro y dos barras iguales que se encogen hacia él. */
export function Clock({ r }: { r: RoomView }) {
  const box = useRef<HTMLDivElement>(null);
  const [s, setS] = useState(() => Math.ceil(Math.max(0, r.paused ?? r.endsAt - serverNow()) / 1000));
  useEffect(() => {
    const bars = box.current!.querySelectorAll('i');
    const tick = () => {
      const left = Math.max(0, r.paused ?? r.endsAt - serverNow());
      const gone = 100 - (r.total ? Math.min(1, left / r.total) : 0) * 100;
      bars.forEach((b, i) => { b.style.transform = `translateX(${i ? -gone : gone}%)`; });
      setS(Math.ceil(left / 1000));
    };
    tick();
    const t = setInterval(tick, 100);
    return () => clearInterval(t);
  }, [r.endsAt, r.paused, r.total]);
  const hot = s <= 5;
  // Al final, los bordes de la pantalla también avisan.
  useEffect(() => {
    const page = box.current!.closest('main');
    if (!hot || !page) return;
    page.dataset.apura = '';
    return () => { delete page.dataset.apura; };
  }, [hot]);
  return <div ref={box} className={`reloj ${hot ? 'apurado' : ''}`} role="timer" aria-label={`${s} segundos`}><span><i /></span><b key={hot ? s : 'calma'}>{s}</b><span><i /></span></div>;
}

/** Por dónde va la partida. Sin límite no se sabe cuántas quedan. */
const tanda = (name: string, at: number, of: number) => `${name} ${Math.max(1, at)}${of ? ` de ${of}` : ''}`;
/** Lo que queda de partida y lo que hay en el bote. */
export function Tiempo({ r }: { r: RoomView }) {
  const left = Math.max(0, Math.ceil(r.gameLeft / 60000));
  if (r.tie || r.final || r.basta?.sudden) return <p className="tiempo"><span>{r.final && !r.tie ? 'Gran final' : 'Desempate'}</span></p>;
  if (r.basta) return <p className="tiempo"><span>{r.basta.double && r.basta.total > 1 ? <><Figura k="doble" />Última letra</> : <><DadoLetra />{tanda('Letra', r.basta.round, r.basta.total)}</>}</span></p>;
  if (r.impostor) return <p className="tiempo"><span>{r.impostor.double ? <><Figura k="doble" />Última ronda</> : <><Espia />{tanda('Ronda', r.impostor.round, r.impostor.total)}</>}</span></p>;
  return <p className="tiempo"><span><Crono />{left > 0 ? `${left} min` : 'Lo último'}</span>{r.pot > 0 && <span aria-label={`Bote: ${r.pot}`}><Bote /><Num value={r.pot} /></span>}</p>;
}

const Marcas = ({ p }: { p: PlayerView }) => {
  const list = [p.shield && (['escudo', 'escudo'] as const), p.jail && (['carcel', 'en la cárcel'] as const), p.double && (['doble', 'su próxima pregunta vale el doble'] as const)].filter((x) => !!x);
  return list.length ? <span className="lleva">{list.map(([k, say]) => <i key={k} className={`cell ${k}`} role="img" aria-label={say}><Figura k={k} /></i>)}</span> : null;
};

/** El ranking se reordena solo. Una losa se levanta debajo de quien tiene el turno, como en la barra del inicio. */
export function Ranking({ r, tv, show }: { r: RoomView; tv?: boolean; show?: () => void }) {
  const list = ranked(r);
  const rail = useRef<HTMLDivElement>(null);
  const box = useRef<HTMLOListElement>(null);
  const plate = useRef<HTMLElement>(null);
  const old = useRef(new Map<string, { x: number; y: number }>());
  const order = list.map((p) => p.id).join();
  const turn = r.phase === 'spin' ? null : onTurn(r) ?? null;
  const focus = turn ?? r.me;
  const many = list.length > 9;
  // Con todos iguales no va nadie por delante: sin corona.
  const lead = list.some((p) => p.place > 1);
  const face = useFaces(!tv && !!r.me && busy(r));
  // En la TV, el nombre entero; en el teléfono, el primero si con él basta: acostado caben dos letras más que en la tira.
  const called = (p: PlayerView) => (tv && !show ? p.name : brief(r, p, tv ? 11 : 9));
  const rows = () => [...(box.current?.children ?? [])] as HTMLElement[];
  useLayoutEffect(() => {
    const next = new Map<string, { x: number; y: number }>();
    for (const li of rows()) {
      const id = li.dataset.id!;
      const at = { x: li.offsetLeft, y: li.offsetTop };
      const was = old.current.get(id);
      if (was && (was.x !== at.x || was.y !== at.y)) li.animate?.([{ transform: `translate(${was.x - at.x}px,${was.y - at.y}px)` }, { transform: 'none' }], { duration: 650, easing: 'cubic-bezier(.3,1.25,.4,1)' });
      next.set(id, at);
    }
    old.current = next;
  }, [order]);
  useLayoutEffect(() => {
    const el = plate.current!;
    const place = () => {
      const li = rows().find((x) => x.dataset.id === turn);
      el.classList.toggle('puesta', !!li);
      if (!li) return;
      el.style.transform = `translate(${li.offsetLeft}px, ${li.offsetTop}px)`;
      el.style.width = `${li.offsetWidth}px`;
      el.style.height = `${li.offsetHeight}px`;
    };
    place();
    const o = 'ResizeObserver' in window ? new ResizeObserver(place) : null;
    o?.observe(box.current!);
    return () => o?.disconnect();
  }, [turn, order]);
  // Con más de nueve no caben todos: la tira se corre sola hasta quien importa ahora.
  useEffect(() => {
    const li = rows().find((x) => x.dataset.id === focus);
    if (tv || !many || !li) return;
    rail.current!.scrollTo({ left: li.offsetLeft - (rail.current!.clientWidth - li.offsetWidth) / 2, behavior: 'smooth' });
  }, [order, focus, many]);
  return (
    <div className={`tanteo ${tv ? 'alto' : ''} ${many ? 'muchos' : ''} ${!tv && list.length <= 6 ? 'con-nombre' : ''}`} ref={rail} style={{ '--n': list.length } as CSSProperties}>
      <i className="placa" ref={plate} aria-hidden />
      <ol ref={box} aria-label="Ranking">
        {list.map((p, i) => {
          const gain = r.deltas.filter((d) => d.id === p.id).reduce((n, d) => n + d.amount, 0);
          return (
            <li key={p.id} data-id={p.id} className={`${p.id === r.me ? 'yo' : ''} ${p.id === turn ? 'turno' : ''} ${p.connected ? '' : 'lejos'}`} aria-label={`${p.place}.º ${p.name}, ${p.score}`}>
              <span className="retrato"><Avatar r={r} p={p} />{p.place === 1 && lead && (!tv || i === 0) && <Corona />}<em>{p.place}</em>{p.done && <i className="ok"><Listo /></i>}{face(p.id)}</span>
              <span className="quien" style={{ '--l': called(p).length } as CSSProperties}>{called(p)}</span>
              <Marcas p={p} />
              <strong className={p.score < 0 ? 'neg' : ''}><Num value={p.score} /></strong>
              {gain !== 0 && <span key={`${r.phase}${r.turn?.n}${r.basta?.at}${gain}`} className={`suma ${gain < 0 ? 'neg' : ''}`}>{gain > 0 ? '+' : ''}{fmt(gain)}</span>}
            </li>
          );
        })}
      </ol>
      {show && <button className="abre" aria-label="Ver el ranking completo" onClick={show} />}
    </div>
  );
}

/** Todo el mundo, del primero al último, y al final quienes se fueron. Los renglones se reparten el alto que haya. `up`: quienes ya salen en los escalones de al lado. */
export function Clasif({ r, up }: { r: RoomView; up?: string[] }) {
  const list = table(r).filter((p) => !up?.includes(p.id)), left = new Set(leavers(r).map((p) => p.id)), over = r.phase === 'podium';
  return (
    <ol className="clasif" style={{ '--f': list.length, '--m': Math.ceil(list.length / 2) } as CSSProperties}>
      {list.map((p) => {
        const name = up ? brief(r, p, list.length > 6 ? 7 : 9) : p.name;
        if (left.has(p.id)) return <li key={p.id} className="dejo"><em><Puerta /></em><Avatar r={r} p={p} /><b style={{ '--l': name.length } as CSSProperties}>{name}</b><strong>Se fue</strong></li>;
        return <li key={p.id} className={`${p.id === r.me ? 'yo' : ''} ${p.connected || over ? '' : 'lejos'}`}><em>{p.place || '–'}</em><Avatar r={r} p={p} /><b style={{ '--l': name.length } as CSSProperties}>{name}</b>{!over && <Marcas p={p} />}<Oido r={r} p={p} fila /><strong className={p.score < 0 ? 'neg' : ''}>{fmt(outcome(r, p).n)}</strong></li>;
      })}
    </ol>
  );
}

/** Con la TV puesta, el móvil solo enseña tu puesto, tu foto y tus puntos. */
function Yo({ r, show }: { r: RoomView; show: () => void }) {
  const me = byId(r, r.me)!;
  const gain = r.deltas.filter((d) => d.id === me.id).reduce((n, d) => n + d.amount, 0);
  return (
    <button className="yo-solo" onClick={show} aria-label={`Vas en el puesto ${me.place} con ${me.score} puntos. Ver el ranking`}>
      <em>{me.place}<small>.º</small></em>
      <span className="retrato"><Avatar r={r} p={me} />{me.place === 1 && r.players.some((p) => p.place > 1) && <Corona />}<Marcas p={me} /></span>
      <strong className={me.score < 0 ? 'neg' : ''}><Num value={me.score} />{gain !== 0 && <span key={`${r.phase}${r.turn?.n}${r.basta?.at}${gain}`} className={`suma ${gain < 0 ? 'neg' : ''}`}>{gain > 0 ? '+' : ''}{fmt(gain)}</span>}</strong>
    </button>
  );
}

/** «¡Pasaste a Leo!»: lo que cambió en el ranking, contado desde tu puesto. */
function Passed({ r }: { r: RoomView }) {
  const old = useRef(new Map<string, number>());
  const [note, setNote] = useState<{ id: string; up: boolean; n: number } | null>(null);
  const places = r.players.map((p) => `${p.id}${p.place}`).join();
  useEffect(() => {
    const was = old.current;
    const me = byId(r, r.me);
    old.current = new Map(r.players.map((p) => [p.id, p.place]));
    const mine = me && was.get(me.id);
    if (!me || !mine) return;
    const others = r.players.filter((p) => p !== me && was.has(p.id)).sort((a, b) => a.place - b.place);
    const down = others.filter((p) => was.get(p.id)! < mine && p.place > me.place);
    const above = others.filter((p) => was.get(p.id)! > mine && p.place < me.place);
    const hit = down[0] ?? above[0];
    if (hit) setNote({ id: hit.id, up: !!down[0], n: (down[0] ? down : above).length - 1 });
  }, [places]);
  useEffect(() => {
    if (!note) return;
    const t = setTimeout(() => setNote(null), 2800);
    return () => clearTimeout(t);
  }, [note]);
  if (!note) return null;
  const more = note.n ? ` y a ${note.n} más` : '';
  return <p className={`paso-a ${note.up ? '' : 'baja'}`} role="status"><Avatar r={r} p={byId(r, note.id)} />{note.up ? `¡Pasaste a ${nameOf(r, note.id)}${more}!` : `¡${nameOf(r, note.id)} te pasó!`}</p>;
}

const FLAT = '(min-width: 620px) and (max-height: 480px)';
/** Lo de arriba en el móvil: el menú y el chat a los lados, el tiempo en el centro y el ranking debajo. */
export function Hud({ r, menu }: { r: RoomView; menu: ReactNode }) {
  const [open, setOpen] = useState(false);
  // Con el móvil acostado todo esto pasa a la izquierda y el ranking se pone en vertical.
  const [flat, setFlat] = useState(() => matchMedia(FLAT).matches);
  useEffect(() => {
    const m = matchMedia(FLAT);
    const f = () => setFlat(m.matches);
    addEventListener('resize', f);
    return () => removeEventListener('resize', f);
  }, []);
  const show = () => { tap(); setOpen(true); };
  return (
    <header className="hud">
      <div className="hud-fila">{menu}<div>{timed(r) ? <Clock r={r} /> : <Tiempo r={r} />}</div>{r.mira ? <Comparte r={r} /> : <ChatButton room write />}</div>
      {/* En la mesa redonda, los puntos están en el sitio de cada quien. */}
      {!r.impostor?.theme && <>{r.tv ? <Yo r={r} show={show} /> : <Ranking key={String(flat)} r={r} tv={flat} show={show} />}<Passed r={r} /></>}
      <Hoja open={open} close={() => setOpen(false)} title="Ranking">
        <Clasif r={r} />
      </Hoja>
    </header>
  );
}
