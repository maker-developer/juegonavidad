import { useEffect, useState, type CSSProperties, type ReactNode } from 'react';
import { BOARD, DIFF_NAME, POINTS, type Difficulty, type QuestionView, type RoomView } from '../../shared/types.ts';
import { Dice, Throw } from './Dice.tsx';
import { ANSWER_MS, calm, speedPoints } from '../../shared/puntos.ts';
import { Apuesta, Cerrar, Listo, Ruleta, Trofeo } from './Iconos.tsx';
import { Crono } from './IconosJuego.tsx';
import { Mini, SurpriseCard } from './Minis.tsx';
import { Rico } from './Emociones.tsx';
import { act, serverNow } from './net.ts';
import { pickUp, Wheel } from './Rueda.tsx';
import { drum, tap, ding } from './sound.ts';
import { LandMark } from './Tablero.tsx';
import { Figura } from './tiles.tsx';
import { Avatar, brief, byId, nameOf, secs } from './ui.tsx';

const LETTER = ['A', 'B', 'C', 'D'];

/** De qué va y cuánto vale, en una etiqueta que pisa el borde de lo que tiene debajo. */
export const Tema = ({ children }: { children: ReactNode }) => <p className="tema">{children}</p>;

/** La foto y lo que hace, centrados. `big`: la foto en grande y el texto debajo. */
export const Head = ({ r, id, children, big }: { r: RoomView; id: string | null | undefined; children: ReactNode; big?: boolean }) => (
  <div className={`cabeza ${big ? 'grande' : ''}`}><Avatar r={r} p={byId(r, id)} /><h2>{children}</h2></div>
);

/** La pregunta en su tarjeta y las respuestas como teclas. `brief`: ya se sabe; quedan la correcta y la que alguien marcó. */
export function Question({ q, pick, onPick, wrong, label, brief }: {
  q: QuestionView; pick?: number | null; onPick?: (i: number) => void; wrong?: number | null; label?: ReactNode; brief?: boolean;
}) {
  return (
    <div className="qcard">
      <div className="enunciado">{label !== '' && <Tema>{label ?? q.category}</Tema>}<h2><Rico>{q.text}</Rico></h2></div>
      {q.options.length > 0 && <div className={`opciones ${q.options.every((o) => o.length < 17) ? 'cortas' : ''} ${/\S{10}/.test(q.options.join(' ')) ? 'largas' : ''}`}>
        {q.options.map((o, i) => {
          const state = q.correct === i ? 'bien' : wrong === i || (q.correct !== null && pick === i) ? 'mal' : pick === i ? 'marcada' : '';
          if (brief && !state) return null;
          return (
            <button key={i} className={`opcion ${state}`} disabled={!onPick || wrong === i} onClick={() => { tap(); onPick?.(i); }}>
              <b className={`l${i}`}>{LETTER[i]}</b><span><Rico>{o}</Rico></span><i>{state === 'bien' ? <Listo /> : state === 'mal' ? <Cerrar /> : null}</i>
            </button>
          );
        })}
      </div>}
    </div>
  );
}

/** Quién ya hizo lo suyo y a quién se espera. */
export const Seats = ({ r, skip }: { r: RoomView; skip?: string | null }) => (
  <div className="gradas">
    {r.players.filter((p) => p.connected && p.id !== skip).map((p) => <span key={p.id} className={p.done ? 'ya' : ''}><Avatar r={r} p={p} />{p.done && <i><Listo /></i>}</span>)}
  </div>
);

/** Escoger a alguien: cada quien es una losa de su color. */
export const People = ({ r, onPick, skipMe, online }: { r: RoomView; onPick: (id: string) => void; skipMe?: boolean; online?: boolean }) => {
  const list = r.players.filter((p) => (!skipMe || p.id !== r.me) && (!online || p.connected));
  return (
    <div className={`gentio ${list.length > 9 ? 'cuatro' : ''}`}>
      {list.map((p) => <button key={p.id} style={{ '--c': p.color } as CSSProperties} onClick={() => { tap(); onPick(p.id); }}><Avatar r={r} p={p} /><span>{brief(r, p)}</span></button>)}
    </div>
  );
};

/** Lo que sacó cada quien: foto, nombre y número. */
export function Results({ r, rows }: { r: RoomView; rows: { id: string; text: string; win?: boolean }[] }) {
  // Con poca gente van de dos en dos y en un renglón. Todos los nombres, de un mismo tamaño: el que pide el más largo.
  const many = rows.length > 8, names = rows.map((x) => brief(r, byId(r, x.id), many ? 7 : 9)), long = Math.max(0, ...rows.map((x) => x.text.length));
  // En pantallas anchas, las columnas que dejan los renglones más parejos.
  const cols = [5, 6, 9].includes(rows.length) ? 3 : Math.min(4, Math.max(2, rows.length));
  return (
    <div className={`resultados ${many || long > 6 ? '' : 'pares'}`} style={{ '--l': Math.max(4, ...names.map((n) => n.length)), '--t': long, '--c': cols } as CSSProperties}>
      {rows.map((x, i) => <div key={x.id} className={x.win ? 'gano' : ''}><Avatar r={r} p={byId(r, x.id)} /><span>{names[i]}</span><b>{x.text}</b></div>)}
    </div>
  );
}

export const Verdict = ({ good, children, points }: { good: boolean; children: ReactNode; points?: string }) => (
  <div className={`veredicto ${good ? 'bien' : 'mal'}`}><h2>{children}</h2>{points && <b>{points}</b>}</div>
);

/** Las dos bandejas de las apuestas: se enciende la que acertó. */
function Bets({ r }: { r: RoomView }) {
  const t = r.turn!;
  const bets = Object.entries(t.bets ?? {});
  if (!bets.length) return null;
  const side = (v: boolean) => {
    const who = bets.filter(([, b]) => b === v);
    return <div className={v === t.targetRight ? 'gano' : ''}><b>{v ? 'La sabía' : 'No la sabía'}</b><p>{who.length ? who.map(([id]) => <Avatar key={id} r={r} p={byId(r, id)} />) : <i />}</p></div>;
  };
  return <div className="bandejas">{side(true)}{side(false)}</div>;
}

/** Hasta dónde va pintada la barra. */
export const track = (v: number, min: number, max: number) => ({ '--v': `${((v - min) / (max - min || 1)) * 100}%` } as CSSProperties);

function FinalBet({ r }: { r: RoomView }) {
  const f = r.final!;
  const [v, setV] = useState(Math.min(f.maxBet, f.myBet ?? 100));
  if (!r.me) return <p className="susurro">Aciertas y lo ganas. Fallas y lo pierdes.</p>;
  if (f.myBet !== null) return <><p className="cifra"><Apuesta />{f.myBet}</p><Seats r={r} /></>;
  const half = Math.round(f.maxBet / 20) * 10;
  return (
    <>
      <div className="deslizador">
        <output><Apuesta />{v}</output>
        <input type="range" min={0} max={f.maxBet} step={10} value={v} style={track(v, 0, f.maxBet)} onChange={(e) => setV(Number(e.target.value))} aria-label="Tu apuesta" />
        <div className="atajos">{([['Nada', 0], ['Mitad', half], ['Todo', f.maxBet]] as const).map(([name, n]) => <button key={name} aria-pressed={v === n} onClick={() => { tap(); setV(n); }}>{name}</button>)}</div>
      </div>
      <button className="btn grande" onClick={() => { tap(); act({ type: 'finalBet', value: v }); }}>Apostar {v}</button>
    </>
  );
}

/** Lo que hay delante: con cada número de los dados, en qué casilla cae. */
function Ahead({ r, dice }: { r: RoomView; dice: number }) {
  const from = byId(r, r.turn?.targetId)?.pos ?? 0;
  const steps = Array.from({ length: dice === 2 ? 11 : 6 }, (_, i) => i + dice);
  return <div className="camino" aria-hidden>{steps.map((n) => { const sq = BOARD[(from + n) % BOARD.length]; return <span key={n}><i className={`cell ${sq}`}><Figura k={sq} /></i><b>{n}</b></span>; })}</div>;
}

/** Lo que vale acertar ahora mismo: baja con el reloj y se queda quieto al responder. */
function Vale({ r }: { r: RoomView }) {
  const t = r.turn!, q = t.question!;
  const now = () => speedPoints(t.worth, t.ms ?? ANSWER_MS * (1 - (r.paused ?? r.endsAt - serverNow()) / r.total), calm(q.text, q.options, t.difficulty!));
  const [n, setN] = useState(now);
  useEffect(() => { setN(now()); const id = setInterval(() => setN(now()), 150); return () => clearInterval(id); }, [r.endsAt, r.paused, t.ms, t.n]);
  return <b>{n}</b>;
}

/** El sorteo del turno. El título da el nombre en cuanto se para. */
function Sorteo({ r, mine }: { r: RoomView; mine: boolean }) {
  const [won, setWon] = useState(false);
  return <><h2 className={`titular ${won ? 'sale' : ''}`} key={String(won)}>{won ? (mine ? '¡Te toca!' : `¡${nameOf(r, r.turn!.targetId)}!`) : '¿A quién le toca?'}</h2><Wheel r={r} onWin={() => { ding(); setWon(true); }} /></>;
}

export function Stage({ r }: { r: RoomView }) {
  const t = r.turn;
  const m = r.move;
  const g = r.mini;
  const mine = !!r.me && t?.targetId === r.me;
  const target = nameOf(r, t?.targetId);
  const remote = r.tv && !!r.me;
  const [sent, setSent] = useState<string | null>(null);
  const key = `${r.phase}${t?.n}${m?.count}${g?.round}`;
  useEffect(() => setSent(null), [key]);
  useEffect(() => { if (mine && r.phase === 'answer') navigator.vibrate?.(200); if (mine && r.phase === 'difficulty') navigator.vibrate?.([90, 60, 90, 60, 240]); }, [mine, r.phase]);
  const waiting = r.phase === 'answer' ? t!.answer !== null : r.phase === 'stealAnswer' && t!.thiefAnswer !== null;
  useEffect(() => { if (waiting) drum(); }, [waiting]);
  const answer = (i: number) => { setSent(String(i)); act({ type: 'answer', value: i }); };

  switch (r.phase) {
    case 'spin':
      return remote
        ? <><div className="mira"><Ruleta big go={t?.n || 1} last={[7, 3900]} /></div><h2 className="titular">¿A quién le toca?</h2></>
        : <Sorteo r={r} mine={mine} />;

    case 'difficulty': {
      const p = byId(r, t!.targetId);
      return (
        <>
          <div className={`llamado ${mine ? 'mio' : ''}`}><span ref={pickUp}><Avatar r={r} p={p} /></span><h2>{mine ? '¡Te toca!' : `¡Le toca a ${target}!`}</h2></div>
          {p?.double && <p className="ficha"><i className="cell doble"><Figura k="doble" /></i>Vale el doble</p>}
          {p?.jail && <p className="ficha"><i className="cell carcel"><Figura k="carcel" /></i>Si falla, no tira</p>}
          <div className={`niveles ${mine ? '' : 'piensa'}`} aria-hidden={!mine}>
            {([1, 2, 3] as Difficulty[]).map((d) => (
              <button key={d} className={`nivel n${d}`} disabled={!mine || !t!.levels.includes(d)} onClick={() => { tap(); act({ type: 'difficulty', value: d }); }}>
                <b>{POINTS[d]}</b><span>{t!.levels.includes(d) ? DIFF_NAME[d] : 'Agotada'}</span><i>{Array.from({ length: d }, (_, i) => <u key={i} />)}</i>
              </button>
            ))}
          </div>
        </>
      );
    }

    case 'bet': {
      const missing = r.players.filter((p) => p.connected && !p.done && p.id !== t!.targetId).length;
      const label = <>{t!.category}<b>{t!.worth}</b></>;
      const bets = !!r.me && !mine;
      return (
        <>
          <Head r={r} id={t!.targetId} big={!t!.question}>{mine ? 'Están apostando por ti' : `¿La sabrá ${target}?`}</Head>
          {t!.question ? <Question q={t!.question} label={label} /> : <p className="tema suelto">{label}</p>}
          {bets && (
            <div className={`dupla ${t!.myBet !== null ? 'hecha' : ''}`}>
              <button className="btn verde" aria-pressed={t!.myBet === true} onClick={() => { tap(); act({ type: 'bet', value: true }); }}><Listo />La sabe</button>
              <button className="btn" aria-pressed={t!.myBet === false} onClick={() => { tap(); act({ type: 'bet', value: false }); }}><Cerrar />No la sabe</button>
            </div>
          )}
          {(!bets || t!.myBet !== null) && <Seats r={r} skip={t!.targetId} />}
          {!bets && <p className="susurro">{missing === 1 ? 'Falta 1' : `Faltan ${missing}`}</p>}
        </>
      );
    }

    case 'answer':
      return (
        <>
          <Head r={r} id={t!.targetId}>{waiting ? '¿Será…?' : mine ? '¡Responde!' : `Responde ${target}`}</Head>
          <Question q={t!.question!} label={<>{t!.category}<Vale r={r} /></>} pick={t!.answer ?? (sent ? Number(sent) : null)} onPick={mine && !sent && !waiting ? answer : undefined} />
        </>
      );

    case 'steal':
      return (
        <>
          <Head r={r} id={t!.targetId}>{t!.answer === null ? `${target} no llegó` : `${target} falló`}</Head>
          <Question q={t!.question!} wrong={t!.answer} />
          {r.me && !mine
            ? <button className="btn grande mango robar" onClick={() => act({ type: 'buzz' })}><span className="cell robo"><Figura k="robo" /></span><b>¡Robar!</b><small>+{POINTS[t!.difficulty!] / 2}<i />−50</small></button>
            : <h2 className="titular">{mine ? '¿Te la robarán?' : '¿Quién la roba?'}</h2>}
        </>
      );

    case 'stealAnswer': {
      const thief = t!.thiefId === r.me;
      return (
        <>
          <Head r={r} id={t!.thiefId}>{waiting ? '¿Será…?' : thief ? '¡Es tuya!' : `${nameOf(r, t!.thiefId)} la quiere`}</Head>
          <Question q={t!.question!} wrong={t!.answer} pick={t!.thiefAnswer ?? (sent ? Number(sent) : null)} onPick={thief && !sent && !waiting ? answer : undefined} />
        </>
      );
    }

    case 'reveal': {
      const stolen = !!t!.thiefId && t!.thiefAnswer === t!.question!.correct;
      const good = !!t!.targetRight || stolen;
      const fresh = r.best.answer?.n === t!.n && good;
      return (
        <>
          <Verdict good={good} points={t!.targetRight ? `+${t!.worth}` : stolen ? undefined : t!.thiefId ? '−50' : undefined}>
            {t!.targetRight ? `¡${target} la sabía!` : stolen ? `¡${nameOf(r, t!.thiefId)} la robó!` : t!.thiefId ? `${nameOf(r, t!.thiefId)} tampoco` : 'Nadie la sabía'}
          </Verdict>
          <Question q={t!.question!} pick={t!.thiefAnswer ?? t!.answer} wrong={t!.targetRight ? null : t!.answer} brief={!!r.me} />
          {r.me && good && t!.ms !== null && <p className={`ficha ${fresh ? 'record' : ''}`}><Crono />{fresh ? `¡Récord! ${secs(t!.ms)}` : secs(t!.ms)}</p>}
          <Bets r={r} />
        </>
      );
    }

    case 'roll': {
      const n = t!.targetRight ? 2 : 1;
      if (mine) return <><h2 className="titular">{m!.count > 0 ? '¡Dobles! Otra vez' : n > 1 ? 'Tira los dados' : 'Tira el dado'}</h2><Ahead r={r} dice={n} /><Throw values={n === 2 ? [5, 6] : [6]} go={() => act({ type: 'roll' })} /></>;
      return <><Head r={r} id={t!.targetId} big>{m!.count > 0 ? '¡Dobles! Otra vez' : `Tira ${target}`}</Head><Dice values={n === 2 ? [5, 6] : [6]} /></>;
    }
    case 'rolling':
      return <Dice values={m!.dice} rolling />;
    case 'moving':
      return <><Dice values={m!.dice} /><h2 className="titular">{target} avanza {m!.steps}</h2></>;
    case 'landed':
      return <><LandMark icon={m?.icon ?? 'pasos'} /><h2 className="titular chico">{m?.text}</h2></>;
    case 'pick': {
      const what = { robo: '¿A quién le robas 50?', cambio: '¿Con quién cambias?', duelo: '¿A quién retas?' }[m!.pick!];
      if (mine) return <><LandMark icon={m!.pick!} /><h2 className="titular">{what}</h2><People r={r} skipMe online={m!.pick === 'duelo'} onPick={(id) => act({ type: 'pick', id })} /></>;
      return <><LandMark icon={m!.pick!} /><h2 className="titular chico">{target} escoge…</h2></>;
    }

    case 'card':
      return <SurpriseCard r={r} />;
    case 'miniIntro': case 'miniShow': case 'miniAsk': case 'miniResult':
      return <Mini r={r} />;

    case 'finalBet':
      return (
        <>
          <div className="gloria"><Trofeo /></div>
          <h2 className="titular grande">La gran final</h2>
          <p className="tema suelto">{r.final!.category}</p>
          <FinalBet r={r} />
        </>
      );
    case 'finalAsk':
    case 'finalResult': {
      const f = r.final!;
      return (
        <>
          <Question q={f.question!} label={f.results ? f.category : <>Gran final<b>{f.category}</b></>} pick={f.mine} brief={!!r.me && !!f.results}
            onPick={r.phase === 'finalAsk' && r.me && f.mine === null ? (i) => act({ type: 'finalAnswer', value: i }) : undefined} />
          {f.results ? r.me && <Results r={r} rows={f.results.map((x) => ({ id: x.id, text: `${x.right ? '+' : '−'}${x.bet + x.bonus}`, win: x.right }))} /> : r.me && f.mine !== null && <Seats r={r} />}
        </>
      );
    }

    case 'tieIntro':
      return (
        <>
          <div className="empate">{r.tie!.ids.map((id) => <Avatar key={id} r={r} p={byId(r, id)} />)}</div>
          <h2 className="titular grande">¡Empate!</h2>
          <p className="susurro">{r.tie!.ids.includes(r.me ?? '') ? 'Gana quien acierte primero. Un solo intento.' : 'Se decide a muerte súbita'}</p>
        </>
      );
    case 'tieAsk':
    case 'tieResult': {
      const d = r.tie!;
      const over = r.phase === 'tieResult';
      const inside = d.ids.includes(r.me ?? '');
      return (
        <>
          <div className="empate">{d.ids.map((id) => <Avatar key={id} r={r} p={byId(r, id)} className={d.winner === id ? 'gano' : byId(r, id)?.done ? 'fuera' : ''} />)}</div>
          {over && <Verdict good={!!d.winner}>{d.winner ? `¡Gana ${nameOf(r, d.winner)}!` : d.round < d.total ? 'Nadie. ¡Va otra!' : 'Nadie acertó'}</Verdict>}
          <Question q={d.question!} label={<>Desempate<b>{d.round} de {d.total}</b></>} pick={d.mine} brief={!!r.me && over} onPick={!over && inside && d.mine === null ? (i) => act({ type: 'tieAnswer', value: i }) : undefined} />
          {!over && inside && d.mine !== null && <p className="susurro">Esa no era…</p>}
        </>
      );
    }
    default:
      return null;
  }
}
