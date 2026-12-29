import { useEffect, useRef, useState, type CSSProperties } from 'react';
import { GAMES, PACKS, UNSEEN, type Card, type RoomView, type Settings } from '../../shared/types.ts';
import { Abecedario } from './Basta.tsx';
import { Vitrina } from './Impostor.tsx';
import { ChatButton } from './Chat.tsx';
import { Cotorra } from './Cotorra.tsx';
import { invite, loadFriends, statusOf, toast, useAccount } from './cuenta.ts';
import { Backdrop } from './Fondo.tsx';
import { ReactionBar } from './fx.tsx';
import { Ojo } from './Figuras.tsx';
import { Avion, Cerrar, Corona, Jugar, Listo, Mas, Tele } from './Iconos.tsx';
import { leave, Menu } from './Menu.tsx';
import { CambioArt, CuadrosArt, DadosArt, DuosArt, FichasArt, PremioArt, PuntosArt, Dial, GameArt, RelojArt, PackArt, SoploArt, TableroArt, TandaArt } from './Laminas.tsx';
import { Logo } from './Logo.tsx';
import { Colgar, Micro, Oido } from './Microfono.tsx';
import { act, blows, board, clocks, dice, goal, squares, tokens } from './net.ts';
import { PickClock, PickGame, PickLetters, PickPack, PickGoal, PickRounds, PickSquares, PickTime, PickTokens, Step, useSteps } from './Pasos.tsx';
import { Help } from './Reglas.tsx';
import { Face } from './Cara.tsx';
import { pop, tap } from './sound.ts';
import { ifSure } from './sure.tsx';
import ave from './ave.svg';
import { Board } from './Tablero.tsx';
import { Duplas } from './Duplas.tsx';
import { Frente } from './Frente.tsx';
import { Mesita } from './Mesita.tsx';
import { Rincones } from './Rincones.tsx';
import { warmWheel } from './Rueda.tsx';
import { warmAbc, warmCup } from './cubilete.ts';
import { Avatar, brief, Clave, crew, enMano, nameOf } from './ui.tsx';
import { Comparte, PickDoor, Piden, Puerta } from './Vivo.tsx';
import { linkTo } from './vivo.ts';
import './sala.css';

/** El enlace de la sala, el de la TV y el QR. */
function useLink(code: string) {
  const [base, setBase] = useState(location.origin);
  const [qr, setQr] = useState('');
  useEffect(() => {
    // En la laptop de la casa, el enlace debe llevar la dirección del wifi.
    if (['localhost', '127.0.0.1'].includes(location.hostname)) fetch('/api/red').then((x) => x.json()).then((x) => x.url && setBase(x.url)).catch(() => {});
  }, []);
  const link = `${base}/${code}`;
  useEffect(() => {
    let live = true;
    // Con corrección alta se lee igual aunque la cotorra tape el centro.
    void import('qrcode').then((q) => q.default.toString(link, { type: 'svg', margin: 0, errorCorrectionLevel: 'Q', color: { dark: '#1b1540', light: '#ffffff' } })).then((d) => { if (live) setQr(`data:image/svg+xml,${encodeURIComponent(d)}`); }, () => {});
    return () => { live = false; };
  }, [link]);
  const host = base.replace(/^https?:\/\//, '');
  // Con dominio propio, la TV tiene el suyo: es lo que se escribe con el mando. En la casa, /tv.
  return { link, tv: `${base}/tv/${code}`, qr, host, tele: /^[a-z-]+\.[a-z]+$/.test(host) ? `tv.${host}` : `${host}/tv` };
}

/** En la TV el tablero ya se ve mientras llega la gente: a la izquierda cómo entrar, a la derecha quién llegó. */
function TvLobby({ r }: { r: RoomView }) {
  const { qr, host } = useLink(r.code);
  const n = r.players.length;
  const seats = n <= 6 ? 6 : n <= 9 ? 9 : 12;
  if (r.domino || r.cuadrado || r.parchis || r.duelo) return (
    <main className="tvgame piel">
      <Backdrop tone="anil" bar="#17113a" />
      <div className="dm-marco">
        <section className="entrada">
          <div className="qr">{qr && <><img src={qr} alt="Código QR para entrar a la sala" /><i><img src={ave} alt="" /></i></>}</div>
          <Clave code={r.code} />
          <p>{host}</p>
        </section>
        {r.domino ? <Mesita r={r} /> : r.parchis ? <Rincones r={r} /> : r.duelo ? <Frente r={r} /> : <Duplas r={r} />}
        <div className="botones"><Menu r={r} /></div>
      </div>
    </main>
  );
  const Marco = r.game === 'basta' ? Abecedario : r.game === 'impostor' ? Vitrina : Board;
  return (
    <main className="tvgame piel">
      <Backdrop tone="anil" bar="#17113a" />
      <Marco r={r} wide>
        <section className="entrada">
          <div className="qr">{qr && <><img src={qr} alt="Código QR para entrar a la sala" /><i><img src={ave} alt="" /></i></>}</div>
          <Clave code={r.code} />
          <p>{host}</p>
        </section>
        <section className="llegada">
          <Logo />
          <div className="puestos" style={{ '--n': seats === 12 ? 4 : 3, '--f': seats === 6 ? 2 : 3 } as CSSProperties}>
            {r.players.map((p) => <div key={p.id} className={`jugador ${p.connected ? '' : 'lejos'}`} style={{ '--c': p.color } as CSSProperties}><div><Avatar r={r} p={p} />{p.id === r.hostId && <Corona className="corona" />}</div><b>{p.name}</b></div>)}
            {Array.from({ length: seats - n }, (_, i) => <span key={`libre${n + i}`} className="libre"><Mas /></span>)}
          </div>
        </section>
        <div className="botones"><Menu r={r} /></div>
      </Marco>
    </main>
  );
}


/** Manda un enlace por donde quiera la persona. Sin menú de compartir, lo copia. */
function Send({ link, text, claro, children }: { link: string; text: string; claro?: boolean; children: string }) {
  const [copied, setCopied] = useState(false);
  const share = async () => {
    tap();
    try {
      if (navigator.share) return await navigator.share({ title: 'Sabichoso', text, url: link });
      await navigator.clipboard.writeText(link);
      setCopied(true); setTimeout(() => setCopied(false), 2000);
    } catch { /* canceló */ }
  };
  return <button className={`btn ${claro ? 'blanco' : ''}`} onClick={() => void share()}>{copied ? <><Listo /> Copiado</> : <>{claro ? <Ojo /> : <Avion />} {children}</>}</button>;
}

/** Tus amistades que aún no están en la sala. Un toque y les llega la invitación. */
function Call({ r }: { r: RoomView }) {
  const { session: s, version, presence } = useAccount();
  const [list, setList] = useState<Card[]>([]);
  const [sent, setSent] = useState<string[]>([]);
  useEffect(() => {
    if (!s?.me) return;
    let live = true, again: ReturnType<typeof setTimeout>;
    const load = () => void loadFriends().then((x) => { if (!live) return; if (x.ok) setList(x.friends.filter((c: Card) => c.rel === 'amigo')); else again = setTimeout(load, 3000); });
    load();
    return () => { live = false; clearTimeout(again); };
  }, [s?.me?.id, version]);
  const here = new Set(r.players.map((p) => p.alias));
  const order = { libre: 0, jugando: 1, fuera: 2 };
  const free = list.filter((c) => !here.has(c.alias)).map((c) => ({ ...c, status: statusOf(presence, c) })).sort((a, b) => order[a.status] - order[b.status]).slice(0, 20);
  if (!free.length) return null;
  const call = async (c: Card) => {
    tap();
    if (!await invite(c.id, c.name)) return;
    setSent((x) => [...x, c.id]);
    setTimeout(() => setSent((x) => x.filter((y) => y !== c.id)), 20_000);
  };
  return (
    <section className="gente"><div>
      {free.map((c) => <button key={c.id} className={`${c.status} ${sent.includes(c.id) ? 'enviada' : ''}`} disabled={sent.includes(c.id)} aria-label={`Invitar a ${c.name}`} onClick={() => void call(c)}><Face c={c} /><b>{c.name}</b>{sent.includes(c.id) && <i className="sello"><Listo /></i>}</button>)}
    </div></section>
  );
}

export function Lobby({ r }: { r: RoomView }) {
  const steps = useSteps<'sala' | 'invitar' | 'puerta' | 'tele' | 'juego' | 'tema' | 'rato' | 'letras' | 'rondas' | 'puntos' | 'cuadrados' | 'fichas' | 'reloj'>('sala');
  const { link, tv, qr, tele } = useLink(r.code);
  // Lo elegido se ve al momento, sin esperar a que el servidor conteste.
  const [want, setWant] = useState<Settings>({});
  const count = useRef(r.players.length);
  useEffect(() => { setWant({}); }, [r.game, r.pack, r.minutes, r.letters, r.rounds, r.domino?.goal, r.domino?.prizes, r.cuadrado?.squares, r.parchis?.tokens, r.parchis?.dice, r.parchis?.wish, r.duelo?.minutes, r.duelo?.size, r.duelo?.blow]);
  // Lo primero que va a salir, la ruleta o el dado de letras, se prepara aquí sin prisa.
  useEffect(() => { const t = setTimeout(() => void (r.game === 'basta' ? warmCup().then(warmAbc) : r.game === 'parchis' ? warmCup() : r.game === 'preguntas' && warmWheel(r)), 900); return () => clearTimeout(t); }, [crew(r), r.game]);
  useEffect(() => { if (r.me && r.players.length > count.current) pop(); count.current = r.players.length; }, [r.players.length]);
  if (!enMano(r)) return <TvLobby r={r} />;
  const mira = !!r.mira;
  const host = r.me === r.hostId;
  const here = r.players.filter((p) => p.connected).length, solo = here < 2;
  const [game, theme, minutes, letters, rounds] = [want.game ?? r.game, want.pack ?? r.pack, want.minutes ?? r.minutes, want.letters ?? r.letters, want.rounds ?? r.rounds];
  const [points, prizes] = [want.goal ?? r.domino?.goal ?? goal.get(), want.prizes ?? r.domino?.prizes ?? false];
  const count4 = want.squares ?? r.cuadrado?.squares ?? squares.get();
  const [pieces, dados, duos] = [want.tokens ?? r.parchis?.tokens ?? tokens.get(), want.dice ?? r.parchis?.dice ?? dice.get(), want.duos ?? r.parchis?.wish ?? true];
  const [clock, size, blow] = [want.clock ?? r.duelo?.minutes ?? clocks.get(game), want.size ?? r.duelo?.size ?? board.get(), want.blow ?? r.duelo?.blow ?? blows.get()], duel = game === 'damas' || game === 'ajedrez';
  /** Lo que se cambia con un toque, sin pantalla aparte. */
  const flip = (x: Settings) => { tap(); setWant({ ...want, ...x }); act({ type: 'setup', ...x }); };
  const missing = GAMES[game].min - here, short = `Falta${missing > 1 ? 'n' : ''} ${missing}`;
  const change = (x: Settings) => { setWant({ ...want, ...x }); act({ type: 'setup', ...x }); steps.back(); };
  const open = (to: 'invitar' | 'puerta' | 'tele' | 'juego' | 'tema' | 'rato' | 'letras' | 'rondas' | 'puntos' | 'cuadrados' | 'fichas' | 'reloj') => () => { tap(); steps.go(to); };
  const n = r.players.length;
  const [cols, seats] = n <= 4 ? [2, 4] : n <= 6 ? [3, 6] : n <= 9 ? [3, 9] : [4, 12];
  const code = <Clave code={r.code} />, call = <button className={`btn ${solo ? '' : 'blanco'}`} onClick={open('invitar')}><Mas /> Invitar</button>;
  const scan = <div className="qr">{qr && <><img src={qr} alt="Código QR para entrar a la sala" /><i><img src={ave} alt="" /></i></>}</div>;
  return (
    <main className={`sala piel ${steps.step === 'sala' ? 'ala-vista' : ''} ${mira ? 'vi-sala' : ''} ${(game === 'domino' && r.domino) || (game === 'cuadrado' && r.cuadrado) ? 'con-mesa' : (game === 'parchis' && r.parchis) || (duel && r.duelo) ? 'con-mesa con-tablero' : seats / cols > 2 ? 'repleta' : ''}`}>
      <Backdrop tone="anil" />
      {mira ? <header><Menu r={r} /><h1>Ya casi empieza</h1><Comparte r={r} /></header> : <><header><button className="redondo" aria-label="Salir de la sala" onClick={leave}><Cerrar /></button><Colgar /><span /><button className="redondo" aria-label="Ver en la TV" onClick={open('tele')}><Tele /></button><Help game={game} /><ChatButton room /></header>
      <section className="boleto"><div>{code}{scan}</div><hr />{UNSEEN.includes(game) ? call : <span className="vi-talon">{call}<Puerta r={r} open={open('puerta')} /></span>}</section></>}
      {game === 'domino' && r.domino ? <Mesita r={r} invite={mira ? undefined : open('invitar')} /> : game === 'cuadrado' && r.cuadrado ? <Duplas r={r} invite={mira ? undefined : open('invitar')} /> : game === 'parchis' && r.parchis ? <Rincones r={r} invite={mira ? undefined : open('invitar')} /> : duel && r.duelo ? <Frente r={r} invite={mira ? undefined : open('invitar')} /> : <div className={`puestos ${cols > 2 ? 'juntos' : ''}`} style={{ '--n': cols, '--f': seats / cols } as CSSProperties}>
        {r.players.map((p) => { const name = cols > 2 ? brief(r, p) : p.name; return (
          <div key={p.id} className={`jugador ${p.connected ? '' : 'lejos'} ${host && p.id !== r.me ? 'saca' : ''}`} style={{ '--c': p.color } as CSSProperties}>
            <div><Avatar r={r} p={p} />{p.id === r.hostId && <Corona className="corona" />}<Oido r={r} p={p} /></div><b style={{ '--l': name.length } as CSSProperties}>{name}</b>
            {host && p.id !== r.me && <button className="fuera" aria-label={`Sacar a ${p.name}`} onClick={() => ifSure(`¿Sacar a ${p.name} de la sala?`, 'Sacar', true, () => act({ type: 'kick', id: p.id }))}><Cerrar /></button>}
          </div>
        ); })}
        {Array.from({ length: seats - n }, (_, i) => <button key={`libre${n + i}`} className="libre" aria-label={mira ? 'Puesto libre' : 'Invitar'} disabled={mira} onClick={open('invitar')}><Mas /></button>)}
      </div>}
      <Piden r={r} />
      <div className={`eleccion ${(game === 'parchis' && n > 3) || game === 'damas' ? 'en-cuatro' : ''}`}>
        <button className="de-juego" disabled={!host} aria-label={`Juego: ${GAMES[game].name}`} onClick={open('juego')}><GameArt k={game} chico /><b>{GAMES[game].name}</b></button>
        {game === 'domino' ? <><button className="de-puntos-a" disabled={!host} aria-label={`A ${points} puntos`} onClick={open('puntos')}><PuntosArt /><b>{points} puntos</b></button>
          <button className="de-extras" disabled={!host} aria-pressed={prizes} aria-label={prizes ? 'Con premios: quitarlos' : 'Sin premios: ponerlos'} onClick={() => { tap(); setWant({ ...want, prizes: !prizes }); act({ type: 'setup', prizes: !prizes }); }}><PremioArt on={prizes} /><b>{prizes ? 'Con premios' : 'Sin premios'}</b></button></>
        : game === 'cuadrado' ? <><button className="de-cuadros-a" disabled={!host} aria-label={`A ${count4} cuadrado${count4 > 1 ? 's' : ''}`} onClick={open('cuadrados')}><CuadrosArt /><b>{count4} cuadrado{count4 > 1 && 's'}</b></button>
          {n > 3 && <button className="de-extras" disabled={!host} aria-label="Cambiar las parejas" onClick={() => { tap(); act({ type: 'pairs' }); }}><CambioArt /><b>Otras parejas</b></button>}</>
        : game === 'parchis' ? <><button className="de-fichas-a" disabled={!host} aria-label={`Con ${pieces} fichas cada quien`} onClick={open('fichas')}><FichasArt /><b>{pieces} fichas</b></button>
          <button className="de-extras" disabled={!host} aria-label={dados === 2 ? 'Con dos dados: jugar con uno' : 'Con un dado: jugar con dos'} onClick={() => { dice.set(3 - dados); flip({ dice: 3 - dados }); }}><DadosArt n={dados} /><b>{dados} dado{dados > 1 && 's'}</b></button>
          {n > 3 && <button className="de-extras" disabled={!host} aria-pressed={duos} aria-label={duos ? 'En parejas: jugar cada quien por su cuenta' : 'Cada quien por su cuenta: jugar en parejas'} onClick={() => flip({ duos: !duos })}><DuosArt on={duos} /><b>{duos ? 'En parejas' : 'Cada quien'}</b></button>}</>
        : duel ? <><button className="de-reloj-a" disabled={!host} aria-label={clock ? `Reloj de ${clock} minutos` : 'Sin reloj'} onClick={open('reloj')}><RelojArt m={clock} /><b>{clock ? `${clock} min` : 'Sin reloj'}</b></button>
          {game === 'damas' && <><button className="de-extras" disabled={!host} aria-label={size === 8 ? 'Tablero de 8 por 8: jugar en el de 10 por 10' : 'Tablero de 10 por 10: jugar en el de 8 por 8'} onClick={() => { board.set(18 - size); flip({ size: 18 - size }); }}><TableroArt n={size} /><b>{size}×{size}</b></button>
            <button className="de-extras" disabled={!host} aria-pressed={blow} aria-label={blow ? 'Se puede soplar: obligar a comer' : 'Comer es obligado: jugar soplando'} onClick={() => { blows.set(!blow); flip({ blow: !blow }); }}><SoploArt on={blow} /><b>{blow ? 'Se sopla' : 'Sin soplar'}</b></button></>}</>
        : game === 'basta' ? <button className="de-letras" disabled={!host} aria-label={letters ? `Se juegan ${letters} letras` : 'Letras sin límite'} onClick={open('letras')}><TandaArt n={letters} k="letra" /><b>{letters ? `${letters} letras` : 'Sin límite'}</b></button> : game === 'impostor' ? <button className="de-rondas" disabled={!host} aria-label={rounds ? `Se juegan ${rounds} rondas` : 'Rondas sin límite'} onClick={open('rondas')}><TandaArt n={rounds} k="ronda" /><b>{rounds ? `${rounds} rondas` : 'Sin límite'}</b></button> : (
          <><button className="de-tema" disabled={!host} aria-label={`Tema: ${PACKS[theme].name}`} onClick={open('tema')}><PackArt k={theme} chico /><b>{PACKS[theme].name}</b></button>
            <button className="de-rato" disabled={!host} aria-label={`Duración: ${minutes} minutos`} onClick={open('rato')}><Dial m={minutes} /><b>{minutes} min</b></button></>
        )}
      </div>
      {mira ? <footer className="vi-pie"><ReactionBar r={r} /></footer> : <footer><Micro r={r} como="junto" />{!host ? <p className="espera"><i /><i /><i />{missing > 0 ? short : `${nameOf(r, r.hostId)} empieza`}</p>
        : <button className={`btn grande ${missing > 0 ? '' : 'brilla'}`} disabled={missing > 0} onClick={() => { tap(); act({ type: 'start', game, minutes, pack: theme, letters, rounds, ...(game === 'domino' && { goal: points, prizes }), ...(game === 'cuadrado' && { squares: count4 }), ...(game === 'parchis' && { tokens: pieces, dice: dados, duos }), ...(duel && { clock, size, blow }) }); }}>{missing > 0 ? short : <><Jugar /> ¡Empezar!</>}</button>}</footer>}
      {steps.step === 'puerta' && <Step key="puerta" title="¿Quién puede mirar?" way={steps.way} back={steps.back}><PickDoor value={r.door} pick={(door) => { act({ type: 'door', door }); steps.back(); }} /></Step>}
      {steps.step === 'juego' && <Step key="juego" title="¿A qué jugamos?" way={steps.way} back={steps.back}><PickGame value={game} pick={(g) => { if (UNSEEN.includes(g) && r.door !== 'privada') toast(`${GAMES[g].name} todavía no se puede ver en vivo`); change({ game: g }); }} /></Step>}
      {steps.step === 'letras' && <Step key="letras" title="¿Cuántas letras?" way={steps.way} back={steps.back}><PickLetters value={letters} pick={(n) => change({ letters: n })} /></Step>}
      {steps.step === 'rondas' && <Step key="rondas" title="¿Cuántas rondas?" way={steps.way} back={steps.back}><PickRounds value={rounds} pick={(n) => change({ rounds: n })} /></Step>}
      {steps.step === 'cuadrados' && <Step key="cuadrados" title="¿Cuántos cuadrados?" way={steps.way} back={steps.back}><PickSquares value={count4} pick={(n) => change({ squares: n })} /></Step>}
      {steps.step === 'fichas' && <Step key="fichas" title="¿Cuántas fichas?" way={steps.way} back={steps.back}><PickTokens value={pieces} pick={(x) => change({ tokens: x })} /></Step>}
      {steps.step === 'reloj' && <Step key="reloj" title="¿Con qué reloj?" way={steps.way} back={steps.back}><PickClock game={game} value={clock} pick={(n) => change({ clock: n })} /></Step>}
      {steps.step === 'puntos' && <Step key="puntos" title="¿A cuántos puntos?" way={steps.way} back={steps.back}><PickGoal value={points} pick={(n) => change({ goal: n })} /></Step>}
      {steps.step === 'tema' && <Step key="tema" title="¿De qué jugamos?" way={steps.way} back={steps.back}><PickPack value={theme} pick={(pack) => change({ pack })} /></Step>}
      {steps.step === 'rato' && <Step key="rato" title="¿Cuánto rato?" way={steps.way} back={steps.back}><PickTime value={minutes} pick={(m) => change({ minutes: m })} /></Step>}
      {steps.step === 'invitar' && <Step key="invitar" title="Invitar" way={steps.way} back={steps.back}><div className="invitar">{scan}{code}<Send link={link} text={`Entra a mi sala: ${r.code}`}>Enviar enlace</Send>{r.air && <Send link={linkTo(r.air)} text="Mira mi partida en vivo" claro>Enlace para mirar</Send>}</div><Call r={r} /></Step>}
      {steps.step === 'tele' && (
        <Step key="tele" title="En la TV" way={steps.way} back={steps.back}>
          <div className="invitar"><div className="asoma"><Cotorra mood="feliz" look={[0, 1]} /></div><div className="tele"><div><small>Abre en el navegador</small><b>{tele}</b><small>y escribe</small>{code}</div><i /></div><Send link={tv} text={`Sabichoso en la TV: ${r.code}`}>Enviar enlace</Send></div>
        </Step>
      )}
    </main>
  );
}
