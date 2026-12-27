import type { CSSProperties } from 'react';
import type { Card, ChatRow } from '../../shared/types.ts';
import { Fichas } from './Figuras.tsx';
import { tint } from './tint.ts';
import { Frame } from './ui.tsx';

/** La foto de alguien, o su inicial en su color, con su marco y su estado. `quien`: su borde se enciende cuando habla. */
export const Face = ({ c, quien }: { c: { id: string; name: string; photo: number; frame?: string | null; status?: Card['status'] }; quien?: boolean }) => {
  const [back, letter] = tint(c.id);
  return (
  <span className="face"><span className={`avatar ${c.frame ? 'framed' : ''}`} data-quien={quien ? c.id : undefined} style={{ '--c': back, color: letter } as CSSProperties}>{c.photo ? <img src={`/cara/${c.id}?v=${c.photo}`} alt="" /> : <b>{[...c.name][0]?.toUpperCase()}</b>}<Frame id={c.frame} /></span>
    {c.status && c.status !== 'fuera' && <i className={c.status} />}</span>
  );
};

/** Hasta tres caras juntas. */
export const Pile = ({ people }: { people: (Omit<Parameters<typeof Face>[0]['c'], 'status'>)[] }) => <span className={`pile n${Math.min(3, people.length)}`}>{people.length ? people.slice(0, 3).map((m) => <Face key={m.id} c={{ ...m, frame: null, status: undefined }} />) : <i><Fichas /></i>}</span>;
/** Cara de la conversación: la persona, o el grupo. */
export function ChatFace({ c, me }: { c: ChatRow; me: string }) {
  const others = c.members.filter((m) => m.id !== me);
  if (c.kind === 'dm') return others[0] ? <Face c={others[0]} /> : <span className="face"><span className="avatar"><b>?</b></span></span>;
  return <Pile people={others} />;
}
