// The notebook's table of contents (its lessons, grouped in units, and the words she saved),
// and the syllabus page behind it.

import * as db from '../../core/db.js';
import { ICON, esc, sayLine, twoTap } from '../../core/ui.js';
import { setTips } from '../../core/owl.js';
import { speakQueue } from '../../core/speech.js';
import * as syllabus from '../syllabus.js';
import { langOf, shortDate, count, statusBadge, unitsOf, textIn, setTopic } from './common.js';

// a lesson may belong to a unit (lesson.unit, a name); units keep the order of their first lesson
const pagesIn = (items, id) => items.filter(i => i.lessonId === id && i.type === 'notebook').flatMap(it => it.state.blocks || []);
// what is on the page, in a few words: "דף שורות · טקסט"
function describe(bs) {
  const parts = [bs.some(b => b.type === 'scan') && 'דף מצולם', bs.some(b => (b.text || '').trim()) && 'טקסט', bs.some(b => b.strokes?.length) && 'שרטוט'].filter(Boolean);
  return parts.join(' + ') || 'ריק';
}
const FILTERS = [
  ['all', 'הכל'],
  ['approved', 'גמורים'],
  ['draft', 'בעבודה'],
  ['photo', 'דפים מצולמים'],
];

// the syllabus is filled once, at the start of the year, on a page of its own; it shows as one line here
function syllabusLine(s) {
  const list = s.syllabus || [], n = list.length, done = list.filter(t => t.status === 'done').length;
  return `<section class="syl-line">
    ${n ? `<div class="syl-line-sum">${ICON.topics}<b>נושאי השנה</b><span>למדנו ${done} מתוך ${n} נושאים</span>
        <div class="syl-bar" role="progressbar" aria-label="נושאים שלמדנו" aria-valuemin="0" aria-valuemax="${n}" aria-valuenow="${done}"><span class="done" style="width:${100 * done / n}%"></span></div></div>
      <button class="btn soft small" data-go-syl>${ICON.edit}<span>עריכת הנושאים</span></button>`
    : `<span class="syl-line-sum">${ICON.topics}<b>נושאי השנה</b><span>עוד אין נושאים לשנה</span></span>
      <button class="btn soft small" data-go-syl>${ICON.plus}<span>הוספת נושאי השנה</span></button>`}
  </section>`;
}
export function syllabusPage(desk, go, s, lessons) {
  desk.innerHTML = `
    <div class="nb-row">
      <p class="nb-sub">${esc(s.name)} · ממלאים פעם אחת, בתחילת השנה</p>
      <button class="btn primary" id="sylDone">${ICON.check}<span>סיום</span></button>
    </div>
    <div id="syllabus"></div>`;
  syllabus.mount(desk.querySelector('#syllabus'), s, lessons, { lang: langOf(s) });
  desk.querySelector('#sylDone').onclick = () => go(`subject/${s.id}/contents`);
}

export async function contentsTab(page, go, s, lessons, readBtn) {
  page.innerHTML = `${syllabusLine(s)}<div id="tocBody" class="stack"></div>`;
  page.querySelector('[data-go-syl]').onclick = () => go(`subject/${s.id}/syllabus`);
  const body = page.querySelector('#tocBody');
  const items = await db.all('items');
  const info = new Map(lessons.map(l => { const bs = pagesIn(items, l.id); return [l.id, { bs, text: textIn(bs), photo: bs.some(b => b.type === 'scan') }]; }));
  setTips(['כאן רואים את כל המחברת: כל דפי השיעור, לפי פרקים.', 'לוחצים על "חלוקה לפרקים" כדי לקבץ שיעורים לפי נושא.']);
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
      <select class="unit-pick" data-unit-of="${l.id}" aria-label="הפרק של ${esc(l.name)}">
        <option value="">בלי פרק</option>
        ${unitNames().map(u => `<option ${u === l.unit ? 'selected' : ''}>${esc(u)}</option>`).join('')}
        <option value="+">+ פרק חדש…</option>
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
          <button class="mini" id="arrange" aria-pressed="${arranging}">${ICON.chapter}<span>${arranging ? 'סיום החלוקה' : 'חלוקה לפרקים'}</span></button>
        </div>
      </div>
      ${groups.length ? groups.map(([u, ls]) => `
        <section class="toc-unit" aria-label="${esc(u || 'דפי השיעור')}">
          <header class="toc-head">
            <div>
              ${arranging && u ? `<input class="unit-name" data-rename="${esc(u)}" value="${esc(u)}" aria-label="שם הפרק">` : `<h3>${esc(u || (named ? 'בלי פרק' : 'דפי השיעור'))}</h3>`}
              <p class="toc-sub">${count(ls.length, 'דף שיעור', 'דפי שיעור')} · ${ls.filter(l => l.status === 'approved').length} גמורים</p>
            </div>
            <button class="mini" data-say-unit="${esc(u)}">${ICON.speaker}<span>הקראת ${u ? 'הפרק' : 'הרשימה'}</span></button>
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
      const box = Object.assign(document.createElement('input'), { className: 'unit-name', placeholder: 'שם הפרק', ariaLabel: 'שם הפרק החדש' });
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
