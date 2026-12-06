// Settings on the iPad: loaded from localStorage, carried over from the old single page, saved.
import { test, beforeEach } from 'node:test';
import assert from 'node:assert/strict';

// each test gets its own copy of the module, as if the app had just opened
let n = 0;
const fresh = () => import(`../src/core/state.js?open=${++n}`);

beforeEach(() => { localStorage.clear(); localStorage.full = false; });

test('a first run keeps the defaults', async () => {
  const { state, load } = await fresh();
  load();
  assert.equal(state.prefs.rate, 0.9);
  assert.equal(state.profile.name, '');
  assert.equal(state.timetable.periods.length, 8);
});

test('saved settings come back, and new defaults fill what an older save lacks', async () => {
  localStorage.setItem('lomda-v1', JSON.stringify({ prefs: { rate: 1.2 }, profile: { name: 'אלי' } }));
  const { state, load } = await fresh();
  load();
  assert.equal(state.prefs.rate, 1.2);
  assert.equal(state.profile.name, 'אלי');
  assert.equal(state.prefs.pencil, false);
  assert.deepEqual(state.timetable.cells, {});
});

test('keys the app no longer knows are not added', async () => {
  localStorage.setItem('lomda-v1', JSON.stringify({ prefs: { gone: 1 } }));
  const { state, load } = await fresh();
  load();
  assert.equal('gone' in state.prefs, false);
});

test('answers from the old single-page version are carried over', async () => {
  localStorage.setItem('ipad-setup-v1', JSON.stringify({ rate: 1.1, answers: { q1: 'a' }, profile: { name: 'אלי' } }));
  const { state, load } = await fresh();
  load();
  assert.equal(state.prefs.rate, 1.1);
  assert.deepEqual(state.setup.answers, { q1: 'a' });
  assert.equal(state.profile.name, 'אלי');
});

test('a damaged save does not stop the app', async () => {
  localStorage.setItem('lomda-v1', '{not json');
  const { state, load } = await fresh();
  assert.doesNotThrow(load);
  assert.equal(state.prefs.rate, 0.9);
});

test('a colour that is no longer offered falls back to the first', async () => {
  localStorage.setItem('lomda-v1', JSON.stringify({ profile: { color: '#123456' } }));
  const { state, load, AVATAR_COLORS } = await fresh();
  load();
  assert.equal(state.profile.color, AVATAR_COLORS[0]);
});

test('save writes everything, and the next open reads it back', async () => {
  const a = await fresh();
  a.state.profile.nick = 'אלי המלכה';
  a.state.timetable.cells['1-2'] = 's1';
  assert.equal(a.save(), true);
  const b = await fresh();
  b.load();
  assert.equal(b.state.profile.nick, 'אלי המלכה');
  assert.equal(b.state.timetable.cells['1-2'], 's1');
});

test('a full iPad is reported instead of failing quietly', async () => {
  const { save } = await fresh();
  let told = 0;
  const on = () => told++;
  addEventListener('save-failed', on);
  localStorage.full = true;
  assert.equal(save(), false);
  removeEventListener('save-failed', on);
  assert.equal(told, 1);
});

test('the look, the pinned tools and each pen\'s colour come back after a restart', async () => {
  const saved = { theme: 'dark', tools: { pinned: ['ruler'], use: {}, asked: [] }, ink: { marker: { c: '#34D399', wi: 3 } } };
  localStorage.setItem('lomda-v1', JSON.stringify({ prefs: saved }));
  const { state, load } = await fresh();
  load();
  assert.equal(state.prefs.theme, 'dark');
  assert.deepEqual(state.prefs.tools.pinned, ['ruler']);
  assert.deepEqual(state.prefs.ink.marker, { c: '#34D399', wi: 3 });
});

test('a first run is light', async () => {
  const { state, load } = await fresh();
  load();
  assert.equal(state.prefs.theme, 'light');
});
