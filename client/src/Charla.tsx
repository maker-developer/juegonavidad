/** Hablar en un chat, lo que se ve: el botón, la franja bajo la cabecera, la pantalla grande con el contador, el globo que acompaña por las demás pantallas y lo que queda escrito. */
import { useEffect, useLayoutEffect, useRef, useState, type CSSProperties, type PointerEvent } from 'react';
import type { CallEvent, ChatMessage, ChatRow, Member } from '../../shared/types.ts';
import { clock } from '../../shared/voz.ts';
import { ChatFace, Face, Pile } from './Cara.tsx';
import { calling, elapsed, onCall, useCalls, type Going } from './charla.ts';
import { hidePeek, loadRows, playHere, rowOf, useChat, viewNow, walk } from './chat.ts';
import { toast } from './cuenta.ts';
import { Cerrar, Dado, Mudo, Volver } from './Figuras.tsx';
import { useTalking } from './hablan.ts';
import { Abierto, Cerrado, Cuelga } from './Microfono.tsx';
import { enterCall, hangUp, resumeCall, setMic, setQuiet, useMic } from './microfono.ts';
import { socket } from './net.ts';
import { colors, Wall } from './Plena.tsx';
import { comes, goes } from './sound.ts';
import { sure } from './sure.tsx';
import { tint } from './tint.ts';

/** Entre dos, la foto pequeña (la de la conversación o la del globo) y la grande de esta pantalla son la misma, que crece. En un grupo no hay una que viajar. */
const small = () => document.querySelector('.ch-globo .avatar') ?? document.querySelector('.chatapp[open] .who2 > :first-child');
const big = () => document.querySelector('.chatapp[open] .ch-duo .ch-viaja');
const duo = (id: string) => rowOf(id)?.kind === 'dm';
export const openCall = (id: string) => walk({ kind: 'charla', id }, 'va', duo(id) ? { from: small(), to: big } : undefined);
export const shutCall = (id: string) => walk({ kind: 'chat', id }, 'vuelve', duo(id) ? { from: big(), to: small } : undefined);
/** Ponerse a hablar, de un toque. Si ya se está en esa charla, abre su pantalla. */
export async function talk(c: ChatRow, me: string) {
  const now = calling();
  if (now === c.id) return openCall(c.id);
  if (now && !(await sure('¿Salir de la otra charla?', 'Cambiar'))) return;
  hidePeek();
  // Lo de esta charla ya no cuenta como sin leer: el servidor lo sabe en cuanto se entra.
  setTimeout(() => void loadRows(), 1600);
  void enterCall(c.id, me, { off: c.members.filter((m) => m.blocked).map((m) => m.id) });
  openCall(c.id);
}

const there = (c: ChatRow, g?: Going) => (g?.people ?? []).flatMap((id) => c.members.find((m) => m.id === id) ?? []);
/** «Ana», «Ana y Leo», «Ana y 3 más». */
const who = (people: Member[], me: string) => { const all = [...people].sort((a, b) => +(a.id === me) - +(b.id === me)).map((m) => (m.id === me ? 'tú' : m.name)); return all.length > 2 ? `${all[0]} y ${all.length - 1} más` : all.join(' y '); };

/** El contador. Cambia justo en cada segundo, y cada cifra tiene su sitio: no tiembla. */
export function Tiempo({ g }: { g: Going }) {
  const [, tick] = useState(0);
  useEffect(() => {
    if (!g.runs) return;
    let t: ReturnType<typeof setTimeout>;
    const next = () => { t = setTimeout(() => { tick((n) => n + 1); next(); }, 1004 - (elapsed(g) % 1000)); };
    next();
    return () => clearTimeout(t);
  }, [g]);
  return <Cifras ms={elapsed(g)} />;
}
const Cifras = ({ ms }: { ms: number }) => <span className="ch-tiempo" role="timer">{[...clock(ms)].map((x, i, all) => <i key={all.length - i} className={x === ':' ? 'ch-dos' : ''}>{x}</i>)}</span>;
/** Sin señal y sin que llegue la voz de nadie. Un corte de un instante no se cuenta; si se siguen oyendo de teléfono a teléfono, tampoco. */
function useCorte() {
  const v = useMic();
  const [off, set] = useState(false);
  useEffect(() => {
    let t: ReturnType<typeof setTimeout>;
    const see = () => { clearTimeout(t); if (socket.connected) set(false); else t = setTimeout(() => set(true), 900); };
    see();
    socket.on('connect', see).on('disconnect', see);
    return () => { clearTimeout(t); socket.off('connect', see).off('disconnect', see); };
  }, []);
  return off && !!v.call && v.lost.length >= v.open.length;
}
const Puntitos = () => <span className="viene ch-puntitos" aria-hidden><i /><i /><i /></span>;

/** En la cabecera de la conversación, junto a «Jugar». En cuanto alguien habla ahí, lo que hay que tocar está en la franja. */
export function Hablar({ c, me }: { c: ChatRow; me: string }) {
  const { lives, mine } = useCalls();
  if (lives[c.id] || mine === c.id) return null;
  return <button className="mini ch-hablar" aria-label="Hablar" onClick={() => void talk(c, me)}><Abierto /><span>Hablar</span></button>;
}

/** Bajo la cabecera, mientras alguien habla ahí: quiénes están, cuánto llevan, y cómo entrar o salir. */
export function Franja({ c, me }: { c: ChatRow; me: string }) {
  const { lives, mine } = useCalls();
  const v = useMic();
  const cut = useCorte();
  const g = lives[c.id], here = mine === c.id;
  if (!g && !here) return null;
  const people = there(c, g), two = people.length > 1;
  if (!here) return (
    <div className="ch-franja" role="status"><div>
      <Pile people={people} />
      <span><b>{who(people, me)}</b><small>{two ? <Tiempo g={g!} /> : 'Quiere hablar'}</small></span>
      {c.can && <button className="mini go" onClick={() => void talk(c, me)}>Entrar</button>}
    </div></div>
  );
  return (
    <div className="ch-franja ch-dentro"><div>
      <button className="ch-abre" aria-label="Abrir la charla" onClick={() => openCall(c.id)}>
        <Pile people={people.filter((m) => m.id !== me)} />
        <span><b>{cut ? 'Sin señal' : two && g ? <Tiempo g={g} /> : v.inside ? 'Esperando' : 'Un momento'}{(cut || !two) && <Puntitos />}</b>{two && <small>{who(people, me)}</small>}</span>
      </button>
      <Silencio me={me} chico />
      <button className="micro chico ch-coral" aria-label="Colgar" onClick={hangUp}><i><Cuelga /></i></button>
    </div></div>
  );
}

/** Mi micrófono dentro de la charla. */
function Silencio({ me, chico }: { me: string; chico?: boolean }) {
  const v = useMic();
  const on = v.mic !== 'cerrado';
  return <button className={`micro ${chico ? 'chico' : ''} ${v.mic}`} data-quien={me} aria-pressed={on} aria-label={on ? 'Silenciarte' : 'Volver a hablar'} onClick={() => setMic(!on)}><i key={String(on)}>{on ? <Abierto /> : <Cerrado />}</i></button>;
}

/** Alguien en la charla: su cara con el aro de su voz. Al tocarla se le deja de oír, y al volver a tocarla se le oye. */
function Alguien({ m, me, g, solo }: { m: Member; me: string; g?: Going; solo?: boolean }) {
  const v = useMic();
  const mine = m.id === me, off = v.off.includes(m.id), away = !!g?.away.includes(m.id), here = !!g?.people.includes(m.id);
  const shut = mine ? v.mic === 'cerrado' : here && !away && !!v.call && !v.open.includes(m.id);
  const press = () => { setQuiet(m.id, !off); toast(off ? `Oyes a ${m.name}` : `Ya no oyes a ${m.name}`); };
  const face = <><span className="ch-viaja"><Face c={{ ...m, status: undefined }} quien />{off && !mine ? <u className="ch-mudo" key="off"><Mudo /></u> : shut && <u key="shut"><Cerrado /></u>}</span>{!solo && <b>{mine ? 'Tú' : m.name}</b>}{away && <small>Sin señal</small>}</>;
  const cls = `ch-alguien ${away || !here ? 'ch-lejos' : ''} ${off ? 'ch-sorda' : ''}`;
  if (mine || !here) return <div className={cls}>{face}</div>;
  return <button className={cls} aria-label={off ? `Volver a oír a ${m.name}` : `Dejar de oír a ${m.name}`} onClick={press}>{face}</button>;
}

/** Cuántas columnas y filas caben: con el teléfono de pie, de pie y alto, y acostado. */
function rows(n: number): CSSProperties {
  const up = n < 2 ? 1 : n < 5 ? 2 : 3, tall = n < 7 ? Math.min(2, up) : 3, side = n < 5 ? n : n < 9 ? 4 : 6;
  return { '--n': up, '--f': Math.ceil(n / up), '--p': tall, '--q': Math.ceil(n / tall), '--m': side, '--g': Math.ceil(n / side) } as CSSProperties;
}

/** La charla a pantalla completa: entre dos, su cara en grande; en un grupo, la de cada quien. */
export function Llamada({ c, me }: { c: ChatRow; me: string }) {
  const { lives, mine, ended } = useCalls();
  const v = useMic();
  const cut = useCorte();
  const here = mine === c.id, live = lives[c.id];
  // Al terminar se queda un instante con lo último que se vio: cuánto hablaron y con quién.
  const last = useRef<Going | undefined>(undefined);
  if (here && live) last.current = live;
  const g = here ? live : last.current, two = (g?.people.length ?? 0) > 1;
  const talked = useRef(false);
  if (here && two) talked.current = true;
  const since = useRef(0);
  useEffect(() => {
    if (here) { since.current = Date.now(); return; }
    const t = setTimeout(() => { const x = viewNow(); if (x?.kind === 'charla' && x.id === c.id) shutCall(c.id); }, talked.current ? 1500 : since.current ? 250 : 0);
    return () => clearTimeout(t);
  }, [here]);
  const pal = c.kind === 'dm' ? c.members.find((m) => m.id !== me) : undefined;
  const people = there(c, g), all = pal ? [pal] : people.length ? [...people.filter((m) => m.id !== me), ...people.filter((m) => m.id === me)] : c.members.filter((m) => m.id === me);
  const stop = useRef(0);
  if (here) stop.current = 0; else if (!stop.current) stop.current = ended?.chat === c.id ? ended.ms : g ? elapsed(g) : 1;
  // En un grupo, los demás pueden seguir hablando sin mí.
  const on = !pal && !!live?.people.some((id) => id !== me);
  return (
    <div className={`ch-sala ${here ? '' : 'ch-fin'} ${pal ? 'ch-duo' : ''}`} style={colors(tint(pal?.id ?? c.id))}>
      <section className="ch-escena"><Wall />
        <header><h2>{c.name}</h2>
          <p>{!here ? talked.current ? <Cifras ms={stop.current} /> : null : g && two && !cut ? <Tiempo g={g} /> : <span className="ch-espera">{cut ? 'Sin señal' : v.inside ? 'Esperando' : 'Un momento'}<Puntitos /></span>}</p>
          {!here && talked.current && <small key={String(on)}>{on ? 'Saliste' : 'Terminó'}</small>}
        </header>
        <div className="ch-gente" style={rows(all.length)}>{all.map((m) => <Alguien key={m.id} m={m} me={me} g={g} solo={!!pal} />)}</div>
        <nav className="flotan"><button className="redondo" aria-label={c.unread ? `Volver al chat, ${c.unread} sin leer` : 'Volver al chat'} onClick={() => shutCall(c.id)}><Volver />{c.unread > 0 && <em key={c.unread}>{c.unread > 99 ? '99+' : c.unread}</em>}</button><span /></nav>
      </section>
      <footer className="ch-mandos">
        <Silencio me={me} />
        <button className="micro ch-oro" aria-label="Jugar" onClick={() => void playHere(c.id)}><i><Dado /></i></button>
        <button className="micro ch-coral" aria-label="Colgar" onClick={hangUp}><i><Cuelga /></i></button>
      </footer>
    </div>
  );
}

/** Dónde lo dejó la persona: de qué lado y a qué altura. Se queda ahí al pasar de una pantalla a otra. */
const perch = { left: false, y: .6 };
const [SIDE, TALL, EDGE, TOP, BOTTOM] = [62, 78, 10, 84, 118];
let born = '';
/** Hablando y en otra pantalla: la cara y el contador acompañan. Se arrastra a donde no estorbe, y al tocarlo vuelve la charla. */
export function Globito({ me }: { me: string }) {
  const { lives, mine } = useCalls();
  const v = useMic();
  useChat();
  const talking = useTalking();
  const cut = useCorte();
  const c = rowOf(mine), g = lives[mine];
  const ref = useRef<HTMLButtonElement>(null);
  const from = useRef<{ x: number; y: number; ox: number; oy: number; on: boolean } | null>(null);
  const moved = useRef(false);
  const [fresh] = useState(born !== mine);
  born = mine;
  // Con el teclado abierto se ve menos pantalla: el globo sube con ella y no se queda detrás.
  const seen = () => { const s = window.visualViewport; return { top: s?.offsetTop ?? 0, room: Math.max(0, (s?.height ?? innerHeight) - TOP - BOTTOM - TALL) }; };
  const place = () => { const l = ref.current?.offsetLeft ?? 0, s = seen(); return { x: perch.left ? EDGE : innerWidth - l * 2 - SIDE - EDGE, y: s.top + TOP + perch.y * s.room }; };
  const put = (x: number, y: number, glide: boolean) => { const el = ref.current; if (!el) return; el.classList.toggle('ch-vuela', glide); el.style.transform = `translate3d(${x}px, ${y}px, 0)`; };
  const rest = (glide = false) => { const p = place(); put(p.x, p.y, glide); };
  useLayoutEffect(() => {
    rest();
    const f = () => { if (!from.current?.on) rest(); }, s = window.visualViewport;
    addEventListener('resize', f); s?.addEventListener('resize', f); s?.addEventListener('scroll', f);
    return () => { removeEventListener('resize', f); s?.removeEventListener('resize', f); s?.removeEventListener('scroll', f); };
  }, []);
  const drop = (e: PointerEvent) => {
    const d = from.current;
    from.current = null;
    if (!d?.on) return;
    const x = d.ox + e.clientX - d.x, s = seen(), y = d.oy + e.clientY - d.y - s.top;
    perch.left = x + SIDE / 2 < innerWidth / 2;
    perch.y = Math.min(1, Math.max(0, (y - TOP) / Math.max(1, s.room)));
    rest(true);
  };
  const drag = {
    onPointerDown: (e: PointerEvent) => { const p = place(); moved.current = false; from.current = { x: e.clientX, y: e.clientY, ox: p.x, oy: p.y, on: false }; },
    onPointerMove: (e: PointerEvent) => {
      const d = from.current;
      if (!d) return;
      const x = e.clientX - d.x, y = e.clientY - d.y;
      if (!d.on) { if (Math.hypot(x, y) < 7) return; d.on = moved.current = true; ref.current!.setPointerCapture(e.pointerId); }
      put(d.ox + x, d.oy + y, false);
    },
    onPointerUp: drop, onPointerCancel: drop,
  };
  const pal = c?.kind === 'dm' ? c.members.find((m) => m.id !== me) : undefined;
  const loud = c && !pal ? c.members.find((m) => m.id === [...talking].reverse().find((id) => id !== me && !v.off.includes(id))) : undefined;
  const face = loud ?? pal, two = (g?.people.length ?? 0) > 1;
  return (
    <button ref={ref} className={`ch-globo ${fresh ? 'ch-nace' : ''}`} aria-label="Volver a la charla" {...drag} onClick={() => { if (moved.current) { moved.current = false; return; } openCall(mine); }}>
      <span className={two ? '' : 'ch-lejos'} key={face?.id ?? 'todos'}>{face ? <Face c={{ ...face, status: undefined }} quien /> : c ? <ChatFace c={c} me={me} /> : <i><Abierto /></i>}</span>
      {v.mic === 'cerrado' && <u><Cerrado /></u>}
      <em>{two && g && !cut ? <Tiempo g={g} /> : <Puntitos />}</em>
    </button>
  );
}

/** Lo que queda en la conversación: quién quiso hablar o cuánto hablaron. Mientras siga, se toca y se entra. */
export function Registro({ m, c, me, at }: { m: ChatMessage; c: ChatRow; me: string; at: string }) {
  const { lives, ended } = useCalls();
  const g = m.call?.live ? lives[c.id] : undefined;
  const two = (g?.people.length ?? 0) > 1;
  if (g) return <p className="ch-registro"><button className="ch-viva" onClick={() => void talk(c, me)} disabled={!c.can}><Abierto /><b>{two ? 'Hablando' : m.from === me ? 'Quieres hablar' : `${m.name} quiere hablar`}</b>{two && <Puntitos />}</button></p>;
  // Acaba de terminar y su renglón todavía no llega corregido.
  const text = m.call?.live && ended?.chat === c.id && ended.ms ? `Hablaron ${clock(ended.ms)}` : m.body === 'Quiso hablar' || m.call?.live ? (m.from === me ? 'Quisiste hablar' : `${m.name} quiso hablar`) : m.body;
  return <p className="ch-registro"><span>{/^Hab/.test(text) ? <Abierto /> : <Cerrado />}<b>{text}</b><time>{at}</time></span></p>;
}

/** En la lista de chats, mientras se habla ahí. */
export const EnVivo = ({ g, c, me }: { g: Going; c: ChatRow; me: string }) => <span className="ch-envivo"><Abierto />{g.people.length > 1 ? <>Hablando <Tiempo g={g} /></> : g.people[0] === me ? 'Esperando…' : c.kind === 'dm' ? 'Quiere hablar' : `${there(c, g)[0]?.name ?? 'Alguien'} quiere hablar`}</span>;

/** Alguien se puso a hablar y no se está mirando esa conversación. */
export function Avisa({ id, from, me }: { id: string; from?: string; me: string }) {
  const { lives } = useCalls();
  const c = rowOf(id), m = c?.members.find((x) => x.id === from), g = lives[id];
  useEffect(() => { if (!g) hidePeek(); }, [!g]);
  if (!c || !m || !g) return null;
  return (
    <div className="notice ch-aviso" role="alert"><Face c={{ ...m, status: undefined }} />
      <p><b>{m.name}</b> quiere hablar{c.kind === 'grupo' && <> en <b>{c.name}</b></>}</p>
      <button className="mini go" onClick={() => void talk(c, me)}>Entrar</button>
      <button className="mini" aria-label="Cerrar" onClick={hidePeek}><Cerrar /></button>
    </div>
  );
}

const WHY: Partial<Record<NonNullable<CallEvent['why']>, string>> = { solo: 'No entró nadie', silencio: 'Se cerró sola: nadie hablaba', corte: 'Se cortó la señal' };
/** Lo que vive siempre, esté la pantalla que esté: seguir en la charla tras recargar, colgar al cerrar la cuenta y oír quién entra y quién se va. */
export function useCharla(me: string, known: boolean) {
  const { mine } = useCalls();
  const at = useRef('');
  at.current = mine;
  useEffect(() => { if (me) resumeCall(me); else if (known) hangUp(); }, [me, known]);
  useEffect(() => onCall((e, was) => {
    if (at.current !== e.chat) return;
    const [now, before] = [e.live?.people.length ?? 0, was?.people.length ?? 0];
    if (now > 1 && now > before) comes(); else if (before > 1 && now < before) goes();
    if (!e.live && e.why && WHY[e.why]) toast(WHY[e.why]!);
  }), []);
}
