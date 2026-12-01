// Putting Owlik on the home screen. Chrome and Edge (Android, computers) install it in one tap from
// our own button; Safari doesn't let a page do that, so on the iPad a short drawn guide shows the
// two taps. The card sits in the settings, and a strip offers it once on the binder until she
// closes it or the app is on the home screen.
// On the iPad the home-screen app keeps its notebooks apart from Safari's, so moving over goes
// through a backup: save one here, open the new icon, restore it there.

import { state, save } from '../core/state.js';
import { ICON, sayLine } from '../core/ui.js';
import { sayAll } from '../core/speech.js';

let offer = null;  // Chrome's install prompt, held until she taps our button
const changes = [];
export const onChange = fn => changes.push(fn);
const changed = () => changes.forEach(fn => fn());
if (typeof addEventListener === 'function') {
  addEventListener('beforeinstallprompt', e => { e.preventDefault(); offer = e; changed(); });
  addEventListener('appinstalled', () => { offer = null; changed(); });
}

export const installed = () => (typeof matchMedia === 'function' && matchMedia('(display-mode: standalone)').matches) || navigator.standalone === true;

// how this browser adds Owlik to the home screen:
//   'prompt' one tap (Chrome, Edge) · 'ios' Safari on the iPad or iPhone · 'ios-other' another browser
//   there, which should open Owlik in Safari · 'mac' Safari on a Mac (File, Add to Dock) · 'none'
export function where(ua = navigator.userAgent, touch = navigator.maxTouchPoints || 0, canPrompt = !!offer) {
  if (canPrompt) return 'prompt';
  const apple = /iPad|iPhone|iPod/.test(ua) || /Macintosh/.test(ua) && touch > 1;
  if (apple) return /CriOS|FxiOS|EdgiOS|OPiOS/.test(ua) ? 'ios-other' : 'ios';
  if (/Macintosh/.test(ua) && /Safari\//.test(ua) && !/Chrome|Chromium|Edg\//.test(ua)) return 'mac';
  return 'none';
}

// the strip on the binder: once, until closed, never in the sample binder
export const strip = demo => installed() || demo || state.prefs.installHide || where() === 'none' ? '' : `
  <div class="table-strip install-strip" role="region" aria-label="הוספה למסך הבית">
    <span class="ts-owl" aria-hidden="true">${ICON.owl}</span>
    <p class="ts-text"><b>להוסיף את Owlik למסך הבית?</b><span>כך היא נפתחת כמו אפליקציה, במסך מלא</span></p>
    <div class="ts-acts">
      <button class="btn primary small" data-install>${ICON.plus}<span>הוספה למסך הבית</span></button>
      <button class="icon-btn" data-install-hide aria-label="לא עכשיו">×</button>
    </div>
  </div>`;

let openGuide = false;
// the strip's button: one tap where the browser allows it, otherwise the guide in the settings
export async function start(go) {
  if (offer) return ask();
  openGuide = true;
  go('settings');
}
async function ask() {
  const e = offer;
  offer = null;
  e.prompt();
  const { outcome } = await e.userChoice.catch(() => ({ outcome: 'dismissed' }));
  if (outcome !== 'accepted') offer = e;  // she can still say yes later
  changed();
  return outcome === 'accepted';
}
export const hide = () => { state.prefs.installHide = true; save(); };

// ---------- the drawn guide for Safari ----------
const safariBar = () => `
  <figure class="ios-shot" role="img" aria-label="ספארי: כפתור השיתוף בראש המסך">
    <div class="ios-top ios-safari">
      <span class="ios-url" dir="ltr">oberlenderbenny-byte.github.io</span>
      <span class="ios-share mark" aria-hidden="true">${SHARE}<span class="ios-tap">לחצי כאן</span></span>
    </div>
    <div class="ios-list ios-page"><div class="ios-row"><span class="ios-bar"></span></div><div class="ios-row"><span class="ios-bar"></span></div></div>
  </figure>`;
const shareSheet = () => `
  <figure class="ios-shot" role="img" aria-label="תפריט השיתוף: הוספה למסך הבית">
    <div class="ios-top"><b>Owlik</b></div>
    <div class="ios-list">
      <div class="ios-row known"><span>העתקה</span></div>
      <div class="ios-row known"><span>הוספה לרשימת קריאה</span></div>
      <div class="ios-row mark"><span>הוספה למסך הבית</span><i class="ios-plus" aria-hidden="true">+</i><span class="ios-tap">לחצי כאן</span></div>
      <div class="ios-row"><span class="ios-bar"></span></div>
    </div>
  </figure>`;
const addScreen = () => `
  <figure class="ios-shot" role="img" aria-label="הוספה למסך הבית: לחצי הוספה">
    <div class="ios-top ios-add"><span class="ios-link">ביטול</span><b>הוספה למסך הבית</b><span class="ios-link mark">הוספה<span class="ios-tap">לחצי כאן</span></span></div>
    <div class="ios-list"><div class="ios-row"><i class="ios-ico owl" aria-hidden="true">${ICON.logo}</i><span>Owlik</span></div></div>
  </figure>`;
// Safari's share icon: a box with an arrow up
const SHARE = '<svg viewBox="0 0 24 24" width="26" height="26" fill="none" stroke="#007AFF" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 3v12M8 7l4-4 4 4"/><path d="M7 10H5.5v10.5h13V10H17"/></svg>';

const guide = (hasNotebooks, open) => `
  <div class="install-guide" id="installGuide" ${open ? '' : 'hidden'}>
    <div><button class="btn soft small" id="readGuide">${ICON.speaker}<span>הקראת ההוראות</span></button></div>
    ${hasNotebooks ? `<p class="set-note-warn"><span><b>קודם גיבוי.</b> באייפד, Owlik שבמסך הבית שומרת בנפרד מספארי, ולכן היא תיפתח ריקה. לפני ההוספה לוחצים "גיבוי עכשיו", ואחרי הפתיחה מהאייקון החדש משחזרים מהגיבוי (הגדרות ← גיבוי והעברה לאייפד אחר).</span>
      <button class="btn soft small" data-go="backup">לגיבוי</button></p>` : ''}
    <ol class="install-steps">
      <li>${sayLine('בראש המסך, ליד שורת הכתובת, לוחצים על כפתור השיתוף: ריבוע עם חץ למעלה. אם לא רואים אותו, לוחצים על שלוש הנקודות.')}${safariBar()}</li>
      <li>${sayLine('בתפריט שנפתח לוחצים "הוספה למסך הבית". אם לא רואים, גוללים מעט למטה.')}${shareSheet()}</li>
      <li>${sayLine('לוחצים "הוספה". מעכשיו פותחים את Owlik מהאייקון שלה במסך הבית.')}${addScreen()}</li>
    </ol>
  </div>`;

// the card in the settings
export function card(hasNotebooks) {
  if (installed()) return '';
  const w = where();
  if (w === 'none') return '';
  const body = w === 'prompt' ? `<p class="saved" id="installMsg" aria-live="polite"></p>`
    : w === 'ios' ? guide(hasNotebooks, openGuide)
    : w === 'ios-other' ? `<p class="set-sub">את Owlik מוסיפים למסך הבית מספארי. מעתיקים את הקישור, פותחים את ספארי ומדביקים בשורת הכתובת.</p>
        <div><button class="btn soft small" id="copyLink">העתקת הקישור</button></div>`
    : `<p class="set-sub">בספארי במחשב: בתפריט "קובץ" בוחרים "הוספה ל-Dock". Owlik תיפתח בחלון משלה, כמו אפליקציה.</p>`;
  return `
    <article class="set-card" id="installCard">
      <div class="row-head wrap">
        <div><h3>הוספה למסך הבית</h3><p class="set-sub">כך Owlik נפתחת כמו אפליקציה: אייקון משלה, מסך מלא, ובלי שורת הכתובת.</p></div>
        ${w === 'prompt' ? `<button class="btn primary" id="installNow">${ICON.plus}<span>הוספה למסך הבית</span></button>`
          : w === 'ios' ? `<button class="btn primary" id="showGuide" aria-expanded="${openGuide}" aria-controls="installGuide">${ICON.plus}<span>איך מוסיפים</span></button>` : ''}
      </div>
      ${body}
    </article>`;
}
export function wire(main) {
  const c = main.querySelector('#installCard');
  if (!c) return;
  c.querySelector('#installNow')?.addEventListener('click', async () => {
    const ok = await ask();
    const msg = c.querySelector('#installMsg');
    if (msg) msg.textContent = ok ? 'Owlik נוספה. מעכשיו אפשר לפתוח אותה מהאייקון.' : 'לא נוספה. אפשר לנסות שוב בכל זמן.';
  });
  c.querySelector('#showGuide')?.addEventListener('click', e => {
    const g = c.querySelector('#installGuide'), b = e.currentTarget;
    g.hidden = !g.hidden;
    b.setAttribute('aria-expanded', !g.hidden);
  });
  c.querySelector('#readGuide')?.addEventListener('click', () => sayAll(c.querySelectorAll('.install-steps .say')));
  c.querySelector('#copyLink')?.addEventListener('click', e => {
    navigator.clipboard?.writeText(location.origin + location.pathname).then(() => { e.target.textContent = 'הועתק ✓'; }, () => {});
  });
  // the page is built off-screen: scroll to the card once it is on screen
  const show = (n = 0) => c.isConnected ? c.scrollIntoView({ block: 'start' }) : n < 30 && requestAnimationFrame(() => show(n + 1));
  if (openGuide) { openGuide = false; show(); }
}
