import { useEffect, type ReactNode } from 'react';
import { EnPausa, SeFue } from './Ausencias.tsx';
import { Abecedario, Apunte, BastaStage, Subita } from './Basta.tsx';
import { Cuadrado } from './Cuadrado.tsx';
import { Parchis } from './Parchis.tsx';
import { Domino } from './Domino.tsx';
import { Duelo } from './Duelo.tsx';
import { GESTOS } from './Gestos.tsx';
import { ImpostorStage, Vitrina } from './Impostor.tsx';
import { warmAbc, warmCup } from './cubilete.ts';
import { trickle } from './Horno.tsx';
import { warmWheel } from './Rueda.tsx';
import { THEME_ICONS } from '../../shared/impostor.ts';
import type { RoomView } from '../../shared/types.ts';
import { Fit, Phone, toneOf } from './Phone.tsx';
import { Backdrop, isDark, TONES } from './Fondo.tsx';
import { Burst, Grada, Splash } from './fx.tsx';
import { Clock, Ranking, Tiempo, timed } from './Marcador.tsx';
import { Menu } from './Menu.tsx';
import { Podio, PodioTv } from './Podio.tsx';
import { play } from './sound.ts';
import { Stage } from './Stage.tsx';
import { Board } from './Tablero.tsx';
import { Clave, crew, enMano } from './ui.tsx';
import './juego.css';

/** La TV: el tablero rodea la pantalla. En el centro, lo que pasa; a la derecha, el ranking. */
function Tele({ r, stage, cheer, children }: { r: RoomView; stage: ReactNode; cheer: ReactNode; children?: ReactNode }) {
  const tone = toneOf(r);
  const Marco = r.basta ? Abecedario : r.impostor ? Vitrina : Board;
  return (
    <main className="tvgame piel">
      <Backdrop tone="anil" bar="#17113a" />
      <Marco r={r} wide>
        <section className={`foro ${isDark(tone) ? 'oscura' : 'clara'}`} style={{ backgroundColor: TONES[tone] }}>
          {timed(r) ? <Clock r={r} /> : r.impostor?.theme && <i className="sin-reloj" />}
          {r.impostor?.theme ? <div className="escenario de-mesa">{stage}</div> : <Fit>{stage}</Fit>}
        </section>
        <aside>
          <header><Clave code={r.code} /><Menu r={r} /></header>
          <Tiempo r={r} />
          <Ranking r={r} tv />
        </aside>
      </Marco>
      {cheer}
      <Splash r={r} />
      <Grada r={r} tv />
      {children}
    </main>
  );
}

/** Las fotos grandes que pueden salir en cualquier momento, y las de momentos que se ven venir. */
const SOON = 'espadas antifaz_claro vuelta rayo reflejos diana bomba memoria minoria probable lluvia taxi terremoto robin marea cumple invita escudo fiesta bote'.split(' ').map((k) => `${k}-g`);
const MEMO = 'manzana lucero dado pez luna llave inflable limon'.split(' ').map((k) => `${k}-g`);
const BASTA = 'etiqueta huella lugar pizza paraguas sorpresa basta crono'.split(' ').flatMap((k) => [k, `${k}-g`]);
const SPY = ['impostor', 'impostor-g', 'lupa', 'micro', 'micro_no', ...THEME_ICONS];
const ENDING = [1, 2, 3].flatMap((n) => [`peana${n}-tapa`, `peana${n}-cuerpo`, `peana${n}-pie`, `medalla${n}-g`]);

export function Game({ r }: { r: RoomView }) {
  // Estos no usan ni los dados ni la ruleta.
  const basta = !!r.basta, spy = !!r.impostor || !!r.domino || !!r.cuadrado || !!r.duelo, ludo = !!r.parchis;
  useEffect(() => { if (spy) return; void warmCup(); if (basta) void warmAbc(); }, [basta, spy]);
  useEffect(() => { if (!basta && !spy && !ludo && (!r.tv || !r.me)) void warmWheel(r); }, [crew(r), r.tv, basta]);
  useEffect(() => { const t = setTimeout(() => void trickle(r.domino || r.duelo || ludo ? [] : r.cuadrado ? [...GESTOS, 'tijera', 'cuadrado'] : spy ? SPY : basta ? BASTA : ['boton_espera', 'boton_ya', ...SOON]), basta ? 600 : 5000); return () => clearTimeout(t); }, [basta]);
  const next = r.mini?.kind === 'memoria' ? MEMO : /^(final|tie|sudden)/.test(r.phase) || (r.basta?.double && r.phase === 'check') || (r.impostor?.double && r.phase === 'vote') ? ENDING : null;
  useEffect(() => { if (next) void trickle(next); }, [next]);
  const key = `${r.phase}-${r.turn?.n}-${r.move?.count}-${r.mini?.round}-${r.mini?.step}-${r.tie?.round}-${r.final?.question?.text}-${r.basta?.key}-${r.basta?.at}-${r.basta?.sudden?.round}-${r.impostor?.key}-${r.impostor?.speaker}-${r.impostor?.lap}-${r.domino?.key}-${r.domino?.n}-${r.domino?.turn}-${r.cuadrado?.key}-${r.parchis?.key}-${r.parchis?.turn}-${r.duelo?.key}`;
  useEffect(() => {
    play(r);
    scrollTo(0, 0);
  }, [key]);
  if (r.phase === 'podium') return enMano(r) ? <Podio r={r} menu={<Menu r={r} />} /> : <PodioTv r={r} menu={<Menu r={r} />} />;
  const t = r.turn;
  const cheer = r.phase === 'reveal' && t && (t.targetRight || (t.thiefId && t.thiefAnswer === t.question?.correct)) ? <Burst key={t.n} />
    : r.phase === 'tieResult' && r.tie?.winner ? <Burst key="empate" />
      : r.phase === 'suddenEnd' && r.basta?.sudden?.winner ? <Burst key="subita" />
        : r.phase === 'unmask' && r.impostor!.caught!.length ? <Burst key="careta" /> : null;
  // La pregunta que ya estaba en pantalla no vuelve a entrar: solo cambia lo que pasó con ella.
  const kept = ['steal', 'stealAnswer', 'reveal', 'miniResult', 'finalResult', 'tieResult'].includes(r.phase) || (r.phase === 'answer' && !!r.me && r.me !== t?.targetId);
  // En El impostor nadie se levanta de la mesa en toda la partida. En el repaso de ¡Basta!, las palabras se quedan en su sitio y cambian de color al sellarse.
  const stage = r.impostor ? <ImpostorStage r={r} /> : <div className={`stage ph-${r.phase} ${kept ? 'fija' : ''}`} key={r.phase === 'marks' ? key.replace('marks', 'check') : key}>{r.basta ? <BastaStage r={r} /> : <Stage r={r} />}</div>;
  const halt = r.paused !== null && <EnPausa r={r} />, over = <>{halt}<SeFue r={r} /></>;
  if (r.domino) return <><Domino r={r} menu={<Menu r={r} />} />{over}</>;
  if (r.cuadrado) return <><Cuadrado r={r} menu={<Menu r={r} />} />{over}</>;
  if (r.parchis) return <><Parchis r={r} menu={<Menu r={r} />} />{over}</>;
  if (r.duelo) return <><Duelo r={r} menu={<Menu r={r} />} />{over}</>;
  // La TV y la hoja de ¡Basta! son capas aparte: la pausa va dentro de ellas, para que su cabecera siga a mano.
  const inside = <>{null}<SeFue r={r} /></>;
  if (!enMano(r)) return <><Tele r={r} stage={stage} cheer={cheer}>{halt}</Tele>{inside}</>;
  if (r.me && (r.phase === 'write' || r.phase === 'stop')) return <><Apunte key={r.basta!.key} r={r} menu={<Menu r={r} />}>{halt}</Apunte>{inside}</>;
  if (r.phase === 'sudden' && r.me && r.basta!.sudden!.ids.includes(r.me)) return <><Subita key={r.basta!.sudden!.round} r={r} menu={<Menu r={r} />}>{halt}</Subita>{inside}</>;
  return <><Phone r={r} stage={stage} menu={<Menu r={r} />} cheer={cheer} />{over}</>;
}
