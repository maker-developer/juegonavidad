import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { basename } from 'node:path';
import { test } from 'node:test';

/*
 * Todo el CSS es global y el de los juegos llega tarde, cuando el inicio, los chats y el perfil ya están pintados.
 * El 27 de diciembre, un `.renglon` de El impostor aplastó los mensajes de los chats. Aquí se mira que ninguna regla de las que llegan tarde
 * pueda tocar algo de las pantallas que ya estaban.
 */
const DIR = 'client/src/';
const read = (f: string) => readFileSync(DIR + f, 'utf8');
const files = readdirSync(DIR);
const has = new Set(files);

/** Lo que trae un archivo, y lo que pide para más tarde. */
function brings(f: string) {
  const src = read(f);
  const at = (re: RegExp) => [...src.matchAll(re)].map((m) => basename(m[1])).filter((x) => has.has(x));
  return { now: at(/(?:from|import)\s+'(\.\/[^']+)'/g), later: at(/import\('(\.\/[^']+)'\)/g) };
}
function reach(from: string[]) {
  const seen = new Set<string>(), later = new Set<string>(), todo = [...from];
  while (todo.length) {
    const f = todo.pop()!;
    if (seen.has(f)) continue;
    seen.add(f);
    if (!/\.tsx?$/.test(f)) continue;
    const x = brings(f);
    todo.push(...x.now); x.later.forEach((y) => later.add(y));
  }
  return { seen, later };
}
/** Las clases que un archivo pone en la página. */
const classes = (f: string) => new Set([...read(f).matchAll(/className=(?:"([^"]*)"|\{([^\n]*?)\}(?=[\s/>]))/g)].flatMap((m) => (m[1] ?? [...m[2].matchAll(/['"`]([^'"`]*)['"`]/g)].map((x) => x[1]).join(' ')).match(/[A-Za-z][\w-]*/g) ?? []));
const selectors = (css: string) => [...css.replace(/\/\*[\s\S]*?\*\//g, '').matchAll(/([^{};]+)\{/g)].flatMap((m) => (m[1].trim().startsWith('@') ? [] : m[1].split(/,(?![^(]*\))/).map((s) => s.trim())));

/** Lo que la sala y el juego sí cambian a propósito en piezas que comparten: la clave, los dados, el selector de gente y las transiciones. */
const MEANT = [/^\.clavesala\b/, /^html\[data-vt=cambia\]/, /^html::view-transition/, /^\[data-apura\]/, /^\.backdrop u$/, /\.gentio\b/, /^\.spark$/, /^\[data-fit\] \.dice$/];

test('los estilos de la sala y de los juegos no tocan el inicio, los chats, las amistades ni el perfil', () => {
  const base = reach(['main.tsx']);
  const parts = [...new Set([...base.later, ...reach([...base.seen, ...base.later]).later])].map((entry) => {
    const mine = [...reach([entry]).seen].filter((f) => !base.seen.has(f));
    return { entry, mine, sheets: mine.filter((f) => f.endsWith('.css')) };
  });
  // Lo que se pinta con los estilos del arranque: las pantallas que ya estaban.
  const early = new Set([...base.seen, ...parts.filter((x) => !x.sheets.length).flatMap((x) => x.mine)].filter((f) => f.endsWith('.tsx')));
  assert.ok(early.has('Chat.tsx') && early.has('Hogar.tsx'), 'se están mirando los chats y el inicio');
  const used = new Map([...early].map((f) => [f, classes(f)]));
  assert.ok(used.get('Chat.tsx')!.has('renglon'), 'se leen las clases de cada mensaje');
  const late = new Set(parts.flatMap((x) => x.sheets));
  assert.ok(late.has('impostor.css') && late.has('basta.css'), 'se miran los estilos de los juegos');
  const hits: string[] = [];
  for (const css of late) for (const s of selectors(read(css))) {
    if (/^(from|to|[\d.]+%)$/.test(s) || MEANT.some((x) => x.test(s))) continue;
    const names = [...s.replace(/:not\([^)]*\)/g, '').matchAll(/\.([A-Za-z][\w-]*)/g)].map((m) => m[1]);
    if (!names.length) { hits.push(`${css}: «${s}» vale para toda la página`); continue; }
    for (const [f, c] of used) if (names.every((n) => c.has(n))) hits.push(`${css}: «${s}» también la usa ${f}`);
  }
  assert.deepEqual([...new Set(hits)], [], 'ponle otro nombre a la clase, o cuélgala de una que solo sea del juego');
});
