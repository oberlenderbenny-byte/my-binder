// The binder: the open notebook across the whole page; the other notebooks are a menu in the top bar.
// Inside a notebook: tabs for class lessons, home practice, exam prep and open sources.
// A lesson is one page she writes, has tidied, listens to and approves.

import * as db from '../core/db.js';
import { state, save } from '../core/state.js';
import { ICON, esc } from '../core/ui.js';
import * as sheets from './sheets.js';
import * as sources from './sources.js';
import * as checking from './check.js';
import * as examgen from './examgen.js';
import * as boost from './boost.js';
import * as timetable from '../core/timetable.js';
import { langOf, count, subjIco, byOrder, editing, here, unitsOf, newLesson } from './binder/common.js';
import { editNotebooks } from './binder/edit.js';
import { addSubject } from './binder/add.js';
import { syllabusPage, contentsTab } from './binder/contents.js';
import { lessonsTab } from './binder/lesson.js';
import { pickPage, waiting } from './binder/newpage.js';

const SUBTABS = [
  ['contents', ICON.contents, 'כל המחברת'],
  ['lessons', ICON.notebook, 'שיעורים בכיתה'],
  ['practice', ICON.homework, 'תרגול בבית'],
  ['exams', ICON.exam, 'הכנה למבחן'],
  ['sources', ICON.books, 'עוד הסברים'],
];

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
  // a page opened from a part of the notebook keeps the notebook's parts above it, that part marked,
  // so the way back is one tap
  if (checkQ || building || boostOn || sheetId) {
    const it = sheetId && await db.get('items', sheetId);
    const from = building || it?.kind === 'exam' ? 'exams' : boostOn ? 'sources' : 'practice';
    desk.innerHTML = `<div class="nb-row">${subtabs(s, from)}</div><div class="desk-page" id="deskPage"></div>`;
    desk.querySelectorAll('[data-tab]').forEach(b => b.onclick = () => go(`subject/${s.id}/${b.dataset.tab}`));
    const page = desk.querySelector('#deskPage');
    if (checkQ) return checking.view(page, go, s, sheetId, checkQ, { subjIco });
    if (building) return examgen.view(page, go, s, { subjIco });
    if (boostOn) return boost.view(page, go, s, boostOn, { subjIco, lang: langOf(s) });
    return sheets.view(page, go, s, sheetId, { subjIco, lang: langOf(s) });
  }
  return notebookDesk(desk, go, s, lessons.filter(l => l.subjectId === s.id), tab, lessonId, subjects);
}

const subtabs = (s, tab) => `<div class="subtabs" role="tablist" aria-label="חלקי המחברת ${esc(s.name)}">${SUBTABS.map(([id, ico, label]) =>
  `<button class="subtab" role="tab" data-tab="${id}" aria-selected="${id === tab}">${ico}<span>${label}</span></button>`).join('')}</div>`;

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

// ---------- an open notebook ----------
async function notebookDesk(desk, go, s, lessons, tab, lessonId, subjects) {
  if (tab === 'lessons' && !lessons.length && !s.started) { go('lesson/' + (await newLesson(s)).id); return; }
  lessons.sort(byOrder);
  if (tab === 'syllabus') return syllabusPage(desk, go, s, lessons);
  const approved = lessons.filter(l => l.status === 'approved').length;
  const units = unitsOf(lessons).filter(Boolean).length;
  const toc = tab === 'contents', src = tab === 'sources', kind = { practice: 'homework', exams: 'exam' }[tab];
  const sub = src ? 'הסברים קצרים, סרטונים עם כתוביות ותרגול נוסף מאתרים אמינים'
    : tab === 'exams' ? 'צילום דפי תרגול ותרגול שאלה אחר שאלה'
    : tab === 'practice' ? 'תרגילי בית: מקלידים, כותבים בעט או מכתיבים את התשובות'
    : lessons.length ? `${toc && units ? count(units, 'פרק', 'פרקים') + ' · ' : ''}${count(lessons.length, 'דף שיעור', 'דפי שיעור')} · ${approved} גמורים` : 'עוד אין דפי שיעור';
  // one row: the notebook's parts, and this part's own action on the left
  desk.innerHTML = `
    <div class="nb-row">
      ${subtabs(s, tab)}
      <div class="head-acts">
        ${toc && lessons.length ? `<button class="btn soft" id="readToc">${ICON.speaker}<span>הקראת התוכן</span></button>` : ''}
        ${src ? sources.headButtons() : kind ? sheets.headButtons(kind) : `<button class="btn primary" id="newLesson">${ICON.noteAdd}<span>הוספת דף</span></button>`}
      </div>
    </div>
    ${toc || kind || src ? `<p class="nb-sub">${sub}</p>` : ''}
    ${tab === 'lessons' ? tableStrip(s, subjects, lessons) : ''}
    <div id="tabBody" class="stack"></div>`;

  desk.querySelectorAll('[data-tab]').forEach(b => b.onclick = () => go(`subject/${s.id}/${b.dataset.tab}`));
  const nl = desk.querySelector('#newLesson');
  // "add a page": she picks the page, and it goes into today's lesson in this notebook; on a day
  // with no lesson yet, a new one starts on it. She thinks in pages, the binder keeps the lessons
  const startLesson = async () => {
    const pick = await pickPage(s);
    if (!pick) return;
    const l = lessons.find(x => new Date(x.createdAt).toDateString() === new Date().toDateString()) || await newLesson(s, lessons);
    waiting.set(l.id, pick);
    go('lesson/' + l.id);
  };
  if (nl) nl.onclick = startLesson;
  const tl = desk.querySelector('#todayLesson');
  if (tl) tl.onclick = startLesson;
  const cs = desk.querySelector('#closeStrip');
  if (cs) cs.onclick = () => { byTable = null; desk.querySelector('.table-strip').remove(); };

  const body = desk.querySelector('#tabBody');
  if (tab === 'contents') return contentsTab(body, go, s, lessons, desk.querySelector('#readToc'));
  if (tab === 'lessons') return lessonsTab(body, go, s, lessons, lessonId);
  if (kind) return sheets.tab(body, desk, go, s, kind, { lessons, items: await db.all('items'), lang: langOf(s) });
  if (src) return sources.tab(body, desk, go, s, { lessons, lang: langOf(s) });
}
