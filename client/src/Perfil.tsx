/** El perfil: quién es, sus números y su colección. Editar, ajustes y bloqueados son pantallas aparte. */
import { useEffect, useRef, useState, type FormEvent, type ReactNode } from 'react';
import { Ban, Bell, Camera, ChevronRight, Download, LogOut, Pencil, Search, Settings, Share2, Trash2, Volume2, VolumeX, X } from 'lucide-react';
import type { Account, Card } from '../../shared/types.ts';
import { ask, canInstall, canPush, install, installed, isIOS, openSheet, pushOn, reconnect, remember, setMe, setPush, toast, useAccount } from './cuenta.ts';
import { forgetDrafts, forgetTalks } from './chat.ts';
import { Face } from './Cara.tsx';
import { Bests, Figures, forgetStats, Shelf, useStats } from './Logros.tsx';
import { profile } from './net.ts';
import { shrink } from './photo.ts';
import { Bar, Head, Screen, travel, useWide } from './Plena.tsx';
import { setSound, soundOn } from './sound.ts';
import { sure } from './sure.tsx';
import { tint } from './tint.ts';

export function Toggle({ on, set, children, disabled }: { on: boolean; set: (v: boolean) => void; children: ReactNode; disabled?: boolean }) {
  return <button className="toggle" role="switch" aria-checked={on} disabled={disabled} onClick={() => set(!on)}><span>{children}</span><i /></button>;
}

async function save(d: object): Promise<{ me?: Account; error?: string }> {
  const r = await ask('cuenta:guardar', d);
  if (!r.ok) return { error: r.error! };
  setMe(r.me);
  return { me: r.me };
}
async function photo(f?: File) {
  if (!f) return;
  try {
    const data = await shrink(f);
    const r = await save({ photo: data });
    if (r.me) profile.set({ ...profile.get(), photo: data }); else toast(r.error!);
  } catch { toast('No se pudo abrir esa foto. Prueba con otra.'); }
}
const Pic = ({ me }: { me: Account }) => (
  <label className="pic"><Face c={me} /><span><Camera /></span><input type="file" accept="image/*" aria-label="Cambiar la foto" onChange={(e) => { void photo(e.target.files?.[0]); e.target.value = ''; }} /></label>
);

function Edit({ me, back }: { me: Account; back: () => void }) {
  const [name, setName] = useState(me.name);
  const [alias, setAlias] = useState(me.alias);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const same = name.trim() === me.name && alias === me.alias;
  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (same) return back();
    setBusy(true);
    const r = await save({ name, alias });
    setBusy(false);
    if (!r.me) return setError(r.error!);
    profile.set({ ...profile.get(), name: r.me.name });
    back();
  };
  return (
    <>
      <Head title="Editar perfil" back={back} />
      <form className="adentro editar" onSubmit={submit}>
        <Pic me={me} />
        <label className="field">Nombre<input value={name} maxLength={14} required autoComplete="off" onChange={(e) => setName(e.target.value)} /></label>
        <label className="field">Alias<span className="arrobado"><i>@</i><input value={alias} maxLength={16} required autoCapitalize="none" autoComplete="off" spellCheck={false} onChange={(e) => { setAlias(e.target.value.toLowerCase().replace(/^@/, '')); setError(''); }} /></span></label>
        {error && <p className="error" role="alert">{error}</p>}
        <button className="btn yes" disabled={busy || !name.trim() || !alias}>{busy ? 'Guardando…' : 'Guardar'}</button>
      </form>
    </>
  );
}

async function leave() {
  if (await pushOn().catch(() => false)) await setPush(false).catch(() => {});
  await fetch('/api/salir', { method: 'POST' }).catch(() => {});
  forgetDrafts(); forgetStats(); remember(null); openSheet(null); reconnect();
}
async function erase() {
  if (!(await sure('¿Borrar tu cuenta con todo lo que tiene? No se puede deshacer.', 'Borrar', true))) return;
  const r = await ask('cuenta:borrar');
  if (!r.ok) return toast(r.error!);
  await leave(); toast('Tu cuenta se borró');
}

function Prefs({ me, back, go }: { me: Account; back: () => void; go: (sub: string) => void }) {
  const [push, setPushOn] = useState(false);
  const [sound, setSoundOn] = useState(soundOn());
  const [help, setHelp] = useState(false);
  useEffect(() => { void pushOn().then(setPushOn); }, []);
  const denied = canPush() && Notification.permission === 'denied';
  const offer = !installed() && (canInstall() || isIOS);
  return (
    <>
      <Head title="Ajustes" back={back} />
      <div className="adentro prefs">
        <div>
          <Toggle on={sound} set={(v) => setSoundOn(setSound(v))}>{sound ? <Volume2 /> : <VolumeX />} Sonido</Toggle>
          {(canPush() || isIOS) && <Toggle on={push} disabled={!canPush() || denied} set={(v) => { setPushOn(v); void setPush(v).then(setPushOn); }}><Bell /><span>Avisos{denied ? <small>Bloqueados en tu navegador</small> : !canPush() && <small>Instala primero la app</small>}</span></Toggle>}
          <Toggle on={me.findable} set={(v) => void save({ findable: v }).then((r) => r.error && toast(r.error))}><Search /> Aparecer en el buscador</Toggle>
        </div>
        <div>
          {offer && <button className="row" onClick={() => (canInstall() ? void install() : setHelp(!help))}><Download /> Instalar la app<ChevronRight /></button>}
          {help && <p className="pista">Toca <Share2 /> en Safari y luego <b>Añadir a pantalla de inicio</b></p>}
          <button className="row" onClick={() => go('bloqueados')}><Ban /> Personas bloqueadas<ChevronRight /></button>
        </div>
        <div>
          <button className="row" onClick={() => void leave()}><LogOut /><span>Cerrar sesión{me.email && <small>{me.email}</small>}</span></button>
          <button className="row malo" onClick={() => void erase()}><Trash2 /> Borrar mi cuenta</button>
        </div>
        <a className="legal" href="/privacidad.html">Privacidad</a>
      </div>
    </>
  );
}

function Blocked({ back }: { back: () => void }) {
  const [list, setList] = useState<Card[] | null>(null);
  useEffect(() => { void ask('amigos:bloqueados').then((r) => (r.ok ? setList(r.blocked) : toast(r.error!))); }, []);
  const free = async (c: Card) => {
    const r = await ask('amigos:cambiar', { op: 'desbloquear', id: c.id });
    if (!r.ok) return toast(r.error!);
    setList((l) => l!.filter((x) => x.id !== c.id)); forgetTalks();
  };
  return (
    <>
      <Head title="Personas bloqueadas" back={back} />
      <div className="adentro">
        {list?.map((c) => <div key={c.id} className="friend"><Face c={c} /><div><b>{c.name}</b><small>@{c.alias}</small></div><button className="mini" onClick={() => void free(c)}>Desbloquear</button></div>)}
        {list && !list.length && <div className="blank"><i><Ban /></i><b>No has bloqueado a nadie</b></div>}
      </div>
    </>
  );
}

export function Profile({ me, over, room }: { me: Account; over: ReactNode; room: boolean }) {
  const { sub } = useAccount();
  const wide = useWide();
  const { st, error } = useStats(me.id);
  const body = useRef<HTMLDivElement>(null);
  const at = useRef(0);
  const go = (to: string) => {
    const into = !sub && !!to;
    if (into) at.current = body.current?.scrollTop ?? 0;
    travel(to && !(sub === 'bloqueados') ? 'va' : 'vuelve', () => openSheet('perfil', to), { after: () => { if (!to) body.current?.scrollTo(0, at.current); } });
  };
  const close = () => openSheet(null);
  const step = () => (sub ? go(sub === 'bloqueados' ? 'ajustes' : '') : close());
  const wear = (id: string) => void save({ frame: id }).then((r) => r.error && toast(r.error));
  const hero = (
    <header className="heroe">
      <div className="aros"><Pic me={me} /></div>
      <h2>{me.name}</h2>
      <p>@{me.alias}</p>
      <button className="lapiz" aria-current={wide && sub === 'editar' ? 'page' : undefined} onClick={() => go('editar')}><Pencil /> Editar</button>
    </header>
  );
  const gear = <button aria-label="Ajustes" aria-current={wide && !!sub && sub !== 'editar' ? 'page' : undefined} onClick={() => go('ajustes')}><Settings /></button>;
  const bar = <Bar title={me.name} scroll={body} left={room && gear} right={room ? <button aria-label="Cerrar" onClick={close}><X /></button> : gear} />;
  const rest = st ? <><Bests st={st} /><Shelf st={st} me={me} wear={wear} /></> : error && <p className="empty">{error}</p>;
  const inner = sub === 'editar' ? <Edit me={me} back={() => go('')} /> : sub === 'ajustes' ? <Prefs me={me} back={() => go('')} go={go} /> : sub === 'bloqueados' ? <Blocked back={() => go('ajustes')} /> : null;
  return (
    <Screen label="Tu perfil" name="perfil" tone={tint(me.id) as unknown as [string, string]} two={wide} nav={!room && (wide || !sub) && 'perfil'} back={step} over={over}>
      {wide ? (
        <><section className="lado">{bar}{hero}<Figures st={st} /></section><div className="pane">{inner ?? <div className="adentro">{rest}</div>}</div></>
      ) : <div className="pane">{inner ?? <>{bar}<div className="rueda" ref={body}>{hero}<div className="adentro"><Figures st={st} />{rest}</div></div></>}</div>}
    </Screen>
  );
}
