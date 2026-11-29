// Adding a notebook: the first one, and every new one.

import * as db from '../../core/db.js';
import { AVATAR_COLORS } from '../../core/state.js';
import { ICON, esc, callMe, oneAtATime } from '../../core/ui.js';
import { setTips } from '../../core/owl.js';
import { speakQueue } from '../../core/speech.js';
import { SUGGESTED, newLesson } from './common.js';

// the first notebook (and every new one): pick a subject from cards, or write another name
const SUBJECT_INFO = {
  'מתמטיקה': 'כולל שרטוטים ותרגול', 'היסטוריה': 'סיכומים ומילון מושגים', 'אנגלית': 'קריאה דו־לשונית ותרגום',
  'מדעים': 'ניסויים ומושגי יסוד', 'ספרות': 'יצירות וניתוח טקסט', 'אזרחות': 'מושגים ושאלות חזרה',
  'לשון': 'דקדוק, הבנת הנקרא וכתיבה', 'תנ״ך': 'פרקים, דמויות ומושגים', 'ביולוגיה': 'גוף האדם והטבע', 'גאוגרפיה': 'מפות, אזורים ואקלים',
};
const FIRST_SIX = ['מתמטיקה', 'היסטוריה', 'אנגלית', 'מדעים', 'ספרות', 'אזרחות'];
export function addSubject(desk, go, subjects) {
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
