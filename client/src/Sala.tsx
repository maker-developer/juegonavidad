import { useEffect, useState } from 'react';
import { Check, ChevronRight, Crown, Send, UserPlus, X } from 'lucide-react';
import { PACKS, type RoomView } from '../../shared/types.ts';
import { ChatButton } from './Chat.tsx';
import { Backdrop } from './Fondo.tsx';
import { Snow } from './fx.tsx';
import { Help } from './Hogar.tsx';
import { leave, Menu } from './Juego.tsx';
import { act } from './net.ts';
import { Dial, PackArt, PickPack, PickTime, Step, useSteps } from './Pasos.tsx';
import { InviteFriends } from './Social.tsx';
import { ifSure } from './sure.tsx';
import ave from './ave.svg';
import { Avatar, Board, nameOf } from './ui.tsx';
import './sala.css';

/** El enlace de la sala y su QR. */
function useLink(code: string) {
  const [base, setBase] = useState(location.origin);
  const [qr, setQr] = useState('');
  useEffect(() => {
    // En la laptop de la casa, el enlace debe llevar la dirección del wifi.
    if (['localhost', '127.0.0.1'].includes(location.hostname)) fetch('/api/red').then((x) => x.json()).then((x) => x.url && setBase(x.url)).catch(() => {});
  }, []);
  const link = `${base}/?sala=${code}`;
  useEffect(() => {
    let live = true;
    void import('qrcode').then((q) => q.default.toDataURL(link, { margin: 1, width: 440, color: { dark: '#1b1540', light: '#ffffff' } })).then((d) => { if (live) setQr(d); }, () => {});
    return () => { live = false; };
  }, [link]);
  return { link, qr, host: base.replace(/^https?:\/\//, '') };
}

function Crowd({ r, seats = 0 }: { r: RoomView; seats?: number }) {
  const host = r.me === r.hostId;
  return (
    <div className="crowd">
      {r.players.map((p) => (
        <div key={p.id} className="guest">
          <Avatar r={r} p={p} />{p.id === r.hostId && <Crown className="corona" aria-label="anfitrión" />}<span>{p.name}</span>
          {host && p.id !== r.me && <button className="x" aria-label={`Sacar a ${p.name}`} onClick={() => ifSure(`¿Sacar a ${p.name} de la sala?`, 'Sacar', true, () => act({ type: 'kick', id: p.id }))}><X /></button>}
        </div>
      ))}
      {Array.from({ length: Math.max(0, seats - r.players.length) }, (_, i) => <div key={i} className="guest silla" aria-hidden><i><UserPlus /></i></div>)}
    </div>
  );
}

/** En la TV el tablero ya se ve mientras llega la gente. */
function TvLobby({ r }: { r: RoomView }) {
  const { qr, host } = useLink(r.code);
  return (
    <main className="tvgame">
      <Board r={r} wide>
        <div className={`waiting ${r.players.length > 8 ? 'lleno' : ''}`}>
          <div className="invite"><div><strong className="bigcode">{r.code}</strong><span className="link">{host}</span></div>{qr && <img src={qr} alt="Código QR para entrar a la sala" />}</div>
          <div><p className="marca"><img className="ave" src={ave} alt="" /><span className="brand">Sabichoso</span></p><section><h2>{r.players.length === 1 ? 'Falta gente' : `Ya son ${r.players.length}`}</h2><Crowd r={r} /></section></div>
          <Menu r={r} />
        </div>
      </Board>
      <Snow />
    </main>
  );
}

export function Lobby({ r }: { r: RoomView }) {
  const [copied, setCopied] = useState(false);
  const steps = useSteps<'sala' | 'invitar' | 'tema' | 'rato'>('sala');
  const { link, qr } = useLink(r.code);
  if (!r.me) return <TvLobby r={r} />;
  const host = r.me === r.hostId;
  const solo = r.players.filter((p) => p.connected).length < 2;
  const share = async () => {
    try {
      if (navigator.share) return await navigator.share({ title: 'Sabichoso', text: `Entra a mi sala: ${r.code}`, url: link });
      await navigator.clipboard.writeText(link);
      setCopied(true); setTimeout(() => setCopied(false), 2000);
    } catch { /* canceló */ }
  };
  const code = <strong className="clavesala" aria-label={`Código de la sala: ${[...r.code].join(' ')}`}>{[...r.code].map((c, i) => <b key={i}>{c}</b>)}</strong>;
  return (
    <main className={`lobby sala n${Math.min(4, Math.ceil(r.players.length / 4))}`}>
      <Backdrop tone="anil" />
      <header><button aria-label="Salir de la sala" onClick={leave}><X /></button><span /><Help /><ChatButton room /></header>
      <section className="boleto">{code}<button className="btn" onClick={() => steps.go('invitar')}><UserPlus /> Invitar</button></section>
      <div className="mesa12"><Crowd r={r} seats={4} /></div>
      <div className="ajustes">
        <button disabled={!host} aria-label={`Tema: ${PACKS[r.pack].name}`} onClick={() => steps.go('tema')}><PackArt k={r.pack} /><b>{PACKS[r.pack].name}</b>{host && <ChevronRight />}</button>
        <button disabled={!host} aria-label={`Duración: ${r.minutes} minutos`} onClick={() => steps.go('rato')}><Dial m={r.minutes} /><b>{r.minutes} min</b>{host && <ChevronRight />}</button>
      </div>
      <footer>{host ? <button className="btn jugar" disabled={!r.canStart} onClick={() => act({ type: 'start', minutes: r.minutes, pack: r.pack })}>{!r.canStart ? 'Falta gente' : solo ? 'Probar con robots' : '¡Empezar!'}</button> : <p className="espera"><i /><i /><i />{nameOf(r, r.hostId)} empieza</p>}</footer>
      {steps.step === 'tema' && <Step key="tema" title="¿De qué jugamos?" way={steps.way} back={steps.back}><PickPack value={r.pack} pick={(pack) => { act({ type: 'setup', pack }); steps.back(); }} /></Step>}
      {steps.step === 'rato' && <Step key="rato" title="¿Cuánto rato?" way={steps.way} back={steps.back}><PickTime value={r.minutes} pick={(minutes) => { act({ type: 'setup', minutes }); steps.back(); }} /></Step>}
      {steps.step === 'invitar' && (
        <Step key="invitar" title="Invitar" way={steps.way} back={steps.back}>
          <div className="invitar"><div className="qr">{qr && <img src={qr} alt="Código QR para entrar a la sala" />}</div>{code}
            <button className="btn" onClick={() => void share()}>{copied ? <><Check /> Copiado</> : <><Send /> Enviar enlace</>}</button></div>
          <InviteFriends r={r} />
        </Step>
      )}
    </main>
  );
}
