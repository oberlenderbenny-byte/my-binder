// A notebook page: lined, squared or plain paper that takes typing and the pen on the same sheet.
// One toolbar serves the whole lesson. Typing is a tool like the pencil, and the Apple Pencil
// always draws, even while typing is on. Maths subjects get a ruler, a protractor, a compass and
// axes; other subjects get a highlighter.
//   page block: { id, type: 'draw', title, paper, ratio, text, strokes: [...] }
//   stroke: { t, c, w, a?, erase?, pts: [x, y, ...] }      freehand (pencil, highlighter, eraser)
//   shape:  { t, kind: 'line', x1, y1, x2, y2, c, w }
//           { t, kind: 'circle', x, y, r, c, w }
//           { t, kind: 'angle', x, y, ax, ay, bx, by, c }    vertex, a point on each arm
//           { t, kind: 'axes', x, y }
// Positions, the text size and the paper's lines are all shares of the page's width, so text and
// drawing stay together when the page is shown larger (full screen) or smaller (iPad portrait).

import { ICON, esc } from '../core/ui.js';
import { state, save as saveState } from '../core/state.js';
import { toggleCalc, calcOpen } from '../core/calc.js';
import { toggleDict, dictOpen, dictMode, setDictMode, DICTS } from '../core/dict.js';

export const LINE = 0.045;   // one written line, as a share of the page's width
export const SQ = LINE / 2;  // one square of squared paper: two squares to a line, as in a maths notebook
export const PAPERS = [['lines', 'שורות'], ['grid', 'משובץ'], ['plain', 'חלק']];
export const paperName = p => (PAPERS.find(x => x[0] === p) || PAPERS[2])[1];
const INKS = ['#C1C1FF', '#F1F5F9', '#FBBF24', '#34D399', '#FB7185'];
// the same inks on white paper (a scanned page): light colours would vanish there, so each has a dark twin
const ON_WHITE = { '#C1C1FF': '#4338CA', '#F1F5F9': '#111827', '#FBBF24': '#B45309', '#34D399': '#047857', '#FB7185': '#DC2626' };
const TOOLS = {
  type: ['הקלדה', '<rect x="2" y="6" width="20" height="12" rx="2"/><path d="M6 10h0M10 10h0M14 10h0M18 10h0M7 14h10"/>'],
  pencil: ['עיפרון', '<path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L8 18l-4 1 1-4z"/>'],
  marker: ['מרקר', '<path d="m9 15 6-6 4 4-6 6H9z"/><path d="M3 21h8"/>'],
  eraser: ['מחק', '<path d="m7 21-4-4 10-10 7 7-7 7z"/><path d="M7 21h14"/>'],
  compass: ['מחוגה', '<circle cx="12" cy="4" r="1.5"/><path d="M11 5 6 20M13 5l5 15M8 14h8"/>'],
  axes: ['צירים', '<path d="M12 21V3M3 12h18M12 3l-2 2M12 3l2 2M21 12l-2-2M21 12l-2 2"/>'],
};
// the measuring tools share one button; its menu picks which one it is
const RULERS = {
  ruler: ['סרגל ישר', '<rect x="4" y="12" width="56" height="16" rx="3"/><path d="M14 12v7M23 12v5M32 12v9M41 12v5M50 12v7"/>'],
  protractor: ['מד זווית', '<path d="M8 32a24 24 0 0 1 48 0z"/><path d="M20 32a12 12 0 0 1 24 0" opacity=".6"/><path d="M32 8v6M17 14l4 4M47 14l-4 4"/>'],
  tri: ['משולש', '<path d="M32 5 56 35H8z"/><path d="M32 16 43 30H21z" opacity=".55"/>'],
  rtri: ['משולש ישר זווית', '<path d="M12 6v28h40z"/><path d="M12 26h8v8" opacity=".7"/>'],
};
const SETS = {
  grid: { write: ['type', 'eraser', 'marker', 'pencil'], rulers: ['ruler', 'protractor', 'tri', 'rtri'], extra: ['compass', 'axes'], calc: true },
  lines: { write: ['type', 'eraser', 'marker', 'pencil'], rulers: ['ruler'], extra: [], calc: false },
};
// a pencil comes in lead sizes, as mechanical pencils do: 0.3, 0.5, 0.7 and 0.9 mm on an A4-wide page,
// drawn a little bolder than true size so the thin ones still read on the screen
const LEADS = ['0.3', '0.5', '0.7', '0.9'];
const WIDTHS = { pencil: LEADS.map(mm => +(mm * 1.4 / 210).toFixed(4)), marker: [0.015, 0.022, 0.03, 0.04], eraser: [0.012, 0.025, 0.045, 0.07] };
const widthOf = tool => WIDTHS[tool]?.[pen.wi] ?? WIDTHS.pencil[pen.wi];
const HINTS = {
  type: 'מקלידים או מכתיבים על הדף. עט של אייפד כותב גם במצב הזה.',
  pencil: 'כותבים ומשרטטים חופשי.',
  marker: 'מסמנים כמו במרקר זוהר.',
  eraser: 'מעבירים על מה שרוצים למחוק.',
  ruler: 'מותחים קו ישר. במשבצות, הקצוות נצמדים לפינות המשבצות.',
  protractor: 'מותחים את הזרוע הראשונה מהקודקוד, ואחר כך את הזרוע השנייה.',
  tri: 'מותחים צלע אחת, והמשולש נבנה עליה עם שלוש צלעות שוות.',
  rtri: 'לוחצים בפינה של הזווית הישרה ומותחים אל הפינה שמולה.',
  compass: 'לוחצים במרכז ומותחים עד שהעיגול בגודל הנכון.',
  axes: 'לוחצים במקום שבו תהיה ראשית הצירים.',
};
const toolSvg = d => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${d}</svg>`;
const CARET = '<svg class="caret" viewBox="0 0 24 24" aria-hidden="true"><path d="m7 10 5 5 5-5z" fill="currentColor"/></svg>';
// a stroke drawn at the chosen thickness, for the width button and its menu
const widthSvg = i => `<svg class="wsample" viewBox="0 0 64 40" aria-hidden="true"><path d="M6 28c10-14 18-14 26-4s16 10 26-6" fill="none" stroke="currentColor" stroke-linecap="round" stroke-width="${2 + i * 2}"/></svg>`;
const LEVELS = { marker: ['דק', 'בינוני', 'עבה', 'עבה מאוד'], eraser: ['קטן', 'בינוני', 'גדול', 'גדול מאוד'] };
const rulerSvg = d => `<svg viewBox="0 0 64 40" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round" aria-hidden="true">${d}</svg>`;

// one pen for the lesson, one undo list across its pages
const pen = { tool: 'type', ruler: 'ruler', c: INKS[0], wi: 1 };
const sheets = new Set();
const history = [], redos = [];  // each step: { b, undo, redo }, b being the page it changed
const redrawers = new Map();  // page → its current redraw, so undo still works after the page is redrawn
let toolbar = null;
export const resetHistory = () => { history.length = 0; redos.length = 0; };
// a new step clears what could be done again, as in any editor
const record = step => { history.push(step); redos.length = 0; markToolbar(); };
// a page that was deleted takes its steps with it, so undo never spends a tap on it
export const forget = b => { for (const list of [history, redos]) for (let i = list.length - 1; i >= 0; i--) if (list[i].b === b) list.splice(i, 1); markToolbar(); };
const markAll = () => { markToolbar(); sheets.forEach(f => f()); };
let onWhite = false;
let inkMap = null;  // on a light paper the strokes are drawn in their dark twins

// ---------- for the scanned page, which writes with the same pen ----------
// once the Pencil has written on this iPad, only the Pencil draws: a hand resting on the page,
// even before the first stroke on a new page, is ignored. Remembered across pages and days.
export function penSeen(e) {
  if (e.pointerType === 'pen') { if (!state.prefs.pencil) { state.prefs.pencil = true; saveState(); } return 'pen'; }
  return e.pointerType === 'touch' && state.prefs.pencil ? 'palm' : '';
}
export const onPen = fn => { sheets.add(fn); return () => sheets.delete(fn); };
export const penTool = () => pen.tool;
export const setTool = tool => { pen.tool = tool; markAll(); };
export const typeIcon = () => ICON.typing;
// with the eraser in hand the pointer becomes the eraser: a ring as wide as what it will rub out
// on a page this many pixels wide (a cursor can be at most 128 px)
export function eraserCursor(pagePx) {
  const d = Math.round(Math.max(14, Math.min(124, widthOf('eraser') * pagePx))), r = d / 2;
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${d + 4}" height="${d + 4}"><circle cx="${r + 2}" cy="${r + 2}" r="${r}" fill="rgba(255,255,255,.25)" stroke="#111827" stroke-width="2"/><circle cx="${r + 2}" cy="${r + 2}" r="${Math.max(1, r - 2)}" fill="none" stroke="#fff" stroke-width="1.5"/></svg>`;
  return `url("data:image/svg+xml,${encodeURIComponent(svg)}") ${r + 2} ${r + 2}, cell`;
}
// with the marker the pointer is a highlighter, its chisel tip in the colour it marks with, at the tip
export function markerCursor() {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="32" height="32"><g transform="rotate(45 16 16)" stroke="#111827" stroke-width="1.5" stroke-linejoin="round"><rect x="11" y="1" width="10" height="17" rx="2.5" fill="#F1F5F9"/><rect x="11" y="17" width="10" height="5" fill="${pen.c}"/><path d="M12.5 22h7l-1.5 7h-4z" fill="${pen.c}"/></g></svg>`;
  return `url("data:image/svg+xml,${encodeURIComponent(svg)}") 7 25, crosshair`;
}
// the pointer for the tool in hand, on a page this many pixels wide
export const toolCursor = (pagePx, tool = pen.tool) => tool === 'eraser' ? eraserCursor(pagePx) : tool === 'marker' ? markerCursor() : '';
export const remember = (undo, redo, b) => record({ undo, redo, b });
// what a freehand stroke on white paper looks like with the pen as it is now
export const penStroke = () => {
  const tool = ['pencil', 'marker', 'eraser'].includes(pen.tool) ? pen.tool : 'pencil';
  return { c: tool === 'marker' ? pen.c : ON_WHITE[pen.c] || pen.c, w: widthOf(tool), a: tool === 'marker' ? 0.35 : undefined, erase: tool === 'eraser' || undefined };
};
// the swatches show the colours as they come out on the page in front of her
export const setWhitePaper = on => { onWhite = on; markToolbar(); };
// the letters or the paper changed: every page lays out and paints again
export const redrawAll = () => redrawers.forEach(f => f());

// ---------- the lesson's toolbar ----------
// the two dictionaries in the dictionary button's menu
const DICT_ICONS = {
  he: '<rect x="14" y="4" width="36" height="32" rx="3"/><text x="32" y="27" text-anchor="middle" font-size="18" font-weight="700" fill="currentColor" stroke="none">א=א</text>',
  en: '<rect x="14" y="4" width="36" height="32" rx="3"/><text x="32" y="27" text-anchor="middle" font-size="18" font-weight="700" fill="currentColor" stroke="none">א=A</text>',
};
export const toolbarHTML = (subjectPaper, { lang = 'he' } = {}) => {
  const set = SETS[subjectPaper] || SETS.lines;
  const btn = t => `<button class="tool" data-tool="${t}" title="${TOOLS[t][0]}">${t === 'type' ? ICON.typing : toolSvg(TOOLS[t][1])}<span>${TOOLS[t][0]}</span></button>`;
  const many = set.rulers.length > 1;
  return `
    <div class="page-tools" role="toolbar" aria-label="כלי כתיבה">
      <div class="tgroup"><span class="look-slot" data-look-slot></span>${set.write.filter(x => x !== 'type').map(btn).join('')}</div>
      <div class="tgroup pens">
        <div class="ruler-pick width-pick">
          <button class="tool" data-width aria-haspopup="menu" aria-expanded="false">${widthSvg(1)}<span class="wname"></span>${CARET}</button>
          <div class="ruler-menu" role="menu" aria-label="בחירת עובי" hidden>
            <div class="ruler-menu-head"><span class="whead"></span></div>
            <div class="ruler-grid">${[0, 1, 2, 3].map(i => `<button role="menuitemradio" data-wi="${i}">${widthSvg(i)}<span></span></button>`).join('')}</div>
          </div>
        </div>
        <span class="tsep"></span>
        ${INKS.map(c => `<button class="ink" data-ink="${c}" style="--ink:${c}" aria-label="צבע"></button>`).join('')}
      </div>
      <div class="tgroup">
        <div class="ruler-pick">
          <button class="tool" data-dict data-default="${lang}" aria-haspopup="menu" aria-expanded="false">${ICON.dict}<span class="dname"></span>${CARET}</button>
          <div class="ruler-menu" role="menu" aria-label="בחירת מילון" hidden>
            <div class="ruler-menu-head"><span>מילון</span><span class="muted-sm">לחיצה ארוכה</span></div>
            <div class="ruler-grid">${Object.keys(DICTS).map(d => `<button role="menuitemradio" data-dpick="${d}">${rulerSvg(DICT_ICONS[d])}<span>${DICTS[d]}</span></button>`).join('')}</div>
          </div>
        </div>
        ${set.calc ? `<button class="tool calc-btn" data-calc title="מחשבון">${ICON.calc}<span>מחשבון</span></button>` : ''}
        <div class="ruler-pick">
          <button class="tool" data-ruler ${many ? 'aria-haspopup="menu" aria-expanded="false"' : ''}>${toolSvg('<rect x="2" y="8" width="20" height="8" rx="1"/><path d="M6 8v3M10 8v4M14 8v3M18 8v4"/>')}<span class="rname"></span>${many ? CARET : ''}</button>
          ${many ? `<div class="ruler-menu" role="menu" aria-label="בחירת סוג סרגל" hidden>
            <div class="ruler-menu-head"><span>כלי מדידה ושרטוט</span><span class="muted-sm">לחיצה ארוכה</span></div>
            <div class="ruler-grid">${set.rulers.map(r => `<button role="menuitemradio" data-pick="${r}">${rulerSvg(RULERS[r][1])}<span>${RULERS[r][0]}</span></button>`).join('')}</div>
          </div>` : ''}
        </div>
        ${set.extra.map(btn).join('')}
        <button class="tool undo" data-undo title="ביטול">${ICON.undo}<span>ביטול</span></button>
        <button class="tool redo" data-redo title="ביצוע שוב">${ICON.undo}<span>ביצוע שוב</span></button>
      </div>
    </div>`;
};
const isRuler = t => t in RULERS;
function markToolbar() {
  if (!toolbar) return;  // may still be off-screen: the page is built before it's swapped in
  toolbar.querySelectorAll('[data-tool]').forEach(x => x.setAttribute('aria-pressed', x.dataset.tool === pen.tool));
  // the pencil (and the rulers, which draw with it) shows its lead sizes; the marker and eraser just get thicker
  const leads = !['marker', 'eraser'].includes(pen.tool);
  const name = i => leads ? LEADS[i] + ' מ״מ' : LEVELS[pen.tool][i];
  // on screen the sample line grows with the real width, kept between thin and bold
  const sample = i => Math.max(1.5, Math.min(14, WIDTHS[leads ? 'pencil' : pen.tool][i] * (leads ? 1000 : 300)));
  toolbar.querySelectorAll('[data-wi]').forEach(x => {
    const i = +x.dataset.wi;
    x.setAttribute('aria-checked', i === pen.wi);
    x.querySelector('span').textContent = name(i);
    x.querySelector('path').setAttribute('stroke-width', sample(i));
  });
  const wb = toolbar.querySelector('[data-width]');
  wb.querySelector('.wname').textContent = name(pen.wi);
  wb.querySelector('path').setAttribute('stroke-width', sample(pen.wi));
  wb.setAttribute('aria-label', 'עובי: ' + name(pen.wi));
  toolbar.querySelector('.whead').textContent = { marker: 'עובי המרקר', eraser: 'גודל המחק' }[pen.tool] || 'עובי העיפרון';
  toolbar.querySelectorAll('[data-ink]').forEach(x => {
    x.setAttribute('aria-pressed', x.dataset.ink === pen.c && pen.tool !== 'eraser');
    x.style.setProperty('--ink', onWhite && pen.tool !== 'marker' ? ON_WHITE[x.dataset.ink] : x.dataset.ink);
  });
  toolbar.querySelectorAll('[data-pick]').forEach(x => x.setAttribute('aria-checked', x.dataset.pick === pen.ruler));
  toolbar.querySelectorAll('[data-dpick]').forEach(x => x.setAttribute('aria-checked', x.dataset.dpick === dictMode()));
  const db = toolbar.querySelector('[data-dict]');
  db.querySelector('.dname').textContent = dictMode() === 'he' ? 'מילון' : 'עברי–אנגלי';
  db.setAttribute('aria-label', 'מילון ' + DICTS[dictMode()]);
  const rb = toolbar.querySelector('[data-ruler]');
  rb.setAttribute('aria-pressed', isRuler(pen.tool));
  rb.querySelector('.rname').textContent = { ruler: 'סרגל', rtri: 'ישר זווית' }[pen.ruler] || RULERS[pen.ruler][0];
  toolbar.querySelector('[data-undo]').disabled = !history.length;
  toolbar.querySelector('[data-redo]').disabled = !redos.length;
}
// a toolbar button with a menu under it: tap does what the button decides (given a way to open the
// menu), a long press always opens it, a tap outside closes it. Returns open(on).
function menuButton(btn, tap) {
  const menu = btn.nextElementSibling?.matches('[role="menu"]') ? btn.nextElementSibling : null;
  const open = (on = true) => { if (!menu) return; menu.hidden = !on; btn.setAttribute('aria-expanded', on); };
  let press = null, longed = false;
  if (menu) {
    btn.addEventListener('pointerdown', () => { longed = false; press = setTimeout(() => { longed = true; open(true); }, 400); });
    ['pointerup', 'pointerleave', 'pointercancel'].forEach(t => btn.addEventListener(t, () => clearTimeout(press)));
    document.addEventListener('pointerdown', e => { if (!menu.hidden && !btn.parentElement.contains(e.target)) open(false); });
  }
  btn.onclick = () => {
    if (longed) return;
    if (menu && !menu.hidden) return open(false);
    tap(open);
  };
  return open;
}

export function bindToolbar(el, subjectPaper) {
  toolbar = el;
  const set = SETS[subjectPaper] || SETS.lines;
  if (!set.rulers.includes(pen.ruler)) pen.ruler = 'ruler';
  if (![...set.write, ...set.rulers, ...set.extra].includes(pen.tool)) pen.tool = 'type';
  el.querySelectorAll('[data-tool]').forEach(x => x.onclick = () => { pen.tool = x.dataset.tool; markAll(); });
  el.querySelectorAll('[data-ink]').forEach(x => x.onclick = () => { pen.c = x.dataset.ink; if (pen.tool === 'type' || pen.tool === 'eraser') pen.tool = 'pencil'; markAll(); });
  el.querySelector('[data-undo]').onclick = () => { const st = history.pop(); if (st) { st.undo(); redos.push(st); } markToolbar(); };
  el.querySelector('[data-redo]').onclick = () => { const st = redos.pop(); if (st) { st.redo(); history.push(st); } markToolbar(); };
  const calc = el.querySelector('[data-calc]');
  if (calc) { calc.setAttribute('aria-pressed', calcOpen()); calc.onclick = () => toggleCalc(); }

  // the width button opens its menu at once: there is nothing to pick up, only a size to choose
  const widths = menuButton(el.querySelector('[data-width]'), open => open());
  el.querySelectorAll('[data-wi]').forEach(x => x.onclick = () => {
    pen.wi = +x.dataset.wi;
    if (pen.tool === 'type') pen.tool = 'pencil';
    widths(false); markAll();
  });
  // the measuring button: a tap picks it up; a tap on the one in hand, or a long press, opens the rulers
  const rulers = menuButton(el.querySelector('[data-ruler]'), open => {
    if (isRuler(pen.tool)) return open();
    pen.tool = pen.ruler; markAll();
  });
  el.querySelectorAll('[data-pick]').forEach(x => x.onclick = () => { pen.ruler = pen.tool = x.dataset.pick; rulers(false); markAll(); });
  // the dictionary: a tap opens it, in the notebook's own language to begin with; a tap while it is
  // open, or a long press, offers the other dictionary
  const db = el.querySelector('[data-dict]');
  setDictMode(db.dataset.default);
  db.setAttribute('aria-pressed', dictOpen());
  const dicts = menuButton(db, open => dictOpen() ? open() : toggleDict(true));
  el.querySelectorAll('[data-dpick]').forEach(x => x.onclick = () => { setDictMode(x.dataset.dpick); dicts(false); toggleDict(true); markToolbar(); });
  markAll();
}

export const sheetHTML = b => `
  <div class="draw-wrap paper-${b.paper}">
    <textarea class="sheet-text" id="blk-${b.id}" data-no-voice aria-label="${esc(b.title || 'הדף')}">${esc(b.text || '')}</textarea>
    <canvas aria-label="משטח כתיבה"></canvas>
  </div>`;

// ---------- painting ----------
// the corners of a triangle: a right one from its right-angle corner to the opposite corner,
// an equilateral one built on the side that was drawn, pointing up the page
function triPoints(st) {
  if (st.right) return [[st.x1, st.y1], [st.x2, st.y1], [st.x1, st.y2]];
  const mx = (st.x1 + st.x2) / 2, my = (st.y1 + st.y2) / 2, dx = st.x2 - st.x1, dy = st.y2 - st.y1, k = Math.sqrt(3) / 2;
  let px = -dy * k, py = dx * k;
  if (py > 0) { px = -px; py = -py; }
  return [[st.x1, st.y1], [st.x2, st.y2], [mx + px, my + py]];
}
const deg = r => r * 180 / Math.PI;
function paint(g, st, s, H) {
  g.globalCompositeOperation = st.erase ? 'destination-out' : 'source-over';
  g.globalAlpha = st.a || 1;
  g.strokeStyle = g.fillStyle = (inkMap && inkMap[st.c]) || st.c || INKS[0];
  g.lineWidth = (st.w || 0.004) * s;
  if (!st.kind) {
    const p = st.pts;
    g.beginPath(); g.moveTo(p[0] * s, p[1] * s);
    if (p.length === 2) g.lineTo(p[0] * s + 0.1, p[1] * s);
    for (let k = 2; k < p.length; k += 2) g.lineTo(p[k] * s, p[k + 1] * s);
    g.stroke();
  } else if (st.kind === 'line') {
    g.beginPath(); g.moveTo(st.x1 * s, st.y1 * s); g.lineTo(st.x2 * s, st.y2 * s); g.stroke();
  } else if (st.kind === 'tri') {
    const v = triPoints(st);
    g.beginPath(); g.moveTo(v[0][0] * s, v[0][1] * s); v.slice(1).forEach(([x, y]) => g.lineTo(x * s, y * s)); g.closePath(); g.stroke();
    if (st.right) {  // the little square in the right angle
      const k = Math.min(SQ, Math.abs(st.x2 - st.x1) / 3, Math.abs(st.y2 - st.y1) / 3) * s;
      const sx = Math.sign(st.x2 - st.x1) || 1, sy = Math.sign(st.y2 - st.y1) || 1;
      g.lineWidth = s * 0.002;
      g.beginPath(); g.moveTo(st.x1 * s + sx * k, st.y1 * s); g.lineTo(st.x1 * s + sx * k, st.y1 * s + sy * k); g.lineTo(st.x1 * s, st.y1 * s + sy * k); g.stroke();
    }
  } else if (st.kind === 'circle') {
    g.beginPath(); g.arc(st.x * s, st.y * s, st.r * s, 0, Math.PI * 2); g.stroke();
    g.beginPath(); g.arc(st.x * s, st.y * s, s * 0.003, 0, Math.PI * 2); g.fill();
  } else if (st.kind === 'angle') {
    const [vx, vy] = [st.x * s, st.y * s];
    const a1 = Math.atan2(st.ay - st.y, st.ax - st.x), a2 = Math.atan2(st.by - st.y, st.bx - st.x);
    g.lineWidth = s * 0.004;
    g.beginPath(); g.moveTo(st.ax * s, st.ay * s); g.lineTo(vx, vy); g.lineTo(st.bx * s, st.by * s); g.stroke();
    let d = a2 - a1; while (d > Math.PI) d -= 2 * Math.PI; while (d < -Math.PI) d += 2 * Math.PI;
    const r = s * 0.05;
    g.lineWidth = s * 0.0025;
    g.beginPath(); g.arc(vx, vy, r, a1, a1 + d, d < 0); g.stroke();
    const mid = a1 + d / 2;
    label(g, Math.round(Math.abs(deg(d))) + '°', vx + Math.cos(mid) * r * 1.9, vy + Math.sin(mid) * r * 1.9, s * 0.026, st.c);
  } else if (st.kind === 'axes') {
    const [ox, oy] = [st.x * s, st.y * s], W = s;
    const step = SQ * s * 2, tick = s * 0.006, arrow = s * 0.012;  // one unit = two squares
    g.strokeStyle = g.fillStyle = '#94A3B8'; g.lineWidth = s * 0.0025;
    g.beginPath();
    g.moveTo(4, oy); g.lineTo(W - 4, oy); g.moveTo(W - 4 - arrow, oy - arrow * 0.6); g.lineTo(W - 4, oy); g.lineTo(W - 4 - arrow, oy + arrow * 0.6);
    g.moveTo(ox, H - 4); g.lineTo(ox, 4); g.moveTo(ox - arrow * 0.6, 4 + arrow); g.lineTo(ox, 4); g.lineTo(ox + arrow * 0.6, 4 + arrow);
    g.stroke();
    g.font = `500 ${Math.max(10, step * 0.42)}px "Source Code Pro", monospace`; g.textAlign = 'center'; g.textBaseline = 'top';
    g.direction = 'ltr';
    for (let i = -Math.floor(ox / step); ox + i * step < W - arrow * 2; i++) {
      if (!i) continue;
      g.beginPath(); g.moveTo(ox + i * step, oy - tick); g.lineTo(ox + i * step, oy + tick); g.stroke();
      g.fillText(String(i), ox + i * step, oy + tick * 1.4);
    }
    g.textAlign = 'right'; g.textBaseline = 'middle';
    for (let j = -Math.floor((H - oy) / step); oy - j * step > arrow * 2; j++) {
      if (!j) continue;
      g.beginPath(); g.moveTo(ox - tick, oy - j * step); g.lineTo(ox + tick, oy - j * step); g.stroke();
      g.fillText(String(j), ox - tick * 1.6, oy - j * step);
    }
    g.textBaseline = 'alphabetic';
  }
  g.globalAlpha = 1;
}
function label(g, text, x, y, px, color) {
  g.globalCompositeOperation = 'source-over'; g.globalAlpha = 1;
  g.font = `700 ${px}px "Source Code Pro", monospace`; g.direction = 'ltr';
  const tw = g.measureText(text).width;
  g.fillStyle = 'rgba(16, 19, 30, 0.85)';
  g.fillRect(x - tw / 2 - 4, y - px * 0.75, tw + 8, px * 1.2);
  g.fillStyle = color; g.textAlign = 'center';
  g.fillText(text, x, y + px * 0.3);
}
// a see-through protractor laid along the first arm, while the second arm is being chosen
function protractor(g, x, y, base, side, s) {
  const R = s * 0.16;
  g.save();
  g.translate(x, y); g.rotate(base);
  g.globalAlpha = 0.9; g.globalCompositeOperation = 'source-over';
  g.fillStyle = 'rgba(193, 193, 255, 0.12)'; g.strokeStyle = '#C1C1FF'; g.lineWidth = 1.5;
  g.beginPath(); g.moveTo(-R, 0); g.arc(0, 0, R, Math.PI, 0, side > 0); g.closePath(); g.fill(); g.stroke();
  g.font = `600 ${Math.max(10, R * 0.09)}px "Source Code Pro", monospace`; g.fillStyle = '#C1C1FF'; g.textAlign = 'center'; g.direction = 'ltr';
  for (let a = 0; a <= 180; a += 5) {
    const r = a * Math.PI / 180 * -side, len = a % 30 === 0 ? 0.14 : a % 10 === 0 ? 0.09 : 0.05;
    g.beginPath(); g.moveTo(Math.cos(r) * R, Math.sin(r) * R); g.lineTo(Math.cos(r) * R * (1 - len), Math.sin(r) * R * (1 - len)); g.stroke();
    if (a % 30 === 0) g.fillText(String(a), Math.cos(r) * R * 0.75, Math.sin(r) * R * 0.75 + 4);
  }
  g.restore();
}

// ---------- one page ----------
export function mount(box, b, { save }) {
  b.strokes ||= []; b.paper ||= 'plain'; b.ratio ||= 0.5; b.text ||= '';
  const wrap = box.querySelector('.draw-wrap');
  const cv = wrap.querySelector('canvas'), ctx = cv.getContext('2d');
  const ta = wrap.querySelector('textarea');
  let w = 0, h = 0, live = null, arm = null;
  // the one pointer drawing now: another finger or a resting hand never joins or replaces its line,
  // but the Pencil arriving while a finger draws takes over (that finger was a palm after all)
  let by = null;

  const snapOn = () => b.paper === 'grid';
  // the page grows with the text: there is always a free line or two at the bottom
  const fit = () => {
    ta.style.height = '0px';
    const need = (ta.scrollHeight / w) + LINE * 2;
    ta.style.height = '';
    if (need > b.ratio) { b.ratio = +need.toFixed(3); return true; }
    return false;
  };
  const redraw = () => {
    w = wrap.clientWidth;
    wrap.style.setProperty('--u', w / 100 + 'px');
    inkMap = wrap.closest('[data-paper-tint]') ? ON_WHITE : null;
    fit();
    h = w * b.ratio;
    const dpr = window.devicePixelRatio || 1;
    wrap.style.height = h + 'px';
    cv.width = w * dpr; cv.height = h * dpr;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.lineCap = ctx.lineJoin = 'round';
    b.strokes.forEach(st => paint(ctx, st, w, h));
    if (live) {
      paint(ctx, live, w, h);
      if (live.kind === 'line') label(ctx, len(live.x2 - live.x1, live.y2 - live.y1), (live.x1 + live.x2) / 2 * w, (live.y1 + live.y2) / 2 * w - 14, w * 0.024, live.c);
      if (live.kind === 'tri') {
        const v = triPoints(live);
        if (live.right) {
          label(ctx, len(live.x2 - live.x1, 0), (live.x1 + live.x2) / 2 * w, live.y1 * w + (live.y2 > live.y1 ? -14 : 22), w * 0.022, live.c);
          label(ctx, len(0, live.y2 - live.y1), live.x1 * w + (live.x2 > live.x1 ? -40 : 40), (live.y1 + live.y2) / 2 * w, w * 0.022, live.c);
          label(ctx, len(live.x2 - live.x1, live.y2 - live.y1), (v[1][0] + v[2][0]) / 2 * w, (v[1][1] + v[2][1]) / 2 * w, w * 0.022, live.c);
        } else label(ctx, len(live.x2 - live.x1, live.y2 - live.y1), (live.x1 + live.x2) / 2 * w, (live.y1 + live.y2) / 2 * w + 22, w * 0.022, live.c);
      }
      if (live.kind === 'circle') label(ctx, 'רדיוס ' + len(live.r, 0), live.x * w, (live.y - live.r) * w - 14, w * 0.024, live.c);
    }
    if (arm) {
      const base = Math.atan2(arm.ay - arm.y, arm.ax - arm.x);
      const side = live && live.kind === 'angle' ? Math.sign(Math.sin(Math.atan2(live.by - live.y, live.bx - live.x) - base)) || 1 : -1;
      protractor(ctx, arm.x * w, arm.y * w, base, side, w);
      if (!live) { ctx.strokeStyle = pen.c; ctx.lineWidth = w * 0.004; ctx.beginPath(); ctx.moveTo(arm.x * w, arm.y * w); ctx.lineTo(arm.ax * w, arm.ay * w); ctx.stroke(); }
    }
  };
  // lengths are counted in squares on squared paper, which is how a maths notebook is measured
  const len = (dx, dy) => {
    const n = Math.hypot(dx, dy) / SQ;
    return (Math.round(n * 10) / 10) + (snapOn() ? ' משבצות' : '');
  };
  const snap = ([x, y]) => {
    if (!snapOn()) return [x, y];
    const gx = Math.round(x / SQ) * SQ, gy = Math.round(y / SQ) * SQ;
    return Math.hypot(gx - x, gy - y) < SQ * 0.35 ? [+gx.toFixed(4), +gy.toFixed(4)] : [x, y];
  };

  const hint = box.querySelector('.draw-hint');
  const mark = () => { wrap.dataset.active = pen.tool; cv.style.cursor = toolCursor(w); if (hint) hint.textContent = HINTS[pen.tool]; if (pen.tool !== 'protractor' && arm) { arm = null; redraw(); } };
  sheets.add(mark);
  // a new stroke, maybe in place of an old one (a page has one set of axes)
  const commit = (st, old) => {
    b.strokes.push(st);
    const show = () => { redrawers.get(b)?.(); save(); };
    record({
      b,
      undo: () => { b.strokes = b.strokes.filter(x => x !== st); if (old) b.strokes.push(old); show(); },
      redo: () => { b.strokes = b.strokes.filter(x => x !== old); b.strokes.push(st); show(); },
    });
    save();
  };

  // measured from the canvas as it is on screen now, in case the page changed width since the last redraw
  const at = e => { const r = cv.getBoundingClientRect(), s = r.width || w || 1; return [+((e.clientX - r.left) / s).toFixed(4), +((e.clientY - r.top) / s).toFixed(4)]; };
  wrap.addEventListener('pointerdown', e => {
    let tool = pen.tool;
    const who = penSeen(e);
    if (who === 'pen') { if (tool === 'type') tool = 'pencil'; }  // the pencil always writes
    else if (tool === 'type') return;                             // a finger or mouse types
    else if (who === 'palm') return;                              // a hand on the page
    if (by && by.id !== e.pointerId) {
      if (who !== 'pen' || by.type === 'pen') return;
      live = null; if (arm?.drawing) arm = null;
    }
    e.preventDefault();
    const p = at(e), t = Date.now();
    if (tool === 'axes') {
      const old = b.strokes.find(st => st.kind === 'axes');  // one set of axes per page
      if (old) b.strokes = b.strokes.filter(st => st !== old);
      const [x, y] = snap(p);
      commit({ t, kind: 'axes', x, y }, old);
      redraw();
      return;
    }
    try { wrap.setPointerCapture(e.pointerId); } catch (err) {}
    by = { id: e.pointerId, type: e.pointerType };
    if (tool === 'ruler') { const [x, y] = snap(p); live = { t, kind: 'line', x1: x, y1: y, x2: x, y2: y, c: pen.c, w: widthOf('pencil') }; }
    else if (tool === 'tri' || tool === 'rtri') { const [x, y] = snap(p); live = { t, kind: 'tri', right: tool === 'rtri' || undefined, x1: x, y1: y, x2: x, y2: y, c: pen.c, w: widthOf('pencil') }; }
    else if (tool === 'compass') { const [x, y] = snap(p); live = { t, kind: 'circle', x, y, r: 0, c: pen.c, w: widthOf('pencil') }; }
    else if (tool === 'protractor') {
      if (!arm) { const [x, y] = snap(p); arm = { x, y, ax: x, ay: y, drawing: true }; }
      else live = { t, kind: 'angle', x: arm.x, y: arm.y, ax: arm.ax, ay: arm.ay, bx: p[0], by: p[1], c: pen.c };
    }
    else live = { t, pts: p, c: pen.c, w: widthOf(tool), a: tool === 'marker' ? 0.35 : undefined, erase: tool === 'eraser' || undefined };
    redraw();
  });
  wrap.addEventListener('pointermove', e => {
    if (!live && !(arm && arm.drawing) || by?.id !== e.pointerId) return;
    const p = at(e);
    if (arm && arm.drawing) [arm.ax, arm.ay] = snap(p);
    else if (live.kind === 'line' || live.kind === 'tri') [live.x2, live.y2] = snap(p);
    else if (live.kind === 'circle') { const [x, y] = snap(p); live.r = +Math.hypot(x - live.x, y - live.y).toFixed(4); }
    else if (live.kind === 'angle') [live.bx, live.by] = p;
    else { const evs = e.getCoalescedEvents?.() || []; for (const ev of evs.length ? evs : [e]) live.pts.push(...at(ev)); }
    redraw();
  });
  const end = e => {
    if (by?.id !== e.pointerId) return;
    by = null;
    if (arm && arm.drawing) {
      arm.drawing = false;
      if (Math.hypot(arm.ax - arm.x, arm.ay - arm.y) < 0.02) arm = null;
      else if (hint) hint.textContent = 'עכשיו מותחים את הזרוע השנייה, מכל מקום על הדף.';
      return redraw();
    }
    if (!live) return;
    const st = live; live = null;
    const tiny = ((st.kind === 'line' || st.kind === 'tri') && Math.hypot(st.x2 - st.x1, st.y2 - st.y1) < 0.01) || (st.kind === 'circle' && st.r < 0.008);
    if (st.kind === 'angle') { arm = null; markToolbar(); }
    if (!tiny) commit(st);
    redraw();
  };
  wrap.addEventListener('pointerup', end);
  wrap.addEventListener('pointercancel', end);

  ta.addEventListener('input', () => {
    b.text = ta.value;
    if (fit()) redraw();
    save();
  });

  const ro = new ResizeObserver(() => { if (wrap.clientWidth && wrap.clientWidth !== w) redraw(); });
  ro.observe(wrap);
  redrawers.set(b, redraw);
  redraw(); mark();

  return {
    taller: () => { b.ratio = +(b.ratio + 0.4).toFixed(2); redraw(); save(); },
    // clearing is a step like any other: undo brings the drawing back
    clear: () => {
      const was = b.strokes;
      if (!was.length) return;
      const set = list => { b.strokes = list; redrawers.get(b)?.(); save(); };
      set([]);
      record({ b, undo: () => set(was), redo: () => set([]) });
    },
    dispose: () => {
      ro.disconnect(); sheets.delete(mark);
      if (redrawers.get(b) === redraw) redrawers.delete(b);
    },
  };
}

export const nextPaper = paper => PAPERS[(PAPERS.findIndex(p => p[0] === paper) + 1) % PAPERS.length][0];
