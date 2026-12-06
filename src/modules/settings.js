// Settings: one frame with the menu on the side (languages and reading, her name and colour,
// the timetable, the parents' summary, backup) and the page beside it. This file also holds the first page:
// languages, reading level and how she likes to write. Choices wait for "שמירת הגדרות".

import { state, save } from '../core/state.js';
import { ICON, esc, badge } from '../core/ui.js';
import { sayAll, stopSpeaking } from '../core/speech.js';
import * as reading from '../core/reading.js';
import * as db from '../core/db.js';
import * as install from './install.js';

export const PAGES = [
  ['settings', ICON.speaker, 'שפות, קריאה וכתיבה'],
  ['profile', ICON.person, 'השם, התמונה והצבע שלי'],
  ['timetable', ICON.calendar, 'מערכת שעות'],
  ['parent', ICON.notes, 'סיכום להורים'],
  ['backup', ICON.down, 'גיבוי והעברה לאייפד אחר'],
];

export const ACCENTS = {
  indigo: 'כחול רגוע',
  lavender: 'לבנדר בהיר',
  mint: 'ירוק מנטה',
  amber: 'ענבר חם',
};

// the binder's colour and the writing tools she turned off, on the whole page
export function applyLook(accent = state.profile.accent) {
  const root = document.documentElement;
  root.dataset.accent = ACCENTS[accent] ? accent : 'indigo';
  root.dataset.theme = state.prefs.theme === 'dark' ? 'dark' : 'light';
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', root.dataset.theme === 'dark' ? '#10131E' : '#EEF4FF');
  root.classList.toggle('no-voice', !state.prefs.voice);
  root.classList.toggle('no-pen', !state.prefs.pen);
}

// reminders that show as a dot in the settings menu: the parents' summary on Fridays, a backup once a week
const WEEK = 7 * 864e5;
export function reminders() {
  const P = state.prefs, out = {}, now = Date.now();
  if (P.friday && new Date().getDay() === 5 && !(P.sentAt && now - P.sentAt < 6 * 864e5)) out.parent = 'יום שישי: זמן לשלוח';
  if (P.backupNag && (!P.lastBackup || now - P.lastBackup > WEEK)) out.backup = 'כדאי לגבות';
  return out;
}

export function frame(active, body) {
  const due = reminders();
  return `
    <div class="set-grid">
      <aside class="set-side" aria-label="תפריט הגדרות">
        <h1>הגדרות האייפד</h1>
        <nav class="set-nav" aria-label="קטגוריות הגדרות">${PAGES.map(([path, ico, name]) => `
          <button class="set-link" data-go="${path}" ${path === active ? 'aria-current="page"' : ''}>${badge(ico, 'sm')}<span>${name}</span>${due[path] ? `<span class="set-due">${due[path]}</span>` : ''}</button>`).join('')}
        </nav>
      </aside>
      <section class="set-page" aria-label="${esc(PAGES.find(p => p[0] === active)[2])}">${body}</section>
    </div>`;
}

export const head = (title, sub) => `
  <div class="set-head">
    <div><h2>${title}</h2><p class="set-sub">${sub}</p></div>
    <button class="btn soft" data-read-page>${ICON.speaker}<span>הקראת העמוד</span></button>
  </div>`;

// "הקראת העמוד": headings and explanations of the page, in order
export function bindRead(main) {
  const b = main.querySelector('[data-read-page]');
  if (b) b.onclick = () => { stopSpeaking(); sayAll(main.querySelectorAll('.set-page h2, .set-page h3, .set-page .set-sub')); };
}

const LEVELS = {
  fine: { name: 'קוראת בלי בעיה', note: 'הקראה רק בלחיצה על הרמקול', set: { auto: false } },
  tired: { name: 'מתעייפת מהר', note: 'כתב גדול יותר ורווחים גדולים', set: { size: 1.15, space: 'wide' } },
  listen: { name: 'מעדיפה לשמוע', note: 'הקראה אוטומטית וסימון מה שמוקרא', set: { auto: true } },
};
const SIZE_NAMES = ['קטן', 'רגיל', 'גדול', 'גדול מאוד', 'הכי גדול'];
const SPACE_KEYS = ['tight', 'normal', 'wide'];

let savedNow = false;

export async function render(main, { go }) {
  const P = state.prefs;
  const hasNotebooks = (await db.all('subjects')).length > 0;
  // auto stays out of the draft until she picks a level, so the switch in the top bar isn't overridden
  const d = { level: P.level, size: P.size, space: P.space, en: P.en, voice: P.voice, pen: P.pen };
  const sizeAt = () => Math.max(0, reading.SIZES.indexOf(d.size));
  const check = (key, on, title, note, { lock = false, mark = '' } = {}) => `
    <label class="set-opt check ${on ? 'on' : ''}">
      <span class="set-opt-main">${mark}<span><b>${title}</b><span class="set-note">${note}</span></span></span>
      <input type="checkbox" data-key="${key}" ${on ? 'checked' : ''} ${lock ? 'disabled' : ''}>
    </label>`;

  main.innerHTML = frame('settings', `
    ${head('שפות, רמת קריאה וכתיבה', 'התאימי את Owlik לאיך שהכי נוח לך לקרוא, לכתוב ולהקליט בכיתה ובבית.')}
    ${install.card(hasNotebooks)}

    <article class="set-card">
      <h3>שפות הלימוד</h3>
      <p class="set-sub">אילו שפות פעילות במחברות ובמילון.</p>
      <div class="set-opts two">
        ${check('he', true, 'עברית (שפה ראשית)', 'הקראה, כתיבה בקול ומילון. תמיד פעילה.', { lock: true, mark: '<span class="lang-mark">עב</span>' })}
        ${check('en', d.en, 'אנגלית (English)', 'תרגום מילים לאנגלית במילון', { mark: '<span class="lang-mark" dir="ltr">EN</span>' })}
      </div>
    </article>

    <article class="set-card">
      <div class="row-head"><div><h3>רמת קריאה והקראה</h3><p class="set-sub">איך מרגיש לך לקרוא טקסט ארוך?</p></div></div>
      <div class="set-opts three" role="radiogroup" aria-label="רמת קריאה">${Object.entries(LEVELS).map(([k, v]) => `
        <button class="set-opt level" role="radio" data-level="${k}" aria-checked="${d.level === k}"><b>${v.name}</b><span class="set-note">${v.note}</span></button>`).join('')}
      </div>
      <div class="set-sliders">
        <label class="set-slider"><span class="set-slider-head"><b>גודל הכתב בדפים</b><span class="set-val" id="sizeVal"></span></span>
          <input type="range" id="size" min="0" max="${reading.SIZES.length - 1}" step="1" value="${sizeAt()}" aria-label="גודל הכתב"></label>
        <label class="set-slider"><span class="set-slider-head"><b>רווח בין השורות</b><span class="set-val" id="spaceVal"></span></span>
          <input type="range" id="space" min="0" max="2" step="1" value="${Math.max(0, SPACE_KEYS.indexOf(d.space))}" aria-label="רווח בין השורות"></label>
      </div>
      <div class="set-preview" id="preview"><p class="src-text">כך ייראה דף חדש במחברת. מחברת שכבר בחרת לה גודל משלה בכפתור Aa שומרת על שלה.</p></div>
    </article>

    <article class="set-card">
      <h3>כתיבה, הקלטה ועזרה בארגון</h3>
      <p class="set-sub">איך הכי נוח לך להכניס חומר למחברת?</p>
      <div class="set-opts three">
        ${check('pen', d.pen, 'עט אייפד', 'דף לכתיבה בעט בכל שיעור', { mark: ICON.pen })}
        ${check('voice', d.voice, 'הקלטה וכתיבה בקול', 'כפתורים לכתיבה בקול בדפים', { mark: ICON.mic })}
        ${check('type', true, 'הקלדה', 'תמיד זמינה', { lock: true, mark: ICON.edit })}
      </div>
    </article>

    <p class="saved-banner" id="savedMsg" aria-live="polite" ${savedNow ? '' : 'hidden'}>${ICON.checkCircle}<span>ההגדרות נשמרו.</span></p>
    <div class="set-foot">
      <button class="btn soft" data-go="setup">${ICON.undo}<span>חזרה לשאלות מההתחלה</span></button>
      <button class="btn primary" id="saveSet">${ICON.checkCircle}<span>שמירת הגדרות</span></button>
    </div>`);
  savedNow = false;

  const $ = x => main.querySelector(x);
  const show = () => {
    $('#sizeVal').textContent = `${SIZE_NAMES[sizeAt()]} (${Math.round(d.size * 100)}%)`;
    $('#spaceVal').textContent = reading.SPACES[d.space].name;
    $('#size').value = sizeAt();
    $('#space').value = SPACE_KEYS.indexOf(d.space);
    main.querySelectorAll('[data-level]').forEach(b => b.setAttribute('aria-checked', b.dataset.level === d.level));
    reading.apply($('#preview'), { ...reading.DEFAULT, size: d.size, space: d.space });
  };
  main.querySelectorAll('[data-level]').forEach(b => b.onclick = () => {
    d.level = b.dataset.level;
    Object.assign(d, { auto: undefined }, LEVELS[d.level].set);
    show();
  });
  $('#size').oninput = e => { d.size = reading.SIZES[+e.target.value]; show(); };
  $('#space').oninput = e => { d.space = SPACE_KEYS[+e.target.value]; show(); };
  main.querySelectorAll('[data-key]').forEach(c => c.onchange = () => {
    d[c.dataset.key] = c.checked;
    c.closest('.set-opt').classList.toggle('on', c.checked);
  });
  $('#saveSet').onclick = () => {
    const { auto, ...rest } = d;
    delete rest.he; delete rest.type;
    Object.assign(P, rest);
    if (auto !== undefined) P.auto = auto;
    save(); applyLook();
    savedNow = true;
    go('settings');
  };
  bindRead(main);
  install.wire(main);
  show();
}
