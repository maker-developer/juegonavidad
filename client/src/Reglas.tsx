import { useRef, useState, type ReactNode } from 'react';
import { useDim } from './Fondo.tsx';
import { Pieza } from './Horno.tsx';
import { Figura, MEANING } from './tiles.tsx';
import { Apuesta, Ayuda, Bote, Cerrar, Dado, Ruleta, Trofeo } from './Iconos.tsx';
import { tap } from './sound.ts';
import './reglas.css';

/** Cada dibujo se mueve cuando llega su lámina. */
const PAGES: [(go: number) => ReactNode, string, string, string][] = [
  [(go) => <Ruleta big go={go} />, '#7a4df0', 'La ruleta', 'Elige a quién le toca. Esa persona escoge: 100, 200 o 300.'],
  [() => <Apuesta big />, '#2f6bff', 'La apuesta', '¿La sabe o no la sabe? Si aciertas, ganas 20.'],
  [() => <Pieza k="robo" big plan={<span className="cell robo"><Figura k="robo" big /></span>} />, '#fb4b61', 'El robo', '¿Falló? El primero en pulsar responde: gana la mitad o pierde 50.'],
  [(go) => <Dado big go={go} />, '#139257', 'Los dados', 'Dos si acertó, uno si falló. Con dobles se repite. Si caes sobre alguien, lo mandas a la salida.'],
  [() => <Bote big />, '#d9780a', 'El bote', 'Completa la vuelta: ganas 200 y todo lo que se perdió en el tablero.'],
  [() => <Trofeo big />, '#2b2a8c', 'La final', 'Una última pregunta para todos, y apuestas lo que quieras.'],
];

/** Las reglas en láminas que se pasan con el dedo. La última enseña las casillas: se toca una y dice qué hace. */
function Laminas() {
  const [at, setAt] = useState(0);
  const [tile, setTile] = useState(2);
  const rail = useRef<HTMLDivElement>(null);
  const total = PAGES.length + 1;
  const go = (i: number) => { const x = rail.current; x?.scrollTo({ left: x.clientWidth * i, behavior: 'smooth' }); };
  const [kind, meaning] = MEANING[tile];
  const [name, does] = meaning.replace('¡Fiesta!:', 'Fiesta:').split(/: (.*)/s);
  return (
    <>
      <div className="riel" ref={rail} onScroll={(e) => setAt(Math.round(e.currentTarget.scrollLeft / e.currentTarget.clientWidth))}>
        {PAGES.map(([icon, color, title, text], i) => <section key={title} aria-hidden={at !== i} style={{ background: `linear-gradient(#ffffff2e, #fff0 60%), ${color}` }}><i className={at === i ? 'vivo' : ''}>{icon(Number(at === i))}</i><h3>{title}</h3><p>{text}</p></section>)}
        <section aria-hidden={at !== PAGES.length} className="casillas">
          <h3>Las casillas</h3>
          <div>{MEANING.map(([k, t], i) => <button key={k} tabIndex={at === PAGES.length ? 0 : -1} aria-pressed={i === tile} aria-label={t.split(':')[0]} onClick={() => { tap(); setTile(i); }}><span className={`cell ${k}`}><Figura k={k} /></span></button>)}</div>
          <p key={kind} aria-live="polite"><b>{name}</b>{does[0].toUpperCase() + does.slice(1)}</p>
        </section>
      </div>
      <footer><i className="puntos" role="img" aria-label={`Lámina ${at + 1} de ${total}`}>{Array.from({ length: total }, (_, i) => <b key={i} className={i === at ? 'ya' : ''} onClick={() => go(i)} />)}</i>
        <button className="btn blanco" onClick={(e) => { tap(); if (at < total - 1) go(at + 1); else { e.currentTarget.closest('dialog')?.close(); } }}>{at < total - 1 ? 'Siguiente' : 'Listo'}</button></footer>
    </>
  );
}

/** «?»: abre las reglas. Con `children`, el botón es un renglón de menú. */
export function Help({ children, light }: { children?: ReactNode; light?: boolean }) {
  const ref = useRef<HTMLDialogElement>(null);
  const [open, setOpen] = useState(false);
  useDim(open);
  return (
    <>
      <button className={children ? '' : `redondo ayuda ${light ? 'claro' : ''}`} aria-label={children ? undefined : 'Cómo se juega'} onClick={() => { tap(); setOpen(true); ref.current?.showModal(); }}>{children ?? <Ayuda />}</button>
      <dialog ref={ref} className="reglas piel" onClose={() => setOpen(false)}>{open && <><header><h2>Cómo se juega</h2><button className="redondo" aria-label="Cerrar" onClick={() => ref.current?.close()}><Cerrar /></button></header><Laminas /></>}</dialog>
    </>
  );
}
