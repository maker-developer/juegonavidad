import { useEffect, useRef, useState } from 'react';
import { Camera, ChevronDown, ChevronUp, CloudRain, Eye, Gift, Heart, PartyPopper, Play, Plus, Rocket, RotateCw, Shuffle, SkipForward, Sparkles, Undo2, X } from 'lucide-react';
import { TREE_MAX, type RoomView, type TreeFx, type TreeScene, type TreeView } from '../../shared/types.ts';
import { seat, socket } from './net.ts';
import { shrink } from './photo.ts';
import { introTime } from './TreeIntro.tsx';
import { Spectacle, useWindow } from './TreeScene.tsx';

interface Person { id: string; name: string; photo: string | null; v: number; key: number }
/** El móvil guarda el árbol entero: si el servidor se reinicia, lo vuelve a poner. */
interface Saved {
  code: string; token: string; title: string; message: string; people: Person[]; lit: string[]; now: string | null; live: boolean;
  scene: TreeScene; run: number;
}
const EMPTY: Saved = { code: '', token: '', title: 'Nochebuena en familia', message: '', people: [], lit: [], now: null, live: false, scene: 'portada', run: 0 };
const KEY = 'arbol';
const load = (): Saved => {
  try {
    const s = JSON.parse(localStorage.getItem(KEY) ?? '{}');
    return { ...EMPTY, ...s, scene: s.scene ?? (s.live ? 'arbol' : 'portada') };
  } catch { return EMPTY; }
};
const keep = (s: Saved) => { try { localStorage.setItem(KEY, JSON.stringify(s)); } catch { /* sin espacio o en privado */ } };
const person = (name = '', photo: string | null = null): Person => ({
  id: Math.random().toString(36).slice(2, 10), name, photo, v: photo ? Date.now() : 0, key: Math.random(),
});
/** Sitios al azar que no coincidan con el orden del ranking. */
function mix(people: Person[]) {
  let next = people;
  for (let i = 0; i < 20; i++) {
    next = people.map((p) => ({ ...p, key: Math.random() }));
    if (people.length < 3 || next.some((p, k) => k > 0 && p.key < next[k - 1].key)) break;
  }
  return next;
}

/** Desde el podio: se lleva los nombres, las fotos y el orden de la partida. */
export async function treeFromGame(r: RoomView) {
  const old = load();
  if (old.people.length && !confirm('Ya tienes un árbol en este móvil. ¿Hacer uno nuevo con el ranking de esta partida?')) return void (location.href = '/?arbol');
  const people = await Promise.all([...r.players].filter((p) => !p.name.includes('(robot)')).sort((a, b) => a.place - b.place).map(async (p) => {
    let photo: string | null = null;
    if (p.photo) {
      try {
        const blob = await (await fetch(`/foto/${r.code}/${p.id}?v=${p.photo}`)).blob();
        photo = await new Promise((ok) => { const f = new FileReader(); f.onload = () => ok(String(f.result)); f.onerror = () => ok(null); f.readAsDataURL(blob); });
      } catch { /* se pone a mano */ }
    }
    return person(p.name, photo);
  }));
  keep({ ...EMPTY, people: mix(people) });
  try { sessionStorage.setItem('arbolSala', JSON.stringify(seat.get())); } catch { /* la TV se conecta con el código */ }
  location.href = '/?arbol';
}

/** Lo mismo que saldrá en la TV, dentro del móvil y sin tocar la TV. */
function Preview({ s, onClose }: { s: Saved; onClose: () => void }) {
  const [w, h] = useWindow();
  const people = s.people.filter((p) => p.name.trim() || p.photo).map((p) => ({ ...p, v: p.photo ? 1 : 0 }));
  const [t, set] = useState<TreeView>({ code: '', title: s.title, message: s.message, people, lit: [], now: null, scene: 'presenta', run: 1 });
  const [big, setBig] = useState(false);
  const tall = h > w;
  const next = people.find((p) => !t.lit.includes(p.id));
  const box = big ? (tall ? [h, w] : [w, h]) : tall ? [w, (w * 9) / 16] : [Math.min(w, ((h - 150) * 16) / 9), Math.min(h - 150, (w * 9) / 16)];
  const step = () => set((o) => (o.now ? { ...o, scene: 'arbol', lit: [...o.lit, o.now], now: null } : { ...o, scene: 'arbol', now: next?.id ?? null }));
  return (
    <div className="previa" role="dialog" aria-label="Vista previa">
      <div className="cuadro" style={big && tall ? { width: h, height: w, transform: `translate(${w}px, 0) rotate(90deg)`, transformOrigin: '0 0', position: 'absolute', left: 0, top: 0 } : { width: box[0], height: box[1] }}>
        <Spectacle t={t} box={box} url={(p) => people.find((x) => x.id === p.id)?.photo ?? null} />
        {big && <button className="cerrar" onClick={() => setBig(false)} aria-label="Salir de la vista grande"><X /></button>}
      </div>
      {!big && (
        <div className="opciones">
          <p>Así se verá en la TV. Aquí puedes probar sin que nadie lo vea.</p>
          <button className="btn" onClick={() => setBig(true)}><RotateCw /> Ver en grande{tall ? ' (gira el móvil)' : ''}</button>
          <div className="fx">
            <button onClick={() => set((o) => ({ ...o, scene: 'presenta', run: o.run + 1, lit: [], now: null }))}><Play /> Presentación</button>
            <button onClick={() => set((o) => ({ ...o, scene: 'arbol', lit: [], now: null }))}><Eye /> El árbol</button>
            <button disabled={!next} onClick={step}><Gift /> {t.now ? 'Encender' : 'Llamar'}</button>
            <button onClick={() => set((o) => ({ ...o, scene: 'arbol', lit: people.map((p) => p.id), now: null }))}><Rocket /> El final</button>
          </div>
          <button className="soft" onClick={onClose}>Cerrar</button>
        </div>
      )}
    </div>
  );
}

const Pic = ({ p }: { p: Person }) => <span className="avatar">{p.photo ? <img src={p.photo} alt="" /> : <b>{[...p.name][0]?.toUpperCase() ?? '?'}</b>}</span>;

export function TreeControl() {
  const [s, setS] = useState(load);
  const [online, setOnline] = useState(socket.connected);
  const [screens, setScreens] = useState(0);
  const [error, setError] = useState('');
  const [draft, setDraft] = useState(s.message);
  const [look, setLook] = useState(false);
  const [until, setUntil] = useState(0);
  const [, tick] = useState(0);
  const cur = useRef(s);
  cur.current = s;
  const change = (part: Partial<Saved>) => setS((old) => ({ ...old, ...part }));

  // Un solo envío a la vez, siempre con lo último; así nada llega desordenado.
  const busy = useRef(false);
  const again = useRef(false);
  const send = async () => {
    if (busy.current) { again.current = true; return; }
    busy.current = true;
    do {
      again.current = false;
      const { code, token, people, ...rest } = cur.current;
      let from: unknown = null;
      try { from = JSON.parse(sessionStorage.getItem('arbolSala') ?? 'null'); } catch { /* nada */ }
      try {
        const r = await socket.timeout(10000).emitWithAck('arbol:poner', {
          code, token, seat: from, state: { ...rest, people: people.map(({ photo, ...p }) => p) },
        });
        if (from) sessionStorage.removeItem('arbolSala');
        if (r.code !== cur.current.code) { cur.current = { ...cur.current, code: r.code, token: r.token }; change({ code: r.code, token: r.token }); }
        setScreens(r.screens);
        for (const id of r.missing as string[]) {
          const p = cur.current.people.find((x) => x.id === id);
          if (p?.photo) await socket.timeout(25000).emitWithAck('arbol:foto', { code: r.code, token: r.token, id, v: p.v, photo: p.photo });
        }
      } catch {
        if (socket.connected) { again.current = true; await new Promise((ok) => setTimeout(ok, 1000)); }
      }
    } while (again.current && socket.connected);
    busy.current = false;
  };
  useEffect(() => {
    keep(s);
    const t = setTimeout(() => { if (socket.connected) void send(); }, 120);
    return () => clearTimeout(t);
  }, [s]);
  useEffect(() => {
    const up = () => { setOnline(true); void send(); };
    const down = () => setOnline(false);
    // Al desbloquear el móvil la conexión puede estar muerta sin saberlo.
    const wake = () => { if (!document.hidden) { if (socket.connected) void send(); else socket.connect(); } };
    socket.on('connect', up).on('disconnect', down).on('arbol:pantallas', setScreens);
    document.addEventListener('visibilitychange', wake);
    setOnline(socket.connected);
    const awake = setInterval(() => fetch('/salud').catch(() => {}), 4 * 60_000);
    let lock: { release(): Promise<void> } | null = null;
    (navigator as any).wakeLock?.request('screen').then((l: typeof lock) => { lock = l; }, () => {});
    return () => { clearInterval(awake); void lock?.release(); document.removeEventListener('visibilitychange', wake); socket.off('connect', up).off('disconnect', down).off('arbol:pantallas', setScreens); };
  }, []);

  const set = (id: string, part: Partial<Person>) => setS((old) => ({ ...old, people: old.people.map((p) => (p.id === id ? { ...p, ...part } : p)) }));
  const move = (i: number, by: number) => {
    const people = [...s.people];
    [people[i], people[i + by]] = [people[i + by], people[i]];
    change({ people });
  };
  const photo = async (id: string, f?: File) => {
    if (!f) return;
    try { set(id, { photo: await shrink(f, 512), v: Date.now() }); setError(''); } catch { setError('No se pudo abrir esa foto. Prueba con otra.'); }
  };
  const several = async (files: FileList | null) => {
    const room = TREE_MAX - s.people.length;
    for (const f of [...(files ?? [])].slice(0, room)) {
      try { const p = person('', await shrink(f, 512)); setS((old) => ({ ...old, people: [...old.people, p] })); } catch { setError('Alguna foto no se pudo abrir.'); }
    }
  };
  const fx = (kind: TreeFx) => socket.emit('arbol:efecto', { code: s.code, token: s.token, kind });

  useEffect(() => {
    if (until < Date.now()) return;
    const t = setInterval(() => { tick((n) => n + 1); if (Date.now() > until) clearInterval(t); }, 500);
    return () => clearInterval(t);
  }, [until]);

  const people = s.people.filter((p) => p.name.trim() || p.photo);
  const now = people.find((p) => p.id === s.now);
  const next = people.find((p) => !s.lit.includes(p.id));
  const label = (p: Person) => p.name.trim() || `Persona ${people.indexOf(p) + 1}`;

  const present = () => {
    if (!screens && !confirm('La TV todavía no está conectada. ¿Empezar la presentación de todos modos?')) return;
    setUntil(Date.now() + introTime(people.length) + 1500);
    change({ live: true, scene: 'presenta', run: Date.now(), people: mix(people), lit: [], now: null });
  };
  const waiting = s.scene === 'presenta' && until > Date.now();

  const top = (
    <>
      {look && <Preview s={s} onClose={() => setLook(false)} />}
      <header><h1>El árbol de los regalos</h1><p className="lead">Tú controlas todo desde aquí y se ve en la TV.</p></header>
      <section className="card pair">
        <div><small>Código para la TV</small><strong>{s.code || '····'}</strong></div>
        <span className={`chip ${screens ? 'ok' : ''}`}>{!online ? 'Conectando…' : screens ? 'TV conectada' : 'Falta la TV'}</span>
        {!screens && <p>En la TV abre <b>{location.host}/?tv</b> y escribe el código.</p>}
      </section>
      {error && <p className="error" role="alert">{error}</p>}
    </>
  );

  if (!s.live) {
    return (
      <main className="mando">
        {top}
        <section style={{ display: 'grid', gap: 10 }}>
          <h2>¿Quiénes son?</h2>
          <p className="lead">Ponlos en el orden del ranking. En el árbol salen mezclados.</p>
          <ol className="folks">
            {s.people.map((p, i) => (
              <li key={p.id}>
                <em>{i + 1}</em>
                <label className="photo" aria-label={`Foto de ${p.name || `la persona ${i + 1}`}`}>
                  {p.photo ? <img src={p.photo} alt="" /> : <Camera />}
                  <input type="file" accept="image/*" onChange={(e) => { void photo(p.id, e.target.files?.[0]); e.target.value = ''; }} />
                </label>
                <input value={p.name} maxLength={16} placeholder="Nombre" autoComplete="off" aria-label={`Nombre de la persona ${i + 1}`} onChange={(e) => set(p.id, { name: e.target.value })} />
                <span className="moves">
                  <button disabled={!i} aria-label="Subir" onClick={() => move(i, -1)}><ChevronUp /></button>
                  <button disabled={i === s.people.length - 1} aria-label="Bajar" onClick={() => move(i, 1)}><ChevronDown /></button>
                </span>
                <button className="del" aria-label={`Quitar a ${p.name || 'esta persona'}`} onClick={() => (!p.name && !p.photo || confirm(`¿Quitar a ${label(p)}?`)) && change({ people: s.people.filter((x) => x.id !== p.id), lit: s.lit.filter((x) => x !== p.id), now: s.now === p.id ? null : s.now })}><X /></button>
              </li>
            ))}
          </ol>
          {s.people.length < TREE_MAX && (
            <>
              <button className="soft" onClick={() => change({ people: [...s.people, person()] })}><Plus /> Añadir persona</button>
              <label className="soft" style={{ cursor: 'pointer' }}><Camera /> Subir varias fotos a la vez
                <input type="file" accept="image/*" multiple hidden onChange={(e) => { void several(e.target.files); }} />
              </label>
            </>
          )}
        </section>
        <label className="field">Título en la TV
          <input value={s.title} maxLength={40} onChange={(e) => change({ title: e.target.value })} />
        </label>
        <button className="soft" disabled={!people.length} onClick={() => setLook(true)}><Eye /> Ver aquí cómo queda</button>
        {s.lit.length > 0
          ? <button className="btn" onClick={() => change({ live: true, scene: 'arbol' })}><Gift /> Seguir con la entrega</button>
          : <button className="btn" disabled={!people.length} onClick={present}><Play /> Empezar la presentación en la TV</button>}
      </main>
    );
  }

  return (
    <main className="mando">
      {top}
      <section className="card turno">
        {waiting ? (
          <>
            <h2>Presentando a todos en la TV</h2>
            <p>Quedan {Math.ceil((until - Date.now()) / 1000)} segundos. Después sale el árbol con la lluvia de fotos.</p>
            <button className="soft" onClick={() => { setUntil(0); change({ scene: 'arbol' }); }}><SkipForward /> Saltar al árbol</button>
          </>
        ) : now ? (
          <>
            <Pic p={now} />
            <h2>{label(now)} está recibiendo</h2>
            <button className="btn" onClick={() => change({ scene: 'arbol', lit: [...s.lit, now.id], now: null })}><Sparkles /> Encender su bola</button>
            <button className="plain" onClick={() => change({ now: null })}>Cancelar</button>
          </>
        ) : next ? (
          <>
            <Pic p={next} />
            <h2>{s.lit.length ? 'Ahora le toca a' : 'Empieza'} {label(next)}</h2>
            <button className="btn" onClick={() => change({ scene: 'arbol', now: next.id })}><Gift /> Llamar a {label(next)}</button>
          </>
        ) : (
          <>
            <h2>¡El árbol está completo!</h2>
            <p>En la TV hay fuegos artificiales. ¡Feliz Navidad!</p>
            <button className="btn" onClick={() => fx('fuegos')}><Rocket /> Más fuegos artificiales</button>
          </>
        )}
        {!waiting && !now && s.lit.length > 0 && <button className="soft" onClick={() => change({ lit: s.lit.slice(0, -1) })}><Undo2 /> Apagar la última</button>}
      </section>
      <section style={{ display: 'grid', gap: 10 }}>
        <h3>Toca una bola para encenderla o apagarla</h3>
        <div className="mini-list">
          {people.map((p) => (
            <button key={p.id} aria-pressed={s.lit.includes(p.id)} className={s.lit.includes(p.id) ? 'on' : p.id === s.now ? 'now' : ''}
              onClick={() => change(s.lit.includes(p.id) ? { lit: s.lit.filter((x) => x !== p.id) } : { scene: 'arbol', lit: [...s.lit, p.id], now: s.now === p.id ? null : s.now })}>
              <Pic p={p} />{label(p)}
            </button>
          ))}
        </div>
      </section>
      <section className="card">
        <h3>Efectos en la TV</h3>
        <div className="fx">
          <button onClick={() => fx('fuegos')}><Rocket /> Fuegos</button>
          <button onClick={() => fx('confeti')}><PartyPopper /> Confeti</button>
          <button onClick={() => fx('corazones')}><Heart /> Corazones</button>
          <button onClick={() => fx('estrellas')}><Sparkles /> Estrellas</button>
          <button className="ancho" onClick={() => fx('lluvia')}><CloudRain /> Lluvia de fotos</button>
        </div>
      </section>
      <form className="card" onSubmit={(e) => { e.preventDefault(); change({ message: draft.trim() }); }}>
        <h3>Cartel en la TV</h3>
        <div className="say">
          <input value={draft} maxLength={90} placeholder="¡Gracias, abuela!" aria-label="Texto del cartel" onChange={(e) => setDraft(e.target.value)} />
          <button className="btn small">Poner</button>
        </div>
        {s.message && <button type="button" className="plain" onClick={() => { setDraft(''); change({ message: '' }); }}>Quitar el cartel</button>}
      </form>
      <button className="soft" onClick={() => setLook(true)}><Eye /> Ver aquí cómo se ve la TV</button>
      <button className="soft" onClick={() => confirm('¿Repetir la presentación? Se apagan todas las bolas.') && present()}><Play /> Repetir la presentación</button>
      <button className="soft" onClick={() => change({ people: mix(s.people) })}><Shuffle /> Mezclar las bolas otra vez</button>
      <button className="soft" onClick={() => change({ live: false, now: null })}>Cambiar nombres, fotos u orden</button>
      <button className="plain" onClick={() => confirm('¿Apagar todas las bolas y empezar de nuevo?') && change({ lit: [], now: null })}>Apagar todo y empezar de nuevo</button>
    </main>
  );
}
