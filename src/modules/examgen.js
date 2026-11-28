// A sample exam: questions picked from the sheets she already has (the teacher's photographed
// sheets and her homework), mixed up, in a new practice sheet with no clock. New questions written
// from her approved lessons need a language model (core/ai.js) and wait for one.

import * as db from '../core/db.js';
import { ICON, esc, oneAtATime } from '../core/ui.js';
import { speakQueue } from '../core/speech.js';
import { setTips } from '../core/owl.js';
import * as ai from '../core/ai.js';

const soon = '<span class="badge soon">בקרוב</span>';
const LENGTHS = [[4, 'קצר'], [6, 'רגיל'], [8, 'מלא']];
const qid = () => 'q' + Date.now().toString(36) + Math.random().toString(36).slice(2, 5);
const count = (n, one, many) => n === 1 ? `${one} אחת` : `${n} ${many}`;
const shuffle = a => { a = [...a]; for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };

export async function view(desk, go, s, { subjIco }) {
  const items = await db.all('items');
  const sheets = items.filter(i => i.type === 'sheet' && i.subjectId === s.id && !i.sample)
    .map(sh => ({ sh, qs: sh.questions.filter(q => q.q.trim()) })).filter(x => x.qs.length)
    .sort((a, b) => b.sh.createdAt - a.sh.createdAt);
  const approved = (await db.all('lessons')).filter(l => l.subjectId === s.id && l.status === 'approved').length;
  const picked = new Set(sheets.map(x => x.sh.id));
  let length = 6, helps = true, exam = null, made = null;
  setTips(['בוחרים מאילו דפים לקחת שאלות, כמה שאלות, ולוחצים על יצירה.', 'המבחן בלי שעון: עונים בקצב שלך.']);

  const pool = () => {
    const seen = new Set();
    return sheets.filter(x => picked.has(x.sh.id)).flatMap(x => x.qs.map(q => ({ q: q.q.trim(), from: x.sh })))
      .filter(x => !seen.has(x.q) && seen.add(x.q));
  };
  const build = () => { exam = shuffle(pool()).slice(0, length); made = null; };

  const preview = () => {
    if (!exam) return `
      <div class="ex-empty">${ICON.quiz}<p>בוחרים חומר ואורך, ולוחצים על "יצירת מבחן לדוגמה עכשיו". המבחן יופיע כאן.</p></div>`;
    if (!exam.length) return '<p class="dict-note">אין שאלות בחומר שבחרת. אפשר לסמן עוד דפים, או לצלם דף תרגול חדש.</p>';
    return `
      <p class="muted">${exam.length < length ? `בחומר שבחרת יש רק ${count(exam.length, 'שאלה', 'שאלות')}, אז המבחן קצר יותר. ` : ''}השאלות מעורבבות מכמה דפים. בכל שאלה אפשר להקליד, לכתוב בעט או להכתיב.</p>
      <ol class="ex-list">${exam.map((x, n) => `
        <li class="ex-row">
          <span class="ex-num">${n + 1}</span>
          <div class="ex-text"><span class="ex-q" dir="auto">${esc(x.q)}</span><span class="toc-sub">מתוך ${esc(x.from.title)}</span></div>
          <button class="icon-btn" data-say-ex="${n}" aria-label="הקראת השאלה">${ICON.speaker}</button>
        </li>`).join('')}</ol>
      ${made ? `<p class="ex-done">${ICON.checkCircle}<span>המבחן נשמר בלשונית "הכנה למבחן". אפשר לחזור אליו בכל זמן.</span></p>` : ''}
      <div class="nav ex-acts">
        <button class="btn soft" id="again">ערבוב מחדש</button>
        <button class="btn soft" id="later" ${made ? 'disabled' : ''}>${ICON.bookmark}<span>שמירה לתרגול מאוחר</span></button>
        <button class="btn primary" id="start">${ICON.play}<span>התחלת המבחן</span></button>
      </div>`;
  };

  const draw = () => {
    desk.innerHTML = `
      <header class="desk-head">
        <div class="who">${subjIco(s, 'lg')}<div>
          <p class="sub"><button class="link" id="back">חזרה להכנה למבחן</button> · <span class="badge info">${esc(s.name)}</span> · ${sheets.length ? `${count(sheets.length, 'דף', 'דפים')} עם שאלות` : 'עוד אין דפים עם שאלות'}</p>
          <h1>הפקת מבחן לדוגמה</h1>
        </div></div>
        <div class="head-acts"><button class="btn lead" id="readPage">${ICON.speaker}<span>הקראת העמוד</span></button></div>
      </header>
      <div class="split even">
        <section class="split-a panel-card" aria-label="הגדרת המבחן">
          <div class="ex-step">
            <h2>1. איזה חומר לכלול במבחן?</h2>
            ${sheets.map(x => `
              <label class="ex-pick">
                <input type="checkbox" data-pick="${x.sh.id}" ${picked.has(x.sh.id) ? 'checked' : ''}>
                <span class="ex-pick-name">${x.sh.image ? ICON.camera : ICON.quiz}<span>${esc(x.sh.title)}</span></span>
                <span class="num">${count(x.qs.length, 'שאלה', 'שאלות')}</span>
              </label>`).join('') || '<p class="dict-note">עוד אין דפים עם שאלות. מצלמים דף תרגול מהמורה, או פותחים תרגיל בית, והשאלות שלהם ייכנסו למבחן.</p>'}
            <label class="ex-pick off">
              <input type="checkbox" disabled>
              <span class="ex-pick-name">${ICON.sparkle}<span>שאלות חדשות מתוך השיעורים שאושרו</span></span>
              <span class="num">${approved ? count(approved, 'שיעור', 'שיעורים').replace('שיעור אחת', 'שיעור אחד') : 'אין עדיין'}</span>${ai.ready() ? '' : soon}
            </label>
          </div>
          <div class="ex-step">
            <h2>2. אורך המבחן</h2>
            <div class="ex-lengths" role="group" aria-label="מספר שאלות במבחן">
              ${LENGTHS.map(([n, word]) => `<button class="mini" data-len="${n}" aria-pressed="${n === length}">${n} שאלות (${word})</button>`).join('')}
            </div>
          </div>
          <div class="ex-step">
            <h2>3. התאמות בזמן המבחן</h2>
            <p class="ex-fixed">${ICON.checkCircle}<span>בלי שעון ובלי לחץ זמן: עונים בקצב שלך</span></p>
            <label class="ex-pick"><input type="checkbox" id="helps" ${helps ? 'checked' : ''}><span class="ex-pick-name"><span>אפשרות לבקש רמז ובדיקת תשובה בכל שאלה</span></span></label>
          </div>
          <button class="btn primary ex-go" id="make" ${picked.size ? '' : 'disabled'}>${ICON.sparkle}<span>יצירת מבחן לדוגמה עכשיו</span></button>
        </section>
        <section class="split-b panel-card strong" aria-label="תצוגה מקדימה של המבחן">
          <div class="row-head">
            <div><span class="dict-label">${exam && exam.length ? 'מוכן לתרגול' : 'תצוגה מקדימה'}</span><h2>מבחן לדוגמה · ${esc(s.name)}</h2></div>
            ${exam && exam.length ? `<span class="badge info">${exam.length} שאלות</span>` : ''}
          </div>
          ${preview()}
        </section>
      </div>`;
    wire();
  };

  // the exam becomes a practice sheet like the teacher's, one question at a time
  const save = oneAtATime(async () => {
    if (made) return made;
    const now = Date.now(), d = new Date(now).toLocaleDateString('he-IL', { day: 'numeric', month: 'long' });
    made = await db.put('items', {
      id: db.uid(), type: 'sheet', kind: 'exam', subjectId: s.id, sample: true, helps, fromLesson: null,
      title: `מבחן לדוגמה – ${d}`, image: null, questions: exam.map(x => ({ id: qid(), q: x.q, a: '', src: x.from.id })),
      status: 'open', at: 0, createdAt: now, updatedAt: now,
    });
    return made;
  });

  const wire = () => {
    const $ = x => desk.querySelector(x);
    $('#back').onclick = () => go(`subject/${s.id}/exams`);
    desk.querySelectorAll('[data-pick]').forEach(c => c.onchange = () => { c.checked ? picked.add(c.dataset.pick) : picked.delete(c.dataset.pick); exam = null; draw(); });
    desk.querySelectorAll('[data-len]').forEach(b => b.onclick = () => { length = +b.dataset.len; if (exam) build(); draw(); });
    $('#helps').onchange = e => { helps = e.target.checked; if (made) { made.helps = helps; db.put('items', made); } };
    $('#make').onclick = () => { build(); draw(); };
    if ($('#again')) $('#again').onclick = () => { build(); draw(); };
    if ($('#later')) $('#later').onclick = async () => { await save(); draw(); speakQueue([{ text: 'המבחן נשמר בהכנה למבחן.', el: null }]); };
    if ($('#start')) $('#start').onclick = async () => go('sheet/' + (await save()).id);
    desk.querySelectorAll('[data-say-ex]').forEach(b => b.onclick = () => speakQueue([{ text: `שאלה ${+b.dataset.sayEx + 1}. ${exam[+b.dataset.sayEx].q}`, el: b.closest('.ex-row') }]));
    $('#readPage').onclick = () => speakQueue(exam && exam.length
      ? [{ text: `מבחן לדוגמה ב${s.name}, ${exam.length} שאלות.`, el: null }, ...exam.map((x, n) => ({ text: `שאלה ${n + 1}. ${x.q}`, el: desk.querySelectorAll('.ex-row')[n] }))]
      : [{ text: 'הפקת מבחן לדוגמה. בוחרים מאילו דפים לקחת שאלות, כמה שאלות, ולוחצים על יצירת מבחן לדוגמה.', el: null }]);
  };
  draw();
}
