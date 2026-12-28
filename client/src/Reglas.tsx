import { useRef, useState, type ReactNode } from 'react';
import { moves } from '../../shared/ajedrez.ts';
import { GAMES, type Game } from '../../shared/types.ts';
import { useDim } from './Fondo.tsx';
import { Pieza } from './Horno.tsx';
import { Figura, MEANING } from './tiles.tsx';
import { Apuesta, Ayuda, Bote, Cerrar, Dado, I, Ruleta, Trofeo } from './Iconos.tsx';
import { Ficha } from './Ficha.tsx';
import { Diana } from './Figuras.tsx';
import { CuatroCartas, DadoLetra, DobleEsfera, DobleSeis, Espia, Medalla, Mirilla, Pulsador, Rubro, Tijeras } from './IconosJuego.tsx';
import { Figura3, Tablita } from './Escaque.tsx';
import { EMBLEMA } from './Laminas.tsx';
import { Gesto } from './Gestos.tsx';
import { Carta } from './Naipe.tsx';
import { Lados } from './Lados.tsx';
import { Cara, Peon } from './Peon.tsx';
import { game as last } from './net.ts';
import { tap } from './sound.ts';
import './reglas.css';

/** Cada dibujo se mueve cuando llega su lámina. */
type Page = [(go: number) => ReactNode, string, string, string];
const PREGUNTAS: Page[] = [
  [(go) => <Ruleta big go={go} />, '#7a4df0', 'La ruleta', 'Elige a quién le toca. Esa persona escoge: 100, 200 o 300. Cuanto antes acierte, más gana.'],
  [() => <Apuesta big />, '#2f6bff', 'La apuesta', '¿La sabe o no la sabe? Si aciertas, ganas 20.'],
  [() => <Pieza k="robo" big plan={<span className="cell robo"><Figura k="robo" big /></span>} />, '#fb4b61', 'El robo', '¿Falló? El primero en pulsar responde: gana la mitad o pierde 50.'],
  [(go) => <Dado big go={go} />, '#139257', 'Los dados', 'Dos si acertó, uno si falló. Con dobles se repite. Si caes sobre alguien, lo mandas a la salida.'],
  [() => <Bote big />, '#d9780a', 'El bote', 'Completa la vuelta: ganas 200 y todo lo que se perdió en el tablero.'],
  [() => <Trofeo big />, '#2b2a8c', 'La final', 'Una última pregunta para todos, y apuestas lo que quieras.'],
];
const BASTA: Page[] = [
  [() => <DadoLetra big />, '#2f6bff', 'La letra', 'Alguien tira el dado y sale una letra. Es la misma para todos.'],
  [() => <span className="seis">{['nombre', 'animal', 'lugar', 'comida', 'cosa', 'sorpresa'].map((k) => <Rubro key={k} k={k} />)}</span>, '#139257', 'Las casillas', 'Nombre, animal, lugar, comida, cosa y una sorpresa que cambia cada vez.'],
  [() => <Pulsador big />, '#fb4b61', 'El grito', 'Quien llena las seis grita ¡Basta! y nadie escribe más. Si todas valen, gana 50. Si no, pierde 50 por cada una.'],
  [() => <Pieza k="probable" big plan={<I><rect x="6" y="20" width="36" height="22" rx="5" fill="#fff" /><path d="M17 5h14v20H17z" fill="#ffc42e" /><path d="m20 13 3 3.500 5-6.500" fill="none" stroke="#1b1540" strokeWidth="2.500" strokeLinecap="round" /><rect x="6" y="19" width="36" height="6" rx="2" fill="#2f86ff" /></I>} />, '#7a4df0', 'El grupo decide', '¿Una palabra rara? Toca la que no valga. Se cae si más de la mitad está en contra.'],
  [() => <Medalla big />, '#d9780a', 'Los puntos', '100 si nadie la repite, 50 si la repiten y 200 si solo tú tenías una.'],
  [() => <Figura k="doble" big />, '#2b2a8c', 'La última letra', 'Todo vale el doble. Si hay empate, gana la primera palabra que valga.'],
];

const IMPOSTOR: Page[] = [
  [() => <Espia big />, '#fb4b61', 'El secreto', 'Todos ven la misma palabra. El impostor solo sabe la categoría. Con ocho personas o más, hay dos.'],
  [() => <Pieza k="micro" plan={<Mirilla />} />, '#2f6bff', 'Las pistas', 'Se juega hablando. Una palabra por turno, dos vueltas. Ni muy clara ni muy rara.'],
  [() => <Pieza k="probable" big plan={<Mirilla />} />, '#7a4df0', 'La votación', 'Se discute y cada quien toca una foto. Cae quien tenga más votos; si hay empate, se escapa.'],
  [() => <Mirilla />, '#d0328a', 'Última oportunidad', 'Quien cae dice qué palabra era. Si el grupo da el sí, se lleva la ronda.'],
  [() => <Medalla big />, '#d9780a', 'Los puntos', '100 por señalar al impostor. Para él, 300 si se escapa y 200 si adivina la palabra.'],
  [() => <Figura k="doble" big />, '#2b2a8c', 'La última ronda', 'Todo vale el doble.'],
];

const DOMINO: Page[] = [
  [() => <DobleSeis big />, '#0f8a74', 'Con quién juegas', 'De cuatro, en parejas: va contigo quien se sienta enfrente. Entre dos o tres, cada quien por su cuenta.'],
  [() => <Mano><Ficha a={6} b={6} /><Ficha a={6} b={3} /></Mano>, '#2f6bff', 'Poner ficha', 'Siete para cada quien. Abre el doble más alto, y luego quien ganó la mano anterior. El turno va a la derecha.'],
  [() => <em className="paso-regla">Paso</em>, '#7a4df0', 'Robar o pasar', 'Si no llevas, robas del pozo hasta que una te sirva. Sin pozo, pasas. El juego lo hace por ti.'],
  [() => <Mano><Ficha a={5} b={5} /><Ficha a={5} b={0} /><Ficha a={0} b={0} /></Mano>, '#d0328a', 'Dominó o tranque', 'Gana la mano quien se queda sin fichas. Si nadie puede jugar, quien tenga menos puntos.'],
  [() => <Pieza k="diana" plan={<Diana />} />, '#d9780a', 'Los puntos', 'Quien gana se anota los puntos de todas las fichas que quedaron en las manos.'],
  [() => <Medalla big />, '#2b2a8c', 'Con premios', '25 más por capicúa. En parejas, también por el pase de salida y por hacer pasar a los tres.'],
];
const CUADRADO: Page[] = [
  [() => <CuatroCartas big />, '#6a3cd6', 'Cuatro iguales', 'Junta cuatro cartas del mismo número. De cuatro personas o más, en parejas; si son impares, una es de tres.'],
  [() => <Mano><Carta c={6} /><Carta c={19} /><Carta c={32} /></Mano>, '#2f6bff', 'Cambiar', 'No hay turnos. Todos cambian a la vez una carta suya por una de la mesa: se la lleva quien la toca antes.'],
  [() => <span className="seis">{[0, 1, 2, 3, 4, 5].map((n) => <Gesto key={n} n={n} />)}</span>, '#d0328a', 'La seña', 'Cada pareja escoge un gesto en secreto y lo hace al juntar las cuatro. Los demás gestos son para despistar.'],
  [() => <CuatroCartas big />, '#d9780a', '¡Cuadrado!', 'Si ves la seña de tu pareja, grítalo: el punto es para ustedes. Sin pareja, gritas tú.'],
  [() => <Tijeras big />, '#dc2a41', '¡Corto!', '¿Le viste la seña a otra pareja? Córtala y el punto es tuyo. Quien se equivoca al gritar se lo da a los rivales.'],
  [() => <span className="lados-regla"><Lados n={3} goal={4} /></span>, '#139257', 'El cuadrado', 'Cada punto dibuja un lado. Gana quien cierra antes los suyos.'],
];
const PARCHIS: Page[] = [
  [() => <Mano><Cara n={5} /><Peon c={0} /></Mano>, '#d9780a', 'Salir', 'Cada cinco saca una ficha de la casa. También vale si los dos dados suman cinco.'],
  [() => <Mano><Cara n={3} /><Cara n={4} /></Mano>, '#2f6bff', 'Avanzar', 'Cada dado se cuenta aparte: con la misma ficha o con dos distintas. Tocas la ficha y luego adónde va.'],
  [() => <Mano><span className="pa-encima"><Peon c={1} /><Peon c={2} /></span><b className="pa-moneda">20</b></Mano>, '#dc2a41', 'Comer', 'Si caes sobre un rival, vuelve a su casa y cuentas veinte más. En las casillas marcadas no se come.'],
  [() => <Mano><Peon c={3} /><Peon c={3} /></Mano>, '#139257', 'La barrera', 'Dos fichas del mismo color juntas cierran el paso a todos. Si te toca repetir, tienes que abrir la tuya.'],
  [() => <Mano><Cara n={6} /><Cara n={6} /></Mano>, '#7a4df0', 'Repetir', 'Con dobles, o con un seis si se juega con un dado, tiras otra vez. A la tercera seguida, tu última ficha vuelve a casa.'],
  [() => <Mano><Peon c={0} /><b className="pa-moneda">10</b></Mano>, '#0a86b8', 'La meta', 'Se entra con el número justo, y cada ficha que llega te da diez para otra. Gana quien mete todas las suyas.'],
  [() => <Mano><Peon c={0} /><Peon c={2} /></Mano>, '#2b2a8c', 'En parejas', 'De cuatro, vas con quien tienes enfrente. Cuando metes todas las tuyas, sigues con las suyas.'],
];
const DAMAS: Page[] = [
  [() => <Tablita game="damas" w={4} set={[[1, 0, 'b'], [3, 0, 'b'], [0, 3, 'n']]} go={[[0, 1], [2, 1]]} />, '#4f8f1f', 'Mover', 'Las fichas van en diagonal, de una en una y hacia delante. Tócala o arrástrala.'],
  [() => <Tablita game="damas" w={4} set={[[0, 1, 'b'], [1, 2, 'n'], [3, 2, 'n']]} go={[[2, 3]]} hit={[[1, 2]]} />, '#dc2a41', 'Comer', 'Saltas sobre un rival si detrás hay sitio, y sigues mientras puedas. Es obligado, y por donde se coma más.'],
  [() => <Tablita game="damas" w={4} set={[[0, 1, 'B'], [3, 0, 'n']]} go={[[1, 0], [1, 2], [2, 3]]} />, '#d9780a', 'La dama', 'La ficha que llega al fondo se corona. Desde entonces va, vuelve y come a cualquier distancia.'],
  [() => <Tablita game="damas" w={4} set={[[2, 3, 'b'], [1, 2, 'n'], [3, 0, 'b']]} go={[[0, 1]]} hit={[[1, 2]]} />, '#2f6bff', 'El de 10×10', 'Son las damas internacionales: veinte fichas cada quien, y las fichas también comen hacia atrás.'],
  [() => <Soplido />, '#0a86b8', 'Soplar', 'Si se juega soplando, comer no es obligado. Pero a quien no come, su rival le puede quitar esa ficha.'],
  [() => <DobleEsfera m={5} big />, '#7a4df0', 'El reloj', 'Tu tiempo corre solo en tu turno, y cada jugada te suma unos segundos. Si se te acaba, pierdes.'],
  [() => <EmblemaDe k="damas" />, '#2b2a8c', 'El final', 'Gana quien deja al rival sin fichas o sin jugadas. Si nadie puede ganar, son tablas.'],
];
const AJEDREZ: Page[] = [
  [() => <Tablita game="ajedrez" w={4} set={[[3, 3, 'k'], [2, 2, 'Q'], [1, 1, 'K']]} hot={[3, 3]} />, '#a1264f', 'Jaque mate', 'Gana quien ataca al rey sin dejarle salida. Si te dan jaque, tienes que salir de él en esa jugada.'],
  [() => <Tablita game="ajedrez" w={4} h={3} set={[[2, 0, 'K'], [1, 0, 'R']]} from={[[0, 0, 'K'], [3, 0, 'R']]} />, '#2f6bff', 'El enroque', 'El rey da dos pasos y la torre salta al otro lado. Solo si no se han movido, no hay nada en medio y no pasa por un jaque.'],
  [() => <Tablita game="ajedrez" w={4} set={[[1, 3, 'Q'], [3, 0, 'P']]} from={[[1, 2, 'P']]} go={[]} />, '#d9780a', 'Coronar', 'El peón que llega al fondo se convierte en la pieza que quieras.'],
  [() => <Tablita game="ajedrez" w={4} set={[[1, 1, 'P'], [2, 1, 'p']]} from={[[2, 3, 'p']]} go={[[2, 2]]} hit={[[2, 1]]} />, '#139257', 'Al paso', 'Si un peón rival da dos pasos y queda junto al tuyo, puedes comerlo como si hubiera dado uno. Solo en esa jugada.'],
  [() => <DobleEsfera m={5} big />, '#7a4df0', 'El reloj', 'Tu tiempo corre solo en tu turno, y cada jugada te suma unos segundos. Si se te acaba, pierdes.'],
  [() => <Tablita game="ajedrez" w={4} set={[[0, 0, 'K'], [3, 3, 'k']]} />, '#2b2a8c', 'Las tablas', 'Nadie gana si a quien le toca no puede mover ni está en jaque, si no quedan piezas para dar mate, si se repite tres veces o si lo acuerdan.'],
];
const Mano = ({ children }: { children: ReactNode }) => <span className="mano-regla">{children}</span>;
const EmblemaChico = ({ k }: { k: Game }) => { const Pieza = EMBLEMA[k]; return <Pieza />; };
const EmblemaDe = ({ k }: { k: Game }) => { const Pieza = EMBLEMA[k]; return <Pieza big />; };
/** La ficha que debía comer y se va de un soplo. */
const Soplido = () => <Tablita game="damas" w={4} set={[[1, 2, 'n'], [3, 0, 'b']]} from={[[0, 1, 'b']]} hot={[0, 1]} />;

const SETS: Record<Game, Page[]> = { preguntas: PREGUNTAS, basta: BASTA, impostor: IMPOSTOR, domino: DOMINO, cuadrado: CUADRADO, parchis: PARCHIS, damas: DAMAS, ajedrez: AJEDREZ };

const PIEZAS: [k: string, name: string, does: string][] = [
  ['P', 'Peón', 'Un paso al frente, o dos al salir. Come en diagonal.'], ['N', 'Caballo', 'En forma de ele, y salta por encima.'], ['B', 'Alfil', 'En diagonal, todo lo que quiera.'],
  ['R', 'Torre', 'En línea recta, todo lo que quiera.'], ['Q', 'Dama', 'En recto o en diagonal, todo lo que quiera.'], ['K', 'Rey', 'Una casilla, hacia donde quiera.'],
];
/** Cómo se mueve una pieza sola en un tablero de cinco. Lo dice el mismo código con el que se juega. */
function reachOf(k: string): { go: Spot[]; hit: Spot[] } {
  const row = (y: number) => [...'........'].map((_, x) => (y === 2 && x === 2 ? k : k === 'P' && y === 3 && (x === 1 || x === 3) ? 'p' : '.'));
  // El peón se pone en su casilla de salida, para que se vean los dos pasos.
  const up = k === 'P' ? 1 : 0, board = [...Array(8)].flatMap((_, y) => (y < 7 ? row(y + up) : [...'........'])).join('');
  const all = moves({ board, turn: 0, castle: '', ep: -1, half: 0 }).map(({ to }) => [to % 8, Math.floor(to / 8) + up, board[to]] as const).filter(([x, y]) => x < 5 && y < 5);
  return { go: all.filter(([, , p]) => p === '.').map(([x, y]) => [x, y]), hit: all.filter(([, , p]) => p !== '.').map(([x, y]) => [x, y]) };
}
type Spot = [number, number];
/** Se toca una pieza y se ve por dónde va. */
function Piezario({ on }: { on: boolean }) {
  const [i, set] = useState(4), [k, name, does] = PIEZAS[i], way = reachOf(k);
  return (
    <section aria-hidden={!on} className="piezario">
      <h3>Las piezas</h3>
      <Tablita game="ajedrez" w={5} set={[[2, 2, k], ...(k === 'P' ? ([[1, 3, 'p'], [3, 3, 'p']] as const) : [])]} go={way.go} hit={way.hit} />
      <div>{PIEZAS.map(([p, what], n) => <button key={p} tabIndex={on ? 0 : -1} aria-pressed={n === i} aria-label={what} onClick={() => { tap(); set(n); }}><Figura3 game="ajedrez" p={p} /></button>)}</div>
      <p key={k} aria-live="polite"><b>{name}</b>{does}</p>
    </section>
  );
}

/** Las reglas en láminas que se pasan con el dedo. En las preguntas, la última enseña las casillas; en el ajedrez, la primera enseña las piezas: se toca una y dice qué hace. */
function Laminas({ game }: { game: Game }) {
  const PAGES = SETS[game], tiles = game === 'preguntas', skip = Number(game === 'ajedrez');
  const [at, setAt] = useState(0);
  const [tile, setTile] = useState(2);
  const rail = useRef<HTMLDivElement>(null);
  const total = PAGES.length + Number(tiles) + skip;
  const go = (i: number) => { const x = rail.current; x?.scrollTo({ left: x.clientWidth * i, behavior: 'smooth' }); };
  const [kind, meaning] = MEANING[tile];
  const [name, does] = meaning.replace('¡Fiesta!:', 'Fiesta:').split(/: (.*)/s);
  return (
    <>
      <div className="riel" ref={rail} onScroll={(e) => setAt(Math.round(e.currentTarget.scrollLeft / e.currentTarget.clientWidth))}>
        {skip > 0 && <Piezario on={at === 0} />}
        {PAGES.map(([icon, color, title, text], k) => { const i = k + skip; return <section key={title} aria-hidden={at !== i} style={{ background: `linear-gradient(#ffffff2e, #fff0 60%), ${color}` }}><i className={at === i ? 'vivo' : ''}>{icon(Number(at === i))}</i><h3>{title}</h3><p>{text}</p></section>; })}
        {tiles && <section aria-hidden={at !== PAGES.length} className="casillas">
          <h3>Las casillas</h3>
          <div>{MEANING.map(([k, t], i) => <button key={k} tabIndex={at === PAGES.length ? 0 : -1} aria-pressed={i === tile} aria-label={t.split(':')[0]} onClick={() => { tap(); setTile(i); }}><span className={`cell ${k}`}><Figura k={k} /></span></button>)}</div>
          <p key={kind} aria-live="polite"><b>{name}</b>{does[0].toUpperCase() + does.slice(1)}</p>
        </section>}
      </div>
      <footer><i className="puntos" role="img" aria-label={`Lámina ${at + 1} de ${total}`}>{Array.from({ length: total }, (_, i) => <b key={i} className={i === at ? 'ya' : ''} onClick={() => go(i)} />)}</i>
        <button className="btn blanco" onClick={(e) => { tap(); if (at < total - 1) go(at + 1); else { e.currentTarget.closest('dialog')?.close(); } }}>{at < total - 1 ? 'Siguiente' : 'Listo'}</button></footer>
    </>
  );
}

/** «?»: abre las reglas. Con `children`, el botón es un renglón de menú. En una sala son las de su juego; fuera, se escoge cuál. */
export function Help({ children, light, game }: { children?: ReactNode; light?: boolean; game?: Game }) {
  const ref = useRef<HTMLDialogElement>(null);
  const [open, setOpen] = useState(false);
  const [which, setWhich] = useState<Game>(last.get);
  const now = game ?? which;
  useDim(open);
  return (
    <>
      <button className={children ? '' : `redondo ayuda ${light ? 'claro' : ''}`} aria-label={children ? undefined : 'Cómo se juega'} onClick={() => { tap(); setWhich(last.get()); setOpen(true); ref.current?.showModal(); }}>{children ?? <Ayuda />}</button>
      <dialog ref={ref} className="reglas piel" onClose={() => setOpen(false)}>{open && <><header><h2 key={now}>{game ? 'Cómo se juega' : GAMES[now].name}</h2><button className="redondo" aria-label="Cerrar" onClick={() => ref.current?.close()}><Cerrar /></button></header>
        {!game && <div className="cual" role="group" aria-label="Juego">{(Object.keys(GAMES) as Game[]).map((k) => <button key={k} aria-pressed={k === now} aria-label={GAMES[k].name} onClick={() => { tap(); setWhich(k); }}><EmblemaChico k={k} /></button>)}</div>}
        <Laminas key={now} game={now} /></>}</dialog>
    </>
  );
}
