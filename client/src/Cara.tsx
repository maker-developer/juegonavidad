import type { CSSProperties } from 'react';
import type { Card } from '../../shared/types.ts';
import { tint } from './tint.ts';
import { Frame } from './ui.tsx';

/** La foto de alguien, o su inicial en su color, con su marco y su estado. */
export const Face = ({ c }: { c: { id: string; name: string; photo: number; frame?: string | null; status?: Card['status'] } }) => {
  const [back, letter] = tint(c.id);
  return (
  <span className="face"><span className={`avatar ${c.frame ? 'framed' : ''}`} style={{ '--c': back, color: letter } as CSSProperties}>{c.photo ? <img src={`/cara/${c.id}?v=${c.photo}`} alt="" /> : <b>{[...c.name][0]?.toUpperCase()}</b>}<Frame id={c.frame} /></span>
    {c.status && c.status !== 'fuera' && <i className={c.status} />}</span>
  );
};
