import { createHash } from 'node:crypto';
import { readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { PACKS, type Difficulty, type Pack } from '../../shared/types.ts';

export interface Question {
  id: string; pack: Exclude<Pack, 'mezcla'>; category: string; difficulty: Difficulty; text: string;
  /** La primera opción es la correcta; se barajan al jugar. */
  options: string[];
}

/**
 * Cada carpeta es un paquete y cada .txt, una categoría. La primera línea es "# Nombre" y cada pregunta va en una línea:
 * dificultad(1-3)|pregunta|respuesta correcta|incorrecta|incorrecta|incorrecta
 */
function load(pack: Question['pack']): Question[] {
  const dir = path.join(import.meta.dirname, pack);
  return readdirSync(dir).filter((f) => f.endsWith('.txt')).sort().flatMap((file) => {
    const [title, ...lines] = readFileSync(path.join(dir, file), 'utf8').trim().split('\n');
    const category = title.replace(/^#\s*/, '').trim();
    return lines.filter((l) => l.trim()).map((line, i) => {
      const [d, text, ...options] = line.split('|').map((x) => x.trim());
      if (!/^[123]$/.test(d) || !text || options.length !== 4 || new Set(options).size !== 4 || options.includes('')) {
        throw new Error(`Pregunta mal escrita en ${pack}/${file}, línea ${i + 2}: ${line}`);
      }
      return {
        id: createHash('sha1').update(text).digest('base64url').slice(0, 10),
        pack, category, difficulty: Number(d) as Difficulty, text, options,
      };
    });
  });
}

const SOLO = Object.keys(PACKS).filter((p): p is Question['pack'] => p !== 'mezcla');
const solo = Object.fromEntries(SOLO.map((p) => [p, load(p)])) as Record<Question['pack'], Question[]>;
export const QUESTIONS = SOLO.flatMap((p) => solo[p]);
/** Mezcla las lleva todas. */
export const BANK: Record<Pack, Question[]> = { ...solo, mezcla: QUESTIONS };
