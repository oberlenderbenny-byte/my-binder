// The backup file is checked whole before anything on the iPad is replaced.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { check, take, Bad, withoutRecordings } from '../src/modules/backup.js';

const file = (over = {}) => ({
  app: 'my-binder', version: 1, savedAt: 1,
  state: { prefs: { rate: 1 }, profile: { name: 'אלי' }, setup: {}, timetable: { periods: [], cells: {} } },
  subjects: [{ id: 's1', name: 'מתמטיקה' }],
  lessons: [{ id: 'l1', subjectId: 's1' }],
  items: [{ id: 'i1', type: 'notebook', lessonId: 'l1' }, { id: 'h1', type: 'sheet', subjectId: 's1' }],
  ...over,
});

test('a good file passes, with nothing loose', () => {
  assert.equal(check(file()).loose, 0);
});

test('a file from another app is not ours', () => {
  assert.throws(() => check({ app: 'other' }), e => !(e instanceof Bad) && e.message === 'not ours');
  assert.throws(() => check(null), /not ours/);
  assert.throws(() => check([]), /not ours/);
});

test('a file from a newer Owlik is refused', () => {
  assert.throws(() => check(file({ version: 2 })), e => e instanceof Bad && e.message === 'newer');
  assert.throws(() => check(file({ version: '1' })), Bad);
});

test('missing or wrong-shaped parts are refused', () => {
  const broken = [
    file({ subjects: undefined }),
    file({ items: {} }),
    file({ state: 'x' }),
    file({ state: { prefs: [] } }),
    file({ subjects: [{ id: 's1' }] }),                         // no name
    file({ lessons: [{ id: 'l1' }] }),                          // no notebook
    file({ items: [{ id: 'i1', lessonId: 'l1' }] }),            // no type
    file({ items: [{ id: 'i1', type: 'notebook' }] }),          // belongs nowhere
    file({ items: [{ type: 'notebook', lessonId: 'l1' }] }),    // no id
    file({ items: [{ id: '', type: 'notebook', lessonId: 'l1' }] }),
    file({ subjects: [{ id: 's1', name: 'א' }, { id: 's1', name: 'ב' }] }),  // the same id twice
    file({ items: [null] }),
  ];
  broken.forEach((f, i) => assert.throws(() => check(f), Bad, `case ${i}`));
});

test('an older file without settings still passes', () => {
  const f = file(); delete f.state;
  assert.doesNotThrow(() => check(f));
});

test('lessons and pages whose notebook is gone are kept and counted', () => {
  const f = check(file({
    lessons: [{ id: 'l1', subjectId: 's1' }, { id: 'l2', subjectId: 'gone' }],
    items: [{ id: 'i1', type: 'notebook', lessonId: 'l1' }, { id: 'i2', type: 'notebook', lessonId: 'gone' }],
  }));
  assert.equal(f.loose, 2);
  assert.equal(f.lessons.length, 2);
  assert.equal(f.items.length, 2);
});

test('settings are taken only where the kind of value matches', () => {
  const into = { rate: 0.9, auto: true, parentEmail: '', lastBackup: null, list: [] };
  take(into, { rate: '2', auto: false, parentEmail: 'a@b.c', lastBackup: 5, list: {}, extra: 1 });
  assert.deepEqual(into, { rate: 0.9, auto: false, parentEmail: 'a@b.c', lastBackup: 5, list: [] });
});

test('settings missing from the file keep today\'s default', () => {
  const into = { rate: 0.9, pencil: false };
  take(into, { rate: 1.1 });
  assert.deepEqual(into, { rate: 1.1, pencil: false });
  take(into, undefined);
  take(into, 'nonsense');
  assert.deepEqual(into, { rate: 1.1, pencil: false });
});

test('recordings stay out of the file: a lesson never lists a recording whose sound is missing', () => {
  const lessons = [{ id: 'l1', subjectId: 's1', name: 'שיעור', recordings: [{ id: 'r1', at: 1, ms: 5000, mime: 'audio/mp4', marks: [] }] }, { id: 'l2', subjectId: 's1' }];
  const out = withoutRecordings(lessons);
  assert.deepEqual(out, [{ id: 'l1', subjectId: 's1', name: 'שיעור' }, { id: 'l2', subjectId: 's1' }]);
  assert.equal(lessons[0].recordings.length, 1);  // the lesson on the iPad keeps its recording
});
