// The binder: her notebooks (one per subject) on the right, the open notebook beside them.
// Inside a notebook: tabs for class lessons, home practice, exam prep and open sources.
// A lesson is one page she writes, has tidied, listens to and approves.

import * as db from '../core/db.js';
import { state, save, AVATAR_COLORS, AVATAR_INK } from '../core/state.js';
import { ICON, esc, sayLine, fieldHTML, callMe, twoTap } from '../core/ui.js';
import { setTips } from '../core/owl.js';
import { speakQueue } from '../core/speech.js';
import * as notebook from '../items/notebook.js';
import * as reading from '../core/reading.js';
import * as sheets from './sheets.js';
import * as sources from './sources.js';
import * as checking from './check.js';
import * as examgen from './examgen.js';
import * as boost from './boost.js';
import { setDictContext } from '../core/dict.js';

// maths-like subjects write on squared paper; the rest on lined paper
const SQUARED = /מתמטיק|חשבון|גאומטר|גיאומטר|הנדס|פיזיק|כימי|סטטיסטיק/;
const paperOf = s => s.paper || (SQUARED.test(s.name) ? 'grid' : 'lines');
const PAPER_NAME = { grid: 'משובץ', lines: 'שורות' };
// the English notebook is written in English: left to right, with a dictionary
const langOf = s => s.lang || (/אנגלית|english/i.test(s.name) ? 'en' : 'he');
const SUGGESTED = ['מתמטיקה', 'לשון', 'אנגלית', 'היסטוריה', 'תנ״ך', 'ספרות', 'מדעים', 'ביולוגיה', 'אזרחות', 'גאוגרפיה'];
const SUBTABS = [
  ['contents', 'תוכן המחברת'],
  ['lessons', 'שיעורים שוטפים בכיתה'],
  ['practice', 'תרגילים ותרגול בבית'],
  ['exams', 'הכנה למבחן ומבחנים'],
  ['sources', 'מקורות עזר פתוחים'],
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
const editing = { shelf: false, lessons: false };
const here = () => location.hash.replace(/^#\/?/, '');

async function open(main, go, { subjectId, tab = 'lessons', lessonId, sheetId, checkQ, building = false, boostOn = '', adding = false }) {
  const subjects = (await db.all('subjects')).sort((a, b) => a.order - b.order);
  const lessons = await db.all('lessons');
  if (!subjects.length) adding = true;
  let s = !adding && (subjects.find(x => x.id === subjectId) || subjects.find(x => x.id === state.prefs.lastSubject) || subjects[0]);
  if (s && state.prefs.lastSubject !== s.id) { state.prefs.lastSubject = s.id; save(); }
  if (adding) editing.shelf = false;

  // once a notebook is open the shelf folds to a strip of icons, to leave room for the page
  const closed = !adding && !editing.shelf && state.prefs.shelf === 'closed';
  main.innerHTML = `
    <div class="binder${closed ? ' shelf-closed' : ''}${editing.shelf ? ' shelf-editing' : ''}">
      ${shelf(subjects, lessons, s, closed)}
      <div class="desk" id="desk"></div>
    </div>`;
  wireShelf(main, go, subjects, s);

  const desk = main.querySelector('#desk');
  if (adding) return addSubject(desk, go, subjects);
  if (checkQ) return checking.view(desk, go, s, sheetId, checkQ, { subjIco });
  if (building) return examgen.view(desk, go, s, { subjIco });
  if (boostOn) return boost.view(desk, go, s, boostOn, { subjIco, lang: langOf(s) });
  if (sheetId) return sheets.view(desk, go, s, sheetId, { subjIco, lang: langOf(s) });
  return notebookDesk(desk, go, s, lessons.filter(l => l.subjectId === s.id), tab, lessonId);
}

function shelf(subjects, lessons, active, closed) {
  const rows = editing.shelf
    ? subjects.map((x, i) => `
        <li class="nb-edit" data-id="${x.id}">
          <div class="nb-edit-top">
            <button class="swatch" data-color style="background:${x.color}" aria-label="החלפת צבע"></button>
            <input class="nb-name" value="${esc(x.name)}" aria-label="שם המחברת">
          </div>
          <div class="nb-edit-tools">
            <button class="icon-btn" data-move="-1" aria-label="למעלה" ${i === 0 ? 'disabled' : ''}>${ICON.up}</button>
            <button class="icon-btn" data-move="1" aria-label="למטה" ${i === subjects.length - 1 ? 'disabled' : ''}>${ICON.down}</button>
            <button class="mini" data-paper aria-label="סוג הדף">דף ${PAPER_NAME[paperOf(x)]}</button>
            <button class="mini danger" data-del>מחיקה</button>
          </div>
        </li>`).join('')
    : subjects.map(x => {
        const n = lessons.filter(l => l.subjectId === x.id).length;
        return `<li><button class="nb" data-subject="${x.id}" aria-current="${active && active.id === x.id}" title="${esc(x.name)}">${subjIco(x)}<span class="name">${esc(x.name)}</span><span class="n">${n}</span></button></li>`;
      }).join('');
  return `
    <aside class="shelf" aria-label="המחברות שלי">
      <div class="shelf-head">
        <h2>המחברות שלי</h2><span class="badge-num">${subjects.length}</span>
        <span class="grow"></span>
        ${subjects.length && !closed ? `<button class="icon-btn" id="editShelf" aria-pressed="${editing.shelf}" aria-label="${editing.shelf ? 'סיום עריכה' : 'עריכת המחברות'}">${editing.shelf ? ICON.check : ICON.edit}</button>` : ''}
        ${active && !editing.shelf ? `<button class="icon-btn" id="shelfToggle" aria-expanded="${!closed}" aria-label="${closed ? 'פתיחת המחברות' : 'צמצום המחברות'}">${ICON.sidebar}</button>` : ''}
      </div>
      ${subjects.length ? `<ul class="shelf-list">${rows}</ul>` : `<div class="shelf-empty">${ICON.notebook}<p>הקלסר עדיין ריק. בחרי את המקצוע הראשון משמאל כדי להתחיל.</p></div>`}
      ${editing.shelf ? '<button class="btn primary" id="doneShelf">סיום עריכה</button>'
        : subjects.length ? `<button class="btn soft" id="newNotebook" title="מחברת חדשה">${ICON.plus}<span>מחברת חדשה</span></button>` : ''}
      <button class="shelf-foot" data-go="setup">
        <span>תצורת אייפד</span>
        <b>הקראה אוטומטית ${state.prefs.auto ? 'מופעלת' : 'כבויה'} · קצב ${state.prefs.rate}</b>
      </button>
    </aside>`;
}

function wireShelf(main, go, subjects, active) {
  const $ = q => main.querySelector(q);
  main.querySelectorAll('[data-subject]').forEach(b => b.onclick = () => {
    if (state.prefs.shelf !== 'closed') { state.prefs.shelf = 'closed'; save(); }
    go('subject/' + b.dataset.subject);
  });
  if ($('#newNotebook')) $('#newNotebook').onclick = () => go('new');
  if ($('#shelfToggle')) $('#shelfToggle').onclick = () => {
    state.prefs.shelf = state.prefs.shelf === 'closed' ? 'open' : 'closed';
    save(); go(here());
  };
  const toggleEdit = () => { editing.shelf = !editing.shelf; go(here()); };
  if ($('#editShelf')) $('#editShelf').onclick = toggleEdit;
  if ($('#doneShelf')) $('#doneShelf').onclick = toggleEdit;

  main.querySelectorAll('.nb-edit').forEach(row => {
    const x = subjects.find(v => v.id === row.dataset.id);
    row.querySelector('.nb-name').addEventListener('input', e => {
      x.name = e.target.value.trim() || x.name;
      db.put('subjects', x);
      if (active && active.id === x.id) main.querySelector('.desk-head h1').textContent = x.name;
    });
    row.querySelector('[data-color]').onclick = async () => {
      x.color = AVATAR_COLORS[(AVATAR_COLORS.indexOf(x.color) + 1) % AVATAR_COLORS.length];
      await db.put('subjects', x); go(here());
    };
    row.querySelector('[data-paper]').onclick = async () => {
      x.paper = paperOf(x) === 'grid' ? 'lines' : 'grid';
      await db.put('subjects', x); go(here());
    };
    row.querySelectorAll('[data-move]').forEach(b => b.onclick = async () => {
      const list = [...subjects], i = list.indexOf(x), j = i + Number(b.dataset.move);
      [list[i], list[j]] = [list[j], list[i]];
      for (const [k, v] of list.entries()) if (v.order !== k) { v.order = k; await db.put('subjects', v); }
      go(here());
    });
    twoTap(row.querySelector('[data-del]'), 'בטוח?', async () => {
      await db.deleteSubject(x.id);
      if (subjects.length === 1) editing.shelf = false;
      go(active && active.id === x.id ? '' : here());
    });
  });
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
  const add = async n => {
    n = (n || '').trim();
    if (!n) return desk.querySelector('#newSubject').focus();
    const s = await db.put('subjects', { id: db.uid(), name: n, color: AVATAR_COLORS[subjects.length % AVATAR_COLORS.length], order: subjects.length, createdAt: Date.now() });
    go('lesson/' + (await newLesson(s)).id);
  };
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
async function newLesson(s, lessons = []) {
  const top = lessons.length ? Math.min(...lessons.map(order)) - 1 : 0;
  if (!s.started) { s.started = true; await db.put('subjects', s); }
  return db.put('lessons', { id: db.uid(), subjectId: s.id, name: `שיעור ${fmtDate(Date.now())}`, status: 'draft', order: top, createdAt: Date.now() });
}

// ---------- an open notebook ----------
async function notebookDesk(desk, go, s, lessons, tab, lessonId) {
  if (tab === 'lessons' && !lessons.length && !s.started) { go('lesson/' + (await newLesson(s)).id); return; }
  lessons.sort(byOrder);
  const approved = lessons.filter(l => l.status === 'approved').length;
  const units = unitsOf(lessons).filter(Boolean).length;
  const toc = tab === 'contents', src = tab === 'sources', kind = { practice: 'homework', exams: 'exam' }[tab];
  const title = { contents: 'תוכן המחברת – ', practice: 'תרגילים ותרגול בבית – ', exams: 'הכנה למבחן – ', sources: 'מקורות עזר פתוחים – ' }[tab] || '';
  const sub = src ? 'הסברים קצרים, סרטונים עם כתוביות ותרגול נוסף ממקורות פתוחים ואמינים'
    : tab === 'exams' ? 'צילום דפי תרגול ותרגול שאלה אחר שאלה'
    : tab === 'practice' ? 'תרגילי בית: מקלידים, כותבים בעט או מכתיבים את התשובות'
    : lessons.length ? `${toc && units ? count(units, 'יחידת לימוד', 'יחידות לימוד') + ' · ' : ''}${count(lessons.length, 'דף שיעור', 'דפי שיעור')} · ${approved} מאושרים` : 'עוד אין דפי שיעור';
  desk.innerHTML = `
    <header class="desk-head">
      <div class="who">${subjIco(s, 'lg')}<div><h1>${title}${esc(s.name)}</h1><p class="sub">${sub}</p></div></div>
      <div class="head-acts">
        ${toc && lessons.length ? `<button class="btn soft" id="readToc">${ICON.speaker}<span>הקראת תוכן העניינים</span></button>` : ''}
        ${src ? sources.headButtons() : kind ? sheets.headButtons(kind) : `<button class="btn primary" id="newLesson">${ICON.noteAdd}<span>פתיחת דף שיעור חדש</span></button>`}
      </div>
    </header>
    <div class="subtabs" role="tablist" aria-label="חלקי המחברת">${SUBTABS.map(([id, label]) =>
      `<button class="subtab" role="tab" data-tab="${id}" aria-selected="${id === tab}">${label}</button>`).join('')}</div>
    <div id="tabBody"></div>
    <div class="nav"><button class="btn ghost" id="delSubject">מחיקת המחברת</button></div>`;

  desk.querySelectorAll('[data-tab]').forEach(b => b.onclick = () => go(`subject/${s.id}/${b.dataset.tab}`));
  const nl = desk.querySelector('#newLesson');
  if (nl) nl.onclick = async () => go('lesson/' + (await newLesson(s, lessons)).id);
  twoTap(desk.querySelector('#delSubject'), 'בטוח? יימחקו כל הדפים במחברת', async () => { await db.deleteSubject(s.id); go(''); });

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

async function contentsTab(body, go, s, lessons, readBtn) {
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
  const unitNames = () => unitsOf(lessons).filter(Boolean);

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
  const saveUnit = async (l, unit) => {
    unit = (unit || '').trim();
    if (unit) l.unit = unit; else delete l.unit;
    await db.put('lessons', l);
  };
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
      draw();
    });
  };
  if (readBtn) readBtn.onclick = () => speakQueue(unitsOf(lessons).flatMap(u => [
    ...(u ? [{ text: u, el: null }] : []),
    ...lessons.filter(l => (l.unit || '') === u).map(l => ({ text: l.name, el: body.querySelector(`[data-row="${l.id}"]`) })),
  ]));
  draw();
}

// ---------- class lessons: the list, and the open lesson beside it ----------
async function lessonsTab(body, go, s, lessons, lessonId) {
  const items = await db.all('items');
  const pagesOf = id => items.filter(i => i.lessonId === id && i.type === 'notebook');
  const blocksOf = l => pagesOf(l.id).flatMap(it => it.state.blocks || []);
  // what is on the page, in a few words: "טקסט + שרטוט"
  const contents = l => {
    const bs = blocksOf(l);
    const parts = [bs.some(b => b.type === 'scan') && 'דף סרוק', bs.some(b => (b.type || 'text') === 'text' && b.text.trim()) && 'טקסט', bs.some(b => b.type === 'draw' && b.strokes?.length) && 'שרטוט'].filter(Boolean);
    return parts.join(' + ') || 'ריק';
  };
  const cur = lessons.find(l => l.id === lessonId) || lessons[0];
  setTips(cur
    ? ['הכל נשמר לבד בזמן שאת כותבת.', 'כשהדף מוכן, מקשיבים לו ולוחצים על "אישור שיעור". אם משנים אחר כך, הוא חוזר להמתין לאישור.']
    : ['לוחצים על "דף שיעור חדש" וכותבים או מכתיבים מה למדתם היום.']);

  const closed = !editing.lessons && state.prefs.pages === 'closed';
  const card = l => {
    return `<button class="lcard" data-lesson="${l.id}" aria-current="${cur && cur.id === l.id}" title="${esc(l.name)}">
      <span class="top"><span class="t">${esc(l.name)}</span>${statusBadge(l)}</span>
      <span class="bottom"><span>${contents(l)}</span><span class="d">${shortDate(l.createdAt)}</span></span>
    </button>`;
  };
  const editCard = (l, i) => `
    <div class="lcard editing" data-edit="${l.id}">
      <input class="lname" value="${esc(l.name)}" aria-label="שם הדף">
      <div class="nb-edit-tools">
        <button class="icon-btn" data-move="-1" aria-label="קודם" ${i === 0 ? 'disabled' : ''}>${ICON.up}</button>
        <button class="icon-btn" data-move="1" aria-label="הבא" ${i === lessons.length - 1 ? 'disabled' : ''}>${ICON.down}</button>
        <span class="grow"></span>
        <button class="mini danger" data-del>מחיקה</button>
      </div>
    </div>`;

  body.innerHTML = `
    <div class="lessons-layout${closed ? ' pages-closed' : ''}">
      <section class="lesson-side" aria-label="דפי שיעור">
        <div class="list-head">
          <h3>דפי השיעור</h3>${lessons.length ? `<span class="badge-num">${lessons.length}</span>` : ''}
          <span class="grow"></span>
          ${lessons.length ? `<button class="icon-btn" id="editPages" ${closed ? 'hidden' : ''} aria-pressed="${editing.lessons}" aria-label="${editing.lessons ? 'סיום עריכה' : 'עריכת הדפים'}">${editing.lessons ? ICON.check : ICON.edit}</button>` : ''}
          ${lessons.length && !editing.lessons ? `<button class="icon-btn" id="pagesToggle" aria-expanded="${!closed}" aria-label="${closed ? 'הצגת הדפים' : 'צמצום הדפים'}" title="${closed ? 'הצגת הדפים' : 'צמצום הדפים'}">${ICON.sidebar}</button>` : ''}
        </div>
        <div class="lesson-list">
          ${lessons.length ? lessons.map(editing.lessons ? editCard : card).join('') : sayLine('עוד אין דפי שיעור במחברת הזו.', 'p', 'empty')}
        </div>
      </section>
      <div id="sheet"></div>
    </div>`;
  body.querySelectorAll('[data-lesson]').forEach(b => b.onclick = () => go('lesson/' + b.dataset.lesson));
  const layout = body.querySelector('.lessons-layout');
  const toggle = body.querySelector('#pagesToggle');
  const setPages = open => {
    state.prefs.pages = open ? 'open' : 'closed'; save();
    layout.classList.toggle('pages-closed', !open);
    toggle.setAttribute('aria-expanded', open);
    toggle.title = open ? 'צמצום הדפים' : 'הצגת הדפים';
    toggle.setAttribute('aria-label', toggle.title);
    const ed = body.querySelector('#editPages');
    if (ed) ed.hidden = !open;
  };
  if (toggle) toggle.onclick = () => setPages(layout.classList.contains('pages-closed'));
  const ed = body.querySelector('#editPages');
  if (ed) ed.onclick = () => { editing.lessons = !editing.lessons; go(here()); };

  body.querySelectorAll('[data-edit]').forEach(row => {
    const l = lessons.find(v => v.id === row.dataset.edit);
    row.querySelector('.lname').addEventListener('input', e => {
      l.name = e.target.value.trim() || l.name;
      db.put('lessons', l);
      if (cur && cur.id === l.id) { const f = body.querySelector('#lessonName'); if (f) f.value = l.name; }
    });
    row.querySelectorAll('[data-move]').forEach(b => b.onclick = async () => {
      const list = [...lessons], i = list.indexOf(l), j = i + Number(b.dataset.move);
      [list[i], list[j]] = [list[j], list[i]];
      for (const [k, v] of list.entries()) if (v.order !== k) { v.order = k; await db.put('lessons', v); }
      go(here());
    });
    twoTap(row.querySelector('[data-del]'), 'בטוח?', async () => {
      await db.deleteLesson(l.id);
      if (lessons.length === 1) editing.lessons = false;
      go(cur && cur.id === l.id ? 'subject/' + s.id : here());
    });
  });

  const sheetEl = body.querySelector('#sheet');
  if (!cur) {
    sheetEl.innerHTML = `<section class="soon-card">${sayLine('בכל שיעור פותחים דף חדש. אפשר לכתוב, להכתיב, ואחר כך להקשיב ולאשר.', 'p', 'why')}</section>`;
    return;
  }
  // a lesson keeps its writing in one notebook page
  let page = pagesOf(cur.id)[0];
  if (!page) page = await db.put('items', { id: db.uid(), lessonId: cur.id, type: 'notebook', title: cur.name, state: notebook.create(paperOf(s)), createdAt: Date.now(), updatedAt: Date.now() });
  return lessonSheet(sheetEl, go, s, cur, page, body.querySelector(`[data-lesson="${cur.id}"]`));
}

function lessonSheet(el, go, s, l, page, card) {
  el.innerHTML = `
    <article class="sheet" aria-label="${esc(l.name)}">
      <header class="sheet-head">
        <div class="sheet-title">
          <input class="title-input" id="lessonName" value="${esc(l.name)}" aria-label="שם השיעור">
          <p class="sub">${esc(s.name)} <span class="saved" id="saved" aria-live="polite"></span></p>
        </div>
        <div class="actions">
          <button class="act lead" id="readAll">${ICON.speaker}<span>הקראת הדף</span></button>
          <button class="act" id="recNote"><span class="rec">${ICON.mic}</span><span>הכתבה</span></button>
          <span class="act-sep" aria-hidden="true"></span>
          <button class="act" id="addDraw">${ICON.noteAdd}<span>דף ${PAPER_NAME[paperOf(s)]}</span></button>
          <label class="act" id="addScan">${ICON.camera}<span>דף מצולם</span><input type="file" accept="image/*" hidden></label>
          <span class="act-sep" aria-hidden="true"></span>
          ${reading.picker(reading.readOf(s), s.name)}
          <button class="icon-btn" id="full" aria-pressed="false"></button>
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
    if (card) card.querySelector('.badge').outerHTML = statusBadge(l);
  };
  showStatus();

  // full screen: only the page is left; the browser's own full screen too, where it has one
  const fullBtn = el.querySelector('#full');
  const root = document.documentElement;
  const showFull = on => {
    document.body.classList.toggle('focus', on);
    fullBtn.setAttribute('aria-pressed', on);
    fullBtn.innerHTML = on ? ICON.shrink : ICON.expand;
    fullBtn.setAttribute('aria-label', on ? 'יציאה ממסך מלא' : 'מסך מלא');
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
    savedEl.textContent = '';
    if (l.status === 'approved') { l.status = 'draft'; showStatus(); }
    t = setTimeout(async () => {
      t = null;
      page.updatedAt = Date.now();
      await db.put('items', page);
      await db.put('lessons', l);
      savedEl.textContent = 'נשמר';
    }, 600);
  };

  // letter size, spacing and paper colour belong to the notebook, and change while she looks
  const pageBody = el.querySelector('#pageBody'), look = reading.readOf(s);
  reading.apply(pageBody, look);
  const ctl = notebook.mount(pageBody, page, { save: st => { page.state = st; persist(); }, name: l.name, paper: paperOf(s), lang: langOf(s) });
  el.querySelector('#lessonName').addEventListener('input', e => {
    l.name = e.target.value.trim() || `שיעור ${fmtDate(l.createdAt)}`;
    if (card) card.querySelector('.t').textContent = l.name;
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
  const scanInput = el.querySelector('#addScan input');
  scanInput.onchange = async () => {
    const f = scanInput.files[0];
    scanInput.value = '';
    if (!f) return;
    savedEl.textContent = 'טוען את הדף…';
    try { await ctl.addScan(f); } catch (e) { savedEl.textContent = 'לא הצלחתי לפתוח את התמונה. נסי תמונה אחרת.'; }
  };
  el.querySelector('#recNote').onclick = () => ctl.dictate();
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
    if (t) { clearTimeout(t); page.updatedAt = Date.now(); db.put('items', page); db.put('lessons', l); }
  };
}
