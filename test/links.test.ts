import assert from 'node:assert/strict';
import { test } from 'node:test';
import { cutLink } from '../client/src/links.ts';

test('los enlaces no se llevan la puntuación de la frase', () => {
  const cases: [string, string, string][] = [
    ['https://a.test/x.', 'https://a.test/x', '.'], ['https://a.test/x?b=1', 'https://a.test/x?b=1', ''], ['https://a.test/x)...', 'https://a.test/x', ')...'],
    ['https://a.test/La_(isla)', 'https://a.test/La_(isla)', ''], ['https://a.test/La_(isla)),', 'https://a.test/La_(isla)', '),'], ['https://a.test/»!', 'https://a.test/', '»!'],
  ];
  for (const [x, url, rest] of cases) assert.deepEqual(cutLink(x), [url, rest], x);
});
