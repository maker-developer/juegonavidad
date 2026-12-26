import { useEffect, useState, type CSSProperties, type ReactNode } from 'react';
import { DIFF_NAME, POINTS, type Difficulty, type QuestionView, type RoomView } from '../../shared/types.ts';
import { Mini, SurpriseCard } from './Minis.tsx';
import { act } from './net.ts';
import { drum } from './sound.ts';
import ave from './ave.svg';
import { Check, Dices, Timer, Trophy } from 'lucide-react';
import { Avatar, AWARD, brief, byId, Clock, Dice, fmt, LandMark, nameOf, ranked, Wheel } from './ui.tsx';

const LETTER = ['A', 'B', 'C', 'D'];

/** `brief`: ya se sabe la respuesta y hace falta sitio; quedan la correcta y las que alguien marcó. */
export function Question({ q, pick, onPick, wrong, label, brief }: {
  q: QuestionView; pick?: number | null; onPick?: (i: number) => void; wrong?: number | null; label?: string; brief?: boolean;
}) {
  return (
    <div className="qcard">
      {label !== '' && <p className="cat">{label ?? q.category}</p>}
      <h2 className="question">{q.text}</h2>
      <div className={`options ${q.options.every((o) => o.length < 17) ? 'short' : ''}`}>
        {q.options.map((o, i) => {
          const state = q.correct === i ? 'right' : wrong === i || (q.correct !== null && pick === i) ? 'wrong' : pick === i ? 'picked' : '';
          if (brief && !state) return null;
          return (
            <button key={i} className={`option ${state}`} disabled={!onPick || wrong === i} onClick={() => onPick?.(i)}>
              <b>{LETTER[i]}</b><span>{o}</span>
            </button>
          );
        })}
      </div>
    </div>
  );
}

/** Quién ya hizo lo suyo y a quién se espera. */
export const Seats = ({ r, skip }: { r: RoomView; skip?: string | null }) => (
  <div className="seats">
    {r.players.filter((p) => p.connected && p.id !== skip).map((p) => (
      <span key={p.id} className={p.done ? 'in' : ''}><Avatar r={r} p={p} />{p.done && <i><Check /></i>}</span>
    ))}
  </div>
);
const secs = (ms: number) => `${(ms / 1000).toFixed(2).replace('.', ',')} s`;

export const People = ({ r, onPick, skipMe, online }: { r: RoomView; onPick: (id: string) => void; skipMe?: boolean; online?: boolean }) => (
  <div className="people">
    {r.players.filter((p) => (!skipMe || p.id !== r.me) && (!online || p.connected)).map((p) => (
      <button key={p.id} onClick={() => onPick(p.id)}><Avatar r={r} p={p} /><span>{p.name}</span></button>
    ))}
  </div>
);

function Bets({ r }: { r: RoomView }) {
  const bets = Object.entries(r.turn!.bets ?? {});
  if (!bets.length) return null;
  const side = (v: boolean) => bets.filter(([, b]) => b === v).map(([id]) => <Avatar key={id} r={r} p={byId(r, id)} />);
  return (
    <div className="bets">
      <div><span>La sabía</span>{side(true)}</div>
      <div><span>No la sabía</span>{side(false)}</div>
    </div>
  );
}

/** Hasta dónde va pintada la barra. */
export const track = (v: number, min: number, max: number) => ({ '--v': `${((v - min) / (max - min || 1)) * 100}%` } as CSSProperties);

function FinalBet({ r }: { r: RoomView }) {
  const f = r.final!;
  const [v, setV] = useState(Math.min(f.maxBet, f.myBet ?? 100));
  if (!r.me) return <p>Cada quien decide cuánto arriesga en su móvil.</p>;
  if (f.myBet !== null) return <p className="big">Apostaste {f.myBet}. Faltan {r.players.filter((p) => p.connected && !p.done).length}…</p>;
  return (
    <div className="slider">
      <output>{v}</output>
      <input type="range" min={0} max={f.maxBet} step={10} value={v} style={track(v, 0, f.maxBet)} onChange={(e) => setV(Number(e.target.value))} aria-label="Tu apuesta" />
      <button className="btn" onClick={() => act({ type: 'finalBet', value: v })}>Apostar {v}</button>
    </div>
  );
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

  const head = (text: string) => (
    <div className="turnhead"><Avatar r={r} p={byId(r, t?.targetId)} /><span>{text}</span></div>
  );

  switch (r.phase) {
    case 'spin':
      return remote
        ? <><img className="solo-ave" src={ave} alt="" /><p className="big">¿A quién le toca?</p><p>Mira la ruleta en la TV</p></>
        : <><p className="cat">¿A quién le toca?</p><Wheel r={r}>{r.me && <img className="hub" src={ave} alt="" />}</Wheel></>;

    case 'difficulty':
      return (
        <>
          {r.me ? <div className={`star ${mine ? 'me' : ''}`}><Avatar r={r} p={byId(r, t!.targetId)} /><h2>{mine ? '¡Te toca!' : `¡Le toca a ${target}!`}</h2></div>
            : head(`¡Le toca a ${target}!`)}
          {byId(r, t!.targetId)?.double && <p className="note">Esta pregunta le vale el doble</p>}
          {byId(r, t!.targetId)?.jail && <p className="note">Está en la cárcel: si falla, no tira</p>}
          {mine ? (
            <div className="levels">
              {([1, 2, 3] as Difficulty[]).map((d) => (
                <button key={d} className={`level l${d}`} disabled={!t!.levels.includes(d)} onClick={() => act({ type: 'difficulty', value: d })}>
                  <b>{POINTS[d]}</b>{t!.levels.includes(d) ? DIFF_NAME[d] : 'Agotada'}
                </button>
              ))}
            </div>
          ) : <p>Está escogiendo la dificultad…</p>}
          <Clock r={r} />
        </>
      );

    case 'bet': {
      const missing = r.players.filter((p) => p.connected && !p.done && p.id !== t!.targetId).length;
      const info = `${t!.category} · ${DIFF_NAME[t!.difficulty!]} · ${t!.worth} puntos`;
      if (!t!.question) {
        return (
          <>
            {head(mine ? 'Están apostando por ti…' : `¿La sabrá ${target}?`)}
            <p className="cat">{info}</p>
            <p>{mine ? 'Tu pregunta sale en cuanto todos apuesten. Respira.' : 'Apuesten en sus móviles. ¡Sin decir la pregunta en voz alta!'}</p>
            {r.me ? <Seats r={r} skip={t!.targetId} /> : <div className="inbets">{r.players.filter((p) => p.done).map((p) => <Avatar key={p.id} r={r} p={p} />)}</div>}
            <p className="big">{missing === 1 ? 'Falta 1 apuesta' : `Faltan ${missing} apuestas`}</p>
            <Clock r={r} />
          </>
        );
      }
      return (
        <>
          {head(`Pregunta para ${target}`)}
          <Question q={t!.question} label={info} />
          {(t!.myBet === null || !r.me) && <p className="ask">¿{target} la sabe?</p>}
          <div className="duo">
            <button className={`btn yes ${t!.myBet === true ? 'on' : ''}`} onClick={() => act({ type: 'bet', value: true })}>La sabe</button>
            <button className={`btn no ${t!.myBet === false ? 'on' : ''}`} onClick={() => act({ type: 'bet', value: false })}>No la sabe</button>
          </div>
          {t!.myBet !== null && <Seats r={r} skip={t!.targetId} />}
          <Clock r={r} />
        </>
      );
    }

    case 'answer':
      return (
        <>
          {head(waiting ? '¿Será…?' : mine ? '¡Responde tú!' : `Responde ${target}`)}
          <Question q={t!.question!} pick={t!.answer ?? (sent ? Number(sent) : null)}
            onPick={mine && !sent && !waiting ? (i) => { setSent(String(i)); act({ type: 'answer', value: i }); } : undefined} />
          <div className={waiting ? 'hush' : 'live'}><Clock r={r} /></div>
        </>
      );

    case 'steal':
      return (
        <>
          {head(t!.answer === null ? `A ${target} se le acabó el tiempo` : `${target} falló`)}
          <Question q={t!.question!} wrong={t!.answer} />
          {r.me && !mine
            ? <button className="btn buzz" onClick={() => act({ type: 'buzz' })}>¡Robar! <small>+{POINTS[t!.difficulty!] / 2} o −50</small></button>
            : <p className="big">{mine ? 'A ver si alguien te la roba…' : '¿Quién la roba?'}</p>}
          <Clock r={r} />
        </>
      );

    case 'stealAnswer': {
      const thief = t!.thiefId === r.me;
      return (
        <>
          <div className="turnhead"><Avatar r={r} p={byId(r, t!.thiefId)} /><span>{waiting ? '¿Será…?' : thief ? '¡Es tuya! Responde' : `${nameOf(r, t!.thiefId)} quiere robarla`}</span></div>
          <Question q={t!.question!} wrong={t!.answer} pick={t!.thiefAnswer ?? (sent ? Number(sent) : null)}
            onPick={thief && !sent && !waiting ? (i) => { setSent(String(i)); act({ type: 'answer', value: i }); } : undefined} />
          <div className={waiting ? 'hush' : 'live'}><Clock r={r} /></div>
        </>
      );
    }

    case 'reveal': {
      const stolen = t!.thiefId && t!.thiefAnswer === t!.question!.correct;
      const title = t!.targetRight ? `¡${target} la sabía! +${t!.worth}`
        : stolen ? `¡${nameOf(r, t!.thiefId)} la robó!`
        : t!.thiefId ? `${nameOf(r, t!.thiefId)} tampoco la sabía: −50` : 'Nadie la sabía';
      const fresh = r.best.answer?.n === t!.n && (t!.targetRight || stolen);
      const bet = r.me && !mine ? t!.bets?.[r.me] : undefined;
      return (
        <>
          <p className={`verdict ${t!.targetRight || stolen ? 'good' : 'bad'}`}>{title}</p>
          <Question q={t!.question!} pick={t!.thiefAnswer ?? t!.answer} wrong={t!.targetRight ? null : t!.answer} />
          {r.me && (t!.ms !== null || bet !== undefined) && (
            <p className="chips">
              {t!.ms !== null && <span className={fresh ? 'record' : ''}><Timer />{fresh ? `¡Récord! ${secs(t!.ms)}` : secs(t!.ms)}</span>}
              {bet !== undefined && <span>{bet === t!.targetRight ? 'Ganaste la apuesta: +20' : 'Perdiste la apuesta'}</span>}
            </p>
          )}
          <Bets r={r} />
        </>
      );
    }

    case 'roll':
      return (
        <>
          {head(mine ? 'Tira los dados' : `Tira ${target}`)}
          <p>{m!.count > 0 ? '¡Dobles! Tira otra vez' : t!.targetRight ? 'Acertó: 2 dados' : 'Falló: 1 dado'}</p>
          {mine ? <button className="btn roll" onClick={() => act({ type: 'roll' })}><Dices /> ¡Tirar!</button>
            : <Dice values={t!.targetRight ? [6, 6] : [6]} rolling={false} />}
          <Clock r={r} />
        </>
      );
    case 'rolling':
      return <Dice values={m!.dice} rolling />;
    case 'moving':
      return <><Dice values={m!.dice} rolling={false} /><p className="big">{target} avanza {m!.steps}</p></>;
    case 'landed':
      return <><LandMark icon={m?.icon ?? 'pasos'} /><p className="big">{m?.text}</p></>;
    case 'pick':
      return (
        <>
          <p className="big">{mine
            ? { robo: '¿A quién le robas 50?', cambio: '¿Con quién cambias?', duelo: '¿A quién retas?' }[m!.pick!]
            : `${target} está escogiendo…`}</p>
          {!mine && <LandMark icon={m!.pick!} />}
          {mine && <People r={r} skipMe online={m!.pick === 'duelo'} onPick={(id) => act({ type: 'pick', id })} />}
          <Clock r={r} />
        </>
      );

    case 'card':
      return <SurpriseCard r={r} />;
    case 'miniIntro': case 'miniShow': case 'miniAsk': case 'miniResult':
      return <Mini r={r} />;

    case 'finalBet':
      return (
        <>
          <span className="mark estrella"><Trophy /></span>
          <h2 className="question">La gran final</h2>
          <p>Una última pregunta para todos, de <b>{r.final!.category}</b>. Si aciertas ganas lo que apuestes; si no, lo pierdes. Los tres primeros en acertar suman 15, 10 y 5 extra.</p>
          <FinalBet r={r} />
          <Clock r={r} />
        </>
      );
    case 'finalAsk':
    case 'finalResult': {
      const f = r.final!;
      return (
        <>
          <Question q={f.question!} label={`Gran final · ${f.category}`} pick={f.mine} brief={!!r.me && !!f.results}
            onPick={r.phase === 'finalAsk' && r.me && f.mine === null ? (i) => act({ type: 'finalAnswer', value: i }) : undefined} />
          {f.results ? (
            <div className="people static">
              {f.results.map((x) => (
                <div key={x.id} className={x.right ? 'win' : ''}><Avatar r={r} p={byId(r, x.id)} /><span>{r.me ? brief(r, byId(r, x.id)) : nameOf(r, x.id)}</span><b>{x.right ? '+' : '−'}{x.bet + x.bonus}</b></div>
              ))}
            </div>
          ) : <Clock r={r} />}
        </>
      );
    }

    case 'tieIntro': {
      const d = r.tie!;
      return (
        <>
          <div className="duel">{d.ids.map((id) => <Avatar key={id} r={r} p={byId(r, id)} />)}</div>
          <h2 className="question">¡Empate en el primer lugar!</h2>
          <p>{d.ids.includes(r.me ?? '') ? <b>¡Estás en el desempate! </b> : null}Gana la primera respuesta correcta. Cada quien tiene un solo intento por pregunta.</p>
        </>
      );
    }
    case 'tieAsk':
    case 'tieResult': {
      const d = r.tie!;
      const over = r.phase === 'tieResult';
      const inside = d.ids.includes(r.me ?? '');
      return (
        <>
          <div className="duel">{d.ids.map((id) => <Avatar key={id} r={r} p={byId(r, id)} className={d.winner === id ? 'won' : byId(r, id)?.done ? 'out' : ''} />)}</div>
          <Question q={d.question!} label={`Desempate · Pregunta ${d.round} de ${d.total}`} pick={d.mine}
            onPick={!over && inside && d.mine === null ? (i) => act({ type: 'tieAnswer', value: i }) : undefined} />
          {over ? <p className={`verdict ${d.winner ? 'good' : 'bad'}`}>{d.winner ? `¡${nameOf(r, d.winner)} gana el desempate!` : d.round < d.total ? 'Nadie acertó. ¡Va otra!' : 'Nadie acertó: decide lo hecho en la partida'}</p>
            : <>{inside && d.mine !== null && <p className="big">Esa no era…</p>}{r.me && !inside && <p>Juegan solo quienes empataron.</p>}<Clock r={r} /></>}
        </>
      );
    }
    default:
      return null;
  }
}

export function Podium({ r, children }: { r: RoomView; children?: ReactNode }) {
  const list = ranked(r);
  const top = [list[1], list[0], list[2]];
  return (
    <div className="podium">
      <div className="confetti" aria-hidden>
        {Array.from({ length: 44 }, (_, i) => (
          <i key={i} style={{ left: `${(i * 37) % 100}%`, animationDelay: `${(i % 11) * 0.35}s`, animationDuration: `${3 + (i % 5) * 0.6}s`, background: ['#d6293e', '#f2b01e', '#0b8f63', '#2f6fde'][i % 4] }} />
        ))}
      </div>
      <h1>¡Ganó {list[0]?.name}!</h1>
      <div className="steps">
        {top.map((p, i) => p && (
          <div key={p.id} className={`step s${[2, 1, 3][i]}`}>
            <Avatar r={r} p={p} /><b>{p.name}</b>{p.edge && <small className="edge">Desempate: {p.edge}</small>}<div><em>{p.place}</em><span>{fmt(p.score)}</span></div>
          </div>
        ))}
      </div>
      {list.length > 3 && (
        <ol className="rest" start={4}>{list.slice(3).map((p) => <li key={p.id}><em>{p.place}</em><Avatar r={r} p={p} /><span>{p.name}{p.edge && <small className="edge">Desempate: {p.edge}</small>}</span><b>{fmt(p.score)}</b></li>)}</ol>
      )}
      <div className="awards">
        {r.awards?.map((a) => (
          <div key={a.title}>{AWARD[a.icon]}<div><b>{a.title}: {nameOf(r, a.id)}</b><small>{a.detail}</small></div></div>
        ))}
      </div>
      {r.me && [r.best.answer, r.best.reflex].some((b) => byId(r, b?.id)) && (
        <p className="chips">
          {byId(r, r.best.answer?.id) && <span className="record"><Timer />Respuesta más rápida: {nameOf(r, r.best.answer!.id)}, {secs(r.best.answer!.ms)}</span>}
          {byId(r, r.best.reflex?.id) && <span className="record"><Timer />Mejores reflejos: {nameOf(r, r.best.reflex!.id)}, {secs(r.best.reflex!.ms)}</span>}
        </p>
      )}
      {children}
      {r.me === r.hostId && <button className="btn again" onClick={() => act({ type: 'again' })}>Jugar otra vez</button>}
    </div>
  );
}
