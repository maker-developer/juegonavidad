import { createHash } from 'node:crypto';
import { readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';
import type { Difficulty } from '../../shared/types.ts';

export interface Question {
  id: string; category: string; difficulty: Difficulty; text: string;
  /** La primera opción es la correcta; se barajan al jugar. */
  options: string[];
}

/**
 * Cada .txt es una categoría. La primera línea es "# Nombre" y cada pregunta va en una línea:
 * dificultad(1-3)|pregunta|respuesta correcta|incorrecta|incorrecta|incorrecta
 */
function load(): Question[] {
  const dir = import.meta.dirname;
  return readdirSync(dir).filter((f) => f.endsWith('.txt')).sort().flatMap((file) => {
    const [title, ...lines] = readFileSync(path.join(dir, file), 'utf8').trim().split('\n');
    const category = title.replace(/^#\s*/, '').trim();
    return lines.filter((l) => l.trim()).map((line, i) => {
      const [d, text, ...options] = line.split('|').map((x) => x.trim());
      if (!/^[123]$/.test(d) || !text || options.length !== 4 || new Set(options).size !== 4 || options.includes('')) {
        throw new Error(`Pregunta mal escrita en ${file}, línea ${i + 2}: ${line}`);
      }
      return {
        id: createHash('sha1').update(text).digest('base64url').slice(0, 10),
        category, difficulty: Number(d) as Difficulty, text, options,
      };
    });
  });
}

export const QUESTIONS = load();
