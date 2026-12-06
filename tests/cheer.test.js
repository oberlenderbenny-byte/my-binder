// Praise: always warm, and it notices when she improves.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { state } from '../src/core/state.js';
import { message, compare, PICS } from '../src/core/cheer.js';

test('every praise has a picture that exists and a title', () => {
  const cases = [['lesson', {}], ['lesson', { week: 5, next: true }], ['practice', { right: 3, of: 3 }], ['practice', { right: 0, of: 3 }], ['sheet', { answered: 2, of: 6 }], ['backup', {}]];
  for (const [kind, d] of cases) for (let n = 0; n < 4; n++) {
    const m = message(kind, d, n);
    assert.ok(PICS[m.pic], `${kind} ${n}: ${m.pic}`);
    assert.ok(m.title.length > 3);
  }
});

test('a full score gets the trophy, a good one the medal, a low one a heart, never a failure', () => {
  assert.equal(message('practice', { right: 6, of: 6 }).pic, 'trophy');
  assert.equal(message('practice', { right: 5, of: 6 }).pic, 'medal');
  const low = message('practice', { right: 1, of: 6 });
  assert.equal(low.pic, 'heart');
  assert.match(low.text, /1 מתוך 6/);
  assert.doesNotMatch(low.title + low.text, /נכשל|גרוע|לא טוב/);
});

test('a better round than the last one says she is improving', () => {
  assert.match(message('practice', { right: 5, of: 6, before: 0.5 }).text, /משתפרת/);
  assert.doesNotMatch(message('practice', { right: 5, of: 6, before: 0.9 }).text, /משתפרת/);
  assert.doesNotMatch(message('practice', { right: 5, of: 6 }).text, /משתפרת/);
});

test('the last result is remembered per thing practised', () => {
  state.prefs.scores = null;
  assert.equal(compare('words:a', 1, 3), null);
  assert.equal(compare('words:a', 3, 3), 1 / 3);
  assert.equal(compare('words:b', 2, 4), null);
  assert.equal(state.prefs.scores['words:a'], 1);
});

test('the lessons of the week are counted from the second one, and the way on is named', () => {
  assert.doesNotMatch(message('lesson', { week: 1, next: true }).text, /השבוע/);
  assert.match(message('lesson', { week: 3, next: true }).text, /ה־3 שסיימת השבוע.*לשיעור הבא/);
  assert.equal(message('lesson', { week: 5 }).pic, 'trophy');
});

test('a worksheet with every question answered says so', () => {
  assert.match(message('sheet', { answered: 6, of: 6 }).text, /כל 6 השאלות/);
  assert.match(message('sheet', { answered: 4, of: 6 }).text, /4 מתוך 6/);
});

test('praise speaks to a boy or a girl, as the profile says', () => {
  const was = state.profile.as;
  try {
    state.profile.as = 'm';
    const m = message('practice', { right: 5, of: 6, before: 0.5 });
    assert.match(m.text, /אתה משתפר!/);
    assert.equal(message('practice', { right: 3, of: 6 }, 0).title, 'יפה, אתה בדרך!');
    state.profile.as = 'f';
    assert.match(message('practice', { right: 5, of: 6, before: 0.5 }).text, /את משתפרת!/);
    assert.equal(message('practice', { right: 3, of: 6 }, 0).title, 'יפה, את בדרך!');
  } finally { state.profile.as = was; }
});
