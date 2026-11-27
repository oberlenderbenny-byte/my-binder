// Parent summary of the setup: what was turned on, where she got stuck, how long it took.

import { state, save } from '../core/state.js';
import { callMe, twoTap } from '../core/ui.js';
import { SETTINGS } from './setup/data.js';
import { recommended, visibleQs, answerOf } from './setup/setup.js';

const minutes = ms => Math.max(1, Math.round(ms / 60000));

export function render(main, { go }) {
  const S = state.setup;
  const recs = recommended();
  const done = recs.filter(r => S.done[r.id]);
  const left = recs.filter(r => !S.done[r.id]);
  const stuck = Object.entries(S.stuck).map(([key, v]) => {
    const [id, i] = key.split(':');
    const r = SETTINGS.find(x => x.id === id);
    return r && { title: r.title, step: r.steps[+i], n: v.n, done: !!S.done[id] };
  }).filter(Boolean);
  const lastDone = Math.max(0, ...Object.values(S.doneAt));
  const took = S.t0 && lastDone ? minutes(lastDone - S.t0) : null;
  const who = callMe() || 'הילדה';
  const text = [
    `סיכום הגדרות האייפד של ${who}`,
    `הופעלו ${done.length} מתוך ${recs.length} הגדרות${took ? `, תוך כ-${took} דקות` : ''}.`,
    '', 'הופעלו:', ...done.map(r => '- ' + r.title),
    '', 'עוד לא הופעלו:', ...left.map(r => '- ' + r.title),
    '', 'נתקעה ב:', ...(stuck.length ? stuck.map(x => `- ${x.title}: ${x.step} (${x.n} פעמים)${x.done ? ', בסוף הצליחה' : ''}`) : ['- לא נתקעה']),
    '', 'תשובות לשאלון:', ...visibleQs().filter(answerOf).map(q => `- ${q.text} ${answerOf(q)}`),
  ].join('\n');
  const li = arr => arr.length ? arr.map(x => `<li>${x}</li>`).join('') : '<li class="muted">אין</li>';

  main.innerHTML = `
    <section class="panel">
      <h1>סיכום להורה</h1>
      <p class="why">מה ${who} הפעילה, איפה נתקעה וכמה זמן זה לקח. הנתונים נשמרים רק במכשיר הזה.</p>
      <div class="stat-row">
        <div class="stat"><b>${done.length}/${recs.length}</b><span>הגדרות הופעלו</span></div>
        <div class="stat"><b>${stuck.length}</b><span>שלבים שבהם נתקעה</span></div>
        <div class="stat"><b>${took ? took + ' דק׳' : '—'}</b><span>מההתחלה עד ההגדרה האחרונה</span></div>
      </div>
      <h2>נתקעה ב</h2>
      <ul class="plist">${li(stuck.map(x => `<strong>${x.title}</strong><br><span class="muted">${x.step} · ${x.n} ${x.n === 1 ? 'פעם' : 'פעמים'}${x.done ? ' · בסוף הצליחה' : ''}</span>`))}</ul>
      <h2>עוד לא הופעלו</h2>
      <ul class="plist">${li(left.map(r => r.title))}</ul>
      <h2>הופעלו</h2>
      <ul class="plist">${li(done.map(r => r.title))}</ul>
      <textarea id="summaryText" readonly hidden></textarea>
      <div class="nav">
        <button class="btn primary" id="copySummary">העתקת הסיכום</button>
        <button class="btn ghost" data-go="setup/results">חזרה</button>
      </div>
      <button class="btn ghost" id="resetTrial" style="align-self:flex-start">איפוס נתוני הניסיון</button>
    </section>`;

  const ta = main.querySelector('#summaryText');
  ta.value = text;
  main.querySelector('#copySummary').onclick = e => {
    const b = e.currentTarget;
    const fallback = () => { ta.hidden = false; ta.style.cssText = 'width:100%;min-height:200px;font:inherit;font-size:16px'; ta.select(); b.textContent = 'סמנו והעתיקו את הטקסט'; };
    try { navigator.clipboard.writeText(text).then(() => { b.textContent = 'הועתק ✓'; }, fallback); } catch (err) { fallback(); }
  };
  twoTap(main.querySelector('#resetTrial'), 'בטוח? לחיצה נוספת מוחקת את הסימונים', () => {
    Object.assign(S, { done: {}, doneAt: {}, stuck: {}, t0: null });
    save(); render(main, { go });
  });
}
