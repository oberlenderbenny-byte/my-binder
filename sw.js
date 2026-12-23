// Offline support: serve the app from cache, refresh it in the background.
// Bump VERSION when files are added or renamed.

const VERSION = 'lomda-v56';
const FILES = [
  './', 'index.html', 'manifest.webmanifest', 'icons/icon.svg', 'icons/owl.jpg', 'icons/icon-180.png', 'icons/icon-192.png', 'icons/icon-512.png',
  'src/styles/1-base.css', 'src/styles/2-binder.css', 'src/styles/3-pages.css', 'src/styles/4-lesson.css', 'src/styles/5-screens.css', 'src/styles/6-panels.css',
  'src/app.js',
  'src/core/state.js', 'src/core/tools.js', 'src/core/cheer.js', 'src/core/db.js', 'src/core/speech.js', 'src/core/ui.js', 'src/core/owl.js',
  'src/items/registry.js', 'src/items/notebook.js', 'src/items/scan.js', 'src/items/draw.js', 'src/core/calc.js', 'src/core/dict.js', 'src/core/ocr.js',
  'src/core/pdf.js', 'src/core/reading.js',
  'src/modules/binder.js', 'src/modules/binder/common.js', 'src/modules/binder/edit.js', 'src/modules/binder/add.js', 'src/modules/binder/contents.js', 'src/modules/binder/lesson.js', 'src/modules/binder/recording.js', 'src/modules/binder/newpage.js', 'src/modules/exam.js',
  'src/modules/profile.js', 'src/modules/parent.js', 'src/modules/backup.js', 'src/modules/sheets.js', 'src/modules/login.js', 'src/modules/sources.js', 'src/modules/check.js', 'src/modules/examgen.js', 'src/core/ai.js', 'src/modules/boost.js', 'src/modules/settings.js', 'src/modules/timetable.js', 'src/modules/syllabus.js', 'src/core/timetable.js', 'src/modules/demo.js', 'src/modules/install.js',
  'src/modules/setup/data.js', 'src/modules/setup/setup.js', 'src/modules/setup/shots.js',
];

self.addEventListener('install', e => {
  // straight from the server, never the browser's own copy, so a new version never mixes in old files
  e.waitUntil(caches.open(VERSION).then(c => c.addAll(FILES.map(f => new Request(f, { cache: 'reload' })))).then(() => self.skipWaiting()));
});
self.addEventListener('activate', e => {
  e.waitUntil(caches.keys().then(keys => Promise.all(keys.filter(k => k !== VERSION).map(k => caches.delete(k))))
    .then(() => self.clients.claim()));
});
// our own files come from this version's cache only, never refreshed in place: a newer file put
// beside older ones could load half of one version and half of another. A new version arrives as a
// whole, with a new VERSION. Anything not in the cache goes to the network; fonts and the rest too.
self.addEventListener('fetch', e => {
  const url = new URL(e.request.url);
  if (e.request.method !== 'GET' || url.origin !== location.origin) return;
  e.respondWith(caches.open(VERSION).then(async cache => {
    const hit = await cache.match(e.request, { ignoreSearch: true });
    // by address: a page request can't be re-sent with options of its own
    return hit || fetch(url.href, { cache: 'no-cache' });
  }));
});
