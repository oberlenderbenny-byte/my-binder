// The binder: the open notebook across the whole page; the other notebooks are a menu in the top bar.
// Inside a notebook: tabs for class lessons, home practice, exam prep and open sources.
// A lesson is one page she writes, has tidied, listens to and approves.

import * as db from '../core/db.js';
import { state, save, AVATAR_COLORS, AVATAR_INK } from '../core/state.js';
import { ICON, esc, sayLine, fieldHTML, callMe, twoTap, oneAtATime } from '../core/ui.js';
import { setTips } from '../core/owl.js';
import { speakQueue } from '../core/speech.js';
import * as notebook from '../items/notebook.js';
import * as draw from '../items/draw.js';
import * as reading from '../core/reading.js';
import * as sheets from './sheets.js';
import * as sources from './sources.js';
import * as checking from './check.js';
import * as examgen from './examgen.js';
import * as boost from './boost.js';
import { setDictContext } from '../core/dict.js';
import * as timetable from '../core/timetable.js';
import * as syllabus from './syllabus.js';

// maths-like subjects write on squared paper; the rest on lined paper
const SQUARED = /מתמטיק|חשבון|גאומטר|גיאומטר|הנדס|פיזיק|כימי|סטטיסטיק/;
const paperOf = s => s.paper || (SQUARED.test(s.name) ? 'grid' : 'lines');
const PAPER_NAME = { grid: 'משובץ', lines: 'שורות', plain: 'חלק' };
// the English notebook is written in English: left to right, with a dictionary
const langOf = s => s.lang || (/אנגלית|english/i.test(s.name) ? 'en' : 'he');
const SUGGESTED = ['מתמטיקה', 'לשון', 'אנגלית', 'היסטוריה', 'תנ״ך', 'ספרות', 'מדעים', 'ביולוגיה', 'אזרחות', 'גאוגרפיה'];
const SUBTABS = [
  ['contents', 'תוכן המחברת'],
  ['lessons', 'שיעורים בכיתה'],
  ['practice', 'תרגול בבית'],
  ['exams', 'הכנה למבחן'],
  ['sources', 'מקורות עזר'],
];
const fmtDate = t => new Date(t).toLocaleDateString('he-IL', { day: 'numeric', month: 'long' });
const shortDate = t => new Date(t).toLocaleDateString('he-IL', { day: '2-digit', month: '2-digit' });
const count = (n, one, many) => n === 1 ? `${one} אחד` : `${n} ${many}`;
const soon = '<span class="badge soon">בקרוב</span>';

const subjIco = (s, cls = '') => `<span class="subj-ico ${cls}" style="background:${s.color};color:${AVATAR_INK[s.color] || '#FFFFFF'}" aria-hidden="true">${esc(s.name.charAt(0))}</span>`;
// newest first, unless she has moved them around
const order = l => l.order ?? -l.createdAt;
const byOrder = (a, b) => order(a) - order(b);
const statusBadge = l => l.status === 'approved' ? '<span class="badge ok">מאושר</span>' : '<span class="badge warn">ממתין לאישור</span>';

// ---------- routes ----------
export const home = (main, { go }) => open(main, go, {});
export const adding = (main, { go }) => open(main, go, { adding: true });
// picking a notebook opens its table of contents
export const subject = (main, id, { go }) => open(main, go, { subjectId: id, tab: 'contents' });
export const subjectTab = (main, id, tab, { go }) => open(main, go, { subjectId: id, tab });
export async function lesson(main, id, { go }) {
  const l = await db.get('lessons', id);
  if (!l) return go('');
  return open(main, go, { subjectId: l.subjectId, lessonId: id });
}
// a homework or practice sheet opens beside the notebooks, like a lesson
export async function sheet(main, id, { go }) {
  const it = await db.get('items', id);
  if (!it) return go('');
  return open(main, go, { subjectId: it.subjectId, sheetId: id });
}
// checking one answer, and building a sample exam, open beside the notebooks too
export async function check(main, id, q, { go }) {
  const it = await db.get('items', id);
  if (!it) return go('');
  return open(main, go, { subjectId: it.subjectId, sheetId: id, checkQ: q });
}
export const sampleExam = (main, id, { go }) => open(main, go, { subjectId: id, building: true });
export const boostTopic = (main, id, topic, { go }) => open(main, go, { subjectId: id, boostOn: topic });
// old links to a single page open its lesson
export async function item(main, id, { go }) {
  const it = await db.get('items', id);
  go(it ? 'lesson/' + it.lessonId : '');
}

// what is being edited stays on while the page redraws after a change
const editing = { shelf: false, lessons: false, open: null };
const here = () => location.hash.replace(/^#\/?/, '');

async function open(main, go, { subjectId, tab = 'lessons', lessonId, sheetId, checkQ, building = false, boostOn = '', adding = false }) {
  const subjects = (await db.all('subjects')).sort((a, b) => a.order - b.order);
  const lessons = await db.all('lessons');
  if (!subjects.length) adding = true;
  let s = !adding && (subjects.find(x => x.id === subjectId) || subjects.find(x => x.id === state.prefs.lastSubject) || subjects[0]);
  if (s && state.prefs.lastSubject !== s.id) { state.prefs.lastSubject = s.id; save(); }
  if (adding || !subjects.length) editing.shelf = false;

  main.innerHTML = '<div class="binder"><div class="desk" id="desk"></div></div>';
  // the notebooks are a menu beside the logo, in the top bar
  const slot = main.parentNode && main.parentNode.querySelector('#nbSwitch');
  if (slot) slot.innerHTML = switcher(subjects, lessons, s);

  const desk = main.querySelector('#desk');
  if (adding) return addSubject(desk, go, subjects);
  if (editing.shelf) return editNotebooks(desk, go, subjects, s, lessons);
  if (checkQ) return checking.view(desk, go, s, sheetId, checkQ, { subjIco });
  if (building) return examgen.view(desk, go, s, { subjIco });
  if (boostOn) return boost.view(desk, go, s, boostOn, { subjIco, lang: langOf(s) });
  if (sheetId) return sheets.view(desk, go, s, sheetId, { subjIco, lang: langOf(s) });
  return notebookDesk(desk, go, s, lessons.filter(l => l.subjectId === s.id), tab, lessonId, subjects);
}

function switcher(subjects, lessons, active) {
  if (!subjects.length) return '';
  return `
    <button class="nb-btn" data-pop aria-haspopup="menu" aria-expanded="false" aria-controls="nbMenu">
      ${active ? `${subjIco(active, 'sm')}<span class="nb-btn-name">${esc(active.name)}</span>` : '<span>המחברות שלי</span>'}${ICON.chev}
    </button>
    <div class="nb-menu pop-menu" id="nbMenu" role="menu" hidden>
      ${subjects.map(x => `<button role="menuitem" data-go="subject/${x.id}" ${active && active.id === x.id ? 'aria-current="true"' : ''}>
        ${subjIco(x, 'sm')}<span class="grow">${esc(x.name)}</span><span class="n">${lessons.filter(l => l.subjectId === x.id).length}</span></button>`).join('')}
      <div class="menu-sep"></div>
      <button role="menuitem" data-go="new">${ICON.plus}<span>מחברת חדשה</span></button>
      <button role="menuitem" id="editShelf">${ICON.edit}<span>עריכת המחברות</span></button>
    </div>`;
}
// the menu's "עריכת המחברות" is wired here, since the bar is drawn by the app
document.addEventListener('click', e => {
  if (!e.target.closest('#editShelf')) return;
  editing.shelf = true;
  const at = here(), to = at.startsWith('subject/') || at.startsWith('lesson/') ? at : '';
  if (at === to) window.dispatchEvent(new HashChangeEvent('hashchange')); else location.hash = '#/' + to;
});

// renaming, colours, paper, order and deleting notebooks, on the page instead of the old shelf.
// One notebook is open for editing at a time; the others are short rows with their arrows.
const COLOR_NAME = { '#6366F1': 'אינדיגו', '#7C3AED': 'סגול', '#EC4899': 'ורוד', '#F43F5E': 'אדום', '#F59E0B': 'כתום', '#10B981': 'ירוק', '#06B6D4': 'טורקיז', '#3B82F6': 'כחול' };
const PAPER_LONG = { grid: 'דף משבצות (חשבון)', lines: 'דף שורות', plain: 'דף חלק (שרטוט)' };
function editNotebooks(desk, go, subjects, active, lessons) {
  setTips(['כאן משנים שם, צבע וסוג דף לכל מחברת, ומסדרים את הסדר שלהן בתפריט.']);
  if (!subjects.some(x => x.id === editing.open)) editing.open = (active || subjects[0]).id;
  const count = x => {
    const n = lessons.filter(l => l.subjectId === x.id).length;
    return (!n ? 'עוד אין שיעורים' : n === 1 ? 'שיעור אחד' : `${n} שיעורים`) + ` • דף ${PAPER_NAME[paperOf(x)]}`;
  };
  const arrows = (x, i) => `
    <button class="icon-btn" data-move="-1" aria-label="להזיז את ${esc(x.name)} למעלה" ${i === 0 ? 'disabled' : ''}>${ICON.up}</button>
    <button class="icon-btn" data-move="1" aria-label="להזיז את ${esc(x.name)} למטה" ${i === subjects.length - 1 ? 'disabled' : ''}>${ICON.down}</button>`;
  const del = x => `<button class="mini danger" data-del aria-label="מחיקת ${esc(x.name)}">מחיקה</button>`;
  desk.innerHTML = `
    <header class="set-head nb-edit-head">
      <div><h1>ניהול ועריכת מחברות</h1><p class="sub">שינוי שם, צבע, סוג דף, סדר המחברות או מחיקה.</p></div>
      <button class="btn primary" data-go="new">${ICON.plus}<span>מחברת חדשה</span></button>
    </header>
    <ul class="nb-edit-list">${subjects.map((x, i) => x.id === editing.open ? `
      <li class="nb-edit open" data-id="${x.id}">
        <div class="nb-edit-top">
          ${subjIco(x)}
          <div class="grow"><h2>${esc(x.name)}</h2><p class="sub">${count(x)}</p></div>
          ${arrows(x, i)}${del(x)}
        </div>
        <div class="nb-edit-grid">
          <div class="field"><label for="nbName">שם המחברת</label>
            <div class="field-box"><input id="nbName" value="${esc(x.name)}" autocomplete="off"></div></div>
          <div class="field"><label for="nbPaper">סוג דף לשיעור חדש</label>
            <div class="field-box"><select id="nbPaper">${Object.entries(PAPER_LONG).map(([k, v]) => `<option value="${k}" ${paperOf(x) === k ? 'selected' : ''}>${v}</option>`).join('')}</select></div></div>
          <div class="field nb-colors"><span class="label">צבע המחברת</span>
            <div class="swatches" role="group" aria-label="צבע המחברת">${AVATAR_COLORS.map(c => `<button class="swatch" data-color="${c}" style="background:${c}" aria-pressed="${x.color === c}" aria-label="${COLOR_NAME[c] || c}"></button>`).join('')}</div></div>
        </div>
      </li>` : `
      <li class="nb-edit" data-id="${x.id}">
        <div class="nb-edit-top">
          ${subjIco(x)}
          <div class="grow"><h2>${esc(x.name)}</h2><p class="sub">${count(x)}</p></div>
          ${arrows(x, i)}
          <button class="mini" data-open>${ICON.edit}<span>עריכה</span></button>
          ${del(x)}
        </div>
      </li>`).join('')}</ul>
    <footer class="set-foot nb-edit-foot"><button class="btn primary" id="doneShelf">${ICON.check}<span>שמירת שינויים</span></button></footer>`;
  // every change is kept as it is made; the button only leaves the editing page
  desk.querySelector('#doneShelf').onclick = () => { editing.shelf = false; go(here()); };
  desk.querySelectorAll('.nb-edit').forEach(row => {
    const x = subjects.find(v => v.id === row.dataset.id);
    const name = row.querySelector('#nbName');
    if (name) name.addEventListener('input', e => {
      const v = e.target.value.trim();
      if (!v) return;
      x.name = v; db.put('subjects', x);
      row.querySelector('h2').textContent = v;
      const ico = row.querySelector('.subj-ico'); if (ico) ico.textContent = v.charAt(0);
    });
    const paper = row.querySelector('#nbPaper');
    if (paper) paper.onchange = async () => { x.paper = paper.value; await db.put('subjects', x); go(here()); };
    row.querySelectorAll('[data-color]').forEach(b => b.onclick = async () => { x.color = b.dataset.color; await db.put('subjects', x); go(here()); });
    const openBtn = row.querySelector('[data-open]');
    if (openBtn) openBtn.onclick = () => { editing.open = x.id; go(here()); };
    row.querySelectorAll('[data-move]').forEach(b => b.onclick = async () => {
      const list = [...subjects], i = list.indexOf(x), j = i + Number(b.dataset.move);
      [list[i], list[j]] = [list[j], list[i]];
      for (const [k, v] of list.entries()) if (v.order !== k) { v.order = k; await db.put('subjects', v); }
      go(here());
    });
    twoTap(row.querySelector('[data-del]'), 'בטוח? יימחקו כל הדפים', async () => {
      await db.deleteSubject(x.id);
      if (subjects.length === 1) editing.shelf = false;
      go(active && active.id === x.id ? '' : here());
    });
  });
}

// a lesson set to a syllabus topic counts there; a topic that wasn't started is now in progress
async function setTopic(s, l, unit) {
  unit = (unit || '').trim();
  if (unit) l.unit = unit; else delete l.unit;
  await db.put('lessons', l);
  const t = (s.syllabus || []).find(x => x.name === unit);
  if (t && t.status === 'todo') { t.status = 'doing'; await db.put('subjects', s); }
}

// ---------- the timetable opens the notebook of the period going on ----------
// the app asks this when it is opened, and again after a long break. Answers where to go, or nothing.
let byTable = null;
export async function fromTimetable(path) {
  if (!(path === '' || /^(subject|lesson)\//.test(path))) return null;
  const hit = timetable.now();
  const s = hit && await db.get('subjects', hit.id);
  if (!s) return null;
  byTable = hit;
  // already in that notebook: she stays where she is
  if (path.startsWith(`subject/${s.id}`)) return null;
  if (path.startsWith('lesson/')) { const l = await db.get('lessons', path.slice(7)); if (l && l.subjectId === s.id) return null; }
  return `subject/${s.id}/lessons`;
}
// the strip that says so, with a quick way to another notebook (a substitute, a changed day)
function tableStrip(s, subjects, lessons) {
  const live = timetable.now();
  if (!byTable || byTable.id !== s.id || !live || live.n !== byTable.n || live.id !== s.id) return '';
  const next = live.next && subjects.find(x => x.id === live.next.id);
  const today = lessons.find(l => new Date(l.createdAt).toDateString() === new Date().toDateString());
  return `
    <div class="table-strip" style="--c:${s.color}" role="status">
      <span class="ts-owl" aria-hidden="true">${ICON.owl}</span>
      <p class="ts-text"><b>פתחתי את ${esc(s.name)} לפי המערכת</b><span>שעה ${live.n} · עד <bdi>${live.end.replace(/^0/, '')}</bdi></span></p>
      <div class="ts-acts">
        <div class="pop-wrap">
          <button class="btn soft smallall" data-pop aria-haspopup="menu" aria-expanded="false" aria-controls="tableMenu"><span>מחברת אחרת</span>${ICON.chev}</button>
          <div class="pop-menu ts-menu" id="tableMenu" role="menu" hidden>
            <button role="menuitem" aria-current="true" data-go="subject/${s.id}/lessons">${subjIco(s, 'sm')}<span class="grow">לפי המערכת עכשיו: ${esc(s.name)}</span>${ICON.check}</button>
            ${next ? `<p class="ts-next">השעה הבאה: ${esc(next.name)} · <bdi>${live.next.start.replace(/^0/, '')}</bdi></p>` : ''}
            <div class="menu-sep"></div>
            ${subjects.filter(x => x.id !== s.id).map(x => `<button role="menuitem" data-go="subject/${x.id}/lessons">${subjIco(x, 'sm')}<span class="grow">${esc(x.name)}</span></button>`).join('')}
          </div>
        </div>
        ${today ? `<button class="btn primary small" data-go="lesson/${today.id}">השיעור של היום</button>`
          : `<button class="btn primary small" id="todayLesson">שיעור חדש להיום</button>`}
        <button class="icon-btn" id="closeStrip" aria-label="סגירה">×</button>
      </div>
    </div>`;
}

// ---------- add a notebook ----------
// the first notebook (and every new one): pick a subject from cards, or write another name
const SUBJECT_INFO = {
  'מתמטיקה': 'כולל שרטוטים ותרגול', 'היסטוריה': 'סיכומים ומילון מושגים', 'אנגלית': 'קריאה דו־לשונית ותרגום',
  'מדעים': 'ניסויים ומושגי יסוד', 'ספרות': 'יצירות וניתוח טקסט', 'אזרחות': 'מושגים ושאלות חזרה',
  'לשון': 'דקדוק, הבנת הנקרא וכתיבה', 'תנ״ך': 'פרקים, דמויות ומושגים', 'ביולוגיה': 'גוף האדם והטבע', 'גאוגרפיה': 'מפות, אזורים ואקלים',
};
const FIRST_SIX = ['מתמטיקה', 'היסטוריה', 'אנגלית', 'מדעים', 'ספרות', 'אזרחות'];
function addSubject(desk, go, subjects) {
  const taken = new Set(subjects.map(x => x.name)), first = !subjects.length;
  const all = [...FIRST_SIX, ...SUGGESTED.filter(n => !FIRST_SIX.includes(n))].filter(n => !taken.has(n));
  let pick = all[0] || '', more = false;
  setTips(['כל מחברת היא מקצוע. בתוכה שומרים את דפי השיעור, תרגילי הבית וההכנה למבחנים.', 'אפשר להוסיף עוד מחברות בכל רגע.']);
  const name = callMe();
  const title = first ? (name ? `היי ${name}! הקלסר שלך מוכן למקצוע הראשון` : 'הקלסר שלך מוכן למקצוע הראשון') : 'מחברת חדשה';
  const lead = first ? 'בחרי מקצוע אחד כדי לפתוח מחברת ראשונה. אפשר להוסיף עוד מחברות בכל רגע.' : 'באיזה מקצוע תהיה המחברת החדשה?';
  const card = n => `
    <button class="subj-pick" data-pick="${esc(n)}" aria-pressed="${n === pick}">
      <span class="pick-ico" aria-hidden="true">${n === 'אנגלית' ? 'A' : esc(n.charAt(0))}</span>
      <span class="subj-pick-text"><b>${esc(n === 'אנגלית' ? 'אנגלית (EN)' : n)}</b><span>${esc(SUBJECT_INFO[n] || '')}</span></span>
    </button>`;
  const draw = () => {
    const shown = more ? all : all.slice(0, 6), typed = desk.querySelector('#newSubject')?.value || '';
    desk.innerHTML = `
      <section class="panel-card add-first">
        <header class="add-head">
          <div class="add-who">
            ${first ? `<span class="add-logo">${ICON.logo}</span>` : ''}
            <div><h1>${esc(title)}</h1><p class="muted">${lead}</p></div>
          </div>
          <button class="btn lead" id="readAdd">${ICON.speaker}<span>הקראת העמוד</span></button>
        </header>
        ${all.length ? `
          <div class="add-pick">
            <span class="dict-label">בחירה מהירה של מקצוע</span>
            <div class="subj-grid" role="group" aria-label="מקצועות מוצעים">${shown.map(card).join('')}</div>
            ${all.length > 6 && !more ? '<button class="link" id="moreSubj">עוד מקצועות</button>' : ''}
          </div>` : ''}
        <div class="add-foot">
          <label class="add-other">
            <span class="dict-label">או כתבי שם של מקצוע אחר</span>
            <input id="newSubject" class="add-input" value="${esc(typed)}" placeholder="למשל: גיאוגרפיה, תנ״ך, מוזיקה…" autocomplete="off">
          </label>
          <div class="add-acts">
            <button class="btn primary" id="addSubject">${ICON.plus}<span>פתיחת מחברת ${esc(typed.trim() || pick)}</span></button>
            ${first ? '' : '<button class="btn ghost" id="cancelAdd">ביטול</button>'}
          </div>
        </div>
      </section>`;
    wire();
  };
  const add = oneAtATime(async n => {
    n = (n || '').trim();
    if (!n) return desk.querySelector('#newSubject').focus();
    const s = await db.put('subjects', { id: db.uid(), name: n, color: AVATAR_COLORS[subjects.length % AVATAR_COLORS.length], order: subjects.length, createdAt: Date.now() });
    go('lesson/' + (await newLesson(s)).id);
  });
  const wire = () => {
    const input = desk.querySelector('#newSubject'), btn = desk.querySelector('#addSubject');
    desk.querySelectorAll('[data-pick]').forEach(b => b.onclick = () => { pick = b.dataset.pick; input.value = ''; draw(); });
    input.oninput = () => {
      const typed = input.value.trim();
      desk.querySelectorAll('[data-pick]').forEach(b => b.setAttribute('aria-pressed', !typed && b.dataset.pick === pick));
      btn.querySelector('span').textContent = `פתיחת מחברת ${typed || pick}`;
    };
    input.onkeydown = e => { if (e.key === 'Enter') add(input.value || pick); };
    btn.onclick = () => add(input.value.trim() || pick);
    const m = desk.querySelector('#moreSubj');
    if (m) m.onclick = () => { more = true; draw(); };
    const c = desk.querySelector('#cancelAdd');
    if (c) c.onclick = () => history.back();
    desk.querySelector('#readAdd').onclick = () => speakQueue([
      { text: title, el: desk.querySelector('h1') }, { text: lead, el: null },
      ...[...desk.querySelectorAll('[data-pick]')].map(b => ({ text: b.dataset.pick, el: b })),
    ]);
  };
  draw();
}

// a new lesson goes to the top of the list. The notebook remembers it was started, so a brand-new
// one opens straight on a ready page, but one emptied on purpose stays empty
const newLesson = oneAtATime(async (s, lessons = []) => {
  const top = lessons.length ? Math.min(...lessons.map(order)) - 1 : 0;
  if (!s.started) { s.started = true; await db.put('subjects', s); }
  return db.put('lessons', { id: db.uid(), subjectId: s.id, name: `שיעור ${fmtDate(Date.now())}`, status: 'draft', order: top, createdAt: Date.now() });
});

// ---------- an open notebook ----------
async function notebookDesk(desk, go, s, lessons, tab, lessonId, subjects) {
  if (tab === 'lessons' && !lessons.length && !s.started) { go('lesson/' + (await newLesson(s)).id); return; }
  lessons.sort(byOrder);
  if (tab === 'syllabus') return syllabusPage(desk, go, s, lessons);
  const approved = lessons.filter(l => l.status === 'approved').length;
  const units = unitsOf(lessons).filter(Boolean).length;
  const toc = tab === 'contents', src = tab === 'sources', kind = { practice: 'homework', exams: 'exam' }[tab];
  const sub = src ? 'הסברים קצרים, סרטונים עם כתוביות ותרגול נוסף ממקורות פתוחים ואמינים'
    : tab === 'exams' ? 'צילום דפי תרגול ותרגול שאלה אחר שאלה'
    : tab === 'practice' ? 'תרגילי בית: מקלידים, כותבים בעט או מכתיבים את התשובות'
    : lessons.length ? `${toc && units ? count(units, 'יחידת לימוד', 'יחידות לימוד') + ' · ' : ''}${count(lessons.length, 'דף שיעור', 'דפי שיעור')} · ${approved} מאושרים` : 'עוד אין דפי שיעור';
  // one row: the notebook's parts, and this part's own action on the left
  desk.innerHTML = `
    <div class="nb-row">
      <div class="subtabs" role="tablist" aria-label="חלקי המחברת ${esc(s.name)}">${SUBTABS.map(([id, label]) =>
        `<button class="subtab" role="tab" data-tab="${id}" aria-selected="${id === tab}">${label}</button>`).join('')}</div>
      <div class="head-acts">
        ${toc && lessons.length ? `<button class="btn soft" id="readToc">${ICON.speaker}<span>הקראת התוכן</span></button>` : ''}
        ${src ? sources.headButtons() : kind ? sheets.headButtons(kind) : `<button class="btn primary" id="newLesson">${ICON.noteAdd}<span>דף שיעור חדש</span></button>`}
      </div>
    </div>
    ${toc || kind || src ? `<p class="nb-sub">${sub}</p>` : ''}
    ${tab === 'lessons' ? tableStrip(s, subjects, lessons) : ''}
    <div id="tabBody"></div>`;

  desk.querySelectorAll('[data-tab]').forEach(b => b.onclick = () => go(`subject/${s.id}/${b.dataset.tab}`));
  const nl = desk.querySelector('#newLesson');
  if (nl) nl.onclick = async () => go('lesson/' + (await newLesson(s, lessons)).id);
  const tl = desk.querySelector('#todayLesson');
  if (tl) tl.onclick = async () => go('lesson/' + (await newLesson(s, lessons)).id);
  const cs = desk.querySelector('#closeStrip');
  if (cs) cs.onclick = () => { byTable = null; desk.querySelector('.table-strip').remove(); };

  const body = desk.querySelector('#tabBody');
  if (tab === 'contents') return contentsTab(body, go, s, lessons, desk.querySelector('#readToc'));
  if (tab === 'lessons') return lessonsTab(body, go, s, lessons, lessonId);
  if (kind) return sheets.tab(body, desk, go, s, kind, { lessons, items: await db.all('items'), lang: langOf(s) });
  if (src) return sources.tab(body, desk, go, s, { lessons, lang: langOf(s) });
}

// ---------- the notebook's table of contents: its lessons, grouped in units ----------
// a lesson may belong to a unit (lesson.unit, a name); units keep the order of their first lesson
const unitsOf = lessons => [...new Set(lessons.map(l => l.unit || ''))];
const pagesIn = (items, id) => items.filter(i => i.lessonId === id && i.type === 'notebook').flatMap(it => it.state.blocks || []);
// what is on the page, in a few words: "דף שורות · טקסט"
function describe(bs) {
  const parts = [bs.some(b => b.type === 'scan') && 'דף סרוק', bs.some(b => (b.text || '').trim()) && 'טקסט', bs.some(b => b.strokes?.length) && 'שרטוט'].filter(Boolean);
  return parts.join(' + ') || 'ריק';
}
const textIn = bs => bs.map(b => (b.text || '').trim()).filter(Boolean).join(' ');
const FILTERS = [
  ['all', 'הכל'],
  ['approved', 'שיעורים מאושרים'],
  ['draft', 'ממתין לאישור'],
  ['photo', 'דפים מצולמים'],
];

// the syllabus is filled once, at the start of the year, on a page of its own; it shows as one line here
function syllabusLine(s) {
  const list = s.syllabus || [], n = list.length, done = list.filter(t => t.status === 'done').length;
  return `<section class="syl-line">
    ${n ? `<div class="syl-line-sum"><b>סילבוס</b><span>${done} מתוך ${n} נושאים כוסו</span>
        <div class="syl-bar" role="progressbar" aria-label="נושאים שכוסו" aria-valuemin="0" aria-valuemax="${n}" aria-valuenow="${done}"><span class="done" style="width:${100 * done / n}%"></span></div></div>
      <button class="btn soft small" data-go-syl>${ICON.edit}<span>עריכת הסילבוס</span></button>`
    : `<span class="syl-line-sum"><b>סילבוס</b><span>עוד אין נושאים לשנה</span></span>
      <button class="btn soft small" data-go-syl>${ICON.plus}<span>הוספת סילבוס</span></button>`}
  </section>`;
}
function syllabusPage(desk, go, s, lessons) {
  desk.innerHTML = `
    <div class="nb-row">
      <p class="nb-sub">${esc(s.name)} · ממלאים פעם אחת, בתחילת השנה</p>
      <button class="btn primary" id="sylDone">${ICON.check}<span>סיום</span></button>
    </div>
    <div id="syllabus"></div>`;
  syllabus.mount(desk.querySelector('#syllabus'), s, lessons, { lang: langOf(s) });
  desk.querySelector('#sylDone').onclick = () => go(`subject/${s.id}/contents`);
}

async function contentsTab(page, go, s, lessons, readBtn) {
  page.innerHTML = `${syllabusLine(s)}<div id="tocBody"></div>`;
  page.querySelector('[data-go-syl]').onclick = () => go(`subject/${s.id}/syllabus`);
  const body = page.querySelector('#tocBody');
  const items = await db.all('items');
  const info = new Map(lessons.map(l => { const bs = pagesIn(items, l.id); return [l.id, { bs, text: textIn(bs), photo: bs.some(b => b.type === 'scan') }]; }));
  setTips(['כאן רואים את כל המחברת: כל דפי השיעור, לפי יחידות.', 'לוחצים על "סידור ליחידות" כדי לקבץ שיעורים לפי נושא.']);
  if (!lessons.length) {
    body.innerHTML = `<section class="soon-card">${sayLine('עוד אין דפי שיעור במחברת הזו. לוחצים על "פתיחת דף שיעור חדש" כדי להתחיל.', 'p', 'why')}</section>`;
    return;
  }
  let filter = 'all', query = '', arranging = false;
  const passes = l => {
    const x = info.get(l.id);
    if (filter === 'approved' && l.status !== 'approved') return false;
    if (filter === 'draft' && l.status === 'approved') return false;
    if (filter === 'photo' && !x.photo) return false;
    if (!query) return true;
    return [l.name, l.unit || '', shortDate(l.createdAt), x.text].join(' ').toLowerCase().includes(query);
  };
  const countOf = f => f === 'all' ? lessons.length : lessons.filter(l => f === 'approved' ? l.status === 'approved' : f === 'draft' ? l.status !== 'approved' : info.get(l.id).photo).length;
  // the syllabus topics come first, then units made before there was a syllabus
  const unitNames = () => [...new Set([...(s.syllabus || []).map(t => t.name), ...unitsOf(lessons).filter(Boolean)])];

  const row = l => {
    const x = info.get(l.id), ok = l.status === 'approved';
    const ico = x.photo ? ICON.camera : ok ? ICON.sparkle : ICON.notes;
    const pick = arranging ? `
      <select class="unit-pick" data-unit-of="${l.id}" aria-label="היחידה של ${esc(l.name)}">
        <option value="">בלי יחידה</option>
        ${unitNames().map(u => `<option ${u === l.unit ? 'selected' : ''}>${esc(u)}</option>`).join('')}
        <option value="+">+ יחידה חדשה…</option>
      </select>` : '';
    return `
      <div class="toc-row" data-row="${l.id}">
        <span class="toc-ico ${ok ? '' : 'pending'}" aria-hidden="true">${ico}</span>
        <div class="toc-text">
          <span class="toc-title">${esc(l.name)}</span>
          <span class="toc-sub">${describe(x.bs)} · ${shortDate(l.createdAt)}</span>
        </div>
        <div class="toc-acts">
          ${pick || statusBadge(l)}
          <button class="icon-btn" data-say-lesson="${l.id}" aria-label="הקראת השיעור">${ICON.speaker}</button>
          <button class="btn ${ok ? 'soft' : 'primary'} small" data-open="${l.id}">פתיחה</button>
        </div>
      </div>`;
  };
  const draw = () => {
    const shown = lessons.filter(passes);
    const groups = unitsOf(lessons).map(u => [u, shown.filter(l => (l.unit || '') === u)]).filter(([, ls]) => ls.length);
    const named = groups.some(([u]) => u);
    body.innerHTML = `
      <div class="toc-bar">
        <div class="filters" role="group" aria-label="סינון לפי סוג">
          ${FILTERS.map(([f, label]) => `<button class="mini" data-filter="${f}" aria-pressed="${f === filter}">${label}${f === 'all' ? ` (${lessons.length})` : ''}</button>`).filter((b, i) => i === 0 || countOf(FILTERS[i][0])).join('')}
        </div>
        <div class="toc-tools">
          <label class="toc-search">${ICON.search}<input type="search" id="tocFind" value="${esc(query)}" placeholder="חיפוש נושא או תאריך…" aria-label="חיפוש במחברת"></label>
          <button class="mini" id="arrange" aria-pressed="${arranging}">${arranging ? 'סיום סידור' : 'סידור ליחידות'}</button>
        </div>
      </div>
      ${groups.length ? groups.map(([u, ls]) => `
        <section class="toc-unit" aria-label="${esc(u || 'דפי השיעור')}">
          <header class="toc-head">
            <div>
              ${arranging && u ? `<input class="unit-name" data-rename="${esc(u)}" value="${esc(u)}" aria-label="שם היחידה">` : `<h3>${esc(u || (named ? 'בלי יחידה' : 'דפי השיעור'))}</h3>`}
              <p class="toc-sub">${count(ls.length, 'דף שיעור', 'דפי שיעור')} · ${ls.filter(l => l.status === 'approved').length} מאושרים</p>
            </div>
            <button class="mini" data-say-unit="${esc(u)}">${ICON.speaker}<span>הקראת ${u ? 'היחידה' : 'הרשימה'}</span></button>
          </header>
          <div class="toc-rows">${ls.map(row).join('')}</div>
        </section>`).join('') : `<section class="soon-card">${sayLine('לא מצאתי דפים שמתאימים לחיפוש.', 'p', 'why')}</section>`}
      ${glossaryHTML()}`;
    wire();
  };
  const saveUnit = (l, unit) => setTopic(s, l, unit);
  // words she saved from the dictionary while reading a lesson
  const words = () => (s.glossary || []).filter(w => !query || [w.word, w.sub, w.text].join(' ').toLowerCase().includes(query));
  const glossaryHTML = () => {
    const ws = words();
    if (!ws.length) return '';
    return `
      <section class="toc-unit glossary" aria-label="מילון המחברת">
        <header class="toc-head">
          <div><h3>מילון המחברת</h3><p class="toc-sub">${ws.length === 1 ? 'מילה אחת' : ws.length + ' מילים'} ששמרת מהמילון</p></div>
          <button class="mini" data-say-words>${ICON.speaker}<span>הקראת המילים</span></button>
        </header>
        <div class="toc-rows">${ws.map(w => `
          <div class="toc-row" data-word="${esc(w.word)}">
            <span class="toc-ico" aria-hidden="true">${ICON.dict}</span>
            <div class="toc-text">
              <span class="toc-title"><bdi>${esc(w.word)}</bdi>${w.sub ? ` <span class="gl-sub" dir="auto">${esc(w.sub)}</span>` : ''}</span>
              ${w.text ? `<span class="toc-sub" dir="auto">${esc(w.text)}</span>` : ''}
              ${w.example ? `<span class="toc-sub gl-ex">"${esc(w.example)}"</span>` : ''}
            </div>
            <div class="toc-acts">
              <button class="icon-btn" data-say-word aria-label="הקראת המילה">${ICON.speaker}</button>
              <button class="mini" data-drop-word aria-label="הסרה מהמילון">הסרה</button>
            </div>
          </div>`).join('')}</div>
      </section>`;
  };
  const wordLine = w => [w.word, w.sub, w.text].filter(Boolean).join('. ');
  const lessonLine = l => `${l.name}. ${info.get(l.id).text.slice(0, 280)}`;
  const wire = () => {
    body.querySelectorAll('[data-filter]').forEach(b => b.onclick = () => { filter = b.dataset.filter; draw(); });
    const find = body.querySelector('#tocFind');
    find.oninput = () => {
      query = find.value.trim().toLowerCase();
      const at = find.selectionStart;
      draw();
      const again = body.querySelector('#tocFind');
      again.focus(); again.setSelectionRange(at, at);
    };
    body.querySelector('#arrange').onclick = () => { arranging = !arranging; draw(); };
    body.querySelectorAll('[data-open]').forEach(b => b.onclick = () => go('lesson/' + b.dataset.open));
    body.querySelectorAll('[data-say-lesson]').forEach(b => b.onclick = () => {
      const l = lessons.find(v => v.id === b.dataset.sayLesson);
      speakQueue([{ text: lessonLine(l), el: b.closest('.toc-row') }]);
    });
    body.querySelector('[data-say-words]')?.addEventListener('click', e => speakQueue(words().map(w => ({ text: wordLine(w), el: body.querySelector(`[data-word="${CSS.escape(w.word)}"]`) }))));
    body.querySelectorAll('[data-say-word]').forEach(b => b.onclick = () => {
      const w = s.glossary.find(x => x.word === b.closest('[data-word]').dataset.word);
      speakQueue([{ text: wordLine(w), el: b.closest('.toc-row') }]);
    });
    body.querySelectorAll('[data-drop-word]').forEach(b => twoTap(b, 'בטוח?', async () => {
      const word = b.closest('[data-word]').dataset.word;
      s.glossary = s.glossary.filter(x => x.word !== word);
      await db.put('subjects', s);
      draw();
    }));
    body.querySelectorAll('[data-say-unit]').forEach(b => b.onclick = () => {
      const u = b.dataset.sayUnit, ls = lessons.filter(l => (l.unit || '') === u && passes(l));
      speakQueue([{ text: u || 'דפי השיעור', el: b }, ...ls.map(l => ({ text: l.name, el: body.querySelector(`[data-row="${l.id}"]`) }))]);
    });
    // a new unit is named in place of the menu that asked for it
    body.querySelectorAll('[data-unit-of]').forEach(sel => sel.onchange = async () => {
      const l = lessons.find(v => v.id === sel.dataset.unitOf);
      if (sel.value !== '+') { await saveUnit(l, sel.value); return draw(); }
      const box = Object.assign(document.createElement('input'), { className: 'unit-name', placeholder: 'שם היחידה', ariaLabel: 'שם היחידה החדשה' });
      sel.replaceWith(box);
      box.focus();
      let done = false;
      const finish = async ok => { if (done) return; done = true; if (ok && box.value.trim()) await saveUnit(l, box.value); draw(); };
      box.addEventListener('keydown', e => { if (e.key === 'Enter') finish(true); if (e.key === 'Escape') finish(false); });
      box.addEventListener('blur', () => finish(true));
    });
    body.querySelectorAll('[data-rename]').forEach(inp => inp.onchange = async () => {
      const name = inp.value.trim();
      if (!name) { inp.value = inp.dataset.rename; return; }
      for (const l of lessons.filter(v => v.unit === inp.dataset.rename)) await saveUnit(l, name);
      const topic = (s.syllabus || []).find(t => t.name === inp.dataset.rename);
      if (topic) { topic.name = name; await db.put('subjects', s); }
      draw();
    });
  };
  if (readBtn) readBtn.onclick = () => speakQueue(unitsOf(lessons).flatMap(u => [
    ...(u ? [{ text: u, el: null }] : []),
    ...lessons.filter(l => (l.unit || '') === u).map(l => ({ text: l.name, el: body.querySelector(`[data-row="${l.id}"]`) })),
  ]));
  draw();
}

// ---------- class lessons: one lesson across the page; the others are a menu and two arrows ----------
async function lessonsTab(body, go, s, lessons, lessonId) {
  const items = await db.all('items');
  const pagesOf = id => items.filter(i => i.lessonId === id && i.type === 'notebook');
  const cur = lessons.find(l => l.id === lessonId) || lessons[0];
  setTips(cur
    ? ['הכל נשמר לבד בזמן שאת כותבת.', 'החיצים ליד שם השיעור עוברים לשיעור הקודם או הבא. כל השיעורים נמצאים ב"תוכן המחברת".', 'כשהדף מוכן, מקשיבים לו ולוחצים על "אישור שיעור".']
    : ['לוחצים על "דף שיעור חדש" וכותבים או מכתיבים מה למדתם היום.']);
  if (!cur) {
    body.innerHTML = `<section class="soon-card">${sayLine('בכל שיעור פותחים דף חדש. אפשר לכתוב, להכתיב, ואחר כך להקשיב ולאשר.', 'p', 'why')}</section>`;
    return;
  }
  body.innerHTML = '<div id="sheet"></div>';
  // a lesson keeps its writing in one notebook page
  let page = pagesOf(cur.id)[0];
  if (!page) page = await db.put('items', { id: db.uid(), lessonId: cur.id, type: 'notebook', title: cur.name, state: notebook.create(paperOf(s)), createdAt: Date.now(), updatedAt: Date.now() });
  return lessonSheet(body.querySelector('#sheet'), go, s, cur, page, lessons);
}

function lessonSheet(el, go, s, l, page, lessons) {
  // the list is newest first: the earlier lesson is the next one in it
  const at = lessons.indexOf(l), earlier = lessons[at + 1], later = lessons[at - 1];
  const opt = x => `<button role="menuitem" data-go="lesson/${x.id}" ${x === l ? 'aria-current="true"' : ''}>
    <span class="grow">${esc(x.name)}</span>${x.status === 'approved' ? '<span class="st ok">מאושר</span>' : '<span class="st warn">ממתין</span>'}</button>`;
  el.innerHTML = `
    <article class="sheet" aria-label="${esc(l.name)}">
      <header class="sheet-head">
        <div class="lesson-nav">
          <button class="icon-btn" ${earlier ? `data-go="lesson/${earlier.id}"` : 'disabled'} aria-label="השיעור הקודם">${ICON.chev}</button>
          <div class="pop-wrap">
            <button class="lesson-pick" data-pop aria-haspopup="menu" aria-expanded="false" aria-controls="lessonMenu">
              <span class="lesson-pick-name"><span id="lessonTitle">${esc(l.name)}</span><span id="lessonTopic">${l.unit ? ` • ${esc(l.unit)}` : ''}</span></span>${ICON.chev}
            </button>
            <div class="lesson-menu pop-menu" id="lessonMenu" role="menu" hidden>
              ${lessons.map(opt).join('')}
              <div class="menu-sep"></div>
              <button role="menuitem" data-go="subject/${s.id}/contents">${ICON.notes}<span>כל השיעורים בתוכן המחברת</span></button>
            </div>
          </div>
          <button class="icon-btn" ${later ? `data-go="lesson/${later.id}"` : 'disabled'} aria-label="השיעור הבא">${ICON.chev}</button>
          <span id="statusBadge"></span>
          <span class="saved" id="saved" aria-live="polite"></span>
        </div>
        <div class="actions">
          <button class="act lead" id="readAll">${ICON.speaker}<span>הקראה</span></button>
          <button class="act" id="recNote" data-record-any><span class="rec">${ICON.mic}</span><span>הכתבה</span></button>
          <button class="act" id="typeMode" aria-pressed="false" hidden>${draw.typeIcon()}<span>הקלדה</span></button>
          <span class="look-home" id="lookHome">${reading.picker(reading.readOf(s), s.name)}</span>
          <span class="act-sep" aria-hidden="true"></span>
          <div class="pop-wrap add-split">
            <button class="act" id="addDraw" aria-label="הוספת דף ${PAPER_NAME[paperOf(s)]}">${ICON.plus}<span>דף ${PAPER_NAME[paperOf(s)]}</span></button>
            <button class="act split-more" data-pop aria-haspopup="menu" aria-expanded="false" aria-controls="addMenu" aria-label="דפים מסוג אחר">${ICON.chev}</button>
            <div class="pop-menu add-menu" id="addMenu" role="menu" hidden>
              ${['grid', 'lines', 'plain'].filter(p => p !== paperOf(s)).map(p => `<button role="menuitem" data-add-paper="${p}"><span class="page-thumb paper-${p}" aria-hidden="true"></span><span>דף ${PAPER_NAME[p]}</span></button>`).join('')}
              <div class="menu-sep"></div>
              <label role="menuitem" class="menu-file" id="addScan"><span class="page-thumb" aria-hidden="true">${ICON.camera}</span><span>דף מצולם</span><input type="file" accept="image/*" hidden></label>
              <label role="menuitem" class="menu-file" id="addText"><span class="page-thumb" aria-hidden="true">${ICON.notes}</span><span>צילום לטקסט</span><input type="file" accept="image/*" hidden></label>
            </div>
          </div>
          <button class="icon-btn full-btn" id="full"></button>
          <div class="pop-wrap">
            <button class="icon-btn more-btn" data-pop aria-haspopup="menu" aria-expanded="false" aria-controls="moreMenu" aria-label="עוד אפשרויות לדף">⋯</button>
            <div class="more-menu pop-menu" id="moreMenu" role="menu" hidden>
              <label class="menu-field"><span class="muted-sm">שם השיעור</span><input class="title-input" id="lessonName" value="${esc(l.name)}"></label>
              ${(s.syllabus || []).length || l.unit ? `<label class="menu-field"><span class="muted-sm">נושא בסילבוס</span>
                <select class="title-input" id="lessonUnit"><option value="">בלי נושא</option>${[...new Set([...(s.syllabus || []).map(t => t.name), ...lessons.map(x => x.unit).filter(Boolean)])].map(u => `<option ${u === l.unit ? 'selected' : ''}>${esc(u)}</option>`).join('')}</select></label>` : ''}
              <div class="menu-sep"></div>
              <button role="menuitem" class="menu-ai" disabled>${ICON.owlAi}<span class="grow">סידור הדף</span>${soon}</button>
              <button role="menuitem" class="menu-ai" disabled>${ICON.owlAi}<span class="grow">סיכום השיעור</span>${soon}</button>
              <div class="menu-sep"></div>
              <button id="delLesson" class="menu-danger">מחיקת הדף</button>
            </div>
          </div>
        </div>
      </header>
      <div id="pageBody"></div>
      <footer class="sheet-foot">
        <button class="btn soft" id="boostLesson">${ICON.books}<span>תגבור ממקורות פתוחים</span></button>
        <div class="group">
          <button class="btn soft" id="makeHomework">${ICON.quiz}<span>הכן תרגיל בית</span></button>
          <button class="btn" id="approve"></button>
        </div>
      </footer>
    </article>`;

  const savedEl = el.querySelector('#saved');
  const approveBtn = el.querySelector('#approve');
  const showStatus = () => {
    const ok = l.status === 'approved';
    approveBtn.className = 'btn ' + (ok ? 'approved' : 'primary');
    approveBtn.innerHTML = `${ICON.checkCircle}<span>${ok ? 'השיעור מאושר' : 'אישור שיעור'}</span>`;
    el.querySelector('#statusBadge').innerHTML = statusBadge(l);
  };
  showStatus();

  // full screen: only the page is left; the browser's own full screen too, where it has one
  const fullBtn = el.querySelector('#full');
  const root = document.documentElement;
  const showFull = on => {
    document.body.classList.toggle('focus', on);
    fullBtn.setAttribute('aria-pressed', on);
    fullBtn.ariaLabel = fullBtn.title = on ? 'יציאה ממסך מלא' : 'מסך מלא';
    fullBtn.innerHTML = on ? ICON.shrink : ICON.expand;
  };
  const nativeFull = () => document.fullscreenElement || document.webkitFullscreenElement;
  const setFull = on => {
    showFull(on);
    window.scrollTo(0, 0);
    try {
      if (on && !nativeFull()) (root.requestFullscreen || root.webkitRequestFullscreen)?.call(root)?.catch?.(() => {});
      if (!on && nativeFull()) (document.exitFullscreen || document.webkitExitFullscreen)?.call(document)?.catch?.(() => {});
    } catch (e) {}
  };
  showFull(false);
  fullBtn.onclick = () => setFull(!document.body.classList.contains('focus'));
  // leaving the browser's full screen (Esc, a swipe) leaves ours too
  const onNative = () => { if (!nativeFull() && document.body.classList.contains('focus')) showFull(false); };
  const onKey = e => { if (e.key === 'Escape' && document.body.classList.contains('focus')) setFull(false); };
  document.addEventListener('fullscreenchange', onNative);
  document.addEventListener('webkitfullscreenchange', onNative);
  document.addEventListener('keydown', onKey);

  // save at most every 600 ms while typing; any change sends an approved lesson back for approval
  let t = null, gone = false;
  const persist = () => {
    if (gone) return;  // a late save (a recording that just ended) must not bring a deleted page back
    clearTimeout(t);
    if (!savedEl.classList.contains('bad')) savedEl.textContent = 'שומרת…';
    if (l.status === 'approved') { l.status = 'draft'; showStatus(); }
    t = setTimeout(write, 600);
  };
  const offLeave = db.onLeave(() => { if (t) { clearTimeout(t); return write(); } });
  // the page and its lesson are written together; she sees whether it worked. Writes go out in order,
  // and "נשמר" shows only once the newest one is in: not while a later change still waits or is writing
  let last = 0;
  const write = async () => {
    t = null;
    const my = ++last;
    page.updatedAt = Date.now();
    try {
      await db.replaceSome({ items: [page], lessons: [l] });
      if (my === last && !t && savedEl.isConnected) { savedEl.textContent = 'נשמר'; savedEl.classList.remove('bad'); }
      window.dispatchEvent(new Event('save-ok'));
    } catch (e) {
      if (savedEl.isConnected) { savedEl.textContent = 'בעיה בשמירה'; savedEl.classList.add('bad'); }
    }
  };

  // letter size, spacing and paper colour belong to the notebook, and change while she looks
  const pageBody = el.querySelector('#pageBody'), look = reading.readOf(s);
  reading.apply(pageBody, look);
  // on a page with the pen, typing is one of the ways to write, beside reading and dictation up here;
  // the "Aa" settings then sit in the pen's toolbar, where typing was
  const typeBtn = el.querySelector('#typeMode'), lookHome = el.querySelector('#lookHome'), lookNode = lookHome.firstElementChild;
  const showType = () => typeBtn.setAttribute('aria-pressed', draw.penTool() === 'type');
  const placeTools = box => {
    const slot = box.querySelector('[data-look-slot]');
    (slot || lookHome).append(lookNode);
    typeBtn.hidden = !slot;
    showType();
  };
  typeBtn.onclick = () => draw.setTool('type');
  const offPen = draw.onPen(showType);
  const ctl = notebook.mount(pageBody, page, { save: st => { page.state = st; persist(); }, name: l.name, paper: paperOf(s), lang: langOf(s), onRender: placeTools });
  el.querySelector('#lessonUnit')?.addEventListener('change', async e => {
    await setTopic(s, l, e.target.value);
    el.querySelector('#lessonTopic').textContent = l.unit ? ` • ${l.unit}` : '';
  });
  el.querySelector('#lessonName').addEventListener('input', e => {
    l.name = e.target.value.trim() || `שיעור ${fmtDate(l.createdAt)}`;
    el.querySelector('#lessonTitle').textContent = l.name;
    persist();
  });
  const offLook = reading.bindPicker(el, look, r => {
    s.read = { ...r };
    db.put('subjects', s);
    reading.apply(pageBody, r);
    ctl.restyle();
  });
  // the dictionary takes its examples from this page and saves words to this notebook
  setDictContext({
    text: () => textIn(page.state?.blocks || []),
    saved: () => s.glossary || [],
    save: async w => {
      s.glossary = [...(s.glossary || []).filter(x => x.word !== w.word), { ...w, lesson: l.name }];
      await db.put('subjects', s);
    },
  });
  el.querySelector('#readAll').onclick = () => ctl.readAloud();
  el.querySelector('#addDraw').onclick = () => ctl.addDrawing();
  el.querySelectorAll('[data-add-paper]').forEach(b => b.onclick = () => ctl.addDrawing(b.dataset.addPaper));
  // a photo page, or a photo read straight into text
  [['#addScan', false], ['#addText', true]].forEach(([sel, toText]) => {
    const input = el.querySelector(sel + ' input');
    input.onchange = async () => {
      const f = input.files[0];
      input.value = '';
      if (!f) return;
      savedEl.textContent = 'טוען את הדף…';
      try { await ctl.addScan(f, { toText }); } catch (e) { savedEl.textContent = 'לא הצלחתי לפתוח את התמונה. נסי תמונה אחרת.'; }
    };
  });
  el.querySelector('#recNote').onclick = () => ctl.dictate();
  twoTap(el.querySelector('#delLesson'), 'בטוח? לוחצים שוב למחיקה', async () => {
    gone = true; clearTimeout(t); t = null;
    await db.deleteLesson(l.id);
    go(later || earlier ? 'lesson/' + (later || earlier).id : 'subject/' + s.id + '/contents');
  });
  // homework from this lesson: a sheet that remembers where it came from, for the teacher's questions
  el.querySelector('#boostLesson').onclick = () => sources.openBoost(s, sources.topicOfLesson(s, l), go);
  el.querySelector('#makeHomework').onclick = async () => go('sheet/' + (await sheets.create(s, 'homework', { fromLesson: l, title: 'תרגיל בית – ' + l.name })).id);
  approveBtn.onclick = async () => {
    l.status = l.status === 'approved' ? 'draft' : 'approved';
    if (l.status === 'approved') l.approvedAt = Date.now();
    showStatus();
    await db.put('lessons', l);
    if (l.status === 'approved' && state.prefs.auto) speakQueue([{ text: 'השיעור אושר ונשמר בקלסר.', el: approveBtn }]);
  };

  // flush a pending save when leaving the page
  return () => {
    document.removeEventListener('fullscreenchange', onNative);
    document.removeEventListener('webkitfullscreenchange', onNative);
    document.removeEventListener('keydown', onKey);
    offLook();
    setDictContext(null);
    ctl.dispose();
    if (document.body.classList.contains('focus')) setFull(false);
    offLeave(); offPen();
    if (t) { clearTimeout(t); write(); }
  };
}
