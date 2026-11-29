// The layout follows the page's direction (Hebrew right to left today), so the stylesheet says
// start and end, not right and left. A side that must stay put whatever the language (the screen's
// edges, an email address, a drawn iPad switch) says so with a "physical:" comment on its line.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';

const dir = new URL('../src/styles/', import.meta.url);
const css = readdirSync(dir).filter(f => f.endsWith('.css')).sort()
  .flatMap(f => readFileSync(new URL(f, dir), 'utf8').split('\n').map((line, i) => [`${f}:${i + 1}`, line]));
const SIDE = /(?:margin|padding|border)-(?:left|right)\b|(?:^|[\s;{])(?:left|right)\s*:|text-align:\s*(?:left|right)\b|float:\s*(?:left|right)\b|border-radius:\s*([^\s;}]+)\s+([^\s;}]+)\s+([^\s;}]+)\s+([^\s;}]+)\s*[;}]/;

test('no right or left in the stylesheet unless it is marked physical', () => {
  const bad = css.flatMap(([at, line]) => {
    const m = line.match(SIDE);
    if (!m || line.includes('physical:')) return [];
    // four-corner radius is a side only when its two sides differ
    if (m[1] && m[1] === m[2] && m[3] === m[4]) return [];
    return [`${at}  ${line.trim().slice(0, 90)}`];
  });
  assert.deepEqual(bad, [], 'use inline-start / inline-end, or mark the line "physical:"');
});

test('the page direction is set in one place, from the app language', () => {
  const app = readFileSync(new URL('../src/app.js', import.meta.url), 'utf8');
  assert.match(app, /document\.documentElement\.dir = \[.*\]\.includes\(UI\) \? 'rtl' : 'ltr'/);
  assert.equal((app.match(/documentElement\.dir\s*=/g) || []).length, 1);
});
