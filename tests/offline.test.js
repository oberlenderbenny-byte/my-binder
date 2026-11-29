// The app works offline from the service worker's cache, so every file it loads must be on the
// worker's list. A file left off loads fine online and breaks the app with no connection.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';

const root = new URL('../', import.meta.url);
const sw = readFileSync(new URL('sw.js', root), 'utf8');
const listed = new Set([...sw.match(/const FILES = \[([\s\S]*?)\];/)[1].matchAll(/'([^']+)'/g)].map(m => m[1]));
const all = readdirSync(new URL('src/', root), { recursive: true })
  .filter(f => /\.(js|css)$/.test(f)).map(f => 'src/' + f.split('\\').join('/'));

test('every script and stylesheet is cached for offline', () => {
  assert.deepEqual(all.filter(f => !listed.has(f)), []);
});

test('the cache list names no file that is gone', () => {
  const gone = [...listed].filter(f => f.startsWith('src/') && !all.includes(f));
  assert.deepEqual(gone, []);
});

test('index.html loads the stylesheets in their numbered order', () => {
  const html = readFileSync(new URL('index.html', root), 'utf8');
  const links = [...html.matchAll(/href="(src\/styles\/[^"]+)"/g)].map(m => m[1]);
  const files = all.filter(f => f.startsWith('src/styles/')).sort();
  assert.deepEqual(links, files);
});
