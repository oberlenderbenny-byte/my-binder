// A lesson: one or more notebook pages under a shared toolbar. A page takes typing, dictation
// and the pen on the same sheet; a scanned page is written on in the same way.
//   page:          { id, type: 'draw', title, paper, ratio, text, strokes } (see draw.js)
//   text block:    { id, type: 'text', title, text } (older lessons)
//   scanned page:  { id, type: 'scan', title, image, strokes, marks } (see scan.js)
// Each notebook has its paper: squared for maths, lined for the rest. Its pages and tools follow.

import { ICON, esc, twoTap, record } from '../core/ui.js';
import { speakQueue } from '../core/speech.js';
import * as scan from './scan.js';
import * as draw from './draw.js';

// a new lesson opens on one big page of the subject's paper
export const create = (paper = 'lines') => ({ blocks: [newPage(paper, 'b1')] });
const newPage = (paper, id = newId()) => ({ id, type: 'draw', paper, ratio: 1.3, text: '', strokes: [] });

export const toText = item => (item.state.blocks || []).filter(b => (b.type || 'text') === 'text' || b.type === 'draw')
  .map(b => (b.text || '').trim()).filter(Boolean).join('\n\n');

const newId = () => 'b' + Date.now().toString(36) + Math.random().toString(36).slice(2, 5);
const kindName = b => b.type === 'draw' ? 'דף ' + draw.paperName(b.paper) : b.type === 'scan' ? 'דף סרוק' : 'פסקה';
const titleOf = (b, i) => b.title || (b.type === 'text' && i === 0 ? 'עיקרי השיעור' : kindName(b));

export function mount(el, item, { save, name = '', paper = 'lines', lang = 'he' }) {
  let s = structuredClone(item.state);
  draw.resetHistory();
  s.blocks.forEach(b => { b.type ||= 'text'; });
  const observers = [], disposers = [];
  // with more than one page, they sit one behind the other under small tabs, like the
  // scanned worksheet and the squared page beside it; only the open one is shown
  let active = s.blocks[0]?.id, scanCtl = null;

  const card = (b, i) => `
    <section class="block-card ${b.type}" data-block="${b.id}">
      <div class="block-head">
        <div class="block-label">
          <input class="block-title" value="${esc(titleOf(b, i))}" aria-label="כותרת">
          ${b.type === 'draw' ? '<span class="draw-hint" aria-live="polite"></span>' : ''}
        </div>
        ${b.type === 'text' || b.type === 'draw' ? `<div class="block-actions">
          <button class="mini" data-listen="blk-${b.id}">${ICON.speaker}<span>הקראה</span></button>
          <button class="mini" data-record="blk-${b.id}">${ICON.mic}<span>הוספת קול</span></button>
        </div>` : ''}
      </div>
      ${b.type === 'scan' ? scan.toolsHTML() + scan.stageHTML()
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

  const render = () => {
    observers.splice(0).forEach(o => o.disconnect());
    disposers.splice(0).forEach(f => f());
    if (!s.blocks.some(b => b.id === active)) active = s.blocks[0]?.id;
    scanCtl = null;
    const open = s.blocks.find(b => b.id === active);
    draw.setWhitePaper(open?.type === 'scan' || !!el.dataset.paperTint);
    el.innerHTML = `
      ${s.blocks.some(b => b.type === 'draw' || b.type === 'scan') ? draw.toolbarHTML(paper, { lang }) : ''}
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
      const i = s.blocks.indexOf(b);
      if (b.id === active) active = (s.blocks[i + 1] || s.blocks[i - 1])?.id;
      s.blocks = s.blocks.filter(x => x !== b); save(s); render();
    };
    el.querySelectorAll('[data-del-tab]').forEach(x => twoTap(x, 'למחוק?', () => removePage(s.blocks.find(b => b.id === x.dataset.delTab))));
    s.blocks.forEach((b, i) => {
      const box = el.querySelector(`[data-block="${b.id}"]`);
      if (!box) return;
      box.querySelector('.block-title').addEventListener('input', e => {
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
      if (b.type === 'scan') {
        // the text read off the scan becomes a page of its own, right after it
        const toText = text => {
          const page = { ...newPage(paper), text, title: 'טקסט מ' + titleOf(b, i) };
          s.blocks.splice(s.blocks.indexOf(b) + 1, 0, page);
          active = page.id;
          save(s); render();
        };
        scanCtl = scan.mount(box, b, { save: () => save(s), name, lang, toText });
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
  const addDrawing = () => add(newPage(paper));
  // a scanned page goes first: the rest of the lesson is written around it
  const addScan = async file => {
    const block = { id: newId(), type: 'scan', image: await scan.importImage(file), strokes: [], marks: [] };
    number(block);
    s.blocks.unshift(block);
    active = block.id;
    save(s); render();
    el.querySelector(`[data-block="${block.id}"]`).scrollIntoView({ behavior: 'smooth', block: 'start' });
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
