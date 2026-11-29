// Class lessons: one lesson across the page, its toolbar, and saving as she writes.
// The other lessons are a menu and two arrows.

import * as db from '../../core/db.js';
import { state } from '../../core/state.js';
import { ICON, esc, sayLine, twoTap } from '../../core/ui.js';
import { setTips } from '../../core/owl.js';
import { speakQueue } from '../../core/speech.js';
import * as notebook from '../../items/notebook.js';
import * as draw from '../../items/draw.js';
import * as reading from '../../core/reading.js';
import { setDictContext } from '../../core/dict.js';
import * as sheets from '../sheets.js';
import * as sources from '../sources.js';
import * as recording from './recording.js';
import { paperOf, PAPER_NAME, langOf, fmtDate, soon, statusBadge, textIn, setTopic } from './common.js';

export async function lessonsTab(body, go, s, lessons, lessonId) {
  const items = await db.all('items');
  const pagesOf = id => items.filter(i => i.lessonId === id && i.type === 'notebook');
  const cur = lessons.find(l => l.id === lessonId) || lessons[0];
  setTips(cur
    ? ['הכל נשמר לבד בזמן שאת כותבת.', 'החיצים ליד שם השיעור עוברים לשיעור הקודם או הבא. כל השיעורים נמצאים ב"כל המחברת".', 'כשהדף מוכן, מקשיבים לו ולוחצים על "סיימתי את השיעור".', 'בתחילת השיעור אפשר ללחוץ על "הקלטה". כשהמורה אומרת משהו חשוב, לוחצים על "סימנית", ואחר כך קופצים אליו בהשמעה.']
    : ['לוחצים על "דף שיעור חדש" וכותבים או מכתיבים מה למדתם היום.']);
  if (!cur) {
    body.innerHTML = `<section class="soon-card">${sayLine('בכל שיעור פותחים דף חדש. אפשר לכתוב, להכתיב, ואחר כך להקשיב ולאשר.', 'p', 'why')}</section>`;
    return;
  }
  body.innerHTML = '<div id="sheet"></div>';
  // a lesson keeps its writing in one notebook page
  let page = pagesOf(cur.id)[0];
  if (!page) page = await db.put('items', { id: db.uid(), lessonId: cur.id, type: 'notebook', title: cur.name, state: notebook.create(paperOf(s)), createdAt: Date.now(), updatedAt: Date.now() });
  return lessonSheet(body.querySelector('#sheet'), go, s, cur, page, lessons);
}

function lessonSheet(el, go, s, l, page, lessons) {
  // the list is newest first: the earlier lesson is the next one in it
  const at = lessons.indexOf(l), earlier = lessons[at + 1], later = lessons[at - 1];
  const opt = x => `<button role="menuitem" data-go="lesson/${x.id}" ${x === l ? 'aria-current="true"' : ''}>
    <span class="grow">${esc(x.name)}</span>${x.status === 'approved' ? `<span class="st ok">${ICON.checkCircle}<span>גמור</span></span>` : `<span class="st warn">${ICON.working}<span>בעבודה</span></span>`}</button>`;
  el.innerHTML = `
    <article class="sheet" aria-label="${esc(l.name)}">
      <header class="sheet-head">
        <div class="lesson-nav">
          <button class="icon-btn" ${earlier ? `data-go="lesson/${earlier.id}"` : 'disabled'} aria-label="השיעור הקודם">${ICON.chev}</button>
          <div class="pop-wrap">
            <button class="lesson-pick" data-pop aria-haspopup="menu" aria-expanded="false" aria-controls="lessonMenu">
              <span class="lesson-pick-name"><span id="lessonTitle">${esc(l.name)}</span><span id="lessonTopic">${l.unit ? ` • ${esc(l.unit)}` : ''}</span></span>${ICON.chev}
            </button>
            <div class="lesson-menu pop-menu" id="lessonMenu" role="menu" hidden>
              ${lessons.map(opt).join('')}
              <div class="menu-sep"></div>
              <button role="menuitem" data-go="subject/${s.id}/contents">${ICON.notes}<span>כל השיעורים בכל המחברת</span></button>
            </div>
          </div>
          <button class="icon-btn" ${later ? `data-go="lesson/${later.id}"` : 'disabled'} aria-label="השיעור הבא">${ICON.chev}</button>
          <span id="statusBadge"></span>
          <span class="saved" id="saved" aria-live="polite"></span>
        </div>
        <div class="actions">
          <button class="act lead" id="readAll">${ICON.speaker}<span>הקראה</span></button>
          <button class="act" id="recNote" data-record-any><span class="rec">${ICON.mic}</span><span>כתיבה בקול</span></button>
          <button class="act" id="recLesson" aria-pressed="false" aria-label="הקלטת שיעור"><span class="rec">${ICON.recDot}</span><span>הקלטה</span></button>
          <button class="act" id="typeMode" aria-pressed="false" hidden>${draw.typeIcon()}<span>הקלדה</span></button>
          <span class="look-home" id="lookHome">${reading.picker(reading.readOf(s), s.name)}</span>
          <span class="act-sep" aria-hidden="true"></span>
          <div class="pop-wrap add-split">
            <button class="act" id="addDraw" aria-label="הוספת דף ${PAPER_NAME[paperOf(s)]}">${ICON.plus}<span>דף ${PAPER_NAME[paperOf(s)]}</span></button>
            <button class="act split-more" data-pop aria-haspopup="menu" aria-expanded="false" aria-controls="addMenu" aria-label="דפים מסוג אחר">${ICON.chev}</button>
            <div class="pop-menu add-menu" id="addMenu" role="menu" hidden>
              ${['grid', 'lines', 'plain'].filter(p => p !== paperOf(s)).map(p => `<button role="menuitem" data-add-paper="${p}"><span class="page-thumb paper-${p}" aria-hidden="true"></span><span>דף ${PAPER_NAME[p]}</span></button>`).join('')}
              <div class="menu-sep"></div>
              <label role="menuitem" class="menu-file" data-photo="page"><span class="page-thumb" aria-hidden="true">${ICON.camera}</span><span>צילום דף</span><input type="file" accept="image/*" capture="environment" hidden></label>
              <label role="menuitem" class="menu-file" data-photo="page"><span class="page-thumb" aria-hidden="true">${ICON.images}</span><span>דף מתוך התמונות</span><input type="file" accept="image/*" hidden></label>
              <label role="menuitem" class="menu-file" data-photo="text"><span class="page-thumb" aria-hidden="true">${ICON.notes}</span><span>צילום לטקסט</span><input type="file" accept="image/*" capture="environment" hidden></label>
              <label role="menuitem" class="menu-file" data-photo="text"><span class="page-thumb" aria-hidden="true">${ICON.images}</span><span>טקסט מתוך תמונה</span><input type="file" accept="image/*" hidden></label>
            </div>
          </div>
          <button class="icon-btn full-btn" id="full"></button>
          <div class="pop-wrap">
            <button class="icon-btn more-btn" data-pop aria-haspopup="menu" aria-expanded="false" aria-controls="moreMenu" aria-label="עוד אפשרויות לדף">⋯</button>
            <div class="more-menu pop-menu" id="moreMenu" role="menu" hidden>
              <label class="menu-field"><span class="muted-sm">שם השיעור</span><input class="title-input" id="lessonName" value="${esc(l.name)}"></label>
              ${(s.syllabus || []).length || l.unit ? `<label class="menu-field"><span class="muted-sm">הנושא של השיעור</span>
                <select class="title-input" id="lessonUnit"><option value="">בלי נושא</option>${[...new Set([...(s.syllabus || []).map(t => t.name), ...lessons.map(x => x.unit).filter(Boolean)])].map(u => `<option ${u === l.unit ? 'selected' : ''}>${esc(u)}</option>`).join('')}</select></label>` : ''}
              <div class="menu-sep"></div>
              <button role="menuitem" class="menu-ai" disabled>${ICON.owlAi}<span class="grow">סידור הדף</span>${soon}</button>
              <button role="menuitem" class="menu-ai" disabled>${ICON.owlAi}<span class="grow">סיכום השיעור</span>${soon}</button>
              <div class="menu-sep"></div>
              <button id="delLesson" class="menu-danger">מחיקת הדף</button>
            </div>
          </div>
        </div>
      </header>
      <div id="recBox"></div>
      <div id="pageBody"></div>
      <footer class="sheet-foot">
        <button class="btn soft" id="boostLesson">${ICON.books}<span>עוד הסברים על הנושא</span></button>
        <div class="group">
          <button class="btn soft" id="makeHomework">${ICON.quiz}<span>הכן תרגיל בית</span></button>
          <button class="btn" id="approve"></button>
        </div>
      </footer>
    </article>`;

  const savedEl = el.querySelector('#saved');
  const approveBtn = el.querySelector('#approve');
  const showStatus = () => {
    const ok = l.status === 'approved';
    approveBtn.className = 'btn ' + (ok ? 'approved' : 'primary');
    approveBtn.innerHTML = `${ICON.checkCircle}<span>${ok ? 'השיעור גמור' : 'סיימתי את השיעור'}</span>`;
    el.querySelector('#statusBadge').innerHTML = statusBadge(l);
  };
  showStatus();

  // full screen: only the page is left; the browser's own full screen too, where it has one
  const fullBtn = el.querySelector('#full');
  const root = document.documentElement;
  const showFull = on => {
    document.body.classList.toggle('focus', on);
    fullBtn.setAttribute('aria-pressed', on);
    fullBtn.ariaLabel = fullBtn.title = on ? 'יציאה ממסך מלא' : 'מסך מלא';
    fullBtn.innerHTML = on ? ICON.shrink : ICON.expand;
  };
  const nativeFull = () => document.fullscreenElement || document.webkitFullscreenElement;
  const setFull = on => {
    showFull(on);
    window.scrollTo(0, 0);
    try {
      if (on && !nativeFull()) (root.requestFullscreen || root.webkitRequestFullscreen)?.call(root)?.catch?.(() => {});
      if (!on && nativeFull()) (document.exitFullscreen || document.webkitExitFullscreen)?.call(document)?.catch?.(() => {});
    } catch (e) {}
  };
  showFull(false);
  fullBtn.onclick = () => setFull(!document.body.classList.contains('focus'));
  // leaving the browser's full screen (Esc, a swipe) leaves ours too
  const onNative = () => { if (!nativeFull() && document.body.classList.contains('focus')) showFull(false); };
  const onKey = e => { if (e.key === 'Escape' && document.body.classList.contains('focus')) setFull(false); };
  document.addEventListener('fullscreenchange', onNative);
  document.addEventListener('webkitfullscreenchange', onNative);
  document.addEventListener('keydown', onKey);

  // save at most every 600 ms while typing; any change sends an approved lesson back for approval
  let t = null, gone = false;
  const persist = () => {
    if (gone) return;  // a late save (a recording that just ended) must not bring a deleted page back
    clearTimeout(t);
    if (!savedEl.classList.contains('bad')) savedEl.textContent = 'שומרת…';
    if (l.status === 'approved') { l.status = 'draft'; showStatus(); }
    t = setTimeout(write, 600);
  };
  const offLeave = db.onLeave(() => { if (t) { clearTimeout(t); return write(); } });
  // the page and its lesson are written together; she sees whether it worked. Writes go out in order,
  // and "נשמר" shows only once the newest one is in: not while a later change still waits or is writing
  let last = 0;
  const write = async () => {
    t = null;
    const my = ++last;
    page.updatedAt = Date.now();
    try {
      await db.replaceSome({ items: [page], lessons: [l] });
      if (my === last && !t && savedEl.isConnected) { savedEl.textContent = 'נשמר'; savedEl.classList.remove('bad'); }
      window.dispatchEvent(new Event('save-ok'));
    } catch (e) {
      if (savedEl.isConnected) { savedEl.textContent = 'בעיה בשמירה'; savedEl.classList.add('bad'); }
    }
  };

  // letter size, spacing and paper colour belong to the notebook, and change while she looks
  const pageBody = el.querySelector('#pageBody'), look = reading.readOf(s);
  reading.apply(pageBody, look);
  // on a page with the pen, typing is one of the ways to write, beside reading and dictation up here;
  // the "Aa" settings then sit in the pen's toolbar, where typing was
  const typeBtn = el.querySelector('#typeMode'), lookHome = el.querySelector('#lookHome'), lookNode = lookHome.firstElementChild;
  const showType = () => typeBtn.setAttribute('aria-pressed', draw.penTool() === 'type');
  const placeTools = box => {
    const slot = box.querySelector('[data-look-slot]');
    (slot || lookHome).append(lookNode);
    typeBtn.hidden = !slot;
    showType();
  };
  typeBtn.onclick = () => draw.setTool('type');
  const offPen = draw.onPen(showType);
  const ctl = notebook.mount(pageBody, page, { save: st => { page.state = st; persist(); }, name: l.name, paper: paperOf(s), lang: langOf(s), onRender: placeTools });
  el.querySelector('#lessonUnit')?.addEventListener('change', async e => {
    await setTopic(s, l, e.target.value);
    el.querySelector('#lessonTopic').textContent = l.unit ? ` • ${l.unit}` : '';
  });
  el.querySelector('#lessonName').addEventListener('input', e => {
    l.name = e.target.value.trim() || `שיעור ${fmtDate(l.createdAt)}`;
    el.querySelector('#lessonTitle').textContent = l.name;
    persist();
  });
  const offLook = reading.bindPicker(el, look, r => {
    s.read = { ...r };
    db.put('subjects', s);
    reading.apply(pageBody, r);
    ctl.restyle();
  });
  // the dictionary takes its examples from this page and saves words to this notebook
  setDictContext({
    text: () => textIn(page.state?.blocks || []),
    saved: () => s.glossary || [],
    save: async w => {
      s.glossary = [...(s.glossary || []).filter(x => x.word !== w.word), { ...w, lesson: l.name }];
      await db.put('subjects', s);
    },
  });
  el.querySelector('#readAll').onclick = () => ctl.readAloud();
  el.querySelector('#addDraw').onclick = () => ctl.addDrawing();
  el.querySelectorAll('[data-add-paper]').forEach(b => b.onclick = () => ctl.addDrawing(b.dataset.addPaper));
  // a photo page, or a photo read straight into text; from the camera or the photos, the same either way
  el.querySelectorAll('[data-photo]').forEach(item => {
    const toText = item.dataset.photo === 'text', input = item.querySelector('input');
    input.onchange = async () => {
      const f = input.files[0];
      input.value = '';
      if (!f) return;
      savedEl.textContent = 'טוען את הדף…';
      try { await ctl.addScan(f, { toText }); } catch (e) { savedEl.textContent = 'לא הצלחתי לפתוח את התמונה. נסי תמונה אחרת.'; }
    };
  });
  el.querySelector('#recNote').onclick = () => ctl.dictate();
  const offRec = recording.mount(el.querySelector('#recBox'), l, { button: el.querySelector('#recLesson') });
  twoTap(el.querySelector('#delLesson'), 'בטוח? לוחצים שוב למחיקה', async () => {
    gone = true; clearTimeout(t); t = null;
    await db.deleteLesson(l.id);
    go(later || earlier ? 'lesson/' + (later || earlier).id : 'subject/' + s.id + '/contents');
  });
  // homework from this lesson: a sheet that remembers where it came from, for the teacher's questions
  el.querySelector('#boostLesson').onclick = () => sources.openBoost(s, sources.topicOfLesson(s, l), go);
  el.querySelector('#makeHomework').onclick = async () => go('sheet/' + (await sheets.create(s, 'homework', { fromLesson: l, title: 'תרגיל בית – ' + l.name })).id);
  approveBtn.onclick = async () => {
    l.status = l.status === 'approved' ? 'draft' : 'approved';
    if (l.status === 'approved') l.approvedAt = Date.now();
    showStatus();
    await db.put('lessons', l);
    if (l.status === 'approved' && state.prefs.auto) speakQueue([{ text: 'השיעור גמור ונשמר בקלסר.', el: approveBtn }]);
  };

  // flush a pending save when leaving the page
  return () => {
    document.removeEventListener('fullscreenchange', onNative);
    document.removeEventListener('webkitfullscreenchange', onNative);
    document.removeEventListener('keydown', onKey);
    offLook();
    setDictContext(null);
    ctl.dispose();
    if (document.body.classList.contains('focus')) setFull(false);
    offLeave(); offPen(); offRec();
    if (t) { clearTimeout(t); write(); }
  };
}
