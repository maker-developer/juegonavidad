/** Las marcas de cada juego: con qué dibujo y qué nombre salen, y la tira para escoger de cuál se miran. Si un juego nuevo trae una marca que no estaba, se dice aquí cómo se ve. */
import { useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import { marksOf, type How, type Mark, type Marks } from '../../shared/marcas.ts';
import { GAMES, type DueloEnd, type Game, type GameStats, type Stats } from '../../shared/types.ts';
import { Antifaz, Apuesta, Corona, CoronaPuesta, Crono, Dado, Diana, Espadas, Fichas, Libro, Podio, Rayo } from './Figuras.tsx';
import { AWARD } from './IconosJuego.tsx';
import { GameArt } from './Laminas.tsx';
import { calm } from './transicion.ts';
import { fmt } from './ui.tsx';

export const secs = (ms: number) => `${(ms / 1000).toFixed(2).replace('.', ',')} s`;

/** `unit`: lo que acompaña al número cuando va solo, en pequeño. `flat`: tener más no es ir mejor. `aside`: no cabe en el perfil. */
interface Look { icon: ReactNode; name: string; say?: (n: number) => string; unit?: (n: number) => string; flat?: true; aside?: true }
const LOOK: Record<Mark, Look> = {
  aciertos: { icon: <Diana />, name: 'Aciertos', say: (n) => `${n} %` }, puntos: { icon: <Podio />, name: 'Más puntos', say: fmt }, rapida: { icon: <Crono />, name: 'Más rápida', say: secs },
  reflejos: { icon: <Rayo />, name: 'Reflejos', say: secs }, robos: { icon: <Antifaz />, name: 'Robos' }, apuestas: { icon: <Apuesta />, name: 'Apuestas', aside: true },
  letra: { icon: AWARD.letra[0], name: 'Mejor letra' }, unicas: { icon: <Libro />, name: 'Únicas' }, gritos: { icon: AWARD.grito[0], name: 'Gritos' },
  descubiertos: { icon: AWARD.lince[0], name: 'Descubiertos' }, libre: { icon: AWARD.angel[0], name: 'Sin caer', unit: (n) => (n === 1 ? ' vez' : ' veces') }, adivinadas: { icon: AWARD.inventor[0], name: 'Adivinadas' },
  manos: { icon: AWARD.remate[0], name: 'Remates' }, capicuas: { icon: AWARD.capicua[0], name: 'Capicúas' }, pasar: { icon: AWARD.muro[0], name: 'Hizo pasar', unit: (n) => (n === 1 ? ' vez' : ' veces') },
  cuadrados: { icon: AWARD.cuadro[0], name: 'Cuadrados' }, cortes: { icon: AWARD.tijera[0], name: 'Cortes' },
  comidas: { icon: AWARD.comer[0], name: 'Comidas' }, perdidas: { icon: AWARD.comido[0], name: 'Perdidas', flat: true }, barreras: { icon: AWARD.muro[0], name: 'Barreras' }, dobles: { icon: <Dado />, name: 'Dobles' },
  cadena: { icon: AWARD.cadena[0], name: 'De una vez' }, coronadas: { icon: <Corona />, name: 'Coronadas' }, corta: { icon: <Crono />, name: 'Más corta', unit: (n) => (n === 1 ? ' jugada' : ' jugadas') }, tablas: { icon: <Espadas />, name: 'Tablas', flat: true },
  mates: { icon: <Corona />, name: 'Mates' }, jaques: { icon: AWARD.jaque[0], name: 'Jaques' },
};
/** Un número con lo suyo: «24 jugadas», «85 con M». */
export const Amount = ({ k, n, letter }: { k: Mark; n: number; letter?: string }) => { const x = LOOK[k], unit = letter ? ` con ${letter}` : x.unit?.(n); return <>{sayMark(k, n)}{unit && <i>{unit}</i>}</>; };
export const lookOf = (k: Mark) => LOOK[k];
export const sayMark = (k: Mark, n: number) => (LOOK[k].say ?? String)(n);

/** Una marca en su casilla. */
export const Tile = ({ icon, name, children }: { icon: ReactNode; name: string; children: ReactNode }) => <li>{icon}<b>{children}</b><small>{name}</small></li>;
/** Las que tiene en un juego. `brief`: solo las que caben en el perfil. */
export const tiles = (game: Game, marks: Marks, { letter, brief, robbed }: { letter?: string; brief?: boolean; robbed?: string | null } = {}) => marksOf(game).flatMap(([k]) => (marks[k] && !(brief && LOOK[k].aside)
  ? [<Tile key={k} icon={LOOK[k].icon} name={k === 'robos' && robbed ? `Más a ${robbed}` : LOOK[k].name}><Amount k={k} n={marks[k]} letter={k === 'letra' ? letter : undefined} /></Tile>] : []));

/** El juego escogido en cada sitio: al volver sigue puesto. Vacío es todo junto. */
const chosen = new Map<string, Game | ''>();
export function useGame(at: string, games: Game[], all = false): [Game | '', (g: Game | '') => void] {
  const [on, setOn] = useState(chosen.get(at) ?? '');
  return [on && games.includes(on) ? on : all ? '' : games[0] ?? '', (g) => { chosen.set(at, g); setOn(g); }];
}
/** La tira de juegos. Con `all`, lo primero es todo junto. Con uno solo no hay nada que escoger. */
export function Games({ games, on, pick, all }: { games: Game[]; on: Game | ''; pick: (g: Game | '') => void; all?: boolean }) {
  const row = useRef<HTMLDivElement>(null);
  const shown = useRef(false);
  // El escogido, al centro. Se mueve solo la tira: `scrollIntoView` correría también la pantalla.
  useLayoutEffect(() => {
    const r = row.current, b = r?.querySelector<HTMLElement>('[aria-pressed=true]');
    if (!r || !b) return;
    const left = b.offsetLeft - r.offsetLeft - (r.clientWidth - b.offsetWidth) / 2;
    if (shown.current && !calm() && r.scrollTo) r.scrollTo({ left, behavior: 'smooth' }); else r.scrollLeft = left;
    shown.current = true;
  }, [on]);
  if (games.length < 2) return null;
  const go = (g: Game | '') => () => pick(g);
  return (
    <div className="pl-tira" role="group" aria-label="Juego" ref={row}>
      {all && <button aria-pressed={!on} onClick={go('')}><b>Todo</b></button>}
      {games.map((g) => <button key={g} aria-pressed={on === g} aria-label={GAMES[g].name} onClick={go(g)}><GameArt k={g} chico /></button>)}
    </div>
  );
}
/** El nombre de un juego y lo que ha ganado de lo que ha jugado. */
export const Named = ({ x }: { x: GameStats }) => <h3>{GAMES[x.game].name}<small className="pl-van" role="img" aria-label={`${x.wins} ${x.wins === 1 ? 'victoria' : 'victorias'} en ${x.games} ${x.games === 1 ? 'partida' : 'partidas'}`}><CoronaPuesta />{x.wins} de {x.games}</small></h3>;

/** En el perfil: cada juego con lo suyo, empezando por el que más juega. */
export function Palmares({ st, id }: { st: Stats; id: string }) {
  const [on, pick] = useGame(`perfil ${id}`, st.by.map((x) => x.game));
  const x = st.by.find((b) => b.game === on);
  if (!x) return null;
  const list = tiles(x.game, x.marks, { letter: x.letter, brief: true, robbed: st.victim?.name });
  if (x.game === 'preguntas' && st.topic) list.push(<Tile key="tema" icon={<Libro />} name="Mejor tema">{st.topic.name}</Tile>);
  if (x.pair) list.push(<Tile key="pareja" icon={<Fichas />} name="Mejor pareja">{x.pair.name}</Tile>);
  return (
    <section className="pl-juego" aria-label="Por juego">
      <Games games={st.by.map((b) => b.game)} on={on} pick={pick} />
      <Named x={x} />
      {list.length > 0 && <ul className="mejores">{list}</ul>}
    </section>
  );
}

/** Los juegos de varias personas, del más jugado entre todas al que menos. */
export function shared(...lists: (GameStats[] | undefined)[]): Game[] {
  const all = new Map<Game, number>();
  for (const x of lists.flatMap((l) => l ?? [])) all.set(x.game, (all.get(x.game) ?? 0) + x.games);
  return [...all].sort((a, b) => b[1] - a[1]).map(([g]) => g);
}
/** Quién va mejor en una marca, si tener más o menos quiere decir algo. */
export const better = (k: Mark, how: How) => (LOOK[k].flat ? 'igual' : how === 'menor' ? 'menos' : undefined);
/** Cómo acabó un tablero, en dos palabras. */
export const ENDED: Partial<Record<DueloEnd, string>> = { mate: 'Jaque mate', tiempo: 'Por tiempo', rendido: 'Rendición', vacio: 'Sin fichas', bloqueo: 'Sin jugadas' };
