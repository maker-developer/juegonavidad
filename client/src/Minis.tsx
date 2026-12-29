import { useEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react';
import type { MiniKind, MiniView, RoomView } from '../../shared/types.ts';
import { Mas } from './Iconos.tsx';
import { CardArt, Menos } from './IconosJuego.tsx';
import { Emo } from './Emociones.tsx';
import { photo } from './Horno.tsx';
import { act } from './net.ts';
import { tap, tick } from './sound.ts';
import { People, Question, Results, Seats, Tema, track, Verdict } from './Stage.tsx';
import { LandMark } from './Tablero.tsx';
import { Avatar, brief, byId, nameOf, secs } from './ui.tsx';

export const MINI_NAME: Record<MiniKind, string> = {
  relampago: 'Relámpago', probable: '¿Quién es más probable?', reflejos: 'Reflejos', ojimetro: 'A ojo',
  bomba: 'La bomba', memoria: 'Ojo vivo', minoria: 'Gana la minoría', duelo: '¡Duelo!',
};
/** Una frase por juego: lo demás se entiende jugando. */
const HOW: Record<MiniKind, string> = {
  relampago: '5 preguntas. Mientras más rápido, más puntos.',
  probable: 'Vota. Si coincides con la mayoría, +30.',
  reflejos: 'Toca cuando se ponga verde. Ni antes.',
  ojimetro: 'Gana quien más se acerque.',
  bomba: 'Resuelve la cuenta y pásala. Si explota, −80.',
  memoria: 'Miren bien: los dibujos desaparecen.',
  minoria: 'Escoge una. Ganan 40 quienes sean menos.',
  duelo: 'Quien acierte primero gana 100.',
};
const num = (n: number) => n.toLocaleString('es');

/** La carta entra de espaldas y se voltea. */
export const SurpriseCard = ({ r }: { r: RoomView }) => {
  const c = r.move!.card!;
  return (
    <div className="carta">
      <div className="dorso"><i>?</i></div>
      <div className="anverso"><span><CardArt id={c.id} /></span><h2>{c.title}</h2><p>{c.text}</p></div>
    </div>
  );
};

/** Dos personas frente a frente. Debajo, quienes apoyan a cada una. */
const Versus = ({ r, g, pick }: { r: RoomView; g: MiniView; pick?: (id: string) => void }) => {
  const [a, b] = g.duel!;
  const side = (id: string) => {
    const p = byId(r, id);
    const inside = <><Avatar r={r} p={p} /><b>{brief(r, p)}</b>{g.backs && <span className="hinchas">{Object.entries(g.backs).filter(([, to]) => to === id).map(([k]) => <Avatar key={k} r={r} p={byId(r, k)} />)}</span>}</>;
    const look = `${g.winners.length ? (g.winners.includes(id) ? 'gano' : 'fuera') : ''} ${g.mine === id ? 'mia' : ''}`;
    return pick ? <button className={look} style={{ '--c': p?.color } as CSSProperties} onClick={() => { tap(); pick(id); }}>{inside}</button> : <div className={look} style={{ '--c': p?.color } as CSSProperties}>{inside}</div>;
  };
  return <div className={`frente-a-frente ${g.mine !== null && !g.winners.length ? 'hecha' : ''}`}>{side(a)}<i>VS</i>{side(b)}</div>;
};

/** El botón gigante de los reflejos: espera violeta y se enciende verde. Las fotos se cambian de golpe, ya abiertas: aquí cada milésima cuenta. */
const Boton = ({ go, down, children }: { go: boolean; down?: boolean; children: ReactNode }) => (
  <span className={photo('boton_ya') ? `cupula ${go && down ? 'hundida' : ''}` : ''}>{photo('boton_ya') && (['espera', 'ya', 'dado'] as const).map((k) => <img key={k} src={photo(`boton_${k}`)} alt="" draggable={false} decoding="sync" data-ve={k === (!go ? 'espera' : down ? 'dado' : 'ya') || undefined} />)}<b>{children}</b></span>
);

/** El tiempo se mide en cada móvil desde que se pinta de verde: el wifi lento no perjudica. Se toca en cualquier parte. */
function Reflex({ go, mine }: { go: boolean; mine: MiniView['mine'] }) {
  const [down, press] = useState(false);
  const t0 = useRef(0);
  useEffect(() => {
    const f = requestAnimationFrame(() => { t0.current = performance.now(); });
    return () => cancelAnimationFrame(f);
  }, []);
  if (mine !== null) return <><p className="cifra">{Number(mine) < 0 ? '−20' : num(Number(mine))}</p><h2 className="titular">{Number(mine) < 0 ? '¡Te adelantaste!' : 'milésimas'}</h2></>;
  const hit = () => act({ type: 'mini', value: go && t0.current ? Math.round(performance.now() - t0.current) : -1 });
  return <button className={`pulsador ${go ? 'verde' : ''}`} onPointerDown={() => { press(true); hit(); }}><Boton go={go} down={down}>{go ? '¡YA!' : 'Espera'}</Boton></button>;
}

function Guess({ g }: { g: MiniView }) {
  const { min, max, step, unit } = g.range!;
  const [v, setV] = useState(Math.round((min + max) / 2 / step) * step);
  const move = (d: number) => { tap(); setV((x) => Math.min(max, Math.max(min, x + d))); };
  return (
    <>
      <div className="deslizador">
        <div className="ajuste"><button aria-label="Menos" onClick={() => move(-step)}><Menos /></button><output>{num(v)}<small>{unit}</small></output><button aria-label="Más" onClick={() => move(step)}><Mas /></button></div>
        <input type="range" min={min} max={max} step={step} value={v} style={track(v, min, max)} onChange={(e) => setV(Number(e.target.value))} aria-label="Tu respuesta" />
      </div>
      <button className="btn grande" onClick={() => { tap(); act({ type: 'mini', value: v }); }}>Digo {num(v)}</button>
    </>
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
      <div className="bomba-de"><LandMark icon="bomba" /><Avatar r={r} p={byId(r, g.holder)} /></div>
      <h2 className="titular">{mine ? '¡La tienes tú!' : `La tiene ${nameOf(r, g.holder)}`}</h2>
      <div className="numeros"><Question q={g.question!} label="" pick={sent} onPick={mine && sent === null ? (i) => { setSent(i); act({ type: 'mini', value: i }); } : undefined} /></div>
    </>
  );
}

/** Quiénes acertaron: sus fotos valen más que una lista de nombres. */
const Winners = ({ r, ids }: { r: RoomView; ids: string[] }) => (ids.length ? <div className="acertaron">{ids.map((id) => <Avatar key={id} r={r} p={byId(r, id)} />)}</div> : <p className="susurro">Nadie acertó</p>);

export function Mini({ r }: { r: RoomView }) {
  const g = r.mini!;
  const over = r.phase === 'miniResult';
  const vote = (value: number | string) => act({ type: 'mini', value });
  const open = !!r.me && g.mine === null && !over;
  const label = <>{MINI_NAME[g.kind]}{g.total > 1 && <b>{g.round} de {g.total}</b>}</>;
  const votes = Object.entries(g.votes ?? {});

  if (r.phase === 'miniIntro') {
    return (
      <>
        {g.sudden && !g.duel && <p className="tema suelto">¡De repente…!</p>}
        {!g.duel && <LandMark icon={g.kind} />}
        <h2 className="titular grande">{MINI_NAME[g.kind]}</h2>
        {g.duel && <Versus r={r} g={g} />}
        <p className="susurro">{HOW[g.kind]}</p>
      </>
    );
  }

  switch (g.kind) {
    case 'relampago':
      return (
        <>
          <Question q={g.question!} label={<>{g.question!.category}<b>{g.round} de {g.total}</b></>} pick={g.mine as number | null} onPick={open ? vote : undefined} />
          {over ? <Winners r={r} ids={g.winners} /> : g.mine !== null && <Seats r={r} />}
        </>
      );

    case 'memoria':
      if (g.grid) return <><p className="tema suelto">{label}</p><h2 className="titular">Miren bien…</h2><div className="dibujos">{g.grid.map((s, i) => <span key={i}><Emo e={s} /></span>)}</div></>;
      return (
        <>
          <div className={g.question!.options.every((o) => /^\d+$/.test(o)) ? 'numeros' : 'numeros figuras'}><Question q={g.question!} label={label} pick={g.mine as number | null} onPick={open ? vote : undefined} /></div>
          {over ? <Winners r={r} ids={g.winners} /> : g.mine !== null && <Seats r={r} />}
        </>
      );

    case 'probable': {
      const count = (id: string) => votes.filter(([, v]) => v === id).length;
      return (
        <>
          <div className="enunciado"><Tema>{g.total > 1 ? `${g.round} de ${g.total}` : 'Votación'}</Tema><h2>¿Quién es más probable que {g.prompt}?</h2></div>
          {over ? <Results r={r} rows={r.players.filter((p) => count(p.id)).sort((a, b) => count(b.id) - count(a.id)).map((p) => ({ id: p.id, text: String(count(p.id)), win: g.winners.includes(p.id) }))} />
            : open ? <People r={r} onPick={vote} /> : <>{r.me && <div className="voto"><Avatar r={r} p={byId(r, String(g.mine))} /><b>{nameOf(r, String(g.mine))}</b></div>}<Seats r={r} /></>}
        </>
      );
    }

    case 'minoria':
      return (
        <>
          <p className="tema suelto">{label}</p>
          <h2 className="titular">¿Qué prefieres?</h2>
          <div className={`dilema ${g.mine !== null && !over ? 'hecha' : ''}`} style={{ '--l': Math.max(...g.question!.options.join(' ').split(' ').map((w) => w.length)) } as CSSProperties}>
            {g.question!.options.map((o, i) => {
              const side = votes.filter(([, v]) => v === i).map(([id]) => id);
              const won = over && g.winners.length > 0 && side.includes(g.winners[0]);
              return <button key={i} disabled={!open} className={`${g.mine === i ? 'mia' : ''} ${won ? 'gano' : over ? 'fuera' : ''}`} onClick={() => { tap(); vote(i); }}><b>{o}</b>{over && <span className="hinchas">{side.map((id) => <Avatar key={id} r={r} p={byId(r, id)} />)}</span>}</button>;
            })}
            <i>o</i>
          </div>
          {over ? <p className="susurro">{g.winners.length ? '+40 para la minoría' : 'Sin minoría: no gana nadie'}</p> : g.mine !== null && <Seats r={r} />}
        </>
      );

    case 'reflejos': {
      if (over) {
        const rows = [...votes].sort((a, b) => (Number(a[1]) < 0 ? 1e9 : Number(a[1])) - (Number(b[1]) < 0 ? 1e9 : Number(b[1])));
        return (
          <>
            {g.winners.length ? <Verdict good points={secs(Number(g.votes?.[g.winners[0]] ?? 0))}>¡{nameOf(r, g.winners[0])}, qué reflejos!</Verdict> : <Verdict good={false}>Nadie tocó a tiempo</Verdict>}
            <Results r={r} rows={rows.map(([id, v]) => ({ id, text: Number(v) < 0 ? 'Antes' : secs(Number(v)), win: g.winners.includes(id) }))} />
          </>
        );
      }
      const go = r.phase === 'miniAsk';
      return r.me ? <Reflex go={go} mine={g.mine} /> : <div className={`pulsador ${go ? 'verde' : ''}`}><Boton go={go}>{go ? '¡YA!' : 'Esperen'}</Boton></div>;
    }

    case 'ojimetro':
      return (
        <>
          <div className="enunciado"><Tema>{label}</Tema><h2>{g.prompt}</h2></div>
          {over ? (
            <>
              <p className="cifra">{num(g.range!.answer!)}<small>{g.range!.unit}</small></p>
              <Results r={r} rows={[...votes].sort((a, b) => Math.abs(Number(a[1]) - g.range!.answer!) - Math.abs(Number(b[1]) - g.range!.answer!)).map(([id, v]) => ({ id, text: num(Number(v)), win: g.winners.includes(id) }))} />
            </>
          ) : open ? <Guess g={g} /> : <>{r.me && <p className="cifra">{num(Number(g.mine))}<small>{g.range!.unit}</small></p>}<Seats r={r} /></>}
        </>
      );

    case 'bomba':
      if (!over) return <Bomb r={r} g={g} />;
      return <><div className="bomba-de pum"><LandMark icon="bomba" /><Avatar r={r} p={byId(r, g.holder)} /></div><Verdict good={false} points="−80">¡Bum, {nameOf(r, g.holder)}!</Verdict><p className="susurro">+20 para los demás</p></>;

    case 'duelo': {
      const inside = !!r.me && g.duel!.includes(r.me);
      if (r.phase === 'miniShow') {
        return (
          <>
            <h2 className="titular">{inside ? '¡Prepárate!' : '¿Quién ganará?'}</h2>
            <Versus r={r} g={g} pick={r.me && !inside && g.mine === null ? vote : undefined} />
            {!inside && r.me ? <p className="susurro">Si aciertas, +20</p> : <Seats r={r} skip={r.me} />}
          </>
        );
      }
      return (
        <>
          {over && <Verdict good={!!g.winners.length} points={g.winners.length ? '+100' : undefined}>{g.winners.length ? `¡Gana ${nameOf(r, g.winners[0])}!` : g.round < g.total ? 'Nadie. ¡Va otra!' : 'Quedan en tablas'}</Verdict>}
          <Versus r={r} g={over ? g : { ...g, backs: null }} />
          <Question q={g.question!} pick={inside ? g.mine as number | null : null} brief={!!r.me && over} onPick={inside && open ? vote : undefined} />
        </>
      );
    }
  }
}
