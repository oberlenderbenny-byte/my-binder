// A lesson: one or more notebook pages under a shared toolbar. A page takes typing, dictation
// and the pen on the same sheet; a scanned page is written on in the same way.
//   page:          { id, type: 'draw', title, paper, ratio, text, strokes } (see draw.js)
//   text block:    { id, type: 'text', title, text } (older lessons)
//   scanned page:  { id, type: 'scan', title, image, strokes, marks } (see scan.js)
// Each notebook has its paper: squared for maths, lined for the rest. Its pages and tools follow.

import { ICON, esc, twoTap, record, photoButtons } from '../core/ui.js';
import { isPdf, readPdf, PAGES } from '../core/pdf.js';
import { speakQueue, stopSpeaking, isSpeaking, onSpeaking, pieces } from '../core/speech.js';
import * as scan from './scan.js';
import * as draw from './draw.js';

// a new lesson opens on one big page of the subject's paper
export const create = (paper = 'lines') => ({ blocks: [newPage(paper, 'b1')] });
const newPage = (paper, id = newId()) => ({ id, type: 'draw', paper, ratio: 1.3, text: '', strokes: [] });

export const toText = item => (item.state.blocks || []).filter(b => (b.type || 'text') === 'text' || b.type === 'draw')
  .map(b => (b.text || '').trim()).filter(Boolean).join('\n\n');

const newId = () => 'b' + Date.now().toString(36) + Math.random().toString(36).slice(2, 5);
const kindName = b => b.type === 'draw' ? 'דף ' + draw.paperName(b.paper) : b.type === 'scan' ? 'דף מצולם' : 'פסקה';
const titleOf = (b, i) => b.title || (b.type === 'text' && i === 0 ? 'מה למדנו היום' : kindName(b));

export function mount(el, item, { save, name = '', paper = 'lines', lang = 'he', onRender = () => {} }) {
  let s = structuredClone(item.state);
  draw.resetHistory();
  s.blocks.forEach(b => { b.type ||= 'text'; });
  const observers = [], disposers = [];
  // with more than one page, they sit one behind the other under small tabs, like the
  // scanned worksheet and the squared page beside it; only the open one is shown
  let active = s.blocks[0]?.id, scanCtl = null;
  // the photographed page whose read-off text is open beside it, with marking on or off
  let reading = null, marking = false, listenNow = false;

  const lines = b => b.ocr.split('\n');
  const paras = b => b.ocr.split(/\n\s*\n/).filter(p => p.trim()).length;
  // the text read off a photographed page, beside the photo: fixed by typing, heard, and marked
  const ocrCard = (b, i) => `
    <section class="block-card scan ocr-view" data-block="${b.id}">
      <header class="ocr-head">
        <div class="grow">
          ${b.toText ? `<h2>צילום לטקסט</h2>
          <p class="sub">בודקים את הטקסט שזוהה ומתקנים מה שצריך. אחרי "הכנסה לדף" התמונה יורדת והטקסט נשאר בדף.</p>`
          : `<h2>דף מצולם — ${esc(titleOf(b, i))}</h2>
          <p class="sub">${b.at ? `צולם ב־${new Date(b.at).toLocaleDateString('he-IL', { day: 'numeric', month: 'numeric' })} • ` : ''}הטקסט זוהה: אפשר לתקן, להקשיב ולסמן</p>`}
        </div>
        <div class="ocr-acts">
          ${b.toText ? '<button class="btn soft" data-ocr-cancel>ביטול</button>' : `<button class="btn soft" data-ocr-back>חזרה לתמונה</button>
          ${photoButtons('צילום דף נוסף', 'data-ocr-more')}`}
          <button class="btn primary" data-ocr-save>${ICON.check}<span>${b.toText ? 'הכנסה לדף' : 'שמירה כדף שיעור'}</span></button>
        </div>
      </header>
      <div class="ocr-cols">
        <section class="ocr-src" aria-label="תמונת המקור">
          <div class="ocr-bar"><h3>תמונת המקור</h3><span class="grow"></span>
            <button class="icon-btn" data-ocr-zoom aria-pressed="false" aria-label="הגדלת התמונה">${ICON.search}</button>
            <button class="mini" data-ocr-turn>סיבוב</button>
          </div>
          <div class="ocr-img"><img src="${b.image}" alt="הדף המצולם"></div>
          <p class="ocr-status" aria-live="polite">${paras(b) === 1 ? 'זוהתה פסקה אחת' : `זוהו ${paras(b)} פסקאות`}${b.ocrSure < 70 ? ' • כדאי לבדוק: חלק מהמילים אולי זוהו לא נכון' : ''}</p>
        </section>
        <section class="ocr-txt" aria-label="הטקסט מהתמונה">
          <div class="ocr-bar"><h3>הטקסט מהתמונה</h3><span class="grow"></span>
            <button class="mini" data-ocr-listen aria-pressed="false">${ICON.speaker}<span>הקראת הדף</span></button>
            <button class="mini" data-ocr-mark aria-pressed="${marking}">${ICON.pen}<span>הדגשה</span></button>
          </div>
          ${marking
            ? `<p class="ocr-note">לוחצים על שורה כדי לסמן אותה. לחיצה נוספת מורידה את הסימון.</p>
               <div class="ocr-lines">${lines(b).map((t, n) => t.trim() ? `<button class="ocr-line" data-line="${n}" aria-pressed="${(b.ocrMarks || []).includes(t)}">${esc(t)}</button>` : '<span class="ocr-gap"></span>').join('')}</div>`
            : `<textarea class="block-text ocr-text" id="ocr-${b.id}" aria-label="הטקסט שזוהה">${esc(b.ocr)}</textarea>`}
        </section>
      </div>
    </section>`;

  const card = (b, i) => b.type === 'scan' && b.id === reading && b.ocr !== undefined ? ocrCard(b, i) : `
    <section class="block-card ${b.type}" data-block="${b.id}">
      ${b.type === 'draw' ? '' /* a drawing page is the paper itself, edge to edge, with no strip above it */ : `<div class="block-head">
        <div class="block-label">
          <input class="block-title" value="${esc(titleOf(b, i))}" aria-label="כותרת">
        </div>
      </div>`}
      ${b.type === 'scan' ? scan.toolsHTML(b.id) + scan.stageHTML()
        : b.type === 'draw' ? draw.sheetHTML(b)
        : `<textarea class="block-text paper-${paper}" id="blk-${b.id}" placeholder="${i === 0 ? 'מה למדנו היום? אפשר לכתוב או להכתיב' : 'עוד פסקה'}">${esc(b.text)}</textarea>
           <p class="field-note" id="blk-${b.id}-note" aria-live="polite"></p>`}
      ${b.type === 'draw' || s.blocks.length > 1 ? `<div class="block-tools">
        ${b.type === 'draw' ? `
          <button class="mini" data-taller>הגדלת הדף</button>
          <button class="mini" data-paper>דף ${draw.paperName(b.paper)}</button>
          <button class="mini" data-clear>ניקוי הציור</button>
          <span class="grow"></span>` : ''}
        ${s.blocks.length > 1 ? `
          <button class="mini" data-move="-1" ${i === 0 ? 'disabled' : ''}>הזזה ימינה</button>
          <button class="mini" data-move="1" ${i === s.blocks.length - 1 ? 'disabled' : ''}>הזזה שמאלה</button>
          <button class="mini danger" data-del>מחיקת הדף</button>` : ''}
      </div>` : ''}
    </section>`;

  const grow = ta => { ta.style.height = 'auto'; ta.style.height = ta.scrollHeight + 'px'; };

  const tabIcon = b => b.type === 'scan' ? ICON.camera : b.type === 'draw' ? ICON.noteAdd : ICON.notebook;
  const tabs = () => s.blocks.length < 2 ? '' : `
    <div class="page-tabs" role="tablist" aria-label="דפי השיעור">
      ${s.blocks.map((b, i) => `<div class="page-tab">
        <button role="tab" data-page-tab="${b.id}" aria-selected="${b.id === active}" ${b.id === active ? 'title="לחיצה נוספת משנה את השם"' : ''}>${tabIcon(b)}<span>${esc(titleOf(b, i))}</span></button>
        <button class="tab-x" data-del-tab="${b.id}" aria-label="מחיקת ${esc(titleOf(b, i))}">×</button>
      </div>`).join('')}
    </div>`;

  // a tap on the open tab turns its name into a box to rename it
  const renameTab = t => {
    if (t.querySelector('input')) return;
    const i = s.blocks.findIndex(x => x.id === t.dataset.pageTab), b = s.blocks[i];
    const span = t.querySelector('span');
    const input = Object.assign(document.createElement('input'), { className: 'tab-name', value: titleOf(b, i) });
    input.setAttribute('aria-label', 'שם הדף');
    input.setAttribute('data-no-voice', '');
    input.size = Math.max(6, input.value.length + 1);
    span.replaceWith(input);
    input.focus(); input.select();
    let done = false;
    const finish = keep => {
      if (done) return; done = true;
      if (keep) { const v = input.value.trim(); if (v) b.title = v; else delete b.title; save(s); }
      render();
    };
    input.addEventListener('click', e => e.stopPropagation());
    input.addEventListener('input', () => { input.size = Math.max(6, input.value.length + 1); });
    input.addEventListener('keydown', e => { if (e.key === 'Enter') finish(true); if (e.key === 'Escape') finish(false); });
    input.addEventListener('blur', () => finish(true));
  };

  const bindOcr = (box, b, i) => {
    const ta = box.querySelector('.ocr-text');
    if (ta) {
      if (lang === 'en') { ta.lang = 'en'; ta.dir = 'ltr'; }
      ta.addEventListener('input', () => { b.ocr = ta.value; save(s); });
    }
    // a photo taken only for its text goes away once the text is in; cancelling takes it away too
    const drop = () => { draw.forget(b); s.blocks = s.blocks.filter(x => x !== b); };
    if (b.toText) box.querySelector('[data-ocr-cancel]').onclick = () => { drop(); reading = null; save(s); render(); };
    else {
      box.querySelector('[data-ocr-back]').onclick = () => { reading = null; render(); };
      box.querySelectorAll('[data-ocr-more]').forEach(i => i.onchange = e => { const f = e.target.files[0]; if (f) { reading = null; addScan(f); } });
    }
    // the text becomes a page of its own right after the photo (or in its place), to keep writing in
    box.querySelector('[data-ocr-save]').onclick = () => {
      // on the lined page the lines follow one another, without the blank rows the reader puts between them
      const text = b.toText ? b.ocr.trim().replace(/\n\s*\n/g, '\n') : b.ocr.trim();
      const page = { ...newPage(paper), text, title: b.toText ? 'טקסט מצולם' : 'טקסט מ' + titleOf(b, i) };
      s.blocks.splice(s.blocks.indexOf(b) + 1, 0, page);
      if (b.toText) drop();
      reading = null; active = page.id;
      save(s); render();
    };
    // one button starts the reading from the top and stops it; it shows which it will do
    const listen = box.querySelector('[data-ocr-listen]');
    const show = on => {
      listen.setAttribute('aria-pressed', on);
      listen.innerHTML = on ? `${ICON.stopSq}<span>עצירת ההקראה</span>` : `${ICON.speaker}<span>הקראת הדף</span>`;
    };
    let mine = false;
    const off = onSpeaking(on => { if (!on && mine) { mine = false; show(false); label(); } });
    // leaving the text (back to the photo, saving, another page) ends its reading
    disposers.push(() => { off(); if (mine) stopSpeaking(); });
    // text she selected is read alone; otherwise the whole page
    const picked = () => ta && ta.selectionEnd > ta.selectionStart ? ta.value.slice(ta.selectionStart, ta.selectionEnd).trim() : '';
    const label = () => { if (!mine) listen.querySelector('span').textContent = picked() ? 'הקראת הסימון' : 'הקראת הדף'; };
    if (ta) ['select', 'pointerup', 'keyup', 'blur'].forEach(ev => ta.addEventListener(ev, () => setTimeout(label)));
    listen.onclick = () => {
      if (mine && isSpeaking()) return stopSpeaking();
      const rows = [...box.querySelectorAll('.ocr-line')];
      const text = picked() || (ta ? ta.value : b.ocr).trim();
      speakQueue(rows.length ? rows.map(r => ({ text: r.textContent, el: r }))
        : text ? pieces(text).map(t => ({ text: t, el: ta })) : [{ text: 'אין טקסט.', el: ta }]);
      mine = isSpeaking();
      show(mine);
    };
    box.querySelector('[data-ocr-mark]').onclick = () => { marking = !marking; render(); };
    // "read the page" on the photo opens its text and starts reading it at once
    if (listenNow) { listenNow = false; listen.click(); }
    box.querySelectorAll('.ocr-line').forEach(r => r.onclick = () => {
      const t = lines(b)[r.dataset.line], set = new Set(b.ocrMarks || []);
      set.has(t) ? set.delete(t) : set.add(t);
      b.ocrMarks = [...set]; save(s);
      r.setAttribute('aria-pressed', set.has(t));
      // and the line she tapped is read to her
      speakQueue([{ text: r.textContent, el: r }]);
    });
    const pic = box.querySelector('.ocr-img'), zoom = box.querySelector('[data-ocr-zoom]');
    zoom.onclick = () => zoom.setAttribute('aria-pressed', pic.classList.toggle('zoom'));
    // turning the photo would move what was written on it, so like on the page itself it only turns while clean
    const turn = box.querySelector('[data-ocr-turn]'), status = box.querySelector('.ocr-status');
    turn.onclick = async () => {
      if (b.strokes.length || b.marks.length) { status.textContent = 'אפשר לסובב רק דף שעוד לא כתבו עליו.'; return; }
      turn.disabled = true;
      b.image = await scan.rotate(b.image);
      if (b.original) b.original = await scan.rotate(b.original);
      save(s); render();
    };
  };

  const render = () => {
    observers.splice(0).forEach(o => o.disconnect());
    disposers.splice(0).forEach(f => f());
    if (!s.blocks.some(b => b.id === active)) active = s.blocks[0]?.id;
    scanCtl = null;
    const open = s.blocks.find(b => b.id === active);
    draw.setWhitePaper(open?.type === 'scan' || !!el.dataset.paperTint);
    el.innerHTML = `
      ${s.blocks.some(b => b.type === 'draw' || b.type === 'scan') && open?.id !== reading ? draw.toolbarHTML(paper, { lang }) : ''}
      ${tabs()}
      <div class="page">
        ${s.blocks.map((b, i) => b.id === active ? card(b, i) : '').join('')}
        <div class="page-add"><button class="mini" id="addDraw2">+ דף ${draw.paperName(paper)} נוסף</button></div>
      </div>`;
    const tb = el.querySelector('.page-tools');
    if (tb) draw.bindToolbar(tb, paper);
    // an English notebook is written left to right; dictation listens in English there too
    if (lang === 'en') el.querySelectorAll('.draw-wrap, .scan-marks, .block-text').forEach(x => { x.lang = 'en'; x.dir = 'ltr'; });
    el.querySelectorAll('[data-page-tab]').forEach(t => t.onclick = () => {
      if (t.dataset.pageTab !== active) { active = t.dataset.pageTab; return render(); }
      renameTab(t);
    });
    // deleting from the tab asks once more, like the delete button under the page
    const removePage = b => {
      draw.forget(b);
      const i = s.blocks.indexOf(b);
      if (b.id === active) active = (s.blocks[i + 1] || s.blocks[i - 1])?.id;
      s.blocks = s.blocks.filter(x => x !== b); save(s); render();
    };
    el.querySelectorAll('[data-del-tab]').forEach(x => twoTap(x, 'למחוק?', () => removePage(s.blocks.find(b => b.id === x.dataset.delTab))));
    s.blocks.forEach((b, i) => {
      const box = el.querySelector(`[data-block="${b.id}"]`);
      if (!box) return;
      box.querySelector('.block-title')?.addEventListener('input', e => {
        b.title = e.target.value.trim(); save(s);
        const tab = el.querySelector(`[data-page-tab="${b.id}"] span`);
        if (tab) tab.textContent = titleOf(b, i);
      });
      box.querySelectorAll('[data-move]').forEach(btn => btn.onclick = () => {
        const j = i + Number(btn.dataset.move);
        [s.blocks[i], s.blocks[j]] = [s.blocks[j], s.blocks[i]];
        save(s); render();
      });
      const del = box.querySelector('[data-del]');
      if (del) twoTap(del, 'בטוח?', () => removePage(b));
      if (b.type === 'scan' && box.classList.contains('ocr-view')) bindOcr(box, b, i);
      else if (b.type === 'scan') {
        scanCtl = scan.mount(box, b, { save: () => save(s), name, lang, onRead: ({ listen = false } = {}) => { reading = b.id; marking = false; listenNow = listen; render(); } });
        disposers.push(scanCtl.dispose);
      }
      else if (b.type === 'draw') {
        b.paper ||= 'plain';
        const pg = draw.mount(box, b, { save: () => save(s) });
        disposers.push(pg.dispose);
        box.querySelector('[data-taller]').onclick = pg.taller;
        box.querySelector('[data-paper]').onclick = () => { b.paper = draw.nextPaper(b.paper); save(s); render(); };
        twoTap(box.querySelector('[data-clear]'), 'בטוח?', pg.clear);
      }
      else {
        const ta = box.querySelector('textarea');
        requestAnimationFrame(() => grow(ta));
        ta.addEventListener('input', () => { b.text = ta.value; grow(ta); save(s); });
      }
    });
    el.querySelector('#addDraw2').onclick = () => addDrawing();
    onRender(el);
  };

  // a second page of the same kind is numbered: "דף משובץ 1", "דף משובץ 2" and on
  const number = block => {
    if (block.title) return;
    const base = kindName(block);
    const same = s.blocks.filter(x => x !== block && (x.title || kindName(x)).startsWith(base));
    if (!same.length) return;
    const nums = same.map(x => +((x.title || '').match(/ (\d+)$/)?.[1] || 0));
    const first = same.find(x => !x.title);
    if (first) first.title = base + ' ' + (Math.max(0, ...nums) + 1), nums.push(Math.max(0, ...nums) + 1);
    block.title = base + ' ' + (Math.max(0, ...nums) + 1);
  };
  const add = block => {
    number(block);
    s.blocks.push(block);
    active = block.id;
    save(s); render();
    const box = el.querySelector(`[data-block="${block.id}"]`);
    box.scrollIntoView({ behavior: 'smooth', block: 'center' });
    if (block.type !== 'scan') box.querySelector('textarea').focus({ preventScroll: true });
  };
  // dictation goes into the page that is open: its writing, or a text box on a scanned page
  const dictate = () => {
    const open = s.blocks.find(b => b.id === active);
    if (!open) return;
    if (open.type === 'scan' && scanCtl) return record(scanCtl.addTextBox());
    const box = el.querySelector(`[data-block="${open.id}"] textarea`);
    if (box) record(box.id);
  };
  const addDrawing = (kind = paper) => add(newPage(kind));
  // a scanned page goes first: the rest of the lesson is written around it
  // toText: the photo is only for its text, which is read at once and checked before it goes into the page
  // a PDF: each of its pages becomes a photographed page, in order, with its own text when it has some
  const addPdf = async (file, say) => {
    const { pages, total } = await readPdf(file, { say: (i, n) => say(n > 1 ? `פותחת את ה־PDF… עמוד ${i} מתוך ${n}` : 'פותחת את ה־PDF…') });
    const made = pages.map(p => ({ id: newId(), type: 'scan', at: Date.now(), image: p.image, strokes: [], marks: [], ...(p.text && { ocr: p.text, ocrSure: 100, ocrMarks: [], fromPdf: true }) }));
    made.forEach(number);
    s.blocks.unshift(...made);
    active = made[0]?.id;
    save(s); render();
    el.querySelector(`[data-block="${active}"]`)?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    say(total > PAGES ? `נכנסו ${PAGES} העמודים הראשונים מתוך ${total}.` : '');
  };
  const addScan = async (file, { toText = false, say = () => {} } = {}) => {
    if (isPdf(file)) return addPdf(file, say);
    const block = { id: newId(), type: 'scan', at: Date.now(), image: await scan.importImage(file), strokes: [], marks: [], ...(toText && { toText }) };
    number(block);
    s.blocks.unshift(block);
    active = block.id;
    save(s); render();
    const box = el.querySelector(`[data-block="${block.id}"]`);
    box.scrollIntoView({ behavior: 'smooth', block: 'start' });
    if (toText) box.querySelector('[data-ocr]')?.click();
  };

  render();

  return {
    getState: () => s,
    setState: next => { s = structuredClone(next); render(); },
    dictate, addDrawing, addScan,
    // the reading settings changed (size, spacing, paper colour)
    restyle: () => { draw.setWhitePaper(s.blocks.find(b => b.id === active)?.type === 'scan' || !!el.dataset.paperTint); draw.redrawAll(); },
    dispose: () => { observers.splice(0).forEach(o => o.disconnect()); disposers.splice(0).forEach(f => f()); draw.setWhitePaper(false); },
    readAloud: () => speakQueue([...el.querySelectorAll('textarea')]
      .filter(t => t.value.trim()).map(t => ({ text: t.value.trim(), el: t }))),
  };
}
