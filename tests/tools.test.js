// The "more tools" drawer: which tool is offered for the bar, and when.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { state } from '../src/core/state.js';
import { used, offer, asked, pin, pinned, byUse, OFTEN } from '../src/core/tools.js';

const day = (d, h = 10, m = 0) => Date.parse(`2026-12-${String(d).padStart(2, '0')}T${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}:00Z`);
const fresh = () => { state.prefs.tools = undefined; };

test('a run of taps on the same tool is one use', () => {
  fresh();
  used('ruler', day(1, 10, 0));
  used('ruler', day(1, 10, 0) + 5e3);
  used('ruler', day(1, 10, 0) + 20e3);
  assert.equal(state.prefs.tools.use.ruler.n, 1);
  used('ruler', day(1, 10, 1));
  assert.equal(state.prefs.tools.use.ruler.n, 2);
});

test(`offered once used ${OFTEN.n} times on ${OFTEN.days} days, not before`, () => {
  fresh();
  for (let i = 0; i < 6; i++) used('calc', day(2, 10, i));
  assert.equal(offer(), null, 'many uses on one day are not enough');
  used('calc', day(3, 9));
  assert.equal(offer(), 'calc');
});

test('offered only once, whatever the answer', () => {
  fresh();
  for (const d of [4, 5]) for (let i = 0; i < 3; i++) used('dict', day(d, 10, i));
  assert.equal(offer(), 'dict');
  asked('dict');
  assert.equal(offer(), null);
});

test('a tool already on the bar is not offered, and comes off when unpinned', () => {
  fresh();
  pin('compass');
  for (const d of [6, 7]) for (let i = 0; i < 3; i++) used('compass', day(d, 10, i));
  assert.equal(offer(), null);
  assert.ok(pinned('compass'));
  pin('compass', false);
  assert.ok(!pinned('compass'));
});

test('only the tools on this page can be offered', () => {
  fresh();
  for (const d of [8, 9]) for (let i = 0; i < 3; i++) used('shapes', day(d, 10, i));
  assert.equal(offer(['dict', 'ruler']), null);
  assert.equal(offer(['dict', 'shapes']), 'shapes');
});

test('the drawer lists the most used first, the rest in their usual order', () => {
  fresh();
  used('axes', day(10, 10, 0)); used('axes', day(10, 10, 1)); used('calc', day(10, 10, 2));
  assert.deepEqual(byUse(['dict', 'calc', 'ruler', 'axes']), ['axes', 'calc', 'dict', 'ruler']);
});

test('an unknown tool is not counted', () => {
  fresh();
  used('nope', day(11));
  assert.deepEqual(state.prefs.tools?.use || {}, {});
});
