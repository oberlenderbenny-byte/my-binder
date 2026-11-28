// Weekly summary for the parents: what she approved, practised and saved in the last seven days,
// notebook by notebook, and a way to send it. Sending opens the Mail app with the summary written in;
// nothing leaves the iPad until someone presses send there. The setup summary (what was turned on
// in the iPad's settings, where she got stuck) stays below.

import * as db from '../core/db.js';
import { state, save } from '../core/state.js';
import { ICON, callMe, esc, twoTap } from '../core/ui.js';
import { SETTINGS } from './setup/data.js';
import { recommended, visibleQs, answerOf } from './setup/setup.js';
import { frame, head, bindRead } from './settings.js';

const WEEK = 7 * 864e5;
const minutes = ms => Math.max(1, Math.round(ms / 60000));
const names = list => list.length ? list.join(', ') : '';

async function week() {
  const since = Date.now() - WEEK;
  const [subjects, lessons, items] = await Promise.all([db.all('subjects'), db.all('lessons'), db.all('items')]);
  const rows = subjects.sort((a, b) => (a.order ?? 0) - (b.order ?? 0)).map(s => {
    const approved = lessons.filter(l => l.subjectId === s.id && l.status === 'approved' && (l.approvedAt || l.createdAt) >= since).length;
    const practised = items.filter(i => i.subjectId === s.id && i.type === 'sheet' && i.status === 'saved' && i.updatedAt >= since).length;
    const words = (s.glossary || []).filter(w => w.at >= since).length;
    const parts = [
      approved && (approved === 1 ? 'אושר שיעור אחד' : `אושרו ${approved} שיעורים`),
      practised && (practised === 1 ? 'נשמר דף תרגול אחד' : `נשמרו ${practised} דפי תרגול`),
      words && (words === 1 ? 'נשמרה מילה אחת במילון' : `נשמרו ${words} מילים במילון`),
    ].filter(Boolean);
    return { s, approved, practised, words, line: parts.join(' · ') };
  });
  const sum = k => rows.reduce((n, r) => n + r[k], 0);
  const where = k => names(rows.filter(r => r[k]).map(r => r.s.name));
  return { rows, approved: sum('approved'), practised: sum('practised'), words: sum('words'), where };
}

function setupSummary() {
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
  return { recs, done, left, stuck, took };
}

export async function render(main, { go }) {
  const P = state.prefs, who = callMe() || 'הילדה';
  const w = await week(), st = setupSummary();

  const text = [
    `סיכום שבועי של ${who} ב-Owlik`,
    `השבוע אושרו ${w.approved} שיעורים, נשמרו ${w.practised} דפי תרגול ו-${w.words} מילים חדשות במילון.`,
    '', 'לפי מחברת:', ...(w.rows.length ? w.rows.map(r => `- ${r.s.name}: ${r.line || 'לא היה שינוי השבוע'}`) : ['- עוד אין מחברות']),
    '', `הגדרות האייפד: הופעלו ${st.done.length} מתוך ${st.recs.length}.`,
    ...(st.left.length ? ['עוד לא הופעלו:', ...st.left.map(r => '- ' + r.title)] : []),
    ...(st.stuck.length ? ['נתקעה ב:', ...st.stuck.map(x => `- ${x.title}: ${x.step} (${x.n} פעמים)${x.done ? ', בסוף הצליחה' : ''}`)] : []),
    '', 'תשובות לשאלון:', ...visibleQs().filter(answerOf).map(q => `- ${q.text} ${answerOf(q)}`),
  ].join('\n');
  const li = arr => arr.length ? arr.map(x => `<li>${x}</li>`).join('') : '<li class="muted">אין</li>';

  main.innerHTML = frame('parent', `
    ${head('סיכום שבועי להורים', `מבט רגוע על ההתקדמות של ${who} בשבעת הימים האחרונים: מה אושר במחברות ומה תורגל.`)}

    <div class="set-stats">
      <article class="set-stat"><span class="set-note">שיעורים שאושרו השבוע</span><b class="ok">${w.approved}</b><span class="set-note">${esc(w.where('approved')) || 'עוד לא השבוע'}</span></article>
      <article class="set-stat"><span class="set-note">דפי תרגול שנשמרו</span><b class="sec">${w.practised}</b><span class="set-note">${esc(w.where('practised')) || 'עוד לא השבוע'}</span></article>
      <article class="set-stat"><span class="set-note">מילים חדשות במילון</span><b>${w.words}</b><span class="set-note">${esc(w.where('words')) || 'עוד לא השבוע'}</span></article>
    </div>

    <article class="set-card">
      <h3>מה התקדם בכל מחברת</h3>
      ${w.rows.length ? `<div class="set-rows">${w.rows.map(r => `
        <div class="set-row">
          <span class="set-row-main"><span class="set-row-ico" style="background:${r.s.color}" aria-hidden="true">${esc(r.s.name.charAt(0))}</span>
            <span><b>${esc(r.s.name)}</b><span class="set-note">${r.line || 'לא היה שינוי השבוע'}</span></span></span>
          ${r.line ? '<span class="badge ok">פעילה השבוע</span>' : '<span class="badge soon">שקטה השבוע</span>'}
        </div>`).join('')}</div>` : '<p class="set-sub">עוד אין מחברות בקלסר.</p>'}
    </article>

    <article class="set-card">
      <div class="row-head wrap">
        <div><h3>שליחה להורים במייל</h3><p class="set-sub">הסיכום נפתח באפליקציית הדואר, ונשלח רק כשלוחצים שם על שליחה.</p></div>
        <label class="set-inline"><input type="checkbox" id="friday" ${P.friday ? 'checked' : ''}><span>תזכורת לשלוח בימי שישי</span></label>
      </div>
      <div class="mail-row">
        <label class="mail-field"><span class="set-note">כתובת המייל של אמא או אבא</span>
          <input id="parentEmail" type="email" dir="ltr" inputmode="email" autocomplete="off" value="${esc(P.parentEmail)}" placeholder="name@example.com" data-no-voice></label>
        <button class="btn soft" id="copySummary">העתקת הסיכום</button>
        <button class="btn primary" id="sendSummary">${ICON.arrowLeft}<span>שליחת סיכום עכשיו</span></button>
      </div>
      <p class="saved" id="mailMsg" aria-live="polite">${P.sentAt ? `נשלח לאחרונה ב-${new Date(P.sentAt).toLocaleDateString('he-IL', { day: 'numeric', month: 'long' })}` : ''}</p>
      <textarea id="summaryText" readonly hidden></textarea>
    </article>

    <details class="set-card set-more">
      <summary><h3>סיכום הגדרות האייפד</h3><span class="set-note">הופעלו ${st.done.length} מתוך ${st.recs.length}${st.took ? `, תוך כ-${st.took} דקות` : ''}</span></summary>
      <div class="stat-row">
        <div class="stat"><b>${st.done.length}/${st.recs.length}</b><span>הגדרות הופעלו</span></div>
        <div class="stat"><b>${st.stuck.length}</b><span>שלבים שבהם נתקעה</span></div>
        <div class="stat"><b>${st.took ? st.took + ' דק׳' : '—'}</b><span>מההתחלה עד ההגדרה האחרונה</span></div>
      </div>
      <h3>נתקעה ב</h3>
      <ul class="plist">${li(st.stuck.map(x => `<strong>${x.title}</strong><br><span class="muted">${x.step} · ${x.n} ${x.n === 1 ? 'פעם' : 'פעמים'}${x.done ? ' · בסוף הצליחה' : ''}</span>`))}</ul>
      <h3>עוד לא הופעלו</h3>
      <ul class="plist">${li(st.left.map(r => r.title))}</ul>
      <h3>הופעלו</h3>
      <ul class="plist">${li(st.done.map(r => r.title))}</ul>
      <button class="btn ghost" id="resetTrial" style="align-self:flex-start">איפוס נתוני הניסיון</button>
    </details>`);

  const $ = x => main.querySelector(x);
  const msg = $('#mailMsg'), email = $('#parentEmail'), ta = $('#summaryText');
  ta.value = text;
  $('#friday').onchange = e => { P.friday = e.target.checked; save(); };
  email.onchange = () => { P.parentEmail = email.value.trim(); save(); };
  $('#sendSummary').onclick = () => {
    P.parentEmail = email.value.trim();
    if (!email.checkValidity()) { msg.textContent = 'כתובת המייל לא נראית נכונה. בודקים אותה ומנסים שוב.'; return email.focus(); }
    P.sentAt = Date.now(); save();
    msg.textContent = 'הסיכום נפתח באפליקציית הדואר. לוחצים שם על שליחה.';
    location.href = `mailto:${encodeURIComponent(P.parentEmail)}?subject=${encodeURIComponent(`הסיכום השבועי של ${who}`)}&body=${encodeURIComponent(text)}`;
  };
  $('#copySummary').onclick = e => {
    const b = e.currentTarget;
    const fallback = () => { ta.hidden = false; ta.style.cssText = 'width:100%;min-height:200px;font:inherit;font-size:16px'; ta.select(); b.textContent = 'סמנו והעתיקו את הטקסט'; };
    try { navigator.clipboard.writeText(text).then(() => { b.textContent = 'הועתק ✓'; }, fallback); } catch (err) { fallback(); }
  };
  twoTap($('#resetTrial'), 'בטוח? לחיצה נוספת מוחקת את הסימונים', () => {
    Object.assign(state.setup, { done: {}, doneAt: {}, stuck: {}, t0: null });
    save(); go('parent');
  });
  bindRead(main);
}

// The setup summary on its own page, opened from the settings list ("סיכום להורה"):
// what she turned on, where she got stuck, and how long it took.
export function setupRender(main, { go }) {
  const who = callMe() || 'הילדה', st = setupSummary();
  const text = [
    `סיכום הגדרות האייפד של ${who}`,
    `הופעלו ${st.done.length} מתוך ${st.recs.length} הגדרות${st.took ? `, תוך כ-${st.took} דקות` : ''}.`,
    '', 'נתקעה ב:', ...(st.stuck.length ? st.stuck.map(x => `- ${x.title}: ${x.step} (${x.n} פעמים)${x.done ? ', בסוף הצליחה' : ''}`) : ['- לא נתקעה']),
    '', 'הופעלו:', ...st.done.map(r => '- ' + r.title),
    '', 'עוד לא הופעלו:', ...st.left.map(r => '- ' + r.title),
    '', 'תשובות לשאלון:', ...visibleQs().filter(answerOf).map(q => `- ${q.text} ${answerOf(q)}`),
  ].join('\n');
  const list = (title, items, cls = '') => `
    <article class="set-card ${cls}">
      <h2>${title}</h2>
      <ul class="plist">${items.length ? items.map(x => `<li>${x}</li>`).join('') : '<li class="muted">אין</li>'}</ul>
    </article>`;
  main.innerHTML = `
    <section class="set-page">
      <header class="set-head"><div>
        <h1>סיכום להורה</h1>
        <p class="set-sub">מה ${esc(who)} הפעילה, איפה נתקעה וכמה זמן זה לקח. הנתונים נשמרים רק במכשיר הזה.</p>
      </div></header>
      <div class="set-stats">
        <article class="set-stat"><b class="ok">${st.done.length}/${st.recs.length}</b><span class="set-note">הגדרות הופעלו</span></article>
        <article class="set-stat"><b class="${st.stuck.length ? 'warn' : ''}">${st.stuck.length}</b><span class="set-note">שלבים שבהם נתקעה</span></article>
        <article class="set-stat"><b>${st.took ? st.took + ' דק׳' : '—'}</b><span class="set-note">מההתחלה עד ההגדרה האחרונה</span></article>
      </div>
      ${list('נתקעה ב', st.stuck.map(x => `<strong>${x.title}</strong><br><span class="muted">${x.step} · ${x.n === 1 ? 'פעם אחת' : x.n + ' פעמים'}${x.done ? ' · בסוף הצליחה' : ''}</span>`), st.stuck.length ? 'warn-card' : '')}
      ${list('הופעלו', st.done.map(r => r.title))}
      ${list('עוד לא הופעלו', st.left.map(r => r.title))}
      <textarea id="summaryText" readonly hidden></textarea>
      <footer class="set-foot">
        <span class="set-foot-alt">
          <button class="btn soft" data-go="setup/results">חזרה</button>
          <button class="btn ghost" id="resetTrial">איפוס נתוני הניסיון</button>
        </span>
        <button class="btn primary" id="copySummary">${ICON.notes}<span>העתקת הסיכום</span></button>
      </footer>
    </section>`;
  const ta = main.querySelector('#summaryText');
  ta.value = text;
  main.querySelector('#copySummary').onclick = e => {
    const b = e.currentTarget;
    const fallback = () => { ta.hidden = false; ta.style.cssText = 'width:100%;min-height:200px;font:inherit;font-size:16px'; ta.select(); b.textContent = 'סמנו והעתיקו את הטקסט'; };
    try { navigator.clipboard.writeText(text).then(() => { b.innerHTML = `${ICON.check}<span>הועתק</span>`; }, fallback); } catch (err) { fallback(); }
  };
  twoTap(main.querySelector('#resetTrial'), 'בטוח? לחיצה נוספת מוחקת את הסימונים', () => {
    Object.assign(state.setup, { done: {}, doneAt: {}, stuck: {}, t0: null });
    save(); go('setup/parent');
  });
}
