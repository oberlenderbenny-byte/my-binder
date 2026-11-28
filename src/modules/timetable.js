// "מערכת שעות" in settings: one table with the bell times down the side and the days across.
// She picks a notebook and taps its periods ("painting"); a tap on a period's times edits them.
// Every tap is kept at once; "שמירה" goes back to the binder.

import * as db from '../core/db.js';
import { state, save, AVATAR_INK } from '../core/state.js';
import { ICON, esc, twoTap } from '../core/ui.js';
import { DAYS, mins, cellOf, setCell, now } from '../core/timetable.js';
import { frame, head, bindRead } from './settings.js';

let brush = null, editing = -1;

const chipIco = s => `<span class="subj-ico sm" style="background:${s.color};color:${AVATAR_INK[s.color] || '#FFFFFF'}" aria-hidden="true">${esc(s.name.charAt(0))}</span>`;
const hhmm = m => `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`;
const show = t => t.replace(/^0/, '');

export async function render(main, { go }) {
  const subjects = (await db.all('subjects')).sort((a, b) => a.order - b.order);
  const byId = new Map(subjects.map(s => [s.id, s]));
  if (brush !== 'erase' && !byId.has(brush)) brush = subjects[0]?.id || 'erase';
  const T = state.timetable, today = new Date().getDay(), live = now();

  const cell = (d, n) => {
    const s = byId.get(cellOf(d, n)), on = live && live.day === d && live.n === n;
    return `<td><button class="tt-cell ${s ? 'full' : ''} ${on ? 'now' : ''}" data-cell="${d}-${n}" ${s ? `style="--c:${s.color}"` : ''}
      aria-label="${DAYS[d]} שעה ${n}: ${s ? esc(s.name) : 'ריק'}">${s ? `<span>${esc(s.name)}</span>${on ? '<span class="tt-now">עכשיו</span>' : ''}` : '<span class="tt-plus" aria-hidden="true">+</span>'}</button></td>`;
  };
  const hour = ([s, e], i) => i === editing ? `
    <th class="tt-hour editing" scope="row">
      <b>${i + 1}</b>
      <input type="time" data-start value="${s}" aria-label="התחלת שעה ${i + 1}">
      <input type="time" data-end value="${e}" aria-label="סוף שעה ${i + 1}">
      <div class="tt-hour-acts">
        <button class="icon-btn ok" data-hour-ok aria-label="אישור הזמנים">${ICON.check}</button>
        ${i === T.periods.length - 1 && i > 0 ? `<button class="icon-btn" data-hour-del aria-label="מחיקת השעה">×</button>` : ''}
      </div>
    </th>` : `
    <th class="tt-hour" scope="row"><button data-hour="${i}" aria-label="שעה ${i + 1}, ${show(s)} עד ${show(e)}. לחיצה משנה את הזמנים">
      <b>${i + 1}</b><span dir="ltr">${show(s)}–${show(e)}</span></button></th>`;
  // a gap between one period's end and the next one's start is a break
  const rows = T.periods.map((p, i) => {
    const gap = i > 0 && mins(p[0]) > mins(T.periods[i - 1][1]);
    return `${gap ? `<tr class="tt-break"><td colspan="${DAYS.length + 1}">הפסקה</td></tr>` : ''}
      <tr>${hour(p, i)}${DAYS.map((_, d) => cell(d, i + 1)).join('')}</tr>`;
  }).join('');

  main.innerHTML = frame('timetable', `
    ${head('מערכת שעות', 'בוחרים מחברת ונוגעים במשבצות שלה. נגיעה בשעה משנה את הזמנים.')}
    ${subjects.length ? `
    <div class="tt-brushes" role="group" aria-label="המחברת שצובעים בה">
      ${subjects.map(s => `<button class="tt-brush" data-brush="${s.id}" aria-pressed="${brush === s.id}">${chipIco(s)}<span>${esc(s.name)}</span>${brush === s.id ? `<span class="tt-tick">${ICON.checkCircle}</span>` : ''}</button>`).join('')}
      <button class="tt-brush erase" data-brush="erase" aria-pressed="${brush === 'erase'}"><span class="tt-x" aria-hidden="true">×</span><span>מחק</span></button>
      <button class="tt-brush add" data-go="new">${ICON.plus}<span>מקצוע חדש</span></button>
    </div>` : `<p class="set-sub">קודם פותחים מחברת לכל מקצוע, ואז צובעים אותן במערכת.</p>
      <button class="btn primary" data-go="new">${ICON.plus}<span>מחברת חדשה</span></button>`}
    <div class="tt-wrap">
      <table class="tt">
        <thead><tr><th scope="col">שעה</th>${DAYS.map((d, i) => `<th scope="col" ${i === today ? 'class="today" aria-current="date"' : ''}>${d}</th>`).join('')}</tr></thead>
        <tbody>${rows}</tbody>
      </table>
    </div>
    <button class="btn soft tt-more" id="addHour">${ICON.plus}<span>שעה נוספת</span></button>
    <div class="set-foot">
      <button class="btn soft danger" id="clearTT">ניקוי המערכת</button>
      <button class="btn primary" id="doneTT">${ICON.check}<span>שמירה</span></button>
    </div>`);
  bindRead(main);
  const again = () => render(main, { go });

  // picking a notebook changes only the chips, so a quick tap on a cell right after it lands
  main.querySelectorAll('[data-brush]').forEach(b => b.onclick = () => {
    brush = b.dataset.brush;
    main.querySelectorAll('[data-brush]').forEach(x => {
      x.setAttribute('aria-pressed', x === b);
      x.querySelector('.tt-tick')?.remove();
      if (x === b && b.dataset.brush !== 'erase') x.insertAdjacentHTML('beforeend', `<span class="tt-tick">${ICON.checkCircle}</span>`);
    });
  });
  // painting changes only the cell, so the page doesn't jump while she taps around the week
  main.querySelectorAll('[data-cell]').forEach(b => b.onclick = () => {
    const [d, n] = b.dataset.cell.split('-').map(Number);
    const had = cellOf(d, n), put = brush === 'erase' || had === brush ? null : brush;
    setCell(d, n, put);
    const s = byId.get(put);
    b.classList.toggle('full', !!s);
    b.style.cssText = s ? `--c:${s.color}` : '';
    b.innerHTML = s ? `<span>${esc(s.name)}</span>` : '<span class="tt-plus" aria-hidden="true">+</span>';
    b.setAttribute('aria-label', `${DAYS[d]} שעה ${n}: ${s ? s.name : 'ריק'}`);
  });
  main.querySelectorAll('[data-hour]').forEach(b => b.onclick = () => { editing = +b.dataset.hour; again(); });
  const ok = main.querySelector('[data-hour-ok]');
  if (ok) {
    const th = ok.closest('th'), st = th.querySelector('[data-start]'), en = th.querySelector('[data-end]');
    st.focus();
    ok.onclick = () => {
      if (st.value && en.value && mins(en.value) > mins(st.value)) T.periods[editing] = [st.value, en.value];
      editing = -1; save(); again();
    };
    const del = th.querySelector('[data-hour-del]');
    if (del) del.onclick = () => {
      const n = T.periods.length;
      for (let d = 0; d < DAYS.length; d++) setCell(d, n, null);
      T.periods.pop(); editing = -1; save(); again();
    };
  }
  main.querySelector('#addHour').onclick = () => {
    const end = mins(T.periods[T.periods.length - 1]?.[1] || '07:15');
    T.periods.push([hhmm(end), hhmm(end + 45)]);
    editing = T.periods.length - 1; save(); again();
  };
  twoTap(main.querySelector('#clearTT'), 'בטוח? כל המשבצות יימחקו', () => { T.cells = {}; save(); again(); });
  main.querySelector('#doneTT').onclick = () => { editing = -1; go(''); };
}
