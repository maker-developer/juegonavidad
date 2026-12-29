import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { listed } from '../../shared/texto.ts';
import type { GoneView, PlayerView, RoomView } from '../../shared/types.ts';
import { Pausa } from './IconosJuego.tsx';
import { act, serverNow } from './net.ts';
import { tap } from './sound.ts';
import { Avatar, brief, byId, enMano } from './ui.tsx';

/*
 * Lo que se ve cuando falta gente: la pausa, la espera con lo que queda para volver y el aviso de que alguien ya no sigue.
 * Vale para todos los juegos, en los teléfonos y en la TV. Quién se va y cuándo lo decide la sala (server/game.ts).
 */

/** «Ana», «Ana y Leo», «3 personas»: con más gente no caben los nombres, y ya se ven sus caras. */
const some = (r: RoomView, list: PlayerView[]) => (list.length > 2 ? `${list.length} personas` : listed(list.map((p) => brief(r, p, 12))));
const Caras = ({ r, list }: { r: RoomView; list: PlayerView[] }) => <span className="ausentes" aria-hidden>{list.slice(0, 4).map((p) => <Avatar key={p.id} r={r} p={p} />)}</span>;

/** Sin esa persona no se puede seguir: se ve a quién se espera y cuánto le queda para volver. */
function Espera({ r }: { r: RoomView }) {
  const { ids, until } = r.wait!;
  const count = () => Math.max(0, Math.ceil((until - serverNow()) / 1000));
  const [s, set] = useState(count);
  useEffect(() => { set(count()); const t = setInterval(() => set(count()), 200); return () => clearInterval(t); }, [until]);
  const list = ids.map((id) => byId(r, id)).filter((p): p is PlayerView => !!p);
  return (
    <>
      <Caras r={r} list={list} />
      <b>Esperando a {some(r, list)}</b>
      <time role="timer" aria-live="off">{Math.floor(s / 60)}:{String(s % 60).padStart(2, '0')}</time>
      <small>{list.length > 1 ? 'Si no vuelven, pierden' : 'Si no vuelve, pierde'}</small>
    </>
  );
}

/** La pausa se ve en todas las pantallas; seguir, o esperar sin cuenta atrás, solo quien creó la sala. */
export function EnPausa({ r }: { r: RoomView }) {
  const go = () => { tap(); act({ type: 'pause' }); };
  // El menú, el chat y el micrófono siguen a mano; el resto de la partida queda debajo. Y el teclado se baja, que taparía la espera.
  useLayoutEffect(() => {
    const top = document.documentElement;
    top.dataset.parada = '';
    document.querySelector<HTMLInputElement>('.hojaletra input:focus')?.blur();
    return () => { delete top.dataset.parada; };
  }, []);
  return (
    <div className={`en-pausa piel ${r.wait ? 'falta' : ''} ${enMano(r) ? '' : 'en-grande'}`} role="status">
      <div>
        {r.wait ? <Espera r={r} /> : <><Pausa /><b>En pausa</b></>}
        {!!r.me && r.me === r.hostId && <button className={`btn ${r.wait ? 'blanco' : 'mango'}`} onClick={go}>{r.wait ? 'Esperar más' : 'Seguir'}</button>}
      </div>
    </div>
  );
}

const said = (r: RoomView, list: GoneView[]) => {
  const who = some(r, list), many = list.length > 1, why = list.every((p) => p.why === list[0].why) ? list[0].why : 'sale';
  return why === 'sacado' ? `${r.me === r.hostId ? 'Sacaste' : 'Sacaron'} a ${who}` : why === 'tiempo' ? `${who} no ${many ? 'volvieron' : 'volvió'}` : `${who} ${many ? 'abandonaron' : 'abandonó'} la partida`;
};
const ALONE = 'Ahora, cada quien por su cuenta';

/** «Ana abandonó la partida»: baja un momento y se va solo. Si con eso se acabaron las parejas, también lo dice. */
export function SeFue({ r }: { r: RoomView }) {
  const ids = r.gone.map((p) => p.id), pairs = !!(r.domino ?? r.cuadrado ?? r.parchis)?.pairs;
  const was = useRef({ ids, pairs });
  const [note, setNote] = useState<{ faces: PlayerView[]; text: string; more: string } | null>(null);
  useEffect(() => {
    const old = was.current, news = r.gone.filter((p) => !old.ids.includes(p.id)), alone = old.pairs && !pairs;
    was.current = { ids, pairs };
    if (news.length || alone) setNote({ faces: news, text: news.length ? said(r, news) : ALONE, more: news.length && alone ? ALONE : '' });
  }, [ids.join(), pairs]);
  useEffect(() => {
    if (!note) return;
    const t = setTimeout(() => setNote(null), note.more ? 5000 : 3800);
    return () => clearTimeout(t);
  }, [note]);
  if (!note) return null;
  return <p key={note.text} className={`se-fue ${enMano(r) ? '' : 'en-grande'} ${note.faces.length ? '' : 'sin-cara'}`} style={{ animationDelay: `0s, ${note.more ? 4.7 : 3.5}s` }} role="status"><Caras r={r} list={note.faces} /><span>{note.text}{note.more && <small>{note.more}</small>}</span></p>;
}
