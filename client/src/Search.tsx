import { useEffect, useRef, useState, type ReactNode } from 'react';
import { Check, LoaderCircle, MessageCircle, Search, SearchX, Share2, UserPlus, WifiOff, X } from 'lucide-react';
import QRCode from 'qrcode';
import type { Account, Card, Relation } from '../../shared/types.ts';
import { fold } from '../../shared/buscar.ts';
import { ask, playWith, refresh, seen, toast, useAccount } from './cuenta.ts';
import { talkTo } from './chat.ts';
import { Face } from './Cara.tsx';
import { Head } from './Plena.tsx';

/** Marca lo que coincide con lo escrito, aunque lleve acentos. */
export function Mark({ text, q }: { text: string; q: string }) {
  const part = fold(q);
  // Letra a letra, para que un acento no corra las posiciones.
  const plain = [...text].map((c) => fold(c) || ' ').join('');
  const at = part ? (plain.startsWith(part) ? 0 : plain.indexOf(` ${part}`) >= 0 ? plain.indexOf(` ${part}`) + 1 : plain.indexOf(part)) : -1;
  if (at < 0 || plain.length !== text.length) return <>{text}</>;
  return <>{text.slice(0, at)}<mark>{text.slice(at, at + part.length)}</mark>{text.slice(at + part.length)}</>;
}

const plural = (n: number, one: string, many: string) => (n === 1 ? `1 ${one}` : `${n} ${many}`);
/** Lo que ayuda a saber si es esa persona. */
const hint = (c: Card) => (c.games ? `${plural(c.games, 'partida', 'partidas')} contigo` : c.mutual ? `${plural(c.mutual, 'amistad', 'amistades')} en común` : '');

function Person({ c, q = '', onChange }: { c: Card; q?: string; onChange: (c: Card, rel: Relation) => void }) {
  const { notice } = useAccount();
  const [busy, setBusy] = useState(false);
  const change = async (op: string) => {
    setBusy(true);
    const r = await ask('amigos:cambiar', { op, id: c.id });
    setBusy(false);
    if (!r.ok) return toast(r.error!);
    if (notice?.from.id === c.id) seen();
    onChange(c, r.rel);
    void refresh();
  };
  const why = hint(c);
  return (
    <li className="friend">
      <Face c={c} />
      <div><b><Mark text={c.name} q={q} /></b><small>@<Mark text={c.alias} q={q} />{why && ` · ${why}`}</small></div>
      {c.rel === 'amigo' ? (
        <><button className="mini" aria-label={`Chatear con ${c.name}`} onClick={() => void talkTo(c.id)}><MessageCircle /></button><button className="mini go" onClick={() => void playWith(c.id, c.name)}>Jugar</button></>
      ) : c.rel === 'enviada' ? <button className="mini sent" disabled={busy} aria-label={`Cancelar la solicitud a ${c.name}`} onClick={() => void change('quitar')}><Check /> Enviada</button>
        : <button className="mini go" disabled={busy} onClick={() => void change(c.rel === 'recibida' ? 'aceptar' : 'pedir')}>{busy ? <LoaderCircle className="spin" /> : <UserPlus />} {c.rel === 'recibida' ? 'Aceptar' : 'Agregar'}</button>}
    </li>
  );
}

const Blank = ({ icon, title, children }: { icon: ReactNode; title: string; children?: ReactNode }) => (
  <div className="blank"><i>{icon}</i><b>{title}</b>{children}</div>
);

export const Ghosts = () => <ul aria-hidden>{[0, 1, 2].map((i) => <li key={i} className="friend ghost"><i /><div><b /><small /></div></li>)}</ul>;

type State = { kind: 'corta' } | { kind: 'buscando' } | { kind: 'error'; text: string } | { kind: 'lista'; q: string; found: Card[] };

const linkOf = (me: Account) => `${location.origin}/?amigo=${me.alias}`;
async function shareMe(me: Account) {
  try {
    if (navigator.share) return await navigator.share({ title: 'Sabichoso', text: 'Agrégame en Sabichoso', url: linkOf(me) });
    await navigator.clipboard.writeText(linkOf(me)); toast('Enlace copiado');
  } catch { /* canceló */ }
}
/** El código para que apunten con la cámara, y el mismo enlace para mandarlo. */
function MyCode({ me }: { me: Account }) {
  const [qr, setQr] = useState('');
  const link = linkOf(me);
  useEffect(() => { QRCode.toDataURL(link, { margin: 0, width: 480, color: { dark: '#1b1540', light: '#ffffff' } }).then(setQr).catch(() => {}); }, [link]);
  return <section className="micodigo"><div>{qr ? <img src={qr} alt={`Código QR para agregar a ${me.name}`} /> : <i />}<b>@{me.alias}</b></div><button className="btn yes" onClick={() => void shareMe(me)}><Share2 /> Enviar mi enlace</button></section>;
}

/** Agregar gente: buscar, enseñar el código propio y a quién quizás conoce. */
export function Add({ me, first, sent, cancel, changed, back }: { me: Account; first: Card | null; sent: Card[]; cancel: (c: Card) => void; changed: () => void; back?: () => void }) {
  const { version } = useAccount();
  const [q, setQ] = useState('');
  const [st, setSt] = useState<State>({ kind: 'corta' });
  const [again, setAgain] = useState(0);
  const input = useRef<HTMLInputElement>(null);
  const text = fold(q);
  useEffect(() => {
    if (text.length < 2) return setSt({ kind: 'corta' });
    let live = true;
    // Lo que ya se ve se queda hasta que llega lo nuevo: la lista no parpadea con cada letra.
    setSt((s) => (s.kind === 'lista' && s.found.length ? s : { kind: 'buscando' }));
    const t = setTimeout(async () => {
      const r = await ask('amigos:buscar', { q: text });
      if (live) setSt(r.ok ? { kind: 'lista', q: text, found: r.found } : { kind: 'error', text: r.error! });
    }, 220);
    return () => { live = false; clearTimeout(t); };
  }, [text, again]);
  // Si alguien acepta mientras se mira la lista, su botón cambia sin que nada parpadee.
  useEffect(() => {
    if (st.kind !== 'lista' || st.q !== text) return;
    let live = true;
    void ask('amigos:buscar', { q: text }).then((r) => { if (live && r.ok) setSt((s) => (s.kind === 'lista' && s.q === text ? { ...s, found: r.found } : s)); });
    return () => { live = false; };
  }, [version]);
  const [seed, setSeed] = useState(first);
  useEffect(() => { if (first) setSeed(first); }, [first]);
  const update = (c: Card, rel: Relation) => {
    setSt((s) => (s.kind === 'lista' ? { ...s, found: s.found.map((x) => (x.id === c.id ? { ...x, rel } : x)) } : s));
    setSeed((x) => (x?.id === c.id ? { ...x, rel } : x));
    changed();
  };
  const stale = st.kind === 'buscando' || (st.kind === 'lista' && st.q !== text);
  const mine = st.kind === 'lista' ? st.found.filter((c) => c.rel === 'amigo') : [];
  const others = st.kind === 'lista' ? st.found.filter((c) => c.rel !== 'amigo') : [];
  return (
    <>
      <Head title="Agregar" back={back} />
      <div className="adentro agregar">
      <form className="search" role="search" onSubmit={(e) => { e.preventDefault(); input.current?.blur(); setAgain((n) => n + 1); }}>
        {stale && q ? <LoaderCircle className="spin" /> : <Search />}
        <input ref={input} type="search" value={q} maxLength={24} placeholder="Nombre o alias" enterKeyHint="search" autoCapitalize="none" autoComplete="off" autoCorrect="off" spellCheck={false} aria-label="Buscar personas" onChange={(e) => setQ(e.target.value)} />
        {q && <button type="button" aria-label="Borrar la búsqueda" onClick={() => { setQ(''); input.current?.focus(); }}><X /></button>}
      </form>
      {!q ? (
        <>
          {seed && <ul className="results"><Person c={seed} onChange={update} /></ul>}
          <MyCode me={me} />
          <Known me={me} changed={changed} />
          {sent.length > 0 && <section><h3>Esperan respuesta</h3><ul>{sent.map((c) => <li key={c.id} className="friend"><Face c={c} /><div><b>{c.name}</b><small>@{c.alias}</small></div><button className="mini" aria-label={`Cancelar la solicitud a ${c.name}`} onClick={() => cancel(c)}>Cancelar</button></li>)}</ul></section>}
        </>
      ) : (
        <div className="found" aria-live="polite" aria-busy={stale}>
          {st.kind === 'buscando' && <Ghosts />}
          {st.kind === 'error' && <Blank icon={<WifiOff />} title={st.text}><button className="mini" onClick={() => setAgain((n) => n + 1)}>Volver a buscar</button></Blank>}
          {mine.length > 0 && <section><h3>Tus amistades</h3><ul>{mine.map((c) => <Person key={c.id} c={c} q={text} onChange={update} />)}</ul></section>}
          {others.length > 0 && <section>{mine.length > 0 && <h3>Más personas</h3>}<ul>{others.map((c) => <Person key={c.id} c={c} q={text} onChange={update} />)}</ul></section>}
          {st.kind === 'lista' && !st.found.length && (
            <Blank icon={<SearchX />} title={`Nadie aparece como «${q.trim()}»`}><button className="btn small" onClick={() => void shareMe(me)}><Share2 /> Enviar mi enlace</button></Blank>
          )}
        </div>
      )}
      </div>
    </>
  );
}

function Known({ me, changed }: { me: Account; changed: () => void }) {
  const { version } = useAccount();
  const [list, setList] = useState<Card[]>([]);
  useEffect(() => { void ask('amigos:conocidos').then((r) => { if (r.ok) setList((old) => [...old.filter((c) => c.rel === 'enviada'), ...r.known.filter((c: Card) => !old.some((x) => x.id === c.id && x.rel === 'enviada'))]); }); }, [me.id, version]);
  if (!list.length) return null;
  return <section><h3>Quizás conoces a</h3><ul>{list.map((c) => <Person key={c.id} c={c} onChange={(x, rel) => { setList((l) => l.map((y) => (y.id === x.id ? { ...y, rel } : y))); changed(); }} />)}</ul></section>;
}
