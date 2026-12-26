import '@fontsource/lobster/index.css';
import './tree.css';
import { useEffect, useMemo, useRef, useState, type CSSProperties } from 'react';
import { Gift, Maximize, Trophy, Volume2, VolumeX } from 'lucide-react';
import type { TreeFx, TreePerson, TreeView } from '../../shared/types.ts';
import { socket } from './net.ts';
import { boom, chime, fanfare, jingle, nextSound, soundMode } from './sound.ts';
import { Rain } from './rain.ts';
import { Sparks } from './sparks.ts';
import { Cover, Face, Intro, type PhotoOf } from './TreeIntro.tsx';
import { Sky } from './sky.ts';
import { BEADS, Crop, Gifts, LIGHTS, Night, Ornaments, paintTree, slots, Star, TREE } from './treeArt.tsx';

const FLY = 1300;
/** El escenario mide siempre 1600 × 900 y se escala al hueco que haya. */
function fit([w, h]: number[]) {
  const k = Math.min(w / 1600, h / 900);
  const x = (w - 1600 * k) / 2;
  const y = (h - 900 * k) / 2;
  // Lo visible en medidas del escenario, para que los fondos no sean más grandes que la pantalla.
  const seen = { '--vl': `${-x / k}px`, '--vt': `${-y / k}px`, '--vw': `${w / k}px`, '--vh': `${h / k}px` };
  // `zoom` y no `transform: scale`: Safari guarda cada capa a su tamaño sin escalar, y en un iPhone eran gigas de memoria.
  const style = { zoom: k, left: x / k, top: y / k, ...seen } as CSSProperties;
  const cover = Math.max(w / 1600, h / 900);
  const night = { zoom: cover, left: (w - 1600 * cover) / 2 / cover, top: (h - 900 * cover) / 2 / cover };
  return { k, x, y, style, cover, night, res: Math.min(1.25, Math.max(0.45, Math.round(k * Math.min(2, devicePixelRatio) * 20) / 20)) };
}
export function useWindow() {
  const [size, set] = useState([innerWidth, innerHeight]);
  useEffect(() => {
    const f = () => set([innerWidth, innerHeight]);
    window.addEventListener('resize', f);
    return () => window.removeEventListener('resize', f);
  }, []);
  return size;
}

/** Todo el espectáculo. Lo usan la TV y la vista previa del móvil. */
export function Spectacle({ t, url, box: hole, tv }: { t: TreeView; url: PhotoOf; box: number[]; tv?: boolean }) {
  // Safari no dibuja letras de menos de 9 px: en huecos pequeños se monta más grande y se encoge al final.
  const grow = Math.max(1, 0.5 / Math.min(hole[0] / 1600, hole[1] / 900));
  const box = [Math.round(hole[0] * grow), Math.round(hole[1] * grow)];
  const view = fit(box);
  const { cover } = view;
  const sky = useRef<HTMLCanvasElement>(null);
  const back = useRef<HTMLCanvasElement>(null);
  const night = useRef<Sky | null>(null);
  const sparks = useRef<Sparks | null>(null);
  const [lite, setLite] = useState(false);
  const [sound, set] = useState(soundMode() === 'todo');
  const people = t.people.filter((p) => p.name || p.v);
  const [phase, setPhase] = useState<TreeView['scene']>(t.scene);
  // Si el árbol llega después de la presentación, crece en vez de aparecer de golpe.
  const [born, setBorn] = useState(false);
  const first = useRef(true);
  useEffect(() => {
    if (first.current) { first.current = false; return; }
    setBorn(t.scene === 'arbol' && phase !== 'arbol');
    setPhase(t.scene);
  }, [t.scene, t.run]);
  useEffect(() => {
    const s = new Sparks(sky.current!);
    s.onBoom = boom;
    s.onSlow = () => setLite(true);
    sparks.current = s;
    const n = new Sky(back.current!);
    night.current = n;
    return () => { s.stop(); n.stop(); };
  }, []);
  useEffect(() => { sparks.current?.size(box[0], box[1]); night.current?.size(box[0], box[1], cover); }, [box[0], box[1]]);
  useEffect(() => {
    if (!tv) return;
    const fx = (kind: TreeFx) => {
      const s = sparks.current;
      if (!s) return;
      if (kind === 'confeti') s.confetti();
      if (kind === 'corazones') s.hearts();
      if (kind === 'estrellas') s.stars();
      if (kind === 'fuegos') for (let i = 0; i < 14; i++) setTimeout(() => s.rocket(), i * 330);
    };
    socket.on('arbol:efecto', fx);
    return () => { socket.off('arbol:efecto', fx); };
  }, []);
  const playing = phase === 'presenta' && people.length > 0;
  return (
    <div className={`arbol ${lite ? 'lite' : ''} ${tv ? '' : 'marco'}`} style={{ width: box[0], height: box[1], ...(grow > 1 && { transform: `scale(${1 / grow})` }) }}>
      <div className="noche" style={view.night} aria-hidden><Night /></div>
      <canvas className="sparks" ref={back} aria-hidden />
      {phase === 'arbol' ? <Tree t={t} people={people} url={url} view={view} sparks={sparks} born={born} /> : (
        <div className="stagebox" style={view.style}>
          {playing ? <Intro key={t.run} t={{ title: t.title, people }} url={url} sparks={sparks} onDone={() => { setBorn(true); setPhase('arbol'); }} /> : <Cover title={t.title} />}
        </div>
      )}
      <canvas className="sparks" ref={sky} aria-hidden />
      {tv && (
        <div className="tools">
          <button onClick={() => set(nextSound(true) === 'todo')}>{sound ? <Volume2 /> : <VolumeX />}{sound ? 'Sonido activado' : 'Activar sonido'}</button>
          <button onClick={() => void document.documentElement.requestFullscreen?.()}><Maximize />Pantalla completa</button>
        </div>
      )}
    </div>
  );
}

interface TreeProps { t: TreeView; people: TreePerson[]; url: PhotoOf; view: ReturnType<typeof fit>; sparks: { current: Sparks | null }; born: boolean }
function Tree({ t, people, url, view: place_, sparks, born }: TreeProps) {
  const { res } = place_;
  const dim = useRef<HTMLCanvasElement>(null);
  const warm = useRef<HTMLCanvasElement>(null);
  const air = useRef<HTMLCanvasElement>(null);
  const ground = useRef<HTMLCanvasElement>(null);
  const rain = useRef<Rain | null>(null);
  const view = useRef(place_);
  view.current = place_;

  useEffect(() => paintTree(dim.current!, warm.current!, res), [res]);

  // La lluvia de fotos: cae al llegar el árbol y se queda amontonada debajo.
  const cast = people.map((p) => `${p.id}${p.v}${p.v ? '' : p.name[0]}`).join();
  const rained = useRef(!born);
  useEffect(() => {
    const drops = new Rain(air.current!, ground.current!, res);
    rain.current = drops;
    let timer: ReturnType<typeof setTimeout>;
    void drops.people(people.map((p) => ({ name: p.name, src: url(p) }))).then(() => {
      if (rained.current) return drops.fall(true);
      timer = setTimeout(() => { rained.current = true; drops.fall(); }, 1500);
    });
    return () => { clearTimeout(timer); drops.stop(); };
  }, [cast, res]);
  useEffect(() => {
    const again = (kind: TreeFx) => { if (kind === 'lluvia') rain.current?.fall(); };
    socket.on('arbol:efecto', again);
    return () => { socket.off('arbol:efecto', again); };
  }, []);

  const places = useMemo(() => slots(people.length), [people.length]);
  // El sitio en el árbol sale de `key`, que es al azar: no delata el ranking.
  const hung = [...people].sort((a, b) => a.key - b.key).map((p, i) => ({ p, s: places[i] })).filter((h) => h.s);

  // Las bolas se encienden cuando la foto termina de volar hasta ellas.
  const [shown, setShown] = useState(t.lit);
  const [flyer, setFlyer] = useState<{ p: TreePerson; s: { x: number; y: number; d: number } } | null>(null);
  const last = useRef(t);
  useEffect(() => {
    const before = last.current;
    last.current = t;
    if (t.now && t.now !== before.now) fanfare();
    const fresh = t.lit.filter((id) => !before.lit.includes(id));
    if (!fresh.length) return setShown(t.lit);
    const one = fresh.length === 1 ? hung.find((h) => h.p.id === fresh[0]) : undefined;
    if (one && before.now === one.p.id) setFlyer(one);
    const wait = one && before.now === one.p.id ? FLY : 0;
    const timer = setTimeout(() => {
      setShown(t.lit);
      setFlyer(null);
      chime();
      for (const h of hung) {
        if (!fresh.includes(h.p.id)) continue;
        const v = view.current;
        sparks.current?.burst(v.x + h.s.x * v.k, v.y + h.s.y * v.k, '#ffd34d', 70, 0.8);
      }
    }, wait);
    return () => { clearTimeout(timer); setShown(t.lit); setFlyer(null); };
  }, [t.lit.join(), t.now]);

  const full = people.length > 0 && people.every((p) => shown.includes(p.id));
  const [party, setParty] = useState(false);
  useEffect(() => {
    if (!full) return setParty(false);
    const timers: ReturnType<typeof setTimeout>[] = [];
    let every: ReturnType<typeof setInterval> | undefined;
    timers.push(setTimeout(() => {
      setParty(true);
      jingle();
      sparks.current?.confetti();
      // Un minuto de fiesta grande y después cohetes sueltos hasta que se apague.
      const start = Date.now();
      every = setInterval(() => {
        const big = Date.now() - start < 60000;
        if (big || Math.random() < 0.22) sparks.current?.rocket();
        if (big && Math.random() < 0.6) sparks.current?.rocket();
        if (big && Math.random() < 0.04) sparks.current?.confetti();
      }, 520);
    }, 1100));
    return () => { timers.forEach(clearTimeout); clearInterval(every); };
  }, [full]);

  const now = people.find((p) => p.id === t.now);
  const lit = people.length ? shown.filter((id) => people.some((p) => p.id === id)).length / people.length : 0;
  const lamps = Math.round(LIGHTS.length * (0.3 + 0.7 * lit));

  return (
    <div className={`${party ? 'party' : ''} ${born ? 'nace' : ''}`}>
      <div className="stagebox" style={place_.style}>
        <div className="glow" style={{ opacity: 0.35 + lit * 0.65 }} />
        <Gifts />
        <canvas className="tree" ref={dim} />
        <canvas className="tree" ref={warm} style={{ opacity: 0.15 + lit * 0.85 }} />
        <Crop className="adornos" x={430} y={150} w={740} h={620}>
          <defs>
            {([['oro', '#ffe9a6', '#e0a52a', '#8a5a0c'], ['rojo', '#ff9aa5', '#d6293e', '#7c0f20'], ['azul', '#b9e3ff', '#2f7fd0', '#123f7c'], ['plata', '#ffffff', '#c3cfde', '#7688a0']]).map(([id, a, b, c]) => (
              <radialGradient key={id} id={id} cx=".35" cy=".3" r=".8"><stop offset="0" stopColor={a} /><stop offset=".45" stopColor={b} /><stop offset="1" stopColor={c} /></radialGradient>
            ))}
          </defs>
          <g fill="none" stroke="#e9bd58" strokeWidth="5" strokeLinecap="round" strokeDasharray="0 9.5">{BEADS.map((d) => <path key={d} d={d} />)}</g>
          <Ornaments taken={places} />
          {LIGHTS.map((l, i) => (i >= lamps ? <circle key={i} cx={l.x} cy={l.y} r="5.5" fill="#0a2f28" stroke="#4d8570" strokeWidth="1.5" /> : null))}
        </Crop>
          {[0, 1, 2].map((n) => (
            <Crop key={n} className={`tw t${n}`} x={430} y={170} w={740} h={590}>
              {LIGHTS.map((l, i) => (l.group === n && i < lamps ? <g key={i}><circle cx={l.x} cy={l.y} r="15" fill={l.color} opacity=".35" /><circle cx={l.x} cy={l.y} r="6.6" fill={l.color} /><circle cx={l.x - 1.4} cy={l.y - 1.6} r="2.2" fill="#fff" /></g> : null))}
            </Crop>
          ))}
        <Crop className="adornos" x={TREE.x - 136} y={TREE.top - 142} w={272} h={272}>
          <g transform={`translate(${TREE.x} ${TREE.top - 6})`}>
            <g className="rays">{Array.from({ length: 12 }, (_, i) => <path key={i} d="M-5 -40 L0 -128 L5 -40Z" fill="#ffe9a6" transform={`rotate(${i * 30})`} opacity={i % 2 ? 0.35 : 0.7} />)}</g>
            <g className="star"><Star /></g>
          </g>
        </Crop>

        {hung.map(({ p, s }) => <i key={p.id} className={`halo ${shown.includes(p.id) ? 'lit' : p.id === t.now ? 'now' : ''}`} style={{ left: s.x - s.d * 1.1, top: s.y - s.d * 1.1, width: s.d * 2.2, height: s.d * 2.2 }} />)}
        {hung.map(({ p, s }, i) => (
          <div key={p.id} className={`ball ${shown.includes(p.id) ? 'lit' : ''} ${p.id === t.now ? 'now' : ''}`}
            style={{ left: s.x - s.d / 2, top: s.y - s.d / 2, width: s.d, height: s.d, animationDelay: born ? `${2.6 + (i % 4) * 0.4}s, ${1 + i * 0.13}s` : `${-i * 1.3}s`, zIndex: hung.length - i }}>
            <i className="cap" />
            <div className="glass"><Face p={p} url={url} /></div>
            {p.name && <span>{p.name}</span>}
          </div>
        ))}
        <canvas className="monton" ref={ground} />
        <canvas className="aire" ref={air} />
        <Gifts front />

        {!party && <h1 className="title">{t.title}</h1>}
        {party && <><h1 className="feliz">Feliz</h1><h1 className="navidad">Navidad</h1></>}
        {t.message && <div className="sign" key={t.message}><p>{t.message}</p></div>}

        <footer className="ranking-tree">
          <div className="cinta">
            <strong><Trophy />Ranking</strong>
            <ol className={people.length > 9 ? 'many' : ''}>
              {people.map((p, i) => (
                <li key={p.id} className={`${shown.includes(p.id) ? 'lit' : ''} ${p.id === t.now ? 'now' : ''}`}>
                  <span className="pic"><Face p={p} url={url} />{shown.includes(p.id) && <Gift className="tag" />}<em>{i + 1}</em></span>
                  <b style={people.length > 9 ? undefined : { fontSize: Math.max(11, Math.min(19, 158 / Math.max(...p.name.split(' ').map((w) => w.length)))) }}>{p.name}</b>
                </li>
              ))}
              {!people.length && <li className="empty">Aquí saldrán todos, en el orden que pongas en el móvil</li>}
            </ol>
          </div>
        </footer>
      </div>
      {/* Presentación de quien recibe sus regalos: primero en grande y luego a un lado. */}
      <div className="stagebox over" style={place_.style}>
        {now && !flyer && (
          <div className="spot" key={now.id}>
            <i className="shade" />
            <div className="card-now">
              <i className="sun" />
              <div className="medal"><Face p={now} url={url} /></div>
              <h2>¡Le toca a {now.name || 'esta persona'}!</h2>
              <p><Gift /> Que pasen los regalos</p>
            </div>
          </div>
        )}
        {flyer && (
          <div className="flyer" style={{ '--x': `${flyer.s.x - 215}px`, '--y': `${flyer.s.y - 425}px`, '--k': flyer.s.d / 230, animationDuration: `${FLY}ms` } as CSSProperties}>
            <Face p={flyer.p} url={url} />
          </div>
        )}
      </div>
    </div>
  );
}

/** Pantalla de la TV: se engancha al código e insiste si se corta. */
export function TreeScreen({ code }: { code: string }) {
  const [t, setT] = useState<TreeView | null>(null);
  const [wait, setWait] = useState(false);
  const box = useWindow();
  const [here, setHere] = useState(false);
  const phone = !here && Math.min(box[0], box[1]) < 560 && matchMedia('(pointer: coarse)').matches;
  useEffect(() => {
    let run = 0;
    const join = async () => {
      const mine = ++run;
      while (mine === run && socket.connected) {
        try {
          const r = await socket.timeout(8000).emitWithAck('arbol:ver', { code });
          if (r.ok) { setWait(false); return; }
        } catch { /* se insiste */ }
        setWait(true);
        await new Promise((ok) => setTimeout(ok, 1500));
      }
    };
    // Si el servidor se reinició, las fotos pueden tardar un momento: mientras, se queda la que ya estaba.
    const state = (v: TreeView) => setT((old) => ({
      ...v, people: v.people.map((p) => ({ ...p, v: p.v || old?.people.find((o) => o.id === p.id)?.v || 0 })),
    }));
    socket.on('connect', join).on('arbol', state);
    if (socket.connected) void join();
    const awake = setInterval(() => fetch('/salud').catch(() => {}), 4 * 60_000);
    let lock: { release(): Promise<void> } | null = null;
    (navigator as any).wakeLock?.request('screen').then((l: typeof lock) => { lock = l; }, () => {});
    return () => { run++; clearInterval(awake); void lock?.release(); socket.off('connect', join).off('arbol', state); };
  }, [code]);
  if (phone) {
    return (
      <main className="mando">
        <header><h1>Esta pantalla es para la TV</h1><p className="lead">En tu móvil se usa el control: desde ahí pones las fotos, presentas a todos y enciendes las bolas.</p></header>
        <a className="btn" href="/?arbol">Ir al control</a>
        <section className="card"><p>En la TV abre <b>{location.host}/?tv</b> y escribe el código <b>{code}</b>.</p></section>
        <button className="plain" onClick={() => setHere(true)}>Ver la pantalla de la TV aquí</button>
      </main>
    );
  }
  if (!t) return <p className="loading">{wait ? `Buscando el árbol ${code}… Déjalo abierto en tu móvil.` : 'Preparando el árbol…'}</p>;
  return <Spectacle tv t={t} box={box} url={(p) => (p.v ? `/arbol/${t.code}/${p.id}?v=${p.v}` : null)} />;
}
