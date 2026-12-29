import { useEffect, useLayoutEffect, useRef, useState, type CSSProperties, type KeyboardEvent, type ReactNode } from 'react';
import { fits, fold } from '../../shared/palabras.ts';
import { BASTA_CELLS, WORD_MAX, type BastaCat, type BastaWord, type RoomView } from '../../shared/types.ts';
import { show } from './chat.ts';
import { Dice, Throw } from './Dice.tsx';
import { Backdrop, judging } from './Fondo.tsx';
import { Splash } from './fx.tsx';
import { Cerrar, Listo } from './Iconos.tsx';
import { Rubro } from './IconosJuego.tsx';
import { Clock, Tiempo, timed } from './Marcador.tsx';
import { act, draft, keepSheet, keptSheet, socket } from './net.ts';
import { ding, tap, tick } from './sound.ts';
import { Head, Results } from './Stage.tsx';
import { ABC, asDie } from './tirada.ts';
import { Figura } from './tiles.tsx';
import { Ultima } from './Ultima.tsx';
import { Avatar, byId, nameOf, names } from './ui.tsx';
import './basta.css';

/** La letra en su losa, como sale en el dado. */
export const Losa = ({ l, className = '' }: { l: string | null; className?: string }) => <b className={`letrero ${className}`} aria-label={l ? `Letra ${l}` : undefined}>{l ?? '?'}</b>;

// ───────── La carrera ─────────

const RIM = 2 * Math.PI * 21, SLICE = RIM / BASTA_CELLS, GAP = 4.4;
const slices = (n: number) => `${`${SLICE - GAP} ${GAP} `.repeat(n)}0 ${RIM}`;
/** La foto con seis gajos alrededor: se encienden según se llenan las casillas. */
const Gajos = ({ r, id, n }: { r: RoomView; id: string; n: number }) => (
  <span className={`gajos ${n >= BASTA_CELLS ? 'todas' : n === BASTA_CELLS - 1 ? 'casi' : ''}`} role="img" aria-label={`${nameOf(r, id)}: ${n} de ${BASTA_CELLS}`}>
    <svg viewBox="0 0 48 48" aria-hidden><circle cx="24" cy="24" r="21" strokeDasharray={slices(BASTA_CELLS)} /><circle cx="24" cy="24" r="21" strokeDasharray={slices(n)} /></svg>
    <Avatar r={r} p={byId(r, id)} />
  </span>
);
/** Cuántas casillas lleva cada quien. Entre un estado de la sala y el siguiente, los números van llegando sueltos. */
function useRace(r: RoomView): Record<string, number> {
  const b = r.basta!;
  const [live, setLive] = useState<{ key: number; n: Record<string, number> }>({ key: -1, n: {} });
  const key = useRef(b.key);
  key.current = b.key;
  useEffect(() => {
    const hear = (n: Record<string, number>) => setLive({ key: key.current, n });
    socket.on('avance', hear);
    return () => { socket.off('avance', hear); };
  }, []);
  return live.key === b.key && r.phase === 'write' ? { ...b.filled, ...live.n } : b.filled;
}

// ───────── La hoja ─────────

export const touch = () => matchMedia('(pointer: coarse)').matches;
const LEVELS = ['todo', 'justo', 'amplio', 'medio', 'poco'];
/**
 * Se queda con el alto que deja el teclado. El de la última vez se recuerda: así la hoja ya está en su sitio cuando el teclado sube, y no salta nada.
 */
export function useKeys(box: React.RefObject<HTMLElement | null>) {
  useLayoutEffect(() => {
    const el = box.current!, v = window.visualViewport, slot = `teclado${innerWidth}`;
    const typing = () => !!document.activeElement?.matches('.hojaletra input');
    let guess = 0;
    let late: ReturnType<typeof setTimeout> | undefined;
    const fit = () => {
      const real = v?.height ?? innerHeight, keys = innerHeight - real;
      if (keys > 120 && typing()) { guess = 0; try { localStorage.setItem(slot, String(Math.round(keys))); } catch { /* modo privado */ } }
      const h = guess ? Math.min(real, guess) : real;
      el.style.setProperty('--h', `${h}px`);
      el.style.setProperty('--y', `${v?.offsetTop ?? 0}px`);
      const wide = innerWidth >= 560 && h < 440;
      el.toggleAttribute('data-bajo', wide && h < 230);
      if (wide) { el.dataset.alto = 'acostado'; return; }
      // Del más generoso al más apretado: se queda el primero en el que cabe todo.
      const list = el.querySelector('.casillas-letra')!;
      for (const a of LEVELS) { el.dataset.alto = a; if (list.scrollHeight <= list.clientHeight + 1) break; }
    };
    const focus = () => {
      let last = 0;
      try { last = Number(localStorage.getItem(slot)); } catch { /* modo privado */ }
      if (!touch() || !last || !typing() || innerHeight - (v?.height ?? innerHeight) > 120) return fit();
      guess = innerHeight - last;
      clearTimeout(late);
      // Con un teclado de verdad el de la pantalla no sale: se le devuelve el sitio.
      late = setTimeout(() => { guess = 0; fit(); }, 900);
      fit();
    };
    // Al pasar de una casilla a otra el foco se suelta un instante: eso no es cerrar el teclado.
    const blur = () => { clearTimeout(late); late = setTimeout(() => { guess = 0; fit(); }, 60); };
    fit();
    v?.addEventListener('resize', fit); v?.addEventListener('scroll', fit); addEventListener('resize', fit);
    el.addEventListener('focusin', focus); el.addEventListener('focusout', blur);
    return () => { clearTimeout(late); v?.removeEventListener('resize', fit); v?.removeEventListener('scroll', fit); removeEventListener('resize', fit); el.removeEventListener('focusin', focus); el.removeEventListener('focusout', blur); };
  }, []);
}
/** El teclado sin ayudas: ni corrige, ni completa, ni ofrece tus contactos. */
export const PLAIN = { type: 'text', autoComplete: 'off', autoCorrect: 'off', autoCapitalize: 'sentences', spellCheck: false, maxLength: WORD_MAX, 'data-1p-ignore': true, 'data-lpignore': 'true' } as const;
/** Se está escribiendo un artículo: todavía no se sabe por qué letra empieza. */
const pending = (w: string) => /^(e|l|u|el|lo|la|los|las|un|una|unos|unas)$/.test(fold(w));

/** Lo de arriba mientras se escribe: a la izquierda el menú o, con el teclado abierto, la letra. */
const Arriba = ({ r, menu, letter, right }: { r: RoomView; menu: ReactNode; letter: string | null; right: ReactNode }) => (
  <div className="hud-fila"><div className="esquina">{menu}<Losa l={letter} /></div><div>{timed(r) ? <Clock r={r} /> : <Tiempo r={r} />}</div><div className="esquina">{right}<Losa l={letter} className="aparte" /></div></div>
);

/** Las seis casillas a la vez. Dura hasta que alguien grita, con el teclado abierto o sin él. */
export function Apunte({ r, menu, children }: { r: RoomView; menu: ReactNode; children?: ReactNode }) {
  const b = r.basta!;
  const open = r.phase === 'write' && r.paused === null;
  const box = useRef<HTMLElement>(null);
  const shout = useRef<HTMLButtonElement>(null);
  const id = `${r.code} ${b.round} ${b.letter}`;
  const [words, setWords] = useState<string[]>(() => { const kept = keptSheet(id); return b.cats.map((c, i) => kept[c.id] ?? b.mine?.[i] ?? ''); });
  const [miss, setMiss] = useState(0);
  const race = useRace(r);
  useKeys(box);
  const good = b.cats.map((c, i) => fits(b.letter!, words[i], c.both) === true);
  const n = good.filter(Boolean).length, ready = n === BASTA_CELLS;
  const cell = (i: number) => box.current!.querySelectorAll('input')[i];
  // El chat se aparta: lo que se estuviera escribiendo allí queda guardado.
  useEffect(() => { show(null); if (!touch()) cell(0)?.focus({ preventScroll: true }); }, []);
  // Se guarda siempre: la última letra puede llegar justo cuando alguien grita, y si el servidor se cae ahí no se pierde.
  useEffect(() => { keepSheet(id, Object.fromEntries(b.cats.map((c, i) => [c.id, words[i]]))); if (r.phase === 'write') draft(b.key, words); }, [words]);
  useLayoutEffect(() => {
    if (r.phase !== 'stop') return;
    draft(b.key, words, true);
    (document.activeElement as HTMLElement | null)?.blur();
  }, [r.phase]);
  // Cada casilla que se completa se siente en el dedo.
  const was = useRef(n);
  useEffect(() => { if (n > was.current) { tick(); navigator.vibrate?.(ready ? [12, 40, 24] : 8); } was.current = n; }, [n]);

  /** A la siguiente que falte, dando la vuelta. Si no falta ninguna, se guarda el teclado y queda el botón. */
  const next = (from: number) => {
    const to = b.cats.map((_, k) => (from + 1 + k) % BASTA_CELLS).find((i) => !good[i]);
    if (to === undefined || (to === from && good[from])) { cell(from)?.blur(); shout.current?.focus({ preventScroll: true }); } else cell(to)?.focus({ preventScroll: true });
  };
  const call = () => {
    if (!open) return;
    if (ready) { tap(.2); return act({ type: 'basta', words, key: b.key }); }
    setMiss((x) => x + 1);
    navigator.vibrate?.([20, 40, 20]);
    cell(good.indexOf(false))?.focus({ preventScroll: true });
  };
  const others = r.players.filter((p) => p.id !== r.me && p.connected);
  const lead = [...others].sort((x, y) => (race[y.id] ?? 0) - (race[x.id] ?? 0))[0];
  const first = good.indexOf(false);
  return (
    <main ref={box} className={`hojaletra piel oscura ${open ? '' : 'cerrada'}`}>
      <Backdrop tone="cielo" bar="#17113a" />
      <header className="carril">
        <Arriba r={r} menu={menu} letter={b.letter} right={<><Gajos r={r} id={r.me!} n={n} />{lead && <Gajos r={r} id={lead.id} n={race[lead.id] ?? 0} />}</>} />
        {others.length > 0 && <div className="corredores" style={{ '--n': others.length } as CSSProperties}>{others.map((p) => <Gajos key={p.id} r={r} id={p.id} n={race[p.id] ?? 0} />)}</div>}
      </header>
      <Losa l={b.letter} className="gigante" />
      <div className="casillas-letra">
        {b.cats.map((c, i) => {
          const off = words[i] && !good[i] && !pending(words[i]) && fits(b.letter!, words[i], c.both) === false;
          return (
            <div key={c.id} className={`casillero ${good[i] ? 'llena' : off ? 'ajena' : ''} ${c.icon === 'sorpresa' ? 'especial' : ''} ${i === first && open && !words[i] ? 'toca' : ''}`}>
              <span key={good[i] ? 'x' : miss} className={miss && !good[i] ? 'falta' : ''}><Rubro k={c.icon} /></span>
              <small style={{ '--l': off ? 13 : c.name.length } as CSSProperties}>{off ? `Empieza por ${b.letter}` : c.name}</small>
              <input {...PLAIN} name={`c${i}`} aria-label={`${c.ask} con ${b.letter}`} aria-invalid={!!off} placeholder={`${b.letter}…`} enterKeyHint={n >= BASTA_CELLS - 1 ? 'done' : 'next'} readOnly={!open} value={words[i]}
                onChange={(e) => { const v = e.target.value; setWords((w) => w.map((x, k) => (k === i ? v : x))); }}
                onKeyDown={(e: KeyboardEvent) => { if (e.key === 'Enter' && !e.nativeEvent.isComposing) { e.preventDefault(); next(i); } }} />
              {good[i] && <i className="visto"><Listo /></i>}
            </div>
          );
        })}
      </div>
      {/* Vale el dedo al bajar, no al soltar: gana quien pisa primero. Y así el teclado no se cierra. */}
      <button ref={shout} className={`btn grande grito ${ready ? 'brilla' : ''}`} aria-disabled={!ready} style={{ '--n': n } as CSSProperties}
        onPointerDown={(e) => { if (e.button) return; e.preventDefault(); call(); }} onMouseDown={(e) => e.preventDefault()} onClick={(e) => { if (!e.detail) call(); }}><u /><span>¡BASTA!</span></button>
      <Splash r={r} />
      {children}
    </main>
  );
}

/** Muerte súbita: una sola casilla, y la primera palabra que valga gana la partida. */
export function Subita({ r, menu, children }: { r: RoomView; menu: ReactNode; children?: ReactNode }) {
  const b = r.basta!, s = b.sudden!, c = b.cats[0];
  const box = useRef<HTMLElement>(null);
  const [text, setText] = useState('');
  const [miss, setMiss] = useState(0);
  const open = r.phase === 'sudden' && r.paused === null;
  useKeys(box);
  useEffect(() => { show(null); if (!touch()) box.current!.querySelector('input')?.focus({ preventScroll: true }); }, []);
  // La que mandó no estaba en la lista: se limpia y a por otra.
  useEffect(() => { if (s.tries) { setText(''); setMiss((x) => x + 1); navigator.vibrate?.([20, 40, 20]); } }, [s.tries]);
  const ok = fits(b.letter!, text, c.both) === true;
  const send = () => {
    if (!open) return;
    if (ok) { tap(.2); return act({ type: 'word', value: text.trim() }); }
    setMiss((x) => x + 1);
    box.current!.querySelector('input')?.focus({ preventScroll: true });
  };
  return (
    <main ref={box} className="hojaletra una piel oscura">
      <Backdrop tone="guayaba" bar="#17113a" />
      <header className="carril"><Arriba r={r} menu={menu} letter={b.letter} right={<Avatar r={r} p={byId(r, r.me)} />} /><div className="corredores">{s.ids.filter((id) => id !== r.me).map((id) => <Avatar key={id} r={r} p={byId(r, id)} />)}</div></header>
      <Losa l={b.letter} className="gigante" />
      <div className="casillas-letra">
        <div className={`casillero especial ${ok ? 'llena' : ''} ${text ? '' : 'toca'}`}>
          <span key={miss} className={miss ? 'falta' : ''}><Rubro k={c.icon} big /></span>
          <small style={{ '--l': c.ask.length } as CSSProperties}>{s.tries && !text ? 'Esa no está. Otra' : c.ask}</small>
          <input {...PLAIN} name="una" aria-label={`${c.ask} con ${b.letter}`} placeholder={`${b.letter}…`} enterKeyHint="send" readOnly={!open} value={text} onChange={(e) => setText(e.target.value)}
            onKeyDown={(e: KeyboardEvent) => { if (e.key === 'Enter' && !e.nativeEvent.isComposing) { e.preventDefault(); send(); } }} />
        </div>
      </div>
      <button className={`btn grande mango grito ${ok ? 'brilla' : ''}`} aria-disabled={!ok} style={{ '--n': ok ? 6 : 0 } as CSSProperties}
        onPointerDown={(e) => { if (e.button) return; e.preventDefault(); send(); }} onMouseDown={(e) => e.preventDefault()} onClick={(e) => { if (!e.detail) send(); }}><span>¡Ya!</span></button>
      {children}
    </main>
  );
}

// ───────── Lo demás ─────────

/** Las seis casillas, para ir pensando. La sorpresa cambia en cada letra. */
const Rubros = ({ cats }: { cats: BastaCat[] }) => (
  <ul className="rubros">{cats.map((c) => <li key={c.id} className={c.icon === 'sorpresa' ? 'especial' : ''}><Rubro k={c.icon} /><span style={{ '--l': c.name.length } as CSSProperties}>{c.name}</span></li>)}</ul>
);

/** Cae el dado y, cuando se queda quieto, sale la letra. */
function Cae({ r }: { r: RoomView }) {
  const b = r.basta!;
  const [down, setDown] = useState(false);
  useEffect(() => { const t = setTimeout(() => { ding(); setDown(true); }, 1750); return () => clearTimeout(t); }, []);
  return <><h2 className={`titular grande ${down ? 'sale' : 'callada'}`} key={String(down)}>¡Con la {b.letter}!</h2><div className="dadoletra"><Dice values={[asDie(b.letter!)]} rolling /></div><Rubros cats={b.cats} /></>;
}

/** Las palabras de una casilla. Las que no están en la lista las decide el grupo: se toca la que no valga. Del voto al sello nada cambia de sitio. */
function Repaso({ r }: { r: RoomView }) {
  const b = r.basta!, c = b.cats[b.at], words = b.words!, asked = judging(r), open = r.phase === 'check';
  const mine = r.deltas.find((d) => d.id === r.me)?.amount ?? 0;
  const card = (w: BastaWord, i: number) => {
    const can = asked && w.ok === null && !w.ids.includes(r.me!), no = !!r.me && w.against.includes(r.me);
    const state = w.ok === false ? 'fuera' : w.ok ? 'vale' : no ? 'dudo' : 'porver';
    return (
      <button key={`${w.text}${w.ids[0]}`} className={`palabra ${state} ${/[^ -]{13}/.test(w.text) ? 'partible' : ''}`} disabled={!can} aria-pressed={can ? no : undefined} style={{ '--l': w.text.length, '--o': w.ids.length - 1 } as CSSProperties} onClick={() => { tap(); act({ type: 'object', value: i, on: !no }); }}>
        <span className="duenos">{w.ids.map((id) => <Avatar key={id} r={r} p={byId(r, id)} />)}</span>
        <b>{w.text}</b>
        {!open ? <em>{w.ok ? `+${w.points}` : '0'}</em> : <i key={state}>{w.ok ? <Listo /> : w.ok === false || no ? <Cerrar /> : w.against.length || '?'}</i>}
      </button>
    );
  };
  return (
    <>
      <div className="cabeza rubro"><Rubro k={c.icon} big /><h2 style={{ '--l': c.name.length } as CSSProperties}>{c.name}</h2><Losa l={b.letter} /></div>
      <p className="susurro">{!words.length ? 'Nadie la tenía' : open ? (asked ? 'Toca la que no valga' : 'Se decide…') : !r.me ? 'Puntos' : mine ? `¡+${mine} para ti!` : 'Esta vez, nada'}</p>
      {words.length > 0 && <div className={`palabras ${words.length > 5 ? 'dos' : ''}`}>{words.map(card)}</div>}
      {b.example && <p className="ficha"><Listo />Valía «{b.example}»</p>}
      {words.length > 0 && b.blank.length > 0 && <p className="blancos"><b>En blanco</b>{b.blank.map((id) => <Avatar key={id} r={r} p={byId(r, id)} />)}</p>}
    </>
  );
}
/** El botón de quien decide va abajo, donde luego están las reacciones. */
export const Sello = () => <div className="decide"><button className="btn" onClick={() => { tap(); act({ type: 'agree' }); }}><Listo />Listo</button></div>;

/** Lo que dejó la letra, y si gritar salió a cuenta. */
function Cierre({ r }: { r: RoomView }) {
  const b = r.basta!, caller = byId(r, b.caller), shout = b.gains?.[b.caller ?? '']?.shout ?? 0;
  const rows = r.players.map((p) => ({ id: p.id, n: (b.gains?.[p.id]?.words ?? 0) + (b.gains?.[p.id]?.shout ?? 0) })).sort((x, y) => y.n - x.n);
  const top = rows[0]?.n ?? 0, best = rows.filter((x) => x.n === top).map((x) => x.id);
  return (
    <>
      <Losa l={b.letter} className="grande recuerdo" />
      <h2 className="titular">{top <= 0 ? 'Nadie sumó' : `${names(r, best.slice(0, 3))} se ${best.length > 1 ? 'llevan' : 'lleva'} la ${b.letter}`}</h2>
      <Results r={r} rows={rows.map((x) => ({ id: x.id, text: x.n > 0 ? `+${x.n}` : String(x.n).replace('-', '−'), win: top > 0 && x.n === top }))} />
      {caller && <p className={`ficha pregon ${shout < 0 ? 'mal' : ''}`}><Avatar r={r} p={caller} />{shout < 0 ? 'Gritó sin tenerlas' : 'Gritó y las tenía'}<b>{shout < 0 ? `−${-shout}` : `+${shout}`}</b></p>}
      <Ultima r={r} at={b.round} of={b.total} />
    </>
  );
}

/** En la TV, mientras todos escriben: la letra, las casillas y la carrera. */
function EnJuego({ r }: { r: RoomView }) {
  const b = r.basta!, race = useRace(r), many = r.players.length > 6;
  return (
    <div className="enjuego">
      <Losa l={b.letter} className="gigante" />
      <Rubros cats={b.cats} />
      <ol className={`carriles ${many ? 'dos' : ''}`}>
        {r.players.map((p) => { const n = race[p.id] ?? 0; return <li key={p.id} className={`${n >= BASTA_CELLS ? 'todas' : ''} ${p.connected ? '' : 'lejos'}`}><Avatar r={r} p={p} /><span>{b.cats.map((c, i) => <i key={c.id} className={i < n ? 'lleno' : ''} />)}</span></li>; })}
      </ol>
    </div>
  );
}

/** En la TV el marco es el abecedario: las letras gastadas se apagan y la de ahora se enciende. */
export function Abecedario({ r, children }: { r: RoomView; children: ReactNode; wide?: boolean }) {
  const b = r.basta, rolling = r.phase === 'letter';
  // Mientras rueda el dado, la luz va saltando de una a otra.
  const [look, setLook] = useState<number | null>(null);
  useEffect(() => {
    if (!rolling) return setLook(null);
    let i = 0;
    setLook(0);
    const run = setInterval(() => setLook((i += 7) % ABC.length), 95);
    const end = setTimeout(() => { clearInterval(run); setLook(null); }, 1750);
    return () => { clearInterval(run); clearTimeout(end); };
  }, [rolling, b?.key]);
  return (
    <div className="tablero ancho abecedario">
      {[...ABC].map((l, i) => {
        const now = look === null ? l === b?.letter : i === look;
        return <div key={l} className={`cell tecla t${i % 6} ${now ? 'prendida' : b?.used.includes(l) && !(look !== null && l === b.letter) ? 'usada' : ''}`} style={{ gridColumn: (i % 9) + 1, gridRow: i < 9 ? 1 : 7 }}><b>{l}</b></div>;
      })}
      <div className={`centro ${r.phase === 'lobby' ? 'vacio' : ''}`}>{children}</div>
    </div>
  );
}

export function BastaStage({ r }: { r: RoomView }) {
  const b = r.basta!, s = b.sudden, mine = !!r.me && b.thrower === r.me;
  useEffect(() => { if (mine && r.phase === 'toss') navigator.vibrate?.([90, 60, 90, 60, 240]); }, [mine, r.phase]);
  switch (r.phase) {
    case 'toss': {
      // Al volver de una caída todavía no hay letra: se espera a que lleguen todos.
      if (!b.thrower) return <><Losa l={null} className="gigante gira" /><h2 className="titular">Volviendo…</h2></>;
      const extra = b.cats.find((c) => c.icon === 'sorpresa');
      return (
        <>
          {mine ? <h2 className="titular grande">¡Te toca!</h2> : <Head r={r} id={b.thrower}>Tira {nameOf(r, b.thrower)}</Head>}
          <div className="dadoletra">{mine ? <Throw values={[asDie('A')]} go={() => act({ type: 'toss' })} /> : <Dice values={[asDie('A')]} held />}</div>
          {b.double && b.total > 1 && <p className="ficha"><i className="cell doble"><Figura k="doble" /></i>Todo vale el doble</p>}
          {extra && <p className="ficha sorpresa-letra"><Rubro k="sorpresa" />{extra.ask}</p>}
        </>
      );
    }
    case 'letter': return <Cae r={r} />;
    case 'write': case 'stop': return <EnJuego r={r} />;
    case 'check': case 'marks': return <Repaso r={r} />;
    case 'round': return <Cierre r={r} />;
    case 'suddenIntro': return <><h2 className="titular grande">¡Empate!</h2><Duelo r={r} ids={s!.ids} /><p className="susurro">La primera palabra que valga gana</p></>;
    case 'sudden': return <><Losa l={b.letter} className="gigante" /><h2 className="titular chico">{b.cats[0].ask}</h2><Duelo r={r} ids={s!.ids} /></>;
    case 'suddenEnd': return s!.winner
      ? <><Head r={r} id={s!.winner} big>¡{s!.word}!</Head><p className="susurro">{nameOf(r, s!.winner)} gana la partida</p></>
      : <><Losa l={b.letter} className="grande" /><h2 className="titular">Nadie la supo</h2><p className="susurro">{s!.round >= s!.total ? 'Comparten la victoria' : 'Va otra letra'}</p></>;
    default: return null;
  }
}
const Duelo = ({ r, ids }: { r: RoomView; ids: string[] }) => <div className="empate">{ids.map((id) => <Avatar key={id} r={r} p={byId(r, id)} />)}</div>;
