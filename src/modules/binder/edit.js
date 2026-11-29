// Editing the notebooks: renaming, colours, paper, order and deleting, on the page itself.

import * as db from '../../core/db.js';
import { AVATAR_COLORS } from '../../core/state.js';
import { ICON, esc, twoTap } from '../../core/ui.js';
import { setTips } from '../../core/owl.js';
import { PAPER_NAME, paperOf, subjIco, editing, here } from './common.js';

// renaming, colours, paper, order and deleting notebooks, on the page instead of the old shelf.
// One notebook is open for editing at a time; the others are short rows with their arrows.
const COLOR_NAME = { '#6366F1': 'אינדיגו', '#7C3AED': 'סגול', '#EC4899': 'ורוד', '#F43F5E': 'אדום', '#F59E0B': 'כתום', '#10B981': 'ירוק', '#06B6D4': 'טורקיז', '#3B82F6': 'כחול' };
const PAPER_LONG = { grid: 'דף משבצות (חשבון)', lines: 'דף שורות', plain: 'דף חלק (שרטוט)' };
export function editNotebooks(desk, go, subjects, active, lessons) {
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
