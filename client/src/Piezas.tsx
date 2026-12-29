/** Lo que el chat enseña además de texto: voz, encuestas y la crónica de cada partida. */
import { useEffect, useRef, useState, type FormEvent } from 'react';
import { listed } from '../../shared/texto.ts';
import { PACKS, POLL_MAX, VOICE_MAX, type ChatMessage, type ChatRow, type Story, type Voice } from '../../shared/types.ts';
import { toast } from './cuenta.ts';
import { faster, hushVoice, lapse, playVoice, record, seekVoice, useVoice, whyNot, type Clip, type Take } from './voz.ts';
import { Face } from './Cara.tsx';
import { Antifaz, Avion, Barras, Cerrar, Corona, CoronaPuesta, Dado, Imagen, Listo, Papelera, Pausa, Rayo, Suena, Trofeo } from './Figuras.tsx';
import { Lift, useLeave } from './Plena.tsx';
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
  const going = mine && now.playing;
  return (
    <div className={`voice ${going ? 'suena2' : ''}`}>
      <button className="vplay" aria-label={going ? 'Pausar la nota de voz' : `Escuchar la nota de voz, ${lapse(voice.ms)}`} onClick={() => playVoice(id, src, voice.ms)}>{going ? <Pausa /> : <Suena />}</button>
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
  const last = (take?.levels ?? []).slice(-34);
  return (
    <div className="recorder" role="group" aria-label="Grabando una nota de voz">
      <button className="redondo" aria-label="Descartar" onClick={close}><Papelera /></button>
      <span className={`reclive ${over ? 'over' : ''}`}><i /><b>{take ? lapse(ms) : '0:00'}</b>
        <span aria-hidden>{last.map((n, i) => <u key={i} style={{ height: `${Math.min(100, 10 + n * 150)}%` }} />)}</span>
        {VOICE_MAX - ms < 11_000 && !over && <small>{Math.ceil((VOICE_MAX - ms) / 1000)}</small>}
      </span>
      <button className="sendbtn" aria-label="Enviar la nota de voz" disabled={!take} onClick={() => void send()}><Avion /></button>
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
          <button key={i} className={`pollopt ${mine ? 'mine' : ''} ${votes[i].length === top && all > 0 ? 'puntera' : ''}`} aria-pressed={mine} disabled={!m.id} onClick={() => vote(mine ? null : i)}>
            <i style={{ transform: `scaleX(${all ? votes[i].length / all : 0})` }} />
            <u>{mine && <Listo />}</u><span>{o}</span>
            {who.length > 0 && <em aria-hidden>{who.slice(-3).map((x) => <Face key={x.id} c={{ ...x, frame: null, status: undefined }} />)}</em>}
            <strong>{votes[i].length}</strong>
          </button>
        );
      })}
    </div>
  );
}

const IDEAS: [string, string[]][] = [['¿Cuándo jugamos?', ['Hoy', 'Mañana', 'El fin de semana']], ['¿A qué hora?', ['8:00', '9:00', '10:00']], ['¿Qué preguntas?', Object.values(PACKS).map((p) => p.name)]];
function PollFields({ send }: { send: (q: string, options: string[]) => void }) {
  const leave = useLeave();
  const [q, setQ] = useState('');
  const [opts, setOpts] = useState(['', '']);
  const real = [...new Set(opts.map((o) => o.trim()).filter(Boolean))];
  const put = (i: number, v: string) => { const next = opts.map((o, k) => (k === i ? v : o)); setOpts(next.every((o) => o.trim()) && next.length < POLL_MAX ? [...next, ''] : next); };
  const go = (e: FormEvent) => { e.preventDefault(); if (q.trim() && real.length > 1) leave(() => send(q.trim(), real)); };
  return (
    <form onSubmit={go}>
      <h3>Encuesta</h3>
      {!q && <div className="ideas">{IDEAS.map(([t, o]) => <button type="button" className="mini oro" key={t} onClick={() => { setQ(t); setOpts([...o, ''].slice(0, POLL_MAX)); }}>{t}</button>)}</div>}
      <label className="field">Pregunta<input value={q} maxLength={120} placeholder="¿Qué quieres saber?" onChange={(e) => setQ(e.target.value)} /></label>
      <div className="field"><span>Respuestas</span>
        {opts.map((o, i) => (
          <span key={i} className="optrow"><input value={o} maxLength={40} placeholder={`Respuesta ${i + 1}`} aria-label={`Respuesta ${i + 1}`} onChange={(e) => put(i, e.target.value)} />
            {opts.length > 2 && o && <button type="button" aria-label="Quitar" onClick={() => { const left = opts.filter((_, k) => k !== i); setOpts(left.every((x) => x.trim()) && left.length < POLL_MAX ? [...left, ''] : left); }}><Cerrar /></button>}</span>
        ))}
      </div>
      <button className="btn" disabled={!q.trim() || real.length < 2}>Enviar</button>
    </form>
  );
}
export const PollForm = ({ send, close }: { send: (q: string, options: string[]) => void; close: () => void }) => <Lift label="Encuesta nueva" className="pollsheet" grip close={close}><PollFields send={send} /></Lift>;

// ───────── Crónica ─────────

type Seen = Parameters<typeof Face>[0]['c'];
export interface Spot { key: string; place: number; faces: Seen[]; name: string; n: string; tap?: () => void }
/** Los tres primeros en su cajón: quien ganó, al centro. Quienes jugaron en el mismo lado comparten el suyo. */
export function Cajon({ spots }: { spots: Spot[] }) {
  const Box = spots.some((s) => s.tap) ? 'button' : 'div';
  return (
    <div className={`peldanos de${Math.min(3, spots.length)}`}>
      {[spots[1], spots[0], spots[2]].map((s) => s && (
        <Box key={s.key} className={`p${s.place}`} onClick={s.tap}><span className={s.faces.length > 1 ? `pl-lado n${s.faces.length}` : ''}>{s.place === 1 && <CoronaPuesta />}{s.faces.map((f) => <Face key={f.id} c={f} />)}</span><b>{s.name}</b><i>{s.n}</i></Box>
      ))}
    </div>
  );
}

const LINE = { corona: <Corona />, robo: <Antifaz />, ridiculo: <img src={mal} alt="" />, rayo: <Rayo /> };
export const Parrot = () => <span className="face"><span className="avatar loro"><img src={ave} alt="" /></span></span>;
export function StoryCard({ story, c, table, play }: { story: Story; c: ChatRow; table: () => void; play: () => void }) {
  const steps: Story['top'][] = [];
  for (const p of story.top) { const own = p.side === undefined ? undefined : steps.find((s) => s[0].side === p.side); if (own) own.push(p); else steps.push([p]); }
  const face = (p: Story['top'][number]): Seen => { const m = c.members.find((x) => x.id === p.id); return m ? { ...m, status: undefined } : { id: p.id ?? p.name, name: p.name, photo: 0 }; };
  return (
    <div className="story">
      <header><img src={feliz} alt="" /><b>{story.title}</b></header>
      <Cajon spots={steps.slice(0, 3).map((s, i) => ({ key: `${i}`, place: s[0].place, faces: s.map(face), name: listed(s.map((p) => p.name)), n: s[0].n ?? fmt(s[0].score) }))} />
      <ul>{story.lines.map((l) => <li key={l.icon}><i>{LINE[l.icon]}</i>{l.text}</li>)}</ul>
      <footer><button className="btn blanco" onClick={table}><Trofeo /> Tabla</button>{c.can && <button className="btn" onClick={play}><Dado /> Revancha</button>}</footer>
    </div>
  );
}

/** Lo que cabe detrás del «+»: una foto o una encuesta. */
export function MoreTray({ photo, poll }: { photo?: (f: File) => void; poll?: () => void }) {
  return (
    <div className="accesos moretray">
      {photo && <label><Imagen />Foto<input type="file" accept="image/*" aria-label="Mandar una foto" onChange={(e) => { const f = e.target.files?.[0]; if (f) photo(f); e.target.value = ''; }} /></label>}
      {poll && <button type="button" onClick={poll}><Barras />Encuesta</button>}
    </div>
  );
}
