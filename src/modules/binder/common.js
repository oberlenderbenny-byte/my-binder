// What the parts of the binder share: the notebook's paper and language, dates, its icon,
// the lesson order, and the two writes more than one part makes (a new lesson, a lesson's topic).

import * as db from '../../core/db.js';
import { AVATAR_INK } from '../../core/state.js';
import { ICON, esc, oneAtATime } from '../../core/ui.js';

// maths-like subjects write on squared paper; the rest on lined paper
const SQUARED = /מתמטיק|חשבון|גאומטר|גיאומטר|הנדס|פיזיק|כימי|סטטיסטיק/;
export const paperOf = s => s.paper || (SQUARED.test(s.name) ? 'grid' : 'lines');
export const PAPER_NAME = { grid: 'משובץ', lines: 'שורות', plain: 'חלק' };
// the English notebook is written in English: left to right, with a dictionary
export const langOf = s => s.lang || (/אנגלית|english/i.test(s.name) ? 'en' : 'he');
export const SUGGESTED = ['מתמטיקה', 'לשון', 'אנגלית', 'היסטוריה', 'תנ״ך', 'ספרות', 'מדעים', 'ביולוגיה', 'אזרחות', 'גאוגרפיה'];
export const fmtDate = t => new Date(t).toLocaleDateString('he-IL', { day: 'numeric', month: 'long' });
export const shortDate = t => new Date(t).toLocaleDateString('he-IL', { day: '2-digit', month: '2-digit' });
export const count = (n, one, many) => n === 1 ? `${one} אחד` : `${n} ${many}`;
export const soon = '<span class="badge soon">בקרוב</span>';

export const subjIco = (s, cls = '') => `<span class="subj-ico ${cls}" style="background:${s.color};color:${AVATAR_INK[s.color] || '#FFFFFF'}" aria-hidden="true">${esc(s.name.charAt(0))}</span>`;
// newest first, unless she has moved them around
export const order = l => l.order ?? -l.createdAt;
export const byOrder = (a, b) => order(a) - order(b);
export const statusBadge = l => l.status === 'approved' ? `<span class="badge ok">${ICON.checkCircle}<span>גמור</span></span>` : `<span class="badge warn">${ICON.working}<span>בעבודה</span></span>`;

// what is being edited stays on while the page redraws after a change
export const editing = { shelf: false, lessons: false, open: null };
export const here = () => location.hash.replace(/^#\/?/, '');

// a lesson may belong to a unit (lesson.unit, a name); units keep the order of their first lesson
export const unitsOf = lessons => [...new Set(lessons.map(l => l.unit || ''))];
export const textIn = bs => bs.map(b => (b.text || '').trim()).filter(Boolean).join(' ');

// a lesson set to a syllabus topic counts there; a topic that wasn't started is now in progress
export async function setTopic(s, l, unit) {
  unit = (unit || '').trim();
  if (unit) l.unit = unit; else delete l.unit;
  await db.put('lessons', l);
  const t = (s.syllabus || []).find(x => x.name === unit);
  if (t && t.status === 'todo') { t.status = 'doing'; await db.put('subjects', s); }
}

// a new lesson goes to the top of the list. The notebook remembers it was started, so a brand-new
// one opens straight on a ready page, but one emptied on purpose stays empty
export const newLesson = oneAtATime(async (s, lessons = []) => {
  const top = lessons.length ? Math.min(...lessons.map(order)) - 1 : 0;
  if (!s.started) { s.started = true; await db.put('subjects', s); }
  return db.put('lessons', { id: db.uid(), subjectId: s.id, name: `שיעור ${fmtDate(Date.now())}`, status: 'draft', order: top, createdAt: Date.now() });
});
