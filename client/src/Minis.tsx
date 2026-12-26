import { ArrowDownUp, Cake, CarTaxiFront, Coins, HandCoins, Minus, PiggyBank, Plus, Shuffle, Waves } from 'lucide-react';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import type { CardId, MiniKind, MiniView, RoomView } from '../../shared/types.ts';
import { act } from './net.ts';
import { tick } from './sound.ts';
import { People, Question, Seats, track } from './Stage.tsx';
import { ART } from './tiles.tsx';
import { Avatar, brief, byId, Clock, LandMark, nameOf, names } from './ui.tsx';

export const MINI_NAME: Record<MiniKind, string> = {
  relampago: 'Relámpago', probable: '¿Quién es más probable que…?', reflejos: '¡Reflejos!', ojimetro: 'A ojo',
  bomba: '¡La bomba!', memoria: 'Ojo vivo', minoria: 'La minoría gana', duelo: '¡Duelo!',
};
const HOW: Record<MiniKind, string> = {
  relampago: '5 preguntas para todos. Mientras más rápido, más puntos.',
  probable: 'Voten por alguien. Si votas con la mayoría, ganas 30.',
  reflejos: 'Cuando el móvil se ponga verde, toca. Si te adelantas, pierdes 20.',
  ojimetro: 'La respuesta es un número. Gana quien más se acerque.',
  bomba: 'Resuelve la cuenta para pasarla. A quien le explote pierde 80.',
  memoria: 'Miren bien los dibujos, que van a desaparecer.',
  minoria: 'Escoge una de las dos. Ganan 40 quienes estén en el grupo más pequeño.',
  duelo: 'Gana 100 quien acierte primero, y se los quita al otro.',
};
const CARD_ART: Record<CardId, ReactNode> = {
  lluvia: <Coins />, robin: <ArrowDownUp />, terremoto: <Shuffle />, marea: <Waves />, taxi: <CarTaxiFront />,
  escudos: ART.escudo, cumple: <Cake />, invita: <HandCoins />, bote: <PiggyBank />, fiesta: ART.fiesta,
};
const num = (n: number) => n.toLocaleString('es');

/** La carta entra de espaldas y se voltea. */
export const SurpriseCard = ({ r }: { r: RoomView }) => {
  const c = r.move!.card!;
  return (
    <div className="flip">
      <div className="back">{ART.sorpresa}</div>
      <div className="front"><span>{CARD_ART[c.id]}</span><b>{c.title}</b><p>{c.text}</p></div>
    </div>
  );
};

const Versus = ({ r, g }: { r: RoomView; g: MiniView }) => {
  const [a, b] = g.duel!;
  const side = (id: string) => (
    <div className={g.winners.length ? (g.winners.includes(id) ? 'won' : 'out') : ''}>
      <Avatar r={r} p={byId(r, id)} /><b>{nameOf(r, id)}</b>
      {g.backs && <span className="fans">{Object.entries(g.backs).filter(([, to]) => to === id).map(([k]) => <Avatar key={k} r={r} p={byId(r, k)} />)}</span>}
    </div>
  );
  return <div className="versus">{side(a)}<i>VS</i>{side(b)}</div>;
};

/** El tiempo se mide en cada móvil desde que se pinta de verde: el wifi lento no perjudica. */
function Reflex({ go, mine }: { go: boolean; mine: MiniView['mine'] }) {
  const t0 = useRef(0);
  useEffect(() => {
    const f = requestAnimationFrame(() => { t0.current = performance.now(); });
    return () => cancelAnimationFrame(f);
  }, []);
  if (mine !== null) return <p className="big">{Number(mine) < 0 ? '¡Te adelantaste! −20' : `${num(Number(mine))} milésimas`}</p>;
  const tap = () => act({ type: 'mini', value: go && t0.current ? Math.round(performance.now() - t0.current) : -1 });
  return <button className={`reflex ${go ? 'go' : ''}`} onPointerDown={tap}>{go ? '¡YA!' : 'Espera…'}</button>;
}

function Guess({ g }: { g: MiniView }) {
  const { min, max, step, unit } = g.range!;
  const [v, setV] = useState(Math.round((min + max) / 2 / step) * step);
  const move = (d: number) => setV((x) => Math.min(max, Math.max(min, x + d)));
  return (
    <div className="slider guess">
      <div>
        <button aria-label="Menos" onClick={() => move(-step)}><Minus /></button>
        <output>{num(v)}<small>{unit}</small></output>
        <button aria-label="Más" onClick={() => move(step)}><Plus /></button>
      </div>
      <input type="range" min={min} max={max} step={step} value={v} style={track(v, min, max)} onChange={(e) => setV(Number(e.target.value))} aria-label="Tu respuesta" />
      <button className="btn" onClick={() => act({ type: 'mini', value: v })}>Digo {num(v)}</button>
    </div>
  );
}

function Bomb({ r, g }: { r: RoomView; g: MiniView }) {
  const [sent, setSent] = useState<number | null>(null);
  const mine = r.me === g.holder;
  useEffect(() => {
    if (mine) navigator.vibrate?.([120, 60, 120]);
    const t = setInterval(tick, 480);
    return () => clearInterval(t);
  }, [mine]);
  return (
    <>
      <div className="bomb"><LandMark icon="bomba" /><Avatar r={r} p={byId(r, g.holder)} /></div>
      <p className="big">{mine ? '¡La tienes tú! Resuelve y pásala' : `La tiene ${nameOf(r, g.holder)}`}</p>
      <div className="bigq"><Question q={g.question!} label="" pick={sent} onPick={mine && sent === null ? (i) => { setSent(i); act({ type: 'mini', value: i }); } : undefined} /></div>
    </>
  );
}

const Score = ({ r, rows }: { r: RoomView; rows: { id: string; text: string; win?: boolean }[] }) => (
  <div className="people static">
    {rows.map((x) => <div key={x.id} className={x.win ? 'win' : ''}><Avatar r={r} p={byId(r, x.id)} /><span>{r.me ? brief(r, byId(r, x.id)) : nameOf(r, x.id)}</span><b>{x.text}</b></div>)}
  </div>
);

export function Mini({ r }: { r: RoomView }) {
  const g = r.mini!;
  const over = r.phase === 'miniResult';
  const vote = (value: number | string) => act({ type: 'mini', value });
  const open = !!r.me && g.mine === null && !over;
  const label = `${MINI_NAME[g.kind]} · ${g.round} de ${g.total}`;
  const votes = Object.entries(g.votes ?? {});

  if (r.phase === 'miniIntro') {
    return (
      <>
        {g.sudden && <p className="cat">¡De repente…!</p>}
        {!g.duel && <LandMark icon={g.kind} />}
        <h2 className="question">{MINI_NAME[g.kind]}</h2>
        {g.duel && <Versus r={r} g={g} />}
        <p>{HOW[g.kind]}</p>
      </>
    );
  }

  switch (g.kind) {
    case 'relampago':
      return (
        <>
          <Question q={g.question!} label={`${label} · ${g.question!.category}`} pick={g.mine as number | null} onPick={open ? vote : undefined} />
          {over ? <p className="note">{g.winners.length ? `Acertaron: ${names(r, g.winners)}` : 'Nadie acertó'}</p> : <Clock r={r} />}
        </>
      );

    case 'memoria':
      if (g.grid) {
        return (
          <>
            <p className="cat">{label}</p>
            <h2 className="question">Miren bien…</h2>
            <div className="memo">{g.grid.map((s, i) => <span key={i}>{s}</span>)}</div>
            <Clock r={r} />
          </>
        );
      }
      return (
        <div className={`bigq ${g.question!.options.every((o) => /^\d+$/.test(o)) ? '' : 'pics'}`}>
          <Question q={g.question!} label={label} pick={g.mine as number | null} onPick={open ? vote : undefined} />
          {over ? <p className="note">{g.winners.length ? `Acertaron: ${names(r, g.winners)}` : 'Nadie acertó'}</p> : <Clock r={r} />}
        </div>
      );

    case 'probable': {
      const count = (id: string) => votes.filter(([, v]) => v === id).length;
      return (
        <>
          <p className="cat">Votación {g.round} de {g.total}</p>
          <h2 className="question prompt">¿Quién es más probable que {g.prompt}?</h2>
          {over ? <Score r={r} rows={r.players.filter((p) => count(p.id)).sort((a, b) => count(b.id) - count(a.id))
            .map((p) => ({ id: p.id, text: String(count(p.id)), win: g.winners.includes(p.id) }))} />
            : open ? <People r={r} onPick={vote} /> : <><p className="big">{r.me ? `Votaste por ${nameOf(r, String(g.mine))}` : 'Voten en sus móviles'}</p>{r.me && <Seats r={r} />}</>}
          {!over && <Clock r={r} />}
        </>
      );
    }

    case 'minoria':
      return (
        <>
          <p className="cat">{label}</p>
          <h2 className="question">¿Qué prefieres?</h2>
          <div className="either">
            {g.question!.options.map((o, i) => {
              const side = votes.filter(([, v]) => v === i).map(([id]) => id);
              const won = over && g.winners.length > 0 && side.includes(g.winners[0]);
              return (
                <button key={i} disabled={!open} className={`${g.mine === i ? 'on' : ''} ${won ? 'won' : ''}`} onClick={() => vote(i)}>
                  <b>{o}</b>{over && <span className="fans">{side.map((id) => <Avatar key={id} r={r} p={byId(r, id)} />)}</span>}
                </button>
              );
            })}
          </div>
          {over ? <p className="big">{g.winners.length ? `Gana la minoría: +40 para ${names(r, g.winners)}` : 'Sin minoría: no gana nadie'}</p>
            : <>{g.mine !== null && <Seats r={r} />}<Clock r={r} /></>}
        </>
      );

    case 'reflejos': {
      if (over) {
        const rows = [...votes].sort((a, b) => (Number(a[1]) < 0 ? 1e9 : Number(a[1])) - (Number(b[1]) < 0 ? 1e9 : Number(b[1])));
        return (
          <>
            <p className="cat">{label}</p>
            <h2 className="question">{g.winners.length ? `¡${nameOf(r, g.winners[0])} fue más rápido que nadie!` : 'Nadie tocó a tiempo'}</h2>
            <Score r={r} rows={rows.map(([id, v]) => ({ id, text: Number(v) < 0 ? 'Se adelantó' : `${(Number(v) / 1000).toFixed(2).replace('.', ',')} s`, win: g.winners.includes(id) }))} />
          </>
        );
      }
      const go = r.phase === 'miniAsk';
      return (
        <>
          <p className="cat">{label}</p>
          {r.me ? <Reflex go={go} mine={g.mine} /> : <div className={`reflex ${go ? 'go' : ''}`}>{go ? '¡YA!' : 'Esperen…'}</div>}
        </>
      );
    }

    case 'ojimetro':
      return (
        <>
          <p className="cat">{label}</p>
          <h2 className="question prompt">{g.prompt}</h2>
          {over ? (
            <>
              <p className="answer">{num(g.range!.answer!)} <small>{g.range!.unit}</small></p>
              <Score r={r} rows={[...votes].sort((a, b) => Math.abs(Number(a[1]) - g.range!.answer!) - Math.abs(Number(b[1]) - g.range!.answer!))
                .map(([id, v]) => ({ id, text: num(Number(v)), win: g.winners.includes(id) }))} />
            </>
          ) : (
            <>
              {open ? <Guess g={g} /> : <><p className="big">{r.me ? `Dijiste ${num(Number(g.mine))}` : 'Pongan su número en el móvil'}</p>{r.me && <Seats r={r} />}</>}
              <Clock r={r} />
            </>
          )}
        </>
      );

    case 'bomba':
      if (over) {
        return (
          <>
            <div className="bomb boom"><LandMark icon="bomba" /><Avatar r={r} p={byId(r, g.holder)} /></div>
            <p className="verdict bad">¡Bum! Le explotó a {nameOf(r, g.holder)}: −80</p>
            <p className="big">+20 para los demás</p>
          </>
        );
      }
      return <Bomb r={r} g={g} />;

    case 'duelo': {
      const inside = !!r.me && g.duel!.includes(r.me);
      if (r.phase === 'miniShow') {
        return (
          <>
            <p className="cat">{inside ? 'Los demás están apoyando a alguien' : '¿Quién ganará? Si aciertas, +20'}</p>
            <Versus r={r} g={g} />
            {r.me && !inside
              ? <div className="duo">{g.duel!.map((id) => <button key={id} className={`btn ${g.mine === id ? 'on' : ''}`} onClick={() => vote(id)}>{nameOf(r, id)}</button>)}</div>
              : <p className="big">{inside ? '¡Prepárate! Es a quien acierte primero' : 'Apoyen desde sus móviles'}</p>}
            <Clock r={r} />
          </>
        );
      }
      return (
        <>
          {over && <p className={`verdict ${g.winners.length ? 'good' : 'bad'}`}>{g.winners.length ? `¡${nameOf(r, g.winners[0])} gana el duelo! +100` : g.round < g.total ? 'Nadie acertó. ¡Va otra!' : 'Nadie acertó: quedan en tablas'}</p>}
          <Versus r={r} g={over ? g : { ...g, backs: null }} />
          <Question q={g.question!} label={`Duelo · ${g.question!.category}`} pick={inside ? g.mine as number | null : null} onPick={inside && open ? vote : undefined} />
          {!over && <Clock r={r} />}
        </>
      );
    }
  }
}
