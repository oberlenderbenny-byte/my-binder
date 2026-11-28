// The binder: subjects → lessons → items, stored on the device in IndexedDB.
//   subject: { id, name, color, order, createdAt }
//   lesson:  { id, subjectId, name, createdAt }
//   item:    { id, lessonId, type, title, state, createdAt, updatedAt }

const NAME = 'lomda';
const VERSION = 1;
let dbp = null;

function open() {
  if (dbp) return dbp;
  dbp = new Promise((resolve, reject) => {
    const req = indexedDB.open(NAME, VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      db.createObjectStore('subjects', { keyPath: 'id' });
      db.createObjectStore('lessons', { keyPath: 'id' }).createIndex('subjectId', 'subjectId');
      db.createObjectStore('items', { keyPath: 'id' }).createIndex('lessonId', 'lessonId');
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
  return dbp;
}

const run = (store, mode, fn) => open().then(db => new Promise((resolve, reject) => {
  const tx = db.transaction(store, mode);
  const req = fn(tx.objectStore(store));
  tx.oncomplete = () => resolve(req && req.result);
  tx.onerror = () => reject(tx.error);
}));

export const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);

export const get = (store, id) => run(store, 'readonly', s => s.get(id));
export const put = (store, value) => run(store, 'readwrite', s => s.put(value)).then(() => value);
export const del = (store, id) => run(store, 'readwrite', s => s.delete(id));
export const all = (store) => run(store, 'readonly', s => s.getAll());
export const clear = (store) => run(store, 'readwrite', s => s.clear());
export const byIndex = (store, index, key) => run(store, 'readonly', s => s.index(index).getAll(key));

// deleting a parent removes everything under it
export async function deleteLesson(id) {
  for (const it of await byIndex('items', 'lessonId', id)) await del('items', it.id);
  await del('lessons', id);
}
export async function deleteSubject(id) {
  for (const l of await byIndex('lessons', 'subjectId', id)) await deleteLesson(l.id);
  for (const it of await all('items')) if (it.subjectId === id) await del('items', it.id);  // its homework and practice sheets
  await del('subjects', id);
}
