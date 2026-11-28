// iPad setup: a short questionnaire, then a personal list of settings with step-by-step guidance.

import { state, save } from '../../core/state.js';
import { speakQueue } from '../../core/speech.js';
import { ICON, sayLine, callMe } from '../../core/ui.js';
import { setTips } from '../../core/owl.js';
import { QUESTIONS, SETTINGS, SEARCH, GROUPS } from './data.js';

const S = () => state.setup;
export const visibleQs = () => QUESTIONS.filter(q => !q.when || q.when(S().answers));
export const recommended = () => SETTINGS.map(r => ({ ...r, p: r.priority(S().answers) })).filter(r => r.p);
export const answerOf = q => {
  const v = S().answers[q.id];
  const pick = x => (q.options.find(o => o.v === x) || {}).t;
  return Array.isArray(v) ? v.map(pick).filter(Boolean).join(', ') : pick(v);
};

export function welcome(main, { go }) {
  const again = Object.keys(S().answers).length > 0;
  main.innerHTML = `
    <section class="wiz-card">
      <h1>${callMe() ? `היי ${callMe()}, ` : ''}בואי נתאים את האייפד בשבילך</h1>
      <div class="wiz-lines">
        ${sayLine('אני אשאל אותך כמה שאלות קצרות על קריאה וכתיבה. אין תשובות נכונות או לא נכונות.')}
        ${sayLine('בסוף תקבלי רשימה של הגדרות שיעזרו לך, עם הסבר פשוט איך מפעילים כל אחת.')}
      </div>
      <footer class="wiz-foot">
        ${again ? '<button class="btn soft" id="toResults">לרשימה שלי</button>' : '<span></span>'}
        <button class="btn primary" id="start">${again ? 'לענות מחדש' : 'מתחילים'}</button>
      </footer>
    </section>`;
  main.querySelector('#start').onclick = () => { S().idx = 0; save(); go('setup/q'); };
  const tr = main.querySelector('#toResults');
  if (tr) tr.onclick = () => go('setup/results');
}

export function question(main, { go }) {
  const qs = visibleQs();
  if (S().idx >= qs.length) return go('setup/results');
  const q = qs[S().idx];
  const regular = q.options.filter(o => !o.all && !o.none).map(o => o.v);
  // "all" is never stored: it shows as chosen when every regular option is chosen
  const isSel = (v, cur) => {
    if (!q.multi) return cur === v;
    cur = cur || [];
    return q.options.find(o => o.v === v).all ? regular.every(r => cur.includes(r)) : cur.includes(v);
  };
  const val = S().answers[q.id];
  const answered = q.multi ? (val || []).length > 0 : !!val;
  main.innerHTML = `
    <div class="steps" role="progressbar" aria-label="התקדמות בשאלון" aria-valuemin="1" aria-valuemax="${qs.length}" aria-valuenow="${S().idx + 1}">${qs.map((_, i) => `<span class="${i <= S().idx ? 'done' : ''}"></span>`).join('')}</div>
    <section class="wiz-card">
      <header class="wiz-head">
        <span class="count">שאלה ${S().idx + 1} מתוך ${qs.length}</span>
        ${sayLine(q.text, 'h2', 'q-text')}
      </header>
      ${q.hint ? `<p class="wiz-hint">${q.hint}</p>` : ''}
      <div class="options" role="${q.multi ? 'group' : 'radiogroup'}">
        ${q.options.map(o => `
          <div class="opt-row">
            <button class="speak" data-speak-opt="${o.v}" aria-label="הקראת התשובה">${ICON.speaker}</button>
            <button class="opt ${q.multi ? 'multi' : ''}" data-v="${o.v}" aria-pressed="${isSel(o.v, val)}"><span class="box"></span><span>${o.t}</span></button>
          </div>`).join('')}
      </div>
      <footer class="wiz-foot">
        <button class="btn soft" id="back">חזרה</button>
        <button class="btn primary" id="next" ${answered ? '' : 'disabled'}>${S().idx === qs.length - 1 ? 'לרשימה שלי' : 'הבא'}</button>
      </footer>
    </section>`;

  main.querySelectorAll('.opt').forEach(b => b.onclick = () => {
    const v = b.dataset.v;
    if (q.multi) {
      const opt = q.options.find(o => o.v === v);
      let cur = new Set(S().answers[q.id] || []);
      if (opt.all) cur = isSel(v, [...cur]) ? new Set() : new Set(regular);
      else if (opt.none) cur = cur.has(v) ? new Set() : new Set([v]);
      else {
        cur.has(v) ? cur.delete(v) : cur.add(v);
        q.options.filter(o => o.none).forEach(o => cur.delete(o.v));
      }
      S().answers[q.id] = [...cur];
    } else {
      S().answers[q.id] = v;
    }
    save();
    main.querySelectorAll('.opt').forEach(x => x.setAttribute('aria-pressed', isSel(x.dataset.v, S().answers[q.id])));
    main.querySelector('#next').disabled = q.multi ? !S().answers[q.id].length : false;
    if (!q.multi) speakQueue([{ text: b.textContent.trim(), el: b }]);
  });
  main.querySelectorAll('[data-speak-opt]').forEach(b => b.onclick = () => {
    const opt = main.querySelector(`.opt[data-v="${b.dataset.speakOpt}"]`);
    speakQueue([{ text: opt.textContent.trim(), el: opt }]);
  });
  const step = d => { S().idx += d; save(); S().idx < 0 ? (S().idx = 0, go('setup')) : go('setup/q'); };
  main.querySelector('#next').onclick = () => step(1);
  main.querySelector('#back').onclick = () => step(-1);

  if (state.prefs.auto) {
    const qEl = main.querySelector('.q-text');
    speakQueue([{ text: qEl.textContent.trim(), el: qEl }, ...[...main.querySelectorAll('.opt')].map(o => ({ text: o.textContent.trim(), el: o }))]);
  }
}

export function results(main, { go }) {
  const recs = recommended();
  const doneCount = recs.filter(r => S().done[r.id]).length;
  const firstOpen = recs.find(r => r.p === 'must' && !S().done[r.id]);
  if (!S().t0) { S().t0 = Date.now(); save(); }
  setTips([
    'השמות במסך ההגדרות יכולים להיות קצת שונים, לפי גרסת המערכת. אם משהו לא נמצא, לחצי "לא מצאתי" ליד השלב.',
    'לא חייבים לעשות הכל היום. מה שסימנת נשמר, ואפשר להמשיך מחר.',
  ]);
  main.innerHTML = `
    <section class="summary">
      <h1>${callMe() ? `ההגדרות של ${callMe()}` : 'ההגדרות שלך'}</h1>
      ${sayLine('אלה ההגדרות שמתאימות לך לפי התשובות שלך. פתחי כל אחת, עשי את השלבים, ולחצי "עשיתי את זה".')}
      <div class="meter" aria-hidden="true"><i style="width:${recs.length ? Math.round(doneCount / recs.length * 100) : 0}%"></i></div>
      <span class="count" id="progress">${doneCount} מתוך ${recs.length} הגדרות הופעלו</span>
    </section>
    ${GROUPS.map(g => {
      const list = recs.filter(r => r.p === g.key);
      if (!list.length) return '';
      return `<section class="group ${g.key}">
        <div class="group-head"><h2>${g.title}</h2><span class="tag">${g.tag}</span></div>
        ${list.map(r => `
          <details class="rec ${S().done[r.id] ? 'is-done' : ''}" data-id="${r.id}" ${firstOpen && firstOpen.id === r.id ? 'open' : ''}>
            <summary><span class="state">${ICON.check}</span><span class="title">${r.title}</span>${ICON.chev}</summary>
            <div class="rec-body">
              ${sayLine(r.why, 'p', 'why')}
              <ol class="howto">${r.steps.map((s, i) => `<li>${sayLine(s, 'span')}
                <button class="stuck ${S().stuck[r.id + ':' + i] ? 'marked' : ''}" data-stuck="${r.id}:${i}">לא מצאתי</button>
                <div class="stuck-help" hidden></div></li>`).join('')}</ol>
              <div class="try"><div class="try-label">נסי עכשיו</div>${sayLine(r.try)}</div>
              <button class="btn ghost done-btn" data-done="${r.id}">${S().done[r.id] ? 'הופעל ✓' : 'עשיתי את זה'}</button>
            </div>
          </details>`).join('')}
      </section>`;
    }).join('')}
    <div class="nav">
      <button class="btn ghost" data-go="setup/parent">סיכום להורה</button>
      <button class="btn ghost" data-go="setup">לענות שוב על השאלות</button>
    </div>`;

  main.querySelectorAll('[data-stuck]').forEach(b => b.onclick = () => {
    const key = b.dataset.stuck, id = key.split(':')[0];
    const prev = S().stuck[key];
    S().stuck[key] = { n: (prev ? prev.n : 0) + 1, t: Date.now() };
    save();
    b.classList.add('marked');
    const term = SEARCH[id];
    const help = b.nextElementSibling;
    help.innerHTML = term
      ? sayLine(`נסי לחפש: פתחי את ההגדרות, משכי את המסך קצת למטה, ותופיע שורת חיפוש. כתבי או הכתיבי "${term}".`) +
        sayLine('עדיין לא מוצאת? זה בסדר. אפשר לדלג לשלב הבא ולבקש עזרה אחר כך.')
      : sayLine('את השלב הזה עושים מחוץ להגדרות. אם הוא לא מסתדר, בקשי עזרה ממבוגר. זה בסדר גמור.');
    help.hidden = false;
    speakQueue([...help.querySelectorAll('.say')].map(el => ({ text: el.textContent.trim(), el })));
  });

  main.querySelectorAll('[data-done]').forEach(b => b.onclick = () => {
    const id = b.dataset.done;
    S().done[id] = !S().done[id];
    if (S().done[id]) S().doneAt[id] = Date.now(); else delete S().doneAt[id];
    save();
    const d = b.closest('details');
    d.classList.toggle('is-done', !!S().done[id]);
    b.textContent = S().done[id] ? 'הופעל ✓' : 'עשיתי את זה';
    const n = recs.filter(r => S().done[r.id]).length;
    main.querySelector('#progress').textContent = `${n} מתוך ${recs.length} הגדרות הופעלו`;
    main.querySelector('.meter i').style.width = Math.round(n / recs.length * 100) + '%';
    if (S().done[id]) {
      d.open = false;
      const next = main.querySelector('details.rec:not(.is-done)');
      if (next) { next.open = true; next.scrollIntoView({ behavior: 'smooth', block: 'start' }); }
    }
  });
  main.querySelectorAll('details.rec').forEach(d => d.addEventListener('toggle', () => {
    if (d.open && state.prefs.auto) {
      const items = [...d.querySelectorAll('.rec-body .say')].map(el => ({ text: el.textContent.trim(), el }));
      speakQueue([{ text: d.querySelector('.title').textContent, el: null }, ...items]);
    }
  }));
}
