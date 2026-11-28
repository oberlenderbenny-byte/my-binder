// Offline support: serve the app from cache, refresh it in the background.
// Bump VERSION when files are added or renamed.

const VERSION = 'lomda-v32';
const FILES = [
  './', 'index.html', 'manifest.webmanifest', 'icons/icon.svg', 'icons/icon-180.png',
  'src/styles.css', 'src/app.js',
  'src/core/state.js', 'src/core/db.js', 'src/core/speech.js', 'src/core/ui.js', 'src/core/owl.js',
  'src/items/registry.js', 'src/items/notebook.js', 'src/items/scan.js', 'src/items/draw.js', 'src/core/calc.js', 'src/core/dict.js', 'src/core/ocr.js', 'src/core/reading.js',
  'src/modules/binder.js', 'src/modules/exam.js',
  'src/modules/profile.js', 'src/modules/parent.js', 'src/modules/backup.js', 'src/modules/sheets.js', 'src/modules/login.js', 'src/modules/sources.js', 'src/modules/check.js', 'src/modules/examgen.js', 'src/core/ai.js', 'src/modules/boost.js', 'src/modules/settings.js', 'src/modules/timetable.js', 'src/modules/syllabus.js', 'src/core/timetable.js',
  'src/modules/setup/data.js', 'src/modules/setup/setup.js',
];

self.addEventListener('install', e => {
  // straight from the server, never the browser's own copy, so a new version never mixes in old files
  e.waitUntil(caches.open(VERSION).then(c => c.addAll(FILES.map(f => new Request(f, { cache: 'reload' })))).then(() => self.skipWaiting()));
});
self.addEventListener('activate', e => {
  e.waitUntil(caches.keys().then(keys => Promise.all(keys.filter(k => k !== VERSION).map(k => caches.delete(k))))
    .then(() => self.clients.claim()));
});
// stale-while-revalidate for our own files; fonts and everything else go to the network
self.addEventListener('fetch', e => {
  const url = new URL(e.request.url);
  if (e.request.method !== 'GET' || url.origin !== location.origin) return;
  e.respondWith(caches.open(VERSION).then(async cache => {
    const hit = await cache.match(e.request, { ignoreSearch: true });
    // by address: a page request can't be re-sent with options of its own
    const fresh = fetch(url.href, { cache: 'no-cache' }).then(res => { if (res.ok) cache.put(e.request, res.clone()); return res; }).catch(() => hit || Response.error());
    return hit || fresh;
  }));
});
