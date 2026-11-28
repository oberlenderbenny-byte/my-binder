// Checking one answer, with hints step by step. The automatic check waits for a language model
// (core/ai.js); until then the hints come from her own notebook: words she saved in the notebook's
// dictionary that appear in the question, then the sentence from her lessons closest to it, then
// open sources on the topic. She can fix her answer here, and say how sure she is of it.

import * as db from '../core/db.js';
import { ICON, esc, record, listen } from '../core/ui.js';
import { speakQueue } from '../core/speech.js';
import { setTips } from '../core/owl.js';
import * as ai from '../core/ai.js';
import { openBoost, topicOfLesson } from './sources.js';

const soon = '<span class="badge soon">בקרוב</span>';
// vowelled and plain spellings meet: points out, and the doubled ו and י of plain spelling made single
const plain = t => (t || '').replace(/[\u0591-\u05C7]/g, '').replace(/וו/g, 'ו').replace(/יי/g, 'י').toLowerCase();
const STOP = new Set('של את על עם זה זו זאת היא הוא הם הן מה מי איך כמה למה אם או גם כי לא כל יש אין אחד אחת שני שתי בין אשר כאשר מול ליד חשבי חשב מצאי מצא כתבי כתוב הסבירי הסבר נתון נתונה נתונים the and of to in is a an what how'.split(' '));
const wordsOf = t => plain(t).split(/[^\p{L}\p{N}]+/u).map(w => w.replace(/^[והבכלמש](?=\p{L}{3})/u, '')).filter(w => w.length > 2 && !STOP.has(w));
const SELF = [['sure', 'בטוחה שזה נכון'], ['unsure', 'לא בטוחה'], ['help', 'צריכה עזרה']];

// hints from the notebook, in the order she would want them
async function notebookHints(s, q) {
  const qw = new Set(wordsOf(q.q)), hints = [];
  const words = (s.glossary || []).filter(w => qw.has(plain(w.word)) || plain(q.q).includes(plain(w.word)));
  if (words.length) hints.push({ label: 'מילים מהמילון של המחברת', items: words.slice(0, 3).map(w => [w.word, w.sub, w.text].filter(Boolean).join(' – ')) });

  const lessons = (await db.all('lessons')).filter(l => l.subjectId === s.id);
  const items = await db.all('items');
  let best = null;
  for (const l of lessons) {
    const text = items.filter(i => i.lessonId === l.id && i.type === 'notebook').flatMap(i => i.state?.blocks || []).map(b => b.text || '').join('\n');
    for (const line of text.split(/(?<=[.!?])\s+|\n+/)) {
      const hits = wordsOf(line).filter(w => qw.has(w)).length;
      if (hits && (!best || hits > best.hits)) best = { hits, line: line.trim(), lesson: l };
    }
  }
  if (best) hints.push({ label: `מתוך השיעור "${best.lesson.name}"`, items: [best.line], lesson: best.lesson });
  return hints;
}

export async function view(desk, go, s, sheetId, qId, { subjIco }) {
  const sh = await db.get('items', sheetId);
  const q = sh && sh.questions.find(x => x.id === qId);
  if (!q) return go('sheet/' + sheetId);
  const i = sh.questions.indexOf(q), from = sh.fromLesson && await db.get('lessons', sh.fromLesson);
  const topic = from ? topicOfLesson(s, from) : (sh.title.split('–').pop().trim() || s.name);
  const hints = await notebookHints(s, q);
  let shown = Math.min(1, hints.length), t = null;
  setTips(['מסתכלים על הרמזים אחד אחד, ומתקנים את התשובה אם צריך.', 'הרמזים באים מהמחברת שלך: מהמילון ומהשיעורים.']);
  const write = () => { clearTimeout(t); t = null; sh.updatedAt = Date.now(); return db.put('items', sh).catch(() => {}); };
  const save = () => { clearTimeout(t); t = setTimeout(write, 400); };
  const offLeave = db.onLeave(() => t && write());
  const back = () => go('sheet/' + sh.id);
  const exam = sh.kind === 'exam';

  const hintsHTML = () => `
    ${hints.slice(0, shown).map((h, n) => `
      <div class="hint">
        <span class="dict-label">רמז ${n + 1} · ${esc(h.label)}</span>
        ${h.items.map(x => `<p dir="auto">${esc(x)}</p>`).join('')}
        ${h.lesson ? `<button class="link" data-lesson="${h.lesson.id}">לשיעור</button>` : ''}
      </div>`).join('')}
    ${!hints.length ? '<p class="dict-note">לא מצאתי במחברת משהו שקשור לשאלה הזו. אפשר לחפש במקורות הפתוחים.</p>' : ''}
    <div class="hint-acts">
      ${shown < hints.length ? `<button class="btn soft small" id="moreHint">${ICON.sparkle}<span>הצגת רמז נוסף</span></button>` : ''}
      <button class="btn soft small" id="toSources">${ICON.books}<span>הסבר ממקורות פתוחים</span></button>
      <button class="btn ghost small" disabled>הצגת הפתרון המלא ${soon}</button>
    </div>`;

  desk.innerHTML = `
    <header class="desk-head">
      <div class="who">${subjIco(s, 'lg')}<div>
        <p class="sub"><button class="link" id="back">${exam ? 'חזרה למבחן' : 'חזרה לתרגיל'}</button> · <span class="badge info">${esc(s.name)} · ${esc(topic)}</span> · שאלה ${i + 1} מתוך ${sh.questions.length}</p>
        <h1>בדיקת תשובה ורמז</h1>
      </div></div>
      <div class="head-acts"><button class="btn lead" id="readAll">${ICON.speaker}<span>הקראת המשוב</span></button></div>
    </header>
    <div class="split">
      <section class="split-a" aria-label="השאלה והתשובה שלך">
        <article class="panel-card">
          <h2>השאלה</h2>
          <p class="q-show" dir="auto" id="qShow">${esc(q.q) || 'השאלה עדיין ריקה.'}</p>
          ${sh.image ? `<details class="q-photo"><summary>${ICON.camera}<span>הדף המצולם</span></summary><img src="${sh.image}" alt="הדף המצולם"></details>` : ''}
        </article>
        <article class="panel-card low">
          <div class="row-head"><span class="dict-label">התשובה ששלחת</span><span class="badge warn">${ai.ready() ? '' : 'מחכה לבדיקה'}</span></div>
          <p class="a-show" dir="auto">${esc(q.a) || 'עוד אין תשובה.'}</p>
        </article>
        <article class="panel-card">
          <label class="answer-label" for="fix">נסי לתקן את התשובה</label>
          <textarea id="fix" class="answer-text" rows="3" dir="auto">${esc(q.a)}</textarea>
          <div class="answer-tools">
            <button class="act" data-rec="fix"><span class="rec">${ICON.mic}</span><span>הכתבה בקול</span></button>
            <span class="grow"></span>
            <button class="act" data-hear="fix">${ICON.speaker}<span>השמעת התשובה</span></button>
          </div>
          <p class="saved" id="fixMsg" aria-live="polite"></p>
          <div class="nav">
            <button class="btn primary" id="saveFix">${ICON.checkCircle}<span>שמירת התיקון</span></button>
            ${i < sh.questions.length - 1 ? `<button class="btn soft" id="nextQ">לשאלה הבאה ${ICON.arrowLeft}</button>` : `<button class="btn soft" id="backEnd">${exam ? 'חזרה למבחן' : 'חזרה לתרגיל'}</button>`}
          </div>
        </article>
      </section>
      <section class="split-b" aria-label="משוב ורמזים">
        <article class="panel-card feedback">
          <div class="fb-head">
            <span class="fb-ico">${ICON.sparkle}</span>
            <div><h2>הבדיקה האוטומטית ${soon}</h2>
            <p class="muted">בקרוב תופיע כאן בדיקה של התשובה, עם מה שכבר נכון ומה כדאי לבדוק שוב. בינתיים אפשר להיעזר ברמזים מהמחברת.</p></div>
          </div>
          <div class="self">
            <span class="dict-label">איך את מרגישה עם התשובה?</span>
            <div class="filters" role="group" aria-label="כמה את בטוחה בתשובה">
              ${SELF.map(([k, label]) => `<button class="mini" data-self="${k}" aria-pressed="${q.self === k}">${label}</button>`).join('')}
            </div>
          </div>
        </article>
        <article class="panel-card">
          <div class="row-head"><h2>רמזים צעד אחר צעד</h2><span class="muted-sm">נחשפים בהדרגה</span></div>
          <div id="hints">${hintsHTML()}</div>
        </article>
      </section>
    </div>`;

  const $ = x => desk.querySelector(x);
  const wireHints = () => {
    if ($('#moreHint')) $('#moreHint').onclick = () => { shown++; $('#hints').innerHTML = hintsHTML(); wireHints(); };
    $('#toSources').onclick = () => openBoost(s, topic, go);
    desk.querySelectorAll('[data-lesson]').forEach(b => b.onclick = () => go('lesson/' + b.dataset.lesson));
  };
  wireHints();
  $('#back').onclick = back;
  if ($('#backEnd')) $('#backEnd').onclick = back;
  if ($('#nextQ')) $('#nextQ').onclick = () => { sh.at = i + 1; db.put('items', sh); go(`check/${sh.id}/${sh.questions[i + 1].id}`); };
  const fix = $('#fix');
  fix.oninput = () => { $('#fixMsg').textContent = ''; };
  $('#saveFix').onclick = async () => {
    q.a = fix.value; if (sh.status === 'saved') sh.status = 'open';
    sh.updatedAt = Date.now(); await db.put('items', sh);
    desk.querySelector('.a-show').textContent = q.a || 'עוד אין תשובה.';
    $('#fixMsg').textContent = 'התיקון נשמר.';
  };
  desk.querySelectorAll('[data-rec]').forEach(b => b.onclick = () => record(b.dataset.rec));
  desk.querySelectorAll('[data-hear]').forEach(b => b.onclick = () => listen(b.dataset.hear));
  desk.querySelectorAll('[data-self]').forEach(b => b.onclick = () => {
    q.self = q.self === b.dataset.self ? null : b.dataset.self;
    desk.querySelectorAll('[data-self]').forEach(x => x.setAttribute('aria-pressed', q.self === x.dataset.self));
    save();
  });
  $('#readAll').onclick = () => speakQueue([
    { text: 'השאלה: ' + (q.q || 'ריקה'), el: $('#qShow') },
    { text: 'התשובה שלך: ' + (q.a || 'עוד אין תשובה'), el: desk.querySelector('.a-show') },
    ...hints.slice(0, shown).map((h, n) => ({ text: `רמז ${n + 1}. ${h.items.join('. ')}`, el: desk.querySelectorAll('.hint')[n] })),
  ]);
  return () => { offLeave(); if (t) write(); };
}
