// Question sheets: homework, and practice for an exam. She photographs the teacher's sheet (its text is
// read on the iPad and split into questions) or types the questions, then answers each one by typing,
// by voice or with the Apple Pencil (the iPad turns handwriting in a text box into text).
//   sheet: { id, type: 'sheet', kind: 'homework' | 'exam', subjectId, fromLesson?, title, image?,
//            questions: [{ id, q, a }], status: 'open' | 'saved', at, createdAt, updatedAt }
// It lives in the items store without a lessonId, so deleting the lesson it came from keeps it.
// Checking an answer opens check.js; a sample exam is built in examgen.js.

import * as db from '../core/db.js';
import { ICON, esc, sayLine, record, listen, oneAtATime, photoButtons } from '../core/ui.js';
import { speakQueue } from '../core/speech.js';
import { cheer } from '../core/cheer.js';
import { setTips } from '../core/owl.js';
import { importImage } from '../items/scan.js';
import { readText } from '../core/ocr.js';
import { openBoost, topicOfLesson } from './sources.js';

const KIND = {
  homework: { one: 'תרגיל בית', tab: 'practice' },
  exam: { one: 'דף תרגול למבחן', tab: 'exams' },
};
const soon = '<span class="badge soon">בקרוב</span>';
const qid = () => 'q' + Date.now().toString(36) + Math.random().toString(36).slice(2, 5);
const shortDate = t => new Date(t).toLocaleDateString('he-IL', { day: '2-digit', month: '2-digit' });
const answered = sh => sh.questions.filter(q => q.a.trim()).length;

export const sheetsOf = async (subjectId, kind) =>
  (await db.all('items')).filter(i => i.type === 'sheet' && i.subjectId === subjectId && i.kind === kind).sort((a, b) => b.createdAt - a.createdAt);

export const create = oneAtATime(async (s, kind, { fromLesson = null, title = '', image = null, questions = null } = {}) => {
  const now = Date.now();
  return db.put('items', {
    id: db.uid(), type: 'sheet', kind, subjectId: s.id, fromLesson: fromLesson && fromLesson.id,
    title: title || `${KIND[kind].one} ${new Date(now).toLocaleDateString('he-IL', { day: 'numeric', month: 'long' })}`,
    image, questions: questions || [{ id: qid(), q: '', a: '' }], status: 'open', at: 0, createdAt: now, updatedAt: now,
  });
});

// the teacher's sheet: numbered lines start new questions ("1." "2)" "א."); otherwise each paragraph is one
export function splitQuestions(text) {
  const lines = text.split('\n'), out = [];
  const num = /^\s*(?:\d{1,2}|[א-י])\s*[.)]\s*/;
  if (lines.some(l => num.test(l))) {
    for (const l of lines) {
      if (num.test(l)) out.push(l.replace(num, ''));
      else if (out.length && l.trim()) out[out.length - 1] += ' ' + l.trim();
    }
  } else out.push(...text.split(/\n\s*\n/).map(p => p.replace(/\s*\n\s*/g, ' ')));
  return out.map(q => q.trim()).filter(Boolean).map(q => ({ id: qid(), q, a: '' }));
}

// a photo of a sheet becomes a new sheet of questions; msg shows how far the reading got
export async function fromPhoto(s, kind, file, lang, msg) {
  msg('פותחת את התמונה…');
  const image = await importImage(file);
  msg('קוראת את הדף… זה לוקח כחצי דקה');
  let questions = [];
  try {
    const text = await readText(image, { lang, onProgress: p => msg(`קוראת את הדף… ${Math.round(p * 100)}%`) });
    questions = splitQuestions(text);
  } catch (e) { /* no text: the photo is kept and she types the questions */ }
  return create(s, kind, { image, questions: questions.length ? questions : null });
}

// ---------- the list on the notebook's tab ----------
export async function listHTML(s, kind) {
  const list = await sheetsOf(s.id, kind);
  if (!list.length) return '';
  return `<div class="toc-rows">${list.map(sh => `
    <div class="toc-row">
      <span class="toc-ico ${sh.status === 'saved' ? '' : 'pending'}" aria-hidden="true">${sh.image ? ICON.camera : ICON.quiz}</span>
      <div class="toc-text">
        <span class="toc-title">${esc(sh.title)}</span>
        <span class="toc-sub">${sh.questions.length} שאלות · ענית על ${answered(sh)} · ${shortDate(sh.createdAt)}</span>
      </div>
      <div class="toc-acts">
        ${sh.status === 'saved' ? '<span class="badge ok">נשמר במחברת</span>' : '<span class="badge warn">בעבודה</span>'}
        <button class="btn ${sh.status === 'saved' ? 'soft' : 'primary'} small" data-sheet="${sh.id}">${kind === 'exam' ? 'תרגול' : 'פתיחה'}</button>
      </div>
    </div>`).join('')}</div>`;
}

// ---------- one sheet ----------
export async function view(desk, go, s, id, { subjIco, lang }) {
  const sh = await db.get('items', id);
  if (!sh) return go('subject/' + s.id + '/practice');
  const from = sh.fromLesson && await db.get('lessons', sh.fromLesson);
  const exam = sh.kind === 'exam';
  let one = exam;  // practice for an exam goes one question at a time; homework shows them all
  let t = null;
  const write = () => { clearTimeout(t); t = null; sh.updatedAt = Date.now(); return db.put('items', sh).catch(() => {}); };
  const persist = () => { clearTimeout(t); t = setTimeout(write, 500); };
  const offLeave = db.onLeave(() => t && write());
  setTips(exam
    ? ['עונים על שאלה אחת בכל פעם. אפשר לשמוע את השאלה ולהכתיב את התשובה.']
    : ['אפשר להקליד, להכתיב, או לכתוב בעט של האייפד ישר בתוך שדה התשובה.', 'הכל נשמר לבד.']);

  const qCard = (q, i) => `
    <article class="q-card" data-q="${q.id}">
      <header class="q-head">
        <span class="q-chip ${i === sh.at ? 'on' : ''}">שאלה ${i + 1} מתוך ${sh.questions.length}</span>
        <textarea class="q-text" id="q-${q.id}" rows="1" placeholder="כתבי כאן את השאלה" aria-label="שאלה ${i + 1}">${esc(q.q)}</textarea>
        <button class="act" data-say-q="${q.id}">${ICON.speaker}<span>${one ? 'הקראת השאלה' : 'הקראה'}</span></button>
        ${one ? (sh.helps === false ? '' : `<button class="act" data-check="${q.id}">${ICON.sparkle}<span>רמז קצר</span></button>`) : `<button class="icon-btn" data-del-q="${q.id}" aria-label="מחיקת השאלה" ${sh.questions.length < 2 ? 'disabled' : ''}>×</button>`}
      </header>
      <div class="answer">
        <label class="answer-label" for="a-${q.id}">${one ? 'התשובה ודרך הפתרון שלך' : 'התשובה שלך'}</label>
        <textarea id="a-${q.id}" class="answer-text" rows="3" placeholder="לחצי כאן כדי להקליד, לכתוב בעט אייפד או להכתיב את התשובה…">${esc(q.a)}</textarea>
        <p class="field-note" id="a-${q.id}-note" aria-live="polite"></p>
        <div class="answer-tools">
          <button class="act" data-rec="a-${q.id}"><span class="rec">${ICON.mic}</span><span>כתיבה בקול</span></button>
          <button class="act" data-pen="a-${q.id}">${ICON.pen}<span>כתיבה בעט</span></button>
          <span class="grow"></span>
          <button class="act" data-hear="a-${q.id}">${ICON.speaker}<span>השמעת התשובה שלי</span></button>
        </div>
      </div>
    </article>`;

  const render = () => {
    sh.at = Math.min(sh.at || 0, sh.questions.length - 1);
    const shown = one ? [sh.questions[sh.at]] : sh.questions;
    desk.innerHTML = `
      <header class="desk-head">
        <div class="who">${subjIco(s, 'lg')}<div>
          <h1>${exam ? 'הכנה למבחן' : 'תרגיל בית'} – ${esc(s.name)}</h1>
          <p class="sub">${from ? `נוצר מתוך <button class="link" data-lesson="${from.id}">${esc(from.name)}</button> · ` : ''}${sh.questions.length} שאלות · אפשר להקליד, לכתוב בעט או להכתיב</p>
        </div></div>
        <div class="head-acts">
          ${exam ? `<button class="btn soft" id="mode">${one ? 'כל השאלות' : 'שאלה אחת בכל פעם'}</button>` : ''}
          <button class="btn soft lead" id="readAll">${ICON.speaker}<span>הקראת כל ${exam ? 'הדף' : 'התרגיל'}</span></button>
        </div>
      </header>
      <section class="q-sheet">
        <input class="title-input sheet-name" id="sheetName" value="${esc(sh.title)}" aria-label="שם הדף">
        ${sh.image ? `<details class="q-photo" ${exam ? 'open' : ''}><summary>${ICON.camera}<span>הדף המצולם</span></summary><img src="${sh.image}" alt="הדף המצולם"></details>` : ''}
        ${shown.map(q => qCard(q, sh.questions.indexOf(q))).join('')}
        ${one ? '' : '<button class="btn soft" id="addQ">+ הוספת שאלה</button>'}
      </section>
      <footer class="sheet-foot">
        ${one
          ? `<button class="btn soft" id="prev" ${sh.at === 0 ? 'disabled' : ''}>שאלה קודמת</button>
             <div class="group">
               ${sh.helps === false ? '' : `<button class="btn soft" data-check="${sh.questions[sh.at].id}">${ICON.checkCircle}<span>בדיקת תשובה ורמז</span></button>`}
               <button class="btn primary" id="next">${sh.at === sh.questions.length - 1 ? 'סיום ושמירה' : 'לשאלה הבאה'}</button>
             </div>`
          : `<button class="btn soft" id="boostSheet">${ICON.books}<span>עוד הסברים על הנושא</span></button>
             <div class="group">
               <button class="btn ghost" id="delSheet">מחיקת הדף</button>
               <button class="btn primary" id="saveSheet">${ICON.checkCircle}<span>${sh.status === 'saved' ? 'נשמר במחברת' : 'שמירה במחברת'}</span></button>
             </div>`}
      </footer>
      <p class="saved" id="sheetMsg" aria-live="polite"></p>`;
    wire();
  };

  // text boxes grow with what is written in them
  const grow = ta => { ta.style.height = 'auto'; ta.style.height = ta.scrollHeight + 'px'; };
  const wire = () => {
    const $ = q => desk.querySelector(q);
    if (lang === 'en') desk.querySelectorAll('.q-text, .answer-text').forEach(x => { x.lang = 'en'; x.dir = 'ltr'; });
    // the page is built off-screen and swapped in, where a box measures nothing: measured again once it shows
    const growAll = (tries = 0) => desk.isConnected ? desk.querySelectorAll('textarea').forEach(grow) : tries < 30 && requestAnimationFrame(() => growAll(tries + 1));
    growAll();
    $('#sheetName').oninput = e => { sh.title = e.target.value.trim() || sh.title; persist(); };
    sh.questions.forEach(q => {
      const qt = $('#q-' + q.id), at = $('#a-' + q.id);
      if (qt) qt.oninput = () => { q.q = qt.value; grow(qt); persist(); };
      if (at) at.oninput = () => { q.a = at.value; grow(at); if (sh.status === 'saved') sh.status = 'open'; persist(); };
    });
    desk.querySelectorAll('[data-say-q]').forEach(b => b.onclick = () => {
      const q = sh.questions.find(x => x.id === b.dataset.sayQ);
      speakQueue([{ text: q.q.trim() || 'השאלה עדיין ריקה.', el: $('#q-' + q.id) }]);
    });
    desk.querySelectorAll('[data-rec]').forEach(b => b.onclick = () => record(b.dataset.rec));
    desk.querySelectorAll('[data-check]').forEach(b => b.onclick = async () => {
      clearTimeout(t); t = null; sh.updatedAt = Date.now(); await db.put('items', sh);
      go(`check/${sh.id}/${b.dataset.check}`);
    });
    desk.querySelectorAll('[data-hear]').forEach(b => b.onclick = () => listen(b.dataset.hear));
    desk.querySelectorAll('[data-pen]').forEach(b => b.onclick = () => {
      const ta = $('#' + b.dataset.pen);
      ta.focus();
      $('#' + b.dataset.pen + '-note').textContent = 'כותבים בעט ישר בתוך השדה, והאייפד הופך את זה לטקסט.';
    });
    desk.querySelectorAll('[data-del-q]').forEach(b => b.onclick = () => {
      sh.questions = sh.questions.filter(q => q.id !== b.dataset.delQ); persist(); render();
    });
    const lessonLink = desk.querySelector('[data-lesson]');
    if (lessonLink) lessonLink.onclick = () => go('lesson/' + lessonLink.dataset.lesson);
    $('#readAll').onclick = () => speakQueue(sh.questions.flatMap((q, i) => [
      { text: `שאלה ${i + 1}. ${q.q}`, el: $('#q-' + q.id) },
      ...(q.a.trim() ? [{ text: 'התשובה שלך: ' + q.a, el: $('#a-' + q.id) }] : []),
    ]));
    if ($('#mode')) $('#mode').onclick = () => { one = !one; render(); };
    if ($('#addQ')) $('#addQ').onclick = () => {
      const q = { id: qid(), q: '', a: '' };
      sh.questions.push(q); persist(); render();
      $('#q-' + q.id).focus();
    };
    // how many questions have an answer, typed, written with the pen or dictated
    const praise = () => cheer('sheet', { answered: sh.questions.filter(q => (q.a || '').trim()).length, of: sh.questions.length });
    const finish = async () => {
      sh.status = 'saved'; sh.updatedAt = Date.now();
      clearTimeout(t); t = null;
      await db.put('items', sh);
    };
    if ($('#prev')) $('#prev').onclick = () => { sh.at--; persist(); render(); };
    if ($('#next')) $('#next').onclick = async () => {
      if (sh.at < sh.questions.length - 1) { sh.at++; persist(); return render(); }
      await finish(); go(`subject/${s.id}/${KIND[sh.kind].tab}`); praise();
    };
    if ($('#saveSheet')) $('#saveSheet').onclick = async () => {
      await finish();
      $('#saveSheet').innerHTML = `${ICON.checkCircle}<span>נשמר במחברת</span>`;
      praise();
    };
    if ($('#boostSheet')) $('#boostSheet').onclick = () => openBoost(s, from ? topicOfLesson(s, from) : (sh.title.split('–').pop().trim() || s.name), go);
    if ($('#delSheet')) {
      let armed = false;
      $('#delSheet').onclick = async e => {
        if (!armed) { armed = true; e.currentTarget.textContent = 'בטוח? לחיצה נוספת מוחקת'; return; }
        await db.del('items', sh.id); go(`subject/${s.id}/${KIND[sh.kind].tab}`);
      };
    }
  };
  render();
  return () => { offLeave(); if (t) write(); };
}

// ---------- the two tabs ----------
// the header's buttons belong to the tab: a new sheet, or a photo of one
export const headButtons = kind => kind === 'exam'
  ? `${photoButtons('צילום דף', 'data-sheet-photo', { tight: true })}
     <button class="btn primary" id="sampleExam">${ICON.quiz}<span>מבחן לתרגול</span></button>`
  : `${photoButtons('צילום דף', 'data-sheet-photo', { tight: true })}
     <button class="btn primary" id="newSheet">${ICON.noteAdd}<span>תרגיל בית חדש</span></button>`;

export async function tab(body, desk, go, s, kind, { lessons, items, lang }) {
  const approved = lessons.filter(l => l.status === 'approved').length;
  const scans = items.filter(i => lessons.some(l => l.id === i.lessonId)).flatMap(i => i.state?.blocks || []).filter(b => b.type === 'scan').length;
  const list = await listHTML(s, kind);
  const exams = kind === 'exam' ? await sheetsOf(s.id, 'exam') : [];
  setTips(kind === 'exam'
    ? ['מצלמים דף תרגול מהמורה, והשאלות שבו נכנסות לתרגול אחת אחת.']
    : ['מצלמים את דף העבודה, או פותחים תרגיל ומקלידים את השאלות.', 'בכל שאלה אפשר להקליד, להכתיב או לכתוב בעט.']);
  body.innerHTML = `
    ${kind === 'exam' ? `
      <div class="src-strip">
        <article class="src-card"><div class="row-head"><b>חומר מהמחברת</b><span class="ok-ico">${ICON.checkCircle}</span></div>
          <p>${approved ? `${approved} שיעורים גמורים במחברת` : 'עוד אין שיעורים גמורים'}</p></article>
        <article class="src-card"><div class="row-head"><b>דפים מצולמים וסיכומים</b><span class="num">${scans + exams.filter(e => e.image).length} קבצים</span></div>
          <p>דפים סרוקים מהשיעורים ודפי תרגול שצולמו</p></article>
        <button class="src-card src-link" data-go="subject/${s.id}/sources"><div class="row-head"><b>עוד הסברים על הנושא</b><span class="res-ico">${ICON.books}</span></div>
          <p>הסברים קצרים, סרטונים עם כתוביות ותרגול נוסף</p></button>
      </div>` : ''}
    <p class="saved" id="tabMsg" aria-live="polite"></p>
    ${list || `<section class="soon-card">${sayLine(kind === 'exam'
      ? 'עוד אין דפי תרגול. לוחצים על "צילום דף" ומצלמים דף מהמורה.'
      : 'עוד אין תרגילי בית. מצלמים את דף העבודה, או לוחצים על "תרגיל בית חדש" ומקלידים את השאלות.', 'p', 'why')}</section>`}`;
  body.querySelectorAll('[data-sheet]').forEach(b => b.onclick = () => go('sheet/' + b.dataset.sheet));
  const se = desk.querySelector('#sampleExam');
  if (se) se.onclick = () => go('exam-sample/' + s.id);
  const msg = text => { body.querySelector('#tabMsg').textContent = text; };
  const nb = desk.querySelector('#newSheet');
  if (nb) nb.onclick = async () => go('sheet/' + (await create(s, kind)).id);
  desk.querySelectorAll('[data-sheet-photo]').forEach(photo => photo.onchange = async () => {
    const f = photo.files[0];
    photo.value = '';
    if (!f) return;
    try { go('sheet/' + (await fromPhoto(s, kind, f, lang, msg)).id); }
    catch (e) { msg('לא הצלחתי לפתוח את התמונה. נסי תמונה אחרת.'); }
  });
}
