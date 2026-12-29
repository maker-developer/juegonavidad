/** Menciones: se escriben con el alias («@lola72») y se leen con el nombre («@Lola»). */
interface Who { id: string; alias: string; name: string }
const AT = /(^|[^a-zA-Z0-9_@])@([a-zA-Z0-9_]{3,16})(?![a-zA-Z0-9_])/g;

export type Part = string | { who: Who };
/** Parte el texto donde se nombra a alguien de esa conversación. Lo demás se queda como está. */
export function parts<T extends Who>(text: string, people: T[]): (string | { who: T })[] {
  const by = new Map(people.map((p) => [p.alias.toLowerCase(), p]));
  const out: (string | { who: T })[] = [];
  let from = 0;
  for (const m of text.matchAll(AT)) {
    const who = by.get(m[2].toLowerCase());
    if (!who) continue;
    const at = m.index + m[1].length;
    if (at > from) out.push(text.slice(from, at));
    out.push({ who });
    from = at + m[2].length + 1;
  }
  if (from < text.length) out.push(text.slice(from));
  return out;
}
export const mentioned = (text: string, people: Who[]) => [...new Set(parts(text, people).flatMap((p) => (typeof p === 'string' ? [] : [p.who.id])))];
export const withNames = (text: string, people: Who[]) => (text.includes('@') ? parts(text, people).map((p) => (typeof p === 'string' ? p : `@${p.who.name}`)).join('') : text);
/** Lo que se está escribiendo justo antes del cursor, si es una mención a medias. */
export function typingAt(text: string, caret: number): { from: number; q: string } | null {
  const m = /(?:^|[^a-zA-Z0-9_@])@([\p{L}0-9_]{0,16})$/u.exec(text.slice(0, caret));
  return m && { from: caret - m[1].length - 1, q: m[1] };
}
