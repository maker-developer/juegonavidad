import { readFileSync } from 'node:fs';

/** `words`: cada una con sus otros nombres detrás. `hints`: pistas que sirven para cualquiera; son las de los robots. */
export interface Theme { icon: string; name: string; hints: string[]; words: Secret[] }
export interface Secret { id: string; names: string[] }

export const THEMES: Theme[] = [];
for (const line of readFileSync(new URL('./palabras.txt', import.meta.url), 'utf8').split('\n')) {
  if (!line.trim()) continue;
  if (line.startsWith('# ')) {
    const [name, icon, hints] = line.slice(2).split('|');
    THEMES.push({ name, icon, hints: hints.split(' '), words: [] });
  } else {
    const theme = THEMES[THEMES.length - 1];
    const names = line.trim().split('/');
    theme.words.push({ id: `imp:${theme.icon}:${names[0]}`, names });
  }
}
const IDS = new Set(THEMES.flatMap((t) => t.words.map((w) => w.id)));
export const isSecret = (id: string) => IDS.has(id);
