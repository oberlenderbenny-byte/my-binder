// The timetable opens the right notebook a few minutes before the bell.
import { test, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { state } from '../src/core/state.js';
import { mins, now, cellOf, setCell, isEmpty } from '../src/core/timetable.js';

// Sunday 29 November 2026 is day 0
const at = (day, hhmm) => { const [h, m] = hhmm.split(':').map(Number); return new Date(2026, 10, 29 + day, h, m); };

beforeEach(() => {
  state.timetable.periods = [['08:00', '08:45'], ['08:45', '09:30'], ['09:50', '10:35']];
  state.timetable.cells = { '0-1': 'math', '0-3': 'eng', '2-2': 'bio' };
});

test('times are read as minutes', () => {
  assert.equal(mins('08:00'), 480);
  assert.equal(mins('13:05'), 785);
});

test('during a period: that notebook, and the next one with a notebook', () => {
  const r = now(at(0, '08:20'));
  assert.equal(r.id, 'math');
  assert.equal(r.n, 1);
  assert.equal(r.end, '08:45');
  assert.deepEqual(r.next, { n: 3, id: 'eng', start: '09:50' });
});

test('ten minutes before the bell already counts', () => {
  assert.equal(now(at(0, '07:50'))?.id, 'math');
  assert.equal(now(at(0, '07:49')), null);
});

test('a period ends at its end time', () => {
  assert.equal(now(at(0, '08:44'))?.id, 'math');
  assert.equal(now(at(0, '08:45')), null);  // period 2 is empty on Sunday
});

test('the last notebook of the day has no next', () => {
  assert.equal(now(at(0, '10:00')).next, null);
});

test('in a break, before the next bell window', () => {
  assert.equal(now(at(0, '09:35')), null);
  assert.equal(now(at(0, '09:40'))?.id, 'eng');
});

test('no notebook on Saturday', () => {
  state.timetable.cells['6-1'] = 'math';
  assert.equal(now(at(6, '08:10')), null);
});

test('painting and erasing a period', () => {
  setCell(4, 2, 'art');
  assert.equal(cellOf(4, 2), 'art');
  setCell(4, 2, null);
  assert.equal(cellOf(4, 2), null);
  state.timetable.cells = {};
  assert.equal(isEmpty(), true);
});
