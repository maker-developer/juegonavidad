/** Lo que el chat enseña además de texto: voz, encuestas, la crónica y la tabla del grupo. */
import { useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import { BarChart3, Check, ChevronDown, Crown, Flame, Gamepad2, Image as ImageIcon, Pause, Play, SendHorizontal, Swords, Target, Timer, Trash2, Trophy, VenetianMask, X, Zap } from 'lucide-react';
import { POLL_MAX, VOICE_MAX, type ChatMessage, type ChatRow, type GroupTable, type Story, type TableRow, type Voice } from '../../shared/types.ts';
import { ask, toast } from './cuenta.ts';
import { playHere } from './chat.ts';
import { faster, hushVoice, lapse, playVoice, record, seekVoice, useVoice, whyNot, type Clip, type Take } from './voz.ts';
import { Face } from './Social.tsx';
import { fmt } from './ui.tsx';
import './piezas.css';
import ave from './ave.svg';
import feliz from './ave-feliz.svg';
import mal from './ave-mal.svg';

// ───────── Voz ─────────

export function VoiceNote({ id, src, voice }: { id: string; src: string; voice: Voice }) {
  const now = useVoice();
  const mine = now.key === id;
  const at = mine ? now.at : 0;
  return (
    <div className="voice">
      <button className="vplay" aria-label={mine && now.playing ? 'Pausar la nota de voz' : `Escuchar la nota de voz, ${lapse(voice.ms)}`} onClick={() => playVoice(id, src, voice.ms)}>{mine && now.playing ? <Pause /> : <Play />}</button>
      <span className="bars" aria-hidden onClick={(e) => { const r = e.currentTarget.getBoundingClientRect(); seekVoice(id, Math.min(1, Math.max(0, (e.clientX - r.left) / r.width))); }}>
        {voice.wave.map((n, i) => <i key={i} className={i < at * voice.wave.length ? 'on' : ''} style={{ height: `${12 + (n / 31) * 88}%` }} />)}
      </span>
      {mine && (now.playing || at > 0) ? <button className="vrate" aria-label="Cambiar la velocidad" onClick={faster}>{String(now.rate).replace('.', ',')}×</button> : <span className="vtime">{lapse(voice.ms)}</span>}
    </div>
  );
}

/** Ocupa el sitio de la caja de escribir mientras se graba. */
export function Recorder({ done, close }: { done: (c: Clip) => void; close: () => void }) {
  const [take, setTake] = useState<Take | null>(null);
  const [over, setOver] = useState(false);
  const [, tick] = useState(0);
  const live = useRef<Take | null>(null);
  const gone = useRef(false);
  useEffect(() => {
    hushVoice();
    record(() => setOver(true)).then((t) => { if (gone.current) return t.cancel(); live.current = t; setTake(t); }, (err) => { if (!gone.current) { toast(whyNot(err)); close(); } });
    const t = setInterval(() => tick((n) => n + 1), 90);
    // Si se va a otra app, se corta ahí y puede mandar lo que llevaba.
    const hide = () => { if (document.hidden && live.current) { live.current.cancel(); setOver(true); } };
    document.addEventListener('visibilitychange', hide);
    return () => { gone.current = true; clearInterval(t); document.removeEventListener('visibilitychange', hide); live.current?.cancel(); };
  }, []);
  const [stopped, setStopped] = useState(0);
  useEffect(() => { if (over && take) setStopped(Math.min(VOICE_MAX, performance.now() - take.since)); }, [over]);
  const ms = take ? (over ? stopped : Math.min(VOICE_MAX, performance.now() - take.since)) : 0;
  const send = async () => {
    const clip = await take?.stop();
    if (!clip) return toast('Fue muy corta. Habla un poquito más.');
    done(clip);
  };
  const last = (take?.levels ?? []).slice(-28);
  return (
    <div className="recorder" role="group" aria-label="Grabando una nota de voz">
      <button className="tool" aria-label="Descartar" onClick={close}><Trash2 /></button>
      <span className={`reclive ${over ? 'over' : ''}`}><i />{take ? <b>{lapse(ms)}</b> : <b>Un momento…</b>}
        <span aria-hidden>{last.map((n, i) => <u key={i} style={{ height: `${Math.min(100, 10 + n * 150)}%` }} />)}</span>
        {VOICE_MAX - ms < 11_000 && !over && <small>Quedan {Math.ceil((VOICE_MAX - ms) / 1000)}</small>}
      </span>
      <button className="sendbtn" aria-label="Enviar la nota de voz" disabled={!take} onClick={() => void send()}><SendHorizontal /></button>
    </div>
  );
}

// ───────── Encuestas ─────────

export function PollCard({ m, c, me, vote }: { m: ChatMessage; c: ChatRow; me: string; vote: (option: number | null) => void }) {
  const { options, votes } = m.poll!;
  const all = votes.reduce((n, v) => n + v.length, 0);
  const top = Math.max(1, ...votes.map((v) => v.length));
  return (
    <div className="poll">
      <b className="pollq">{m.body}</b>
      {options.map((o, i) => {
        const mine = votes[i].includes(me);
        const who = votes[i].map((id) => c.members.find((x) => x.id === id)).filter((x) => !!x);
        return (
          <button key={i} className={`pollopt ${mine ? 'mine' : ''} ${votes[i].length === top && all > 0 ? 'top' : ''}`} aria-pressed={mine} disabled={!m.id} onClick={() => vote(mine ? null : i)}>
            <i style={{ transform: `scaleX(${all ? votes[i].length / all : 0})` }} />
            <u>{mine && <Check />}</u><span>{o}</span>
            {who.length > 0 && <em aria-hidden>{who.slice(-3).map((x) => <Face key={x.id} c={{ ...x, frame: null, status: undefined }} />)}</em>}
            <strong>{votes[i].length}</strong>
          </button>
        );
      })}
      <small>{all === 0 ? 'Toca una respuesta para votar' : `${all} ${all === 1 ? 'voto' : 'votos'}`}</small>
    </div>
  );
}

const IDEAS: [string, string[]][] = [['¿Cuándo jugamos?', ['Hoy', 'Mañana', 'El fin de semana']], ['¿A qué hora?', ['8:00', '9:00', '10:00']], ['¿Qué paquete?', ['Cuba', 'Mundo', 'Mezcla']]];
export function PollForm({ send, close }: { send: (q: string, options: string[]) => void; close: () => void }) {
  const [q, setQ] = useState('');
  const [opts, setOpts] = useState(['', '']);
  const real = [...new Set(opts.map((o) => o.trim()).filter(Boolean))];
  const put = (i: number, v: string) => { const next = opts.map((o, k) => (k === i ? v : o)); setOpts(next.every((o) => o.trim()) && next.length < POLL_MAX ? [...next, ''] : next); };
  const go = (e: FormEvent) => { e.preventDefault(); if (q.trim() && real.length > 1) send(q.trim(), real); };
  return (
    <div className="msgmenu pollsheet" role="dialog" aria-label="Encuesta nueva" onClick={(e) => e.target === e.currentTarget && close()}>
      <form onSubmit={go}>
        <header><h3>Encuesta nueva</h3><button type="button" className="tool" aria-label="Cerrar" onClick={close}><X /></button></header>
        {!q && <div className="ideas">{IDEAS.map(([t, o]) => <button type="button" key={t} onClick={() => { setQ(t); setOpts([...o, '']); }}>{t}</button>)}</div>}
        <label className="field">Pregunta<input value={q} maxLength={120} placeholder="Escribe tu pregunta" onChange={(e) => setQ(e.target.value)} /></label>
        <div className="field"><span>Respuestas</span>
          {opts.map((o, i) => (
            <span key={i} className="optrow"><input value={o} maxLength={40} placeholder={i < 2 ? `Respuesta ${i + 1}` : 'Otra respuesta'} aria-label={`Respuesta ${i + 1}`} onChange={(e) => put(i, e.target.value)} />
              {opts.length > 2 && o && <button type="button" aria-label="Quitar" onClick={() => { const left = opts.filter((_, k) => k !== i); setOpts(left.every((x) => x.trim()) && left.length < POLL_MAX ? [...left, ''] : left); }}><X /></button>}</span>
          ))}
        </div>
        <button className="btn yes" disabled={!q.trim() || real.length < 2}>Enviar encuesta</button>
      </form>
    </div>
  );
}

// ───────── Crónica ─────────

const LINE = { corona: <Crown />, robo: <VenetianMask />, ridiculo: <img src={mal} alt="" />, rayo: <Zap /> };
export const Parrot = () => <span className="face"><span className="avatar loro"><img src={ave} alt="" /></span></span>;
export function StoryCard({ story, c, table, play }: { story: Story; c: ChatRow; table: () => void; play: () => void }) {
  const order = [story.top[1], story.top[0], story.top[2]];
  return (
    <div className="story">
      <header><img src={feliz} alt="" /><div><small>La crónica</small><b>{story.title}</b></div></header>
      <div className="storytop">
        {order.map((p, i) => {
          if (!p) return null;
          const m = c.members.find((x) => x.id === p.id);
          return <div key={i} className={`p${p.place}`}><Face c={m ? { ...m, status: undefined } : { id: p.id ?? p.name, name: p.name, photo: 0 }} /><b>{p.name}</b><em>{fmt(p.score)}</em></div>;
        })}
      </div>
      <ul>{story.lines.map((l) => <li key={l.icon} className={l.icon}><i>{LINE[l.icon]}</i>{l.text}</li>)}</ul>
      <footer><button className="btn plain" onClick={table}><Trophy /> La tabla</button>{c.can && <button className="btn yes" onClick={play}><Gamepad2 /> Revancha</button>}</footer>
    </div>
  );
}

// ───────── Tabla del grupo ─────────

const secs = (ms: number) => `${(ms / 1000).toFixed(2).replace('.', ',')} s`;
const pct = (t: TableRow) => (t.asked ? `${Math.round((t.right / t.asked) * 100)} %` : '–');
const RECORD = {
  puntos: { icon: <Trophy />, name: 'Más puntos en una partida', show: (n: number) => fmt(n) }, robos: { icon: <VenetianMask />, name: 'Más robos en una partida', show: String },
  rapida: { icon: <Timer />, name: 'Respuesta más rápida', show: secs }, reflejos: { icon: <Zap />, name: 'Mejores reflejos', show: secs },
};
const date = (at: number) => new Date(at).toLocaleDateString('es', { day: 'numeric', month: 'short' });
type Tab = 'tabla' | 'duelos' | 'records';

export function GroupBoard({ c, me }: { c: ChatRow; me: string }) {
  const [t, setT] = useState<GroupTable | null>(null);
  const [error, setError] = useState('');
  const [tab, setTab] = useState<Tab>('tabla');
  const [open, setOpen] = useState('');
  const [all, setAll] = useState(false);
  const load = () => { setError(''); void ask('chat:tabla', { chat: c.id }).then((r) => (r.ok ? setT(r.table) : setError(r.error!))); };
  // Una partida nueva trae su crónica: la tabla se pone al día sola.
  const stamp = `${c.id}|${c.members.length}|${c.last?.kind === 'cronica' ? c.last.id : 0}`;
  useEffect(load, [stamp]);
  const who = useMemo(() => new Map(c.members.map((m) => [m.id, { ...m, status: undefined }])), [c.members]);
  const name = (id: string) => (id === me ? 'Tú' : who.get(id)?.name ?? 'Alguien');
  if (!t) return <section className="gboard"><h3>Tabla del grupo</h3>{error ? <p className="empty">{error} <button className="textbtn" onClick={load}>Reintentar</button></p> : <div className="skeleton" aria-label="Cargando"><i /><i /><i /></div>}</section>;
  if (!t.games) {
    return (
      <section className="gboard"><h3>Tabla del grupo</h3>
        <div className="none"><img src={ave} alt="" /><div><p>Cuando jueguen dos o más del grupo, aquí sale quién va ganando.</p><button className="btn yes" onClick={() => void playHere(c.id)}><Gamepad2 /> Jugar la primera</button></div></div>
      </section>
    );
  }
  const duels = [...t.duels].sort((a, b) => b.won + b.lost - (a.won + a.lost) || a.won - a.lost - (b.won - b.lost));
  const rows = all ? t.rows : t.rows.slice(0, 5);
  const versus = (id: string) => t.duels.filter((d) => d.a === id || d.b === id).map((d) => (d.a === id ? { id: d.b, won: d.won, lost: d.lost } : { id: d.a, won: d.lost, lost: d.won })).sort((a, b) => b.won + b.lost - (a.won + a.lost)).slice(0, 6);
  return (
    <section className="gboard">
      <h3>Tabla del grupo <small>{t.games} {t.games === 1 ? 'partida' : 'partidas'}</small></h3>
      <div className="tabs" role="tablist">{([['tabla', 'Tabla'], ['duelos', 'Rivalidades'], ['records', 'Récords']] as [Tab, string][]).map(([id, text]) => <button key={id} role="tab" aria-selected={tab === id} onClick={() => setTab(id)}>{text}</button>)}</div>
      {tab === 'tabla' && (
        <div className="gtable">
          {rows.map((x, i) => (
            <div key={x.id} className={`grow1 ${x.id === me ? 'me' : ''} ${open === x.id ? 'open' : ''}`}>
              <button aria-expanded={open === x.id} onClick={() => setOpen(open === x.id ? '' : x.id)}>
                <em className={`pos n${i + 1}`}>{i + 1}</em><Face c={who.get(x.id)!} />
                <span><b>{name(x.id)}{x.streak > 1 && <i title={`${x.streak} seguidas`}><Flame />{x.streak}</i>}</b><small>{x.games} {x.games === 1 ? 'partida' : 'partidas'}</small></span>
                <strong>{x.wins}<small>{x.wins === 1 ? 'victoria' : 'victorias'}</small></strong><ChevronDown className="chev" />
              </button>
              {open === x.id && (
                <div className="more">
                  <dl><div><dd>{pct(x)}</dd><dt>aciertos</dt></div><div><dd>{x.podiums}</dd><dt>podios</dt></div><div><dd>{x.steals}</dd><dt>robos</dt></div><div><dd>{x.bets}</dd><dt>apuestas ganadas</dt></div></dl>
                  <p><Trophy /><span>Mejor puntuación: <b>{fmt(x.best)}</b></span></p>
                  {x.victim && <p><VenetianMask /><span>{x.id === me ? 'A quien más robas' : 'A quien más roba'}: <b>{x.victim.name}</b>, {x.victim.times} {x.victim.times === 1 ? 'vez' : 'veces'}</span></p>}
                  {versus(x.id).map((v) => <p key={v.id}><Swords /><span>Contra {v.id === me ? 'ti' : name(v.id)}: <b className={v.won > v.lost ? 'up' : v.won < v.lost ? 'down' : ''}>{v.won} a {v.lost}</b></span></p>)}
                </div>
              )}
            </div>
          ))}
          {t.rows.length > 5 && <button className="textbtn" onClick={() => setAll(!all)}>{all ? 'Ver menos' : `Ver a los ${t.rows.length}`}</button>}
        </div>
      )}
      {tab === 'duelos' && (duels.length ? duels.slice(0, 8).map((d) => {
        const sum = d.won + d.lost;
        return (
          <div key={d.a + d.b} className="duelrow"><Face c={who.get(d.a)!} />
            <div><p><b>{name(d.a)}</b><strong>{d.won} a {d.lost}</strong><b>{name(d.b)}</b></p><span><i className={d.lost ? '' : 'all'} style={{ width: `${(d.won / sum) * 100}%` }} /></span></div>
            <Face c={who.get(d.b)!} /></div>
        );
      }) : <p className="empty">Todavía no hay rivalidades.</p>)}
      {tab === 'records' && (
        <>
          <ul className="grecords">{(['puntos', 'robos', 'rapida', 'reflejos'] as const).map((k) => { const r = t.records.find((x) => x.kind === k); return r && <li key={k}><i>{RECORD[k].icon}</i><span><small>{RECORD[k].name}</small><b>{name(r.id)}</b></span><strong>{RECORD[k].show(r.value)}</strong></li>; })}</ul>
          <h4><Target /> Últimas partidas</h4>
          <ul className="gnights">{t.last.map((n) => <li key={n.at}><time>{date(n.at)}</time><span>{n.place === 1 ? n.id === me ? <b>Ganaste tú</b> : <>Ganó <b>{name(n.id)}</b></> : <>Mejor del grupo: <b>{name(n.id)}</b></>}</span><strong>{fmt(n.score)}</strong></li>)}</ul>
        </>
      )}
    </section>
  );
}

/** Lo que cabe detrás del «+»: una foto o una encuesta. */
export function MoreTray({ photo, poll }: { photo?: (f: File) => void; poll?: () => void }) {
  return (
    <div className="moretray">
      {photo && <label><i><ImageIcon /></i><span>Foto</span><input type="file" accept="image/*" aria-label="Mandar una foto" onChange={(e) => { const f = e.target.files?.[0]; if (f) photo(f); e.target.value = ''; }} /></label>}
      {poll && <button type="button" onClick={poll}><i><BarChart3 /></i><span>Encuesta</span></button>}
    </div>
  );
}
