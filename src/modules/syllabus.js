// A notebook's syllabus: the topics of the school year, each not started, in progress or covered.
// A topic is also the unit its lessons are grouped under (lesson.unit), so a lesson set to a topic
// counts there. Topics are typed, dictated, or read off a photo of the teacher's list, checked first.
//   subject.syllabus: [{ id, name, status: 'todo' | 'doing' | 'done' }]

import * as db from '../core/db.js';
import { ICON, esc, twoTap, record } from '../core/ui.js';
import { importImage, rotate } from '../items/scan.js';
import { readText } from '../core/ocr.js';

const STATUS = [['todo', 'עוד לא'], ['doing', 'באמצע'], ['done', 'כוסה']];
// lines on the teacher's page that are about the page, not topics: "שם המורה: …", "שנת הלימודים תשפ״ז"
const META = /:|שנת הלימודים|מורה|כיתה|^\d{4}$/;
// the list's own numbering goes: "1. ", "2 " (the reader sometimes drops the dot), "א) ", "• "
const tidy = line => line.replace(/^[\s•·*–-]*(\d{1,2}\s*[.):\]-]?|[א-ת][.)\]])\s+/, '').replace(/^[•·*–-]\s*/, '').trim();
const lessonsWord = n => n === 1 ? 'שיעור אחד' : `${n} שיעורים`;

export function mount(el, s, lessons, { lang = 'he', onChange = () => {} } = {}) {
  let review = null;  // the photo being checked: { image, lines: [{ text, on }] | null, note }
  const list = () => s.syllabus ||= [];
  const persist = () => db.put('subjects', s);
  const has = name => list().some(t => t.name === name);
  const add = names => {
    for (const name of names.map(n => n.trim()).filter(Boolean)) if (!has(name)) list().push({ id: db.uid(), name, status: 'todo' });
  };

  const row = (t, i) => {
    const k = lessons.filter(l => l.unit === t.name).length;
    return `
      <li class="syl-row ${t.status}" data-topic="${t.id}">
        <span class="syl-n">${i + 1}</span>
        <input class="syl-name" value="${esc(t.name)}" aria-label="שם הנושא" data-no-voice>
        ${k ? `<span class="syl-count">${lessonsWord(k)}</span>` : ''}
        <div class="syl-status" role="radiogroup" aria-label="מצב הנושא ${esc(t.name)}">${STATUS.map(([v, label]) =>
          `<button role="radio" data-status="${v}" aria-checked="${t.status === v}">${label}</button>`).join('')}</div>
        <button class="icon-btn" data-move="-1" aria-label="למעלה" ${i === 0 ? 'disabled' : ''}>${ICON.up}</button>
        <button class="icon-btn" data-move="1" aria-label="למטה" ${i === list().length - 1 ? 'disabled' : ''}>${ICON.down}</button>
        <button class="icon-btn danger" data-del aria-label="מחיקת הנושא">${ICON.trash}</button>
      </li>`;
  };
  const listHTML = () => {
    const n = list().length, done = list().filter(t => t.status === 'done').length, doing = list().filter(t => t.status === 'doing').length;
    return `
      <section class="syl-card" aria-labelledby="sylTitle">
        <header class="syl-head">
          <div class="syl-sum">
            <h2 id="sylTitle">סילבוס לשנה</h2>
            ${n ? `<p><span>${done} מתוך ${n} נושאים כוסו</span>${doing ? ` <span class="warn">${doing} באמצע</span>` : ''}</p>
              <div class="syl-bar" role="progressbar" aria-label="נושאים שכוסו" aria-valuemin="0" aria-valuemax="${n}" aria-valuenow="${done}">
                <span class="done" style="width:${100 * done / n}%"></span><span class="doing" style="width:${100 * doing / n}%"></span></div>`
              : '<p>הנושאים שצריך ללמוד השנה. מקלידים, מכתיבים או מצלמים את הדף של המורה.</p>'}
          </div>
          <div class="syl-acts">
            <button class="btn soft" id="sylAdd">${ICON.mic}<span>הוספת נושאים</span></button>
            <label class="btn soft">${ICON.camera}<span>צילום הסילבוס</span><input type="file" accept="image/*" hidden data-syl-photo></label>
          </div>
        </header>
        ${n ? `<ol class="syl-list">${list().map(row).join('')}</ol>` : ''}
        <div class="syl-new">
          <div class="field-box"><input id="sylNew" placeholder="נושא חדש" aria-label="נושא חדש" autocomplete="off"></div>
          <button class="btn soft" data-record="sylNew">${ICON.mic}<span>הכתבה</span></button>
          <button class="btn primary" id="sylPut">הוספה</button>
        </div>
        <p class="field-note" id="sylNew-note" aria-live="polite"></p>
      </section>`;
  };
  const picked = () => review.lines ? review.lines.filter(x => x.on && x.text.trim()).length : 0;
  const takeLabel = () => { const k = picked(); return `${ICON.check}<span>${k === 1 ? 'הוספת נושא אחד לסילבוס' : `הוספת ${k} נושאים לסילבוס`}</span>`; };
  const reviewHTML = () => `
    <section class="syl-card syl-review" aria-labelledby="sylCheck">
      <header><h2 id="sylCheck">בדיקת הנושאים שזוהו</h2><p class="syl-hint">מסמנים את מה שנכנס לסילבוס. אפשר לתקן כל שורה.</p></header>
      <div class="syl-cols">
        <section class="ocr-src" aria-label="הדף המצולם">
          <div class="ocr-bar"><h3>${review.lines ? `זוהו ${review.lines.length} שורות` : 'קוראת את הדף…'}</h3><span class="grow"></span>
            <button class="icon-btn" data-zoom aria-pressed="false" aria-label="הגדלת התמונה">${ICON.search}</button>
            <button class="mini" data-turn ${review.lines ? '' : 'disabled'}>סיבוב</button>
          </div>
          <div class="ocr-img"><img src="${review.image}" alt="דף הסילבוס המצולם"></div>
        </section>
        <section class="syl-lines" aria-label="השורות שזוהו">
          ${review.lines ? review.lines.map((x, i) => `
            <div class="syl-line ${x.on ? 'on' : ''}">
              <input type="checkbox" data-on="${i}" ${x.on ? 'checked' : ''} aria-label="להכניס לסילבוס">
              <input class="syl-name" data-text="${i}" value="${esc(x.text)}" aria-label="נושא" data-no-voice>
              <button class="icon-btn danger" data-drop="${i}" aria-label="הסרת השורה">${ICON.trash}</button>
            </div>`).join('') : ''}
          <p class="syl-note" aria-live="polite">${esc(review.note || '')}</p>
        </section>
      </div>
      <footer class="syl-foot">
        <label class="btn soft">${ICON.camera}<span>צילום מחדש</span><input type="file" accept="image/*" hidden data-syl-photo></label>
        <button class="btn soft" id="sylCancel">ביטול</button>
        <span class="grow"></span>
        <button class="btn primary" id="sylTake" ${picked() ? '' : 'disabled'}>${takeLabel()}</button>
      </footer>
    </section>`;

  // reading happens on the iPad (core/ocr.js); the first time it downloads the reader
  const read = async () => {
    const at = review;
    try {
      const { text } = await readText(at.image, { lang, onProgress: p => { const n = el.querySelector('.syl-note'); if (n) n.textContent = `קוראת את הדף… ${Math.round(p * 100)}%`; } });
      if (review !== at) return;
      const lines = text.split('\n').map(l => l.trim()).filter(l => l.length > 1);
      review.lines = lines.map(raw => { const t = tidy(raw); return { text: t, on: !META.test(raw) && t.length > 2 && !has(t) }; });
      review.note = lines.length ? '' : 'לא מצאתי טקסט בדף. אפשר לצלם שוב, קרוב יותר ובאור טוב.';
    } catch (e) {
      if (review !== at) return;
      review.lines = [];
      review.note = navigator.onLine ? 'קריאת הדף לא הצליחה. אפשר לצלם שוב.' : 'אין חיבור לאינטרנט. קורא הטקסט צריך אינטרנט עד שהוא נשמר באייפד. נסי שוב כשיש חיבור.';
    }
    draw();
  };
  const photo = async file => {
    if (!file) return;
    try { review = { image: await importImage(file), lines: null, note: 'מכינה את קורא הטקסט… בפעם הראשונה זה לוקח קצת זמן.' }; }
    catch (e) { return; }
    draw();
    el.querySelector('.syl-review').scrollIntoView({ behavior: 'smooth', block: 'start' });
    read();
  };

  const draw = () => { el.innerHTML = review ? reviewHTML() : listHTML(); wire(); };
  const wire = () => {
    el.querySelectorAll('[data-syl-photo]').forEach(i => i.onchange = () => photo(i.files[0]));
    if (review) return wireReview();
    const input = el.querySelector('#sylNew');
    // a pasted list adds one topic per line
    const put = () => { add(input.value.split('\n')); input.value = ''; persist(); draw(); onChange(); el.querySelector('#sylNew').focus(); };
    el.querySelector('#sylPut').onclick = () => { if (input.value.trim()) put(); else input.focus(); };
    input.addEventListener('keydown', e => { if (e.key === 'Enter' && input.value.trim()) { e.preventDefault(); put(); } });
    input.addEventListener('paste', e => {
      const text = e.clipboardData?.getData('text') || '';
      if (text.includes('\n')) { e.preventDefault(); add(text.split('\n').map(tidy)); persist(); draw(); onChange(); }
    });
    el.querySelector('#sylAdd').onclick = () => { input.scrollIntoView({ block: 'center' }); record('sylNew'); };
    el.querySelectorAll('.syl-row').forEach(r => {
      const t = list().find(x => x.id === r.dataset.topic), i = list().indexOf(t);
      // renaming a topic renames the unit of its lessons too
      r.querySelector('.syl-name').onchange = async e => {
        const name = e.target.value.trim(), old = t.name;
        if (!name || has(name)) { e.target.value = old; return; }
        t.name = name;
        for (const l of lessons.filter(v => v.unit === old)) { l.unit = name; await db.put('lessons', l); }
        await persist(); onChange();
      };
      r.querySelectorAll('[data-status]').forEach(b => b.onclick = () => { t.status = b.dataset.status; persist(); draw(); });
      r.querySelectorAll('[data-move]').forEach(b => b.onclick = () => {
        const j = i + Number(b.dataset.move);
        [list()[i], list()[j]] = [list()[j], list()[i]];
        persist(); draw();
      });
      twoTap(r.querySelector('[data-del]'), 'למחוק?', () => { s.syllabus = list().filter(x => x !== t); persist(); draw(); onChange(); });
    });
  };
  const wireReview = () => {
    const take = el.querySelector('#sylTake');
    const recount = () => { take.innerHTML = takeLabel(); take.disabled = !picked(); };
    el.querySelectorAll('[data-on]').forEach(c => c.onchange = () => { review.lines[c.dataset.on].on = c.checked; c.closest('.syl-line').classList.toggle('on', c.checked); recount(); });
    el.querySelectorAll('[data-text]').forEach(t => t.oninput = () => { review.lines[t.dataset.text].text = t.value; recount(); });
    el.querySelectorAll('[data-drop]').forEach(b => b.onclick = () => { review.lines.splice(+b.dataset.drop, 1); draw(); });
    const pic = el.querySelector('.ocr-img'), zoom = el.querySelector('[data-zoom]');
    zoom.onclick = () => zoom.setAttribute('aria-pressed', pic.classList.toggle('zoom'));
    // a page photographed sideways reads badly: turn it and read it again
    el.querySelector('[data-turn]').onclick = async () => {
      review = { image: await rotate(review.image), lines: null, note: 'קוראת שוב…' };
      draw(); read();
    };
    el.querySelector('#sylCancel').onclick = () => { review = null; draw(); };
    take.onclick = () => {
      add(review.lines.filter(x => x.on).map(x => x.text));
      review = null; persist(); draw(); onChange();
    };
  };
  draw();
}
