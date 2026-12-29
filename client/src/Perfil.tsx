/** El perfil: quién es, sus números y sus trofeos, todo a la vista. Lo demás son pantallas aparte. */
import { useEffect, useRef, useState, type FormEvent, type ReactNode } from 'react';
import type { Account, Card } from '../../shared/types.ts';
import { ask, canInstall, canPush, install, installed, isIOS, openSheet, pushOn, reconnect, remember, setMe, setPush, toast, useAccount } from './cuenta.ts';
import { forgetDrafts, forgetTalks } from './chat.ts';
import { Face } from './Cara.tsx';
import { Ajuste, Altavoz, AltavozNo, Camara, Campana, CampanaNo, Candado, Cerrar, Lapiz, LupaColor, Movil, Papelera, Prohibido, Puerta, Safari, Sigue } from './Figuras.tsx';
import { Figures, forgetStats, Trophies, useStats } from './Logros.tsx';
import { Palmares } from './Palmares.tsx';
import { profile } from './net.ts';
import { shrink } from './photo.ts';
import { Bar, colors, Head, Screen, travel, useWide, Wall } from './Plena.tsx';
import { setSound, soundOn } from './sound.ts';
import { sure } from './sure.tsx';
import { tint } from './tint.ts';
import { Showcase } from './Trofeos.tsx';
import feliz from './ave-feliz.svg';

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
  <label className="pic"><Face c={me} /><span><Camara /></span><input type="file" accept="image/*" aria-label="Cambiar la foto" onChange={(e) => { void photo(e.target.files?.[0]); e.target.value = ''; }} /></label>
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
        <button className="btn" disabled={busy || !name.trim() || !alias}>{busy ? 'Guardando…' : 'Guardar'}</button>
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
  const row = (icon: ReactNode, name: string, onClick: () => void, more?: ReactNode) => <button className="row" onClick={onClick}>{icon}<span>{name}{more}</span><Sigue /></button>;
  return (
    <>
      <Head title="Ajustes" back={back} />
      <div className="adentro prefs">
        <div>
          <Toggle on={sound} set={(v) => setSoundOn(setSound(v))}>{sound ? <Altavoz /> : <AltavozNo />}<span>Sonido</span></Toggle>
          {(canPush() || isIOS) && <Toggle on={push} disabled={!canPush() || denied} set={(v) => { setPushOn(v); void setPush(v).then(setPushOn); }}>{push ? <Campana /> : <CampanaNo />}<span>Avisos{denied ? <small>Bloqueados en tu navegador</small> : !canPush() && <small>Instala primero la app</small>}</span></Toggle>}
          <Toggle on={me.findable} set={(v) => void save({ findable: v }).then((r) => r.error && toast(r.error))}><LupaColor /><span>Aparecer en el buscador</span></Toggle>
        </div>
        <div>
          {offer && row(<Movil />, 'Instalar la app', () => (canInstall() ? void install() : setHelp(!help)))}
          {help && <p className="pista">Toca <Safari /> en Safari y luego <b>Añadir a pantalla de inicio</b></p>}
          {row(<Prohibido />, 'Personas bloqueadas', () => go('bloqueados'))}
          <a className="row" href="/privacidad.html"><Candado /><span>Privacidad</span><Sigue /></a>
        </div>
        <div>
          {row(<Puerta />, 'Cerrar sesión', () => void leave(), me.email && <small>{me.email}</small>)}
          <button className="row malo" onClick={() => void erase()}><Papelera /><span>Borrar mi cuenta</span></button>
        </div>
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
        {list?.map((c) => <div key={c.id} className="friend losa"><Face c={c} /><div><b>{c.name}</b><small>@{c.alias}</small></div><button className="mini" onClick={() => void free(c)}>Desbloquear</button></div>)}
        {list && !list.length && <div className="blank"><img src={feliz} alt="" /><b>No has bloqueado a nadie</b></div>}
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
  /** El marco se ve puesto al tocarlo; si el servidor dice que no, vuelve el que tenía. */
  const wear = (id: string) => {
    setMe({ ...me, frame: id || null, autoFrame: false });
    void save({ frame: id }).then((r) => { if (r.error) { setMe(me); toast(r.error); } });
  };
  const hero = (
    <header className="heroe">
      <Wall /><div className="foto"><Pic me={me} /></div>
      <h2><button className="minombre" aria-label={`${me.name}, editar`} aria-current={wide && sub === 'editar' ? 'page' : undefined} onClick={() => go('editar')}>{me.name}<i><Lapiz /></i></button></h2>
      <p>@{me.alias}</p>
    </header>
  );
  const gear = <button className="redondo" aria-label="Ajustes" aria-current={wide && (sub === 'ajustes' || sub === 'bloqueados') ? 'page' : undefined} onClick={() => go('ajustes')}><Ajuste /></button>;
  const bar = <Bar title={me.name} scroll={body} left={room && gear} right={room ? <button className="redondo" aria-label="Cerrar" onClick={close}><Cerrar /></button> : gear} />;
  const rack = st && <Showcase st={st} me={me} wear={wear} back={wide ? undefined : () => go('')} />;
  const rest = st ? <><Palmares st={st} id={me.id} />{!wide && <Trophies st={st} open={() => go('trofeos')} />}</> : error ? <p className="empty">{error}</p> : <div className="hueso ghost" aria-hidden><i /><i /></div>;
  const inner = sub === 'editar' ? <Edit me={me} back={() => go('')} /> : sub === 'ajustes' ? <Prefs me={me} back={() => go('')} go={go} /> : sub === 'bloqueados' ? <Blocked back={() => go('ajustes')} /> : sub === 'trofeos' || wide ? rack : null;
  return (
    <Screen label="Tu perfil" name="perfil" bar={wide || !sub || sub === 'trofeos' ? tint(me.id)[0] : undefined} two={wide} nav={!room && (wide || !sub) && 'perfil'} back={step} over={over}>
      {wide ? (
        <><section className="lado" style={colors(tint(me.id))}>{bar}<div className="rollo" ref={body}>{hero}<div className="adentro"><Figures st={st} id={me.id} />{rest}</div></div></section><div className="pane" style={colors(tint(me.id))}>{inner}</div></>
      ) : <div className="pane" style={colors(tint(me.id))}>{inner ?? <>{bar}<div className="rollo" ref={body}>{hero}<div className="adentro"><Figures st={st} id={me.id} />{rest}</div></div></>}</div>}
    </Screen>
  );
}
