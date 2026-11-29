// The binder: subjects → lessons → items, stored on the device in IndexedDB.
//   subject: { id, name, color, order, createdAt }
//   lesson:  { id, subjectId, name, createdAt }
//   item:    { id, lessonId, type, title, state, createdAt, updatedAt }
//   audio:   { id, recId, n, blob }   a lesson recording, a few seconds per row, in the order recorded
//            (the lesson keeps what it is: lesson.recordings = [{ id, at, ms, mime, marks }])

import { DEMO } from './state.js';

const NAME = DEMO ? 'lomda-demo' : 'lomda';  // the sample binder has a database of its own
const VERSION = 2;
let dbp = null;

function open() {
  if (dbp) return dbp;
  dbp = new Promise((resolve, reject) => {
    if (!window.indexedDB) throw new Error('no storage');
    const req = indexedDB.open(NAME, VERSION);
    // version 1 had the binder; version 2 adds the lesson recordings beside it, touching nothing else
    req.onupgradeneeded = () => {
      const db = req.result, has = n => db.objectStoreNames.contains(n);
      if (!has('subjects')) db.createObjectStore('subjects', { keyPath: 'id' });
      if (!has('lessons')) db.createObjectStore('lessons', { keyPath: 'id' }).createIndex('subjectId', 'subjectId');
      if (!has('items')) db.createObjectStore('items', { keyPath: 'id' }).createIndex('lessonId', 'lessonId');
      if (!has('audio')) db.createObjectStore('audio', { keyPath: 'id' }).createIndex('recId', 'recId');
    };
    req.onsuccess = () => {
      // another tab opening a newer version: let it, and open again on the next read or write
      req.result.onversionchange = () => { req.result.close(); dbp = null; };
      resolve(req.result);
    };
    // no storage at all (blocked by the browser, a private window): the next try asks again
    req.onerror = () => { dbp = null; reject(req.error || new Error('no storage')); };
  }).catch(e => { dbp = null; throw e; });
  return dbp;
}

// a write that fails (the iPad's storage is full, most often) aborts its transaction: it is reported
// to the app, which tells her, instead of the save quietly never finishing
const failed = err => { window.dispatchEvent(new CustomEvent('save-failed', { detail: err })); return err; };
// every write still on its way, so a new version can wait for them before it takes over
const writing = new Set();
const tracked = p => { writing.add(p); const off = () => writing.delete(p); p.then(off, off); return p; };
export const settled = () => Promise.allSettled([...writing]);
const run = (store, mode, fn) => (mode === 'readwrite' ? tracked : x => x)(open().then(db => new Promise((resolve, reject) => {
  const tx = db.transaction(store, mode);
  const req = fn(tx.objectStore(store));
  tx.oncomplete = () => resolve(req && req.result);
  tx.onerror = () => {};  // the abort below reports it
  tx.onabort = () => reject(mode === 'readwrite' ? failed(tx.error) : tx.error);
})));
// several stores in one transaction: everything in it is written, or nothing is
const together = (stores, fn) => tracked(open().then(db => new Promise((resolve, reject) => {
  const tx = db.transaction(stores, 'readwrite');
  try { fn(name => tx.objectStore(name)); } catch (e) { tx.abort(); return reject(e); }
  tx.oncomplete = () => resolve();
  tx.onerror = () => {};
  tx.onabort = () => reject(failed(tx.error));
})));

// pages with a save still waiting register here; the app runs them when it goes to the background
// (another app, the iPad sleeping, Safari closing), so the last stroke is never lost
const leaving = new Set();
export const onLeave = fn => { leaving.add(fn); return () => leaving.delete(fn); };
// work that must not be cut off by a reload (a lesson being recorded) holds the app while it lasts
const holding = new Set();
export const hold = () => { const h = {}; holding.add(h); return () => holding.delete(h); };
export const busy = () => holding.size > 0;
export const flushAll = () => Promise.all([...leaving].map(fn => { try { return Promise.resolve(fn()).catch(() => {}); } catch (e) { return null; } }));

export const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);

export const get = (store, id) => run(store, 'readonly', s => s.get(id));
export const put = (store, value) => run(store, 'readwrite', s => s.put(value)).then(() => value);
export const del = (store, id) => run(store, 'readwrite', s => s.delete(id));
export const all = (store) => run(store, 'readonly', s => s.getAll());
export const clear = (store) => run(store, 'readwrite', s => s.clear());
export const byIndex = (store, index, key) => run(store, 'readonly', s => s.index(index).getAll(key));

// a recording's rows, found by its id and deleted inside a transaction that is already open
const dropRec = (store, recId) => {
  const req = store.index('recId').openKeyCursor(IDBKeyRange.only(recId));
  req.onsuccess = () => { const c = req.result; if (c) { store.delete(c.primaryKey); c.continue(); } };
};
const recsOf = lessons => lessons.flatMap(l => (l.recordings || []).map(r => r.id));

// deleting a parent removes everything under it, in one go so nothing is left behind half-deleted
export async function deleteLesson(id) {
  const l = await get('lessons', id), items = await byIndex('items', 'lessonId', id);
  await together(['lessons', 'items', 'audio'], st => {
    items.forEach(it => st('items').delete(it.id));
    recsOf(l ? [l] : []).forEach(r => dropRec(st('audio'), r));
    st('lessons').delete(id);
  });
}
export async function deleteSubject(id) {
  const lessons = await byIndex('lessons', 'subjectId', id), ids = new Set(lessons.map(l => l.id));
  // its lessons' pages, and its homework and practice sheets
  const items = (await all('items')).filter(it => ids.has(it.lessonId) || it.subjectId === id);
  await together(['subjects', 'lessons', 'items', 'audio'], st => {
    items.forEach(it => st('items').delete(it.id));
    recsOf(lessons).forEach(r => dropRec(st('audio'), r));
    lessons.forEach(l => st('lessons').delete(l.id));
    st('subjects').delete(id);
  });
}

// ---------- lesson recordings ----------
export const putAudio = row => put('audio', row);
// the whole recording, in order; empty when it isn't on this iPad (a backup from another one)
export const audioOf = async recId => (await byIndex('audio', 'recId', recId)).sort((a, b) => a.n - b.n);
// one recording out of a lesson: its sound and its line in the lesson go together
export const deleteRecording = (lesson, recId) => together(['lessons', 'audio'], st => {
  lesson.recordings = (lesson.recordings || []).filter(r => r.id !== recId);
  dropRec(st('audio'), recId);
  st('lessons').put(lesson);
});
// a few rows in several stores, written together (a lesson and its page)
export const replaceSome = data => together(Object.keys(data), st => {
  for (const [name, rows] of Object.entries(data)) rows.forEach(r => st(name).put(r));
});
// a backup replaces the whole binder in one transaction: if anything in it fails, the binder stays as it was
export const replaceAll = data => together(Object.keys(data), st => {
  for (const [name, rows] of Object.entries(data)) { st(name).clear(); rows.forEach(r => st(name).put(r)); }
});
