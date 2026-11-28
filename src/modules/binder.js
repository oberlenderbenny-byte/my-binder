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

// maths-like subjects write on squared paper; the rest on lined paper
const SQUARED = /מתמטיק|חשבון|גאומטר|גיאומטר|הנדס|פיזיק|כימי|סטטיסטיק/;
const paperOf = s => s.paper || (SQUARED.test(s.name) ? 'grid' : 'lines');
const PAPER_NAME = { grid: 'משובץ', lines: 'שורות' };
// the English notebook is written in English: left to right, with a dictionary
const langOf = s => s.lang || (/אנגלית|english/i.test(s.name) ? 'en' : 'he');
const SUGGESTED = ['מתמטיקה', 'לשון', 'אנגלית', 'היסטוריה', 'תנ״ך', 'ספרות', 'מדעים', 'ביולוגיה', 'אזרחות', 'גאוגרפיה'];
const SUBTABS = [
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
export const subject = (main, id, { go }) => open(main, go, { subjectId: id });
export const subjectTab = (main, id, tab, { go }) => open(main, go, { subjectId: id, tab });
export async function lesson(main, id, { go }) {
  const l = await db.get('lessons', id);
  if (!l) return go('');
  return open(main, go, { subjectId: l.subjectId, lessonId: id });
}
// old links to a single page open its lesson
export async function item(main, id, { go }) {
  const it = await db.get('items', id);
  go(it ? 'lesson/' + it.lessonId : '');
}

// what is being edited stays on while the page redraws after a change
const editing = { shelf: false, lessons: false };
const here = () => location.hash.replace(/^#\/?/, '');

async function open(main, go, { subjectId, tab = 'lessons', lessonId, adding = false }) {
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
        <h2>המחברות שלי</h2>${subjects.length ? `<span class="badge-num">${subjects.length}</span>` : ''}
        <span class="grow"></span>
        ${subjects.length && !closed ? `<button class="icon-btn" id="editShelf" aria-pressed="${editing.shelf}" aria-label="${editing.shelf ? 'סיום עריכה' : 'עריכת המחברות'}">${editing.shelf ? ICON.check : ICON.edit}</button>` : ''}
        ${active && !editing.shelf ? `<button class="icon-btn" id="shelfToggle" aria-expanded="${!closed}" aria-label="${closed ? 'פתיחת המחברות' : 'צמצום המחברות'}">${ICON.sidebar}</button>` : ''}
      </div>
      ${subjects.length ? `<ul class="shelf-list">${rows}</ul>` : ''}
      ${editing.shelf ? '<button class="btn primary" id="doneShelf">סיום עריכה</button>'
        : `<button class="btn soft" id="newNotebook" title="מחברת חדשה">${ICON.plus}<span>מחברת חדשה</span></button>`}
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
function addSubject(desk, go, subjects) {
  const taken = new Set(subjects.map(x => x.name));
  setTips(['כל מחברת היא מקצוע. בתוכה שומרים את דפי השיעור, תרגילי הבית וההכנה למבחנים.']);
  desk.innerHTML = `
    <section class="panel add-subject">
      <h1>${subjects.length ? 'מחברת חדשה' : (callMe() ? `הקלסר של ${callMe()}` : 'הקלסר שלי')}</h1>
      ${sayLine(subjects.length ? 'באיזה מקצוע?' : 'הקלסר עדיין ריק. בחרי מקצוע כדי לפתוח את המחברת הראשונה.', 'p', 'why')}
      <div class="chips">${SUGGESTED.filter(n => !taken.has(n)).map(n => `<button class="chip" data-add="${esc(n)}">+ ${esc(n)}</button>`).join('')}</div>
      ${fieldHTML('newSubject', 'מקצוע אחר', '', { placeholder: 'שם המקצוע' })}
      <div class="nav"><button class="btn primary" id="addSubject">הוספה</button>
        ${subjects.length ? '<button class="btn ghost" id="cancelAdd">ביטול</button>' : ''}</div>
    </section>`;
  const add = async name => {
    name = name.trim();
    if (!name) return desk.querySelector('#newSubject').focus();
    const s = await db.put('subjects', { id: db.uid(), name, color: AVATAR_COLORS[subjects.length % AVATAR_COLORS.length], order: subjects.length, createdAt: Date.now() });
    go('lesson/' + (await newLesson(s)).id);
  };
  desk.querySelectorAll('[data-add]').forEach(b => b.onclick = () => add(b.dataset.add));
  desk.querySelector('#addSubject').onclick = () => add(desk.querySelector('#newSubject').value);
  const c = desk.querySelector('#cancelAdd');
  if (c) c.onclick = () => history.back();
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
  desk.innerHTML = `
    <header class="desk-head">
      <div class="who">${subjIco(s, 'lg')}<div><h1>${esc(s.name)}</h1>
        <p class="sub">${lessons.length ? `${count(lessons.length, 'דף שיעור', 'דפי שיעור')} · ${approved} מאושרים` : 'עוד אין דפי שיעור'}</p></div></div>
      <button class="btn primary" id="newLesson">${ICON.noteAdd}<span>פתיחת דף שיעור חדש</span></button>
    </header>
    <div class="subtabs" role="tablist" aria-label="חלקי המחברת">${SUBTABS.map(([id, label]) =>
      `<button class="subtab" role="tab" data-tab="${id}" aria-selected="${id === tab}">${label}</button>`).join('')}</div>
    <div id="tabBody"></div>
    <div class="nav"><button class="btn ghost" id="delSubject">מחיקת המחברת</button></div>`;

  desk.querySelectorAll('[data-tab]').forEach(b => b.onclick = () => go(`subject/${s.id}/${b.dataset.tab}`));
  desk.querySelector('#newLesson').onclick = async () => go('lesson/' + (await newLesson(s, lessons)).id);
  twoTap(desk.querySelector('#delSubject'), 'בטוח? יימחקו כל הדפים במחברת', async () => { await db.deleteSubject(s.id); go(''); });

  const body = desk.querySelector('#tabBody');
  if (tab === 'lessons') return lessonsTab(body, go, s, lessons, lessonId);
  soonTab(body, tab);
}

function soonTab(body, tab) {
  const cards = {
    practice: [['תרגילי בית מהשיעורים', 'מכל שיעור מאושר אפשר יהיה ליצור תרגיל בית. כל שדה תשובה יאפשר לכתוב, להקליט או לשמוע.', ICON.quiz]],
    exams: [['הכנה למבחן', 'צילום דפי תרגול וסיכומים, ויצירת תרגילים ומבחן לדוגמה מכל מה שנאסף במחברת.', ICON.camera]],
    sources: [['מקורות עזר פתוחים', 'הסברים ותרגילים ממקורות פתוחים ואמינים, שמתאימים לנושא של השיעור.', ICON.books]],
  }[tab];
  setTips(['החלק הזה עוד בבנייה. בינתיים אפשר לכתוב דפי שיעור בלשונית "שיעורים בכיתה".']);
  body.innerHTML = `<div class="soon-list">${cards.map(([title, text, icon]) => `
    <article class="soon-card">
      <div class="row-head"><h3>${title}</h3>${soon}</div>
      ${sayLine(text, 'p', 'why')}
      <div><button class="btn soft" disabled>${icon}<span>${title}</span></button></div>
    </article>`).join('')}</div>`;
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
      <span class="top"><span class="t">${esc(l.name)}</span><span class="d">${shortDate(l.createdAt)}</span></span>
      <span class="bottom"><span>${contents(l)}</span>${statusBadge(l)}</span>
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
          <p class="sub">${fmtDate(l.createdAt)} <span class="saved" id="saved" aria-live="polite"></span></p>
        </div>
        <div class="actions">
          <div class="pill-group" role="group" aria-label="שמיעה">
            <button class="pill" id="readAll">${ICON.speaker}<span>הקראת הדף</span></button>
            <button class="pill" id="recNote">${ICON.mic}<span>הכתבה</span></button>
          </div>
          <div class="pill-group" role="group" aria-label="הוספת דף">
            <button class="pill" id="addDraw">${ICON.noteAdd}<span>דף ${PAPER_NAME[paperOf(s)]}</span></button>
            <label class="pill" id="addScan">${ICON.camera}<span>דף מצולם</span><input type="file" accept="image/*" hidden></label>
          </div>
          <div class="pill-group" role="group" aria-label="סידור">
            <button class="pill" disabled>${ICON.sparkle}<span>סדר וארגן</span>${soon}</button>
          </div>
          ${reading.picker(reading.readOf(s), s.name)}
          <button class="icon-btn" id="full" aria-pressed="false"></button>
        </div>
      </header>
      <div id="pageBody"></div>
      <footer class="sheet-foot">
        <button class="btn soft" disabled>${ICON.books}<span>תגבור ממקורות פתוחים</span>${soon}</button>
        <div class="group">
          <button class="btn soft" disabled>${ICON.quiz}<span>הכן תרגיל בית</span>${soon}</button>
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
  approveBtn.onclick = async () => {
    l.status = l.status === 'approved' ? 'draft' : 'approved';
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
    ctl.dispose();
    if (document.body.classList.contains('focus')) setFull(false);
    if (t) { clearTimeout(t); page.updatedAt = Date.now(); db.put('items', page); db.put('lessons', l); }
  };
}
