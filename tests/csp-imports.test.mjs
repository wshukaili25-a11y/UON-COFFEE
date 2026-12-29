import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';

const root = new URL('../', import.meta.url);
const csp = JSON.parse(readFileSync(new URL('vercel.json', root), 'utf8'))
  .headers.flatMap(rule => rule.headers)
  .find(header => header.key === 'Content-Security-Policy').value;
const allowed = csp.split(';').map(d => d.trim().split(/\s+/))
  .find(([name]) => name === 'script-src').slice(1)
  .filter(source => source.startsWith('https://'));

test('browser modules only import from origins allowed by script-src', () => {
  const blocked = [];
  for (const file of readdirSync(new URL('js/', root)).filter(name => name.endsWith('.js'))) {
    const source = readFileSync(new URL(`js/${file}`, root), 'utf8');
    for (const [, url] of source.matchAll(/(?:\bfrom|\bimport)\s*\(?\s*['"`](https?:\/\/[^'"`]+)/g)) {
      if (!allowed.includes(new URL(url).origin)) blocked.push(`js/${file}: ${url}`);
    }
  }
  assert.deepEqual(blocked, []);
});
