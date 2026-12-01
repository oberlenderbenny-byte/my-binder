// App shell: top bar, tabs, a hash router, and the shared tap handlers.

import { state, load, save, DEMO } from './core/state.js';
import { stopSpeaking, sayEl } from './core/speech.js';
import { ICON, avatar, callMe, record, listen, stopDictation, initVoicePop } from './core/ui.js';
import * as owl from './core/owl.js';
import * as db from './core/db.js';
import * as binder from './modules/binder.js';
import * as setup from './modules/setup/setup.js';
import * as profile from './modules/profile.js';
import * as parent from './modules/parent.js';
import * as exam from './modules/exam.js';
import * as backup from './modules/backup.js';
import * as login from './modules/login.js';
import * as settings from './modules/settings.js';
import * as timetable from './modules/timetable.js';
import * as demo from './modules/demo.js';
import * as install from './modules/install.js';

// the sample binder starts over on every open: its settings are written fresh before they are read
if (DEMO) demo.resetState();
load();
// the language of the app's own words; the page's direction follows it. The layout is written
// with start and end instead of right and left, so a left-to-right language needs only this line
const UI = 'he';
document.documentElement.lang = UI;
document.documentElement.dir = ['he', 'ar'].includes(UI) ? 'rtl' : 'ltr';

// route pattern → [tab, render]
const ROUTES = [
  ['', 'binder', binder.home],
  ['new', 'binder', binder.adding],
  ['subject/:id', 'binder', binder.subject],
  ['subject/:id/:tab', 'binder', binder.subjectTab],
  ['lesson/:id', 'binder', binder.lesson],
  ['item/:id', 'binder', binder.item],
  ['sheet/:id', 'binder', binder.sheet],
  ['check/:id/:q', 'binder', binder.check],
  ['exam-sample/:id', 'binder', binder.sampleExam],
  ['boost/:id/:topic', 'binder', binder.boostTopic],
  ['exam', 'exam', exam.render],
  ['setup', 'setup', setup.welcome],
  ['setup/q', 'setup', setup.question],
  ['setup/results', 'setup', setup.results],
  ['setup/parent', 'setup', parent.setupRender],
  ['settings', 'settings', settings.render],
  ['parent', 'settings', parent.render],
  ['backup', 'settings', backup.render],
  ['login', null, login.render],
  ['profile', 'settings', profile.render],
  ['timetable', 'settings', timetable.render],
  ['profile/first', null, profile.render],
];

const current = () => location.hash.replace(/^#\/?/, '');
// the same address doesn't fire hashchange (next question is still setup/q), so redraw directly
export const go = path => { if (current() === path) route(); else location.hash = '#/' + path; };

function match(path) {
  const parts = path.split('/').filter(Boolean);
  for (const [pattern, tab, fn] of ROUTES) {
    const pp = pattern.split('/').filter(Boolean);
    if (pp.length !== parts.length) continue;
    const params = [];
    if (pp.every((p, i) => p.startsWith(':') ? (params.push(decodeURIComponent(parts[i])), true) : p === parts[i]))
      return { tab, fn, params, pattern };
  }
  return null;
}

const app = document.getElementById('app');

function shell(tab) {
  const due = settings.reminders();
  return `${DEMO ? demo.strip() : ''}
    <div class="bar">
      <div class="bar-start">
        <a class="brand" href="#/" aria-label="Owlik, חזרה לקלסר">${ICON.logo}<span>Owlik</span></a>
        <div class="nb-switch" id="nbSwitch"></div>
        ${tab !== 'binder' ? `<button class="btn soft back-binder" data-go="">${ICON.binder}<span>חזרה לקלסר</span></button>` : ''}
      </div>
      <div class="bar-end">
        <button class="owl" id="owlBtn" aria-label="טיפים מהינשוף" aria-expanded="false" aria-controls="owlPanel">${ICON.owl}</button>
        <label class="toggle"><input type="checkbox" id="auto" ${state.prefs.auto ? 'checked' : ''}> הקראה אוטומטית</label>
        <div class="me-wrap">
          <button class="me-pill" id="profileBtn" data-pop aria-haspopup="menu" aria-expanded="false" aria-controls="meMenu">
            <span class="me">${avatar('sm')}<span>${callMe() || 'השם והתמונה שלי'}</span></span>
            <span class="me-settings">${ICON.sliders}<span class="vh">הגדרות</span>${Object.keys(due).length ? '<span class="dot" aria-label="יש תזכורת"></span>' : ''}</span>
          </button>
          <div class="me-menu pop-menu" id="meMenu" role="menu" hidden>
            <div class="me-menu-head">
              <span class="muted-sm">הגדרות האייפד של ${callMe() || 'הקלסר'}</span>
              <label class="rate">קצב ההקראה <input type="range" id="rate" min="0.6" max="1.3" step="0.1" value="${state.prefs.rate}" aria-label="קצב הקראה"></label>
            </div>
            ${settings.PAGES.map(([path, ico, name]) => `<button role="menuitem" data-go="${path}">${ico}<span>${name}</span>${due[path] ? `<span class="set-due">${due[path]}</span>` : ''}</button>`).join('')}
            <button role="menuitem" data-go="setup">${ICON.sliders}<span>התאמת האייפד אלייך</span></button>
          </div>
        </div>
      </div>
    </div>
    ${tab === 'binder' ? install.strip(DEMO) : ''}
    <section class="owl-panel" id="owlPanel" hidden>
      <div class="owl-head">${ICON.owl}<h2>טיפים מהינשוף</h2><button class="owl-close" id="owlClose" aria-label="סגירה">×</button></div>
      <div class="owl-tips" id="owlTips"></div>
    </section>
    <main id="main" class="app-main" style="display:flex;flex-direction:column;gap:20px"></main>`;
}

let cleanup = null, seq = 0, updateReady = false, restarting = false;
// the new version takes over only once her work is safe: every waiting save is written, and nothing
// is still being written. Never during a recording; it waits for her next move after the recording ends.
const freshStart = async () => {
  if (restarting || db.busy()) return false;
  restarting = true;
  await db.flushAll();
  await db.settled();
  location.reload();
  return true;
};
async function route() {
  if (restarting) return;
  if (updateReady && await freshStart()) return;
  const my = ++seq;
  // first run: get to know her before anything else
  // #/start is the direct link: straight into the binder, getting to know her can wait for the menu
  if (current() === 'start') { state.profile.skipped = true; save(); return go(''); }
  if (!state.profile.name && !state.profile.skipped && !current().startsWith('profile') && current() !== 'backup') return go('profile/first');
  // her own way in, with her code when she set one
  if (login.needsLogin() && current() !== 'login' && current() !== 'profile/first') { login.remember(current()); return go('login'); }
  if (current() === 'login' && !login.needsLogin()) return go('');
  // opening the app during a lesson opens that lesson's notebook (see the timetable)
  if (autoOpen) { autoOpen = false; const to = await binder.fromTimetable(current()); if (to && my === seq) return go(to); }
  const m = match(current()) || match('');
  stopSpeaking();
  stopDictation();
  if (cleanup) { try { cleanup(); } catch (e) {} cleanup = null; }
  // build the page off-screen and swap it in when it's ready, so a tap never shows a blank page
  const next = document.createElement('div');
  // the way in stands alone, without the bar
  next.innerHTML = m.pattern === 'login' ? '<main id="main" class="app-main login-main"></main>' : shell(m.tab);
  owl.setTips([]);
  const main = next.querySelector('#main');
  // the binder spreads across the iPad; everything else reads better in one calm column
  if (m.tab !== 'binder' && m.tab !== 'settings') main.classList.add('narrow');
  settings.applyLook();
  let done = null;
  try { done = (await m.fn(main, ...m.params, { go, pattern: m.pattern })) || null; }
  catch (e) {
    // the binder couldn't be read (storage blocked or broken): say so plainly, nothing is shown as saved
    console.error(e);
    main.innerHTML = `<section class="soon-card" role="alert">
      <h1>לא הצלחתי לפתוח את הקלסר</h1>
      <p>ייתכן שהאחסון באייפד מלא, או שהדפדפן חוסם שמירה (למשל בגלישה פרטית). מה שכבר נשמר לא נמחק.</p>
      <div class="nav"><button class="btn primary" id="retryOpen">לנסות שוב</button><button class="btn ghost" data-go="backup">לגיבוי</button></div>
    </section>`;
    main.querySelector('#retryOpen').onclick = () => location.reload();
  }
  if (my !== seq) { if (done) try { done(); } catch (e) {} return; }  // a newer tap already moved on
  app.replaceChildren(...next.childNodes);
  barHeight();
  cleanup = done;
  owl.refresh();
  window.scrollTo({ top: 0 });
}
window.addEventListener('hashchange', route);
window.addEventListener('pagehide', () => db.flushAll());
// ask the browser to keep the binder even when space runs low (it decides on its own; no prompt)
navigator.storage?.persist?.().catch(() => {});
// a save that failed: a notice that stays above every page until she closes it or a save works again
window.addEventListener('save-failed', () => {
  if (document.getElementById('saveAlert')) return;
  const box = document.createElement('div');
  box.id = 'saveAlert';
  box.className = 'save-alert';
  box.setAttribute('role', 'alert');
  box.innerHTML = `<p><b>השמירה לא הצליחה.</b> ייתכן שהאחסון באייפד מלא. כדאי לגבות עכשיו ולפנות מקום (תמונות, אפליקציות).</p>
    <button class="btn primary small" data-to-backup>לגיבוי</button><button class="icon-btn" data-close aria-label="סגירה">×</button>`;
  box.querySelector('[data-to-backup]').onclick = () => { box.remove(); go('backup'); };
  box.querySelector('[data-close]').onclick = () => box.remove();
  document.body.appendChild(box);
});
// Chrome said Owlik can be installed (or it just was): the strip and the settings card follow
install.onChange(() => {
  const s = app.querySelector('.install-strip');
  if (s && install.installed()) s.remove();
  // only the card is redrawn, so choices she hasn't saved yet stay (the iPad guide never changes here)
  const head = current() === 'settings' && app.querySelector('.set-page .set-head');
  if (!head) return;
  app.querySelector('#installCard')?.remove();
  head.insertAdjacentHTML('afterend', install.card(false));
  install.wire(app);
});
window.addEventListener('save-ok', () => document.getElementById('saveAlert')?.remove());
// reading aloud found no Hebrew voice on this device: say so once, with where to get one
window.addEventListener('no-hebrew-voice', () => {
  if (document.getElementById('voiceAlert')) return;
  const ua = navigator.userAgent, mac = /Macintosh/.test(ua) && navigator.maxTouchPoints < 2, android = /Android/.test(ua);
  const how = mac ? 'במק: הגדרות המערכת ← נגישות ← תוכן מוקרא ← קול המערכת ← ניהול קולות ← עברית, ואחר כך לסגור ולפתוח מחדש את הדפדפן. בספארי ההקראה עובדת בדרך כלל בלי זה.'
    : android ? 'באנדרואיד: הגדרות ← נגישות ← המרת טקסט לדיבור ← מנוע של Google ← התקנת נתוני קול ← עברית, ואחר כך לרענן את הדף.'
    : 'באייפד: הגדרות ← נגישות ← תוכן מוקרא ← קולות ← עברית, להוריד את כרמית ולרענן את הדף.';
  const box = document.createElement('div');
  box.id = 'voiceAlert';
  box.className = 'save-alert';
  box.setAttribute('role', 'alert');
  box.innerHTML = `<p><b>אין בדפדפן הזה קול עברי, ולכן אי אפשר להקריא.</b> ${how}</p><button class="icon-btn" data-close aria-label="סגירה">×</button>`;
  box.querySelector('[data-close]').onclick = () => box.remove();
  document.body.appendChild(box);
});
// back after a long break (the iPad was asleep through the break or the evening): look at the timetable again
const AWAY = 20 * 60e3;
let autoOpen = true, hiddenAt = 0;
document.addEventListener('visibilitychange', async () => {
  // the iPad pauses a reading in the background and can leave the voice stuck: end it cleanly
  if (document.hidden) { hiddenAt = Date.now(); stopSpeaking(); if (updateReady) freshStart().then(ok => ok || db.flushAll()); else db.flushAll(); return; }
  // back from the background before the reload went through: finish it now, the work is saved
  if (restarting) return location.reload();
  if (!hiddenAt || Date.now() - hiddenAt < AWAY) return;
  const to = await binder.fromTimetable(current());
  if (to) go(to);
});
// sticky toolbars sit just under the top bar, whose height changes with the screen width
const barHeight = () => { const bar = app.querySelector('.bar'); if (bar) document.documentElement.style.setProperty('--bar-h', bar.offsetHeight + 'px'); };
window.addEventListener('resize', barHeight);

// shared taps: speaker buttons, tapping text, field tools, owl, profile, tabs
app.addEventListener('click', e => {
  const t = e.target;
  if (t.closest('#owlBtn')) return owl.toggle();
  if (t.closest('#owlClose')) return owl.toggle(false);
  // small menus (profile, notebooks, lesson pages, "⋯"): a button with data-pop opens the one it controls
  const popBtn = t.closest('[data-pop]');
  const closePops = except => app.querySelectorAll('.pop-menu:not([hidden])').forEach(m => {
    if (m === except) return;
    m.hidden = true;
    app.querySelector(`[aria-controls="${m.id}"]`)?.setAttribute('aria-expanded', false);
  });
  if (popBtn) {
    const m = document.getElementById(popBtn.getAttribute('aria-controls'));
    closePops(m);
    m.hidden = !m.hidden;
    popBtn.setAttribute('aria-expanded', !m.hidden);
    return;
  }
  if (!t.closest('.pop-menu') || t.closest('[role="menuitem"]')) closePops();
  if (t.closest('[data-install]')) return install.start(go);
  if (t.closest('[data-install-hide]')) { install.hide(); return t.closest('.install-strip').remove(); }
  const nav = t.closest('[data-go]');
  if (nav) return go(nav.dataset.go);
  const rec = t.closest('[data-record]');
  if (rec) return record(rec.dataset.record);
  const lis = t.closest('[data-listen]');
  if (lis) return listen(lis.dataset.listen);
  const sp = t.closest('[data-speak]');
  if (sp) return sayEl(sp.parentElement.querySelector('.say'));
  const s = t.closest('.say');
  if (s && !s.closest('summary') && !s.closest('label')) sayEl(s);
});
document.addEventListener('keydown', e => {
  if (e.key !== 'Escape') return;
  app.querySelectorAll('.pop-menu:not([hidden])').forEach(m => {
    m.hidden = true;
    app.querySelector(`[aria-controls="${m.id}"]`)?.setAttribute('aria-expanded', false);
  });
});
app.addEventListener('change', e => {
  if (e.target.id === 'auto') { state.prefs.auto = e.target.checked; save(); if (!state.prefs.auto) stopSpeaking(); }
  if (e.target.id === 'rate') { state.prefs.rate = parseFloat(e.target.value); save(); }
});

initVoicePop();
// the sample binder's notebooks are laid out before its first page shows
(DEMO ? demo.seed().catch(() => {}) : Promise.resolve()).then(route);

// offline support when installed to the home screen. Off on this computer while we build,
// so every edit shows on the next refresh; not available inside claude.ai previews either.
const local = ['localhost', '127.0.0.1'].includes(location.hostname);
if ('serviceWorker' in navigator && local) {
  navigator.serviceWorker.getRegistrations().then(rs => rs.forEach(r => r.unregister()));
  if (window.caches) caches.keys().then(ks => ks.forEach(k => caches.delete(k)));
} else if ('serviceWorker' in navigator && location.protocol === 'https:' && !location.hostname.endsWith('claude.ai')) {
  // a new version took over (it installs a moment after opening): show it now, not on the next open
  // not in the middle of her work, though: now if the app is in the background or on a quiet screen,
  // otherwise on her next move to another page, after what she wrote is saved
  if (navigator.serviceWorker.controller) navigator.serviceWorker.addEventListener('controllerchange', () => {
    updateReady = true;
    if (document.hidden || ['', 'login', 'start'].includes(current()) && !document.querySelector('.sheet, .page')) freshStart();
  }, { once: true });
  navigator.serviceWorker.register('sw.js').catch(() => {});
}
