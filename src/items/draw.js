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
//           { t, kind: 'shape', shape, n?, x, y, rx, ry, rot, c, w }   a shape that stays a shape: moved,
//             sized and turned after it is drawn. x, y its centre, rx, ry half its width and height,
//             rot how far it is turned (radians), n the sides of a regular polygon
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
const ON_WHITE = { '#C1C1FF': '#1D4ED8', '#F1F5F9': '#0F172A', '#FBBF24': '#EA580C', '#34D399': '#059669', '#FB7185': '#DC2626' };
const TOOLS = {
  hand: ['יד', '<path d="M18 11V6a2 2 0 0 0-4 0v5"/><path d="M14 10V4a2 2 0 0 0-4 0v6"/><path d="M10 10.5V6a2 2 0 0 0-4 0v8"/><path d="M18 8a2 2 0 1 1 4 0v6a8 8 0 0 1-8 8h-2c-2.8 0-4.5-.86-6-2.34l-3.6-3.6a2 2 0 0 1 2.83-2.82L7 15"/>'],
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
// the shapes, in the shapes button's menu; a polygon's sides change once it is on the page
const SHAPES = {
  square: ['ריבוע', '<rect x="18" y="6" width="28" height="28" rx="1"/>'],
  rect: ['מלבן', '<rect x="8" y="10" width="48" height="22" rx="1"/>'],
  tri: ['משולש', '<path d="M32 5 54 35H10z"/>'],
  rtri: ['משולש ישר זווית', '<path d="M12 5v30h40z"/><path d="M12 28h7v7" opacity=".7"/>'],
  circle: ['עיגול', '<circle cx="32" cy="20" r="15"/>'],
  ellipse: ['אליפסה', '<ellipse cx="32" cy="20" rx="24" ry="13"/>'],
  poly: ['מצולע', '<path d="M24 6h16l8 14-8 14H24l-8-14z"/>'],
};
// the colour-and-size button: a palette with a brush line under it
const SHAPES_ICON = '<rect x="3" y="11" width="9" height="9" rx="1"/><circle cx="16.5" cy="7.5" r="4.5"/><path d="M15 20l3.5-6 3.5 6z"/>';
const POLY = { 5: 'מחומש', 6: 'משושה', 7: 'משובע', 8: 'מתומן' };
const EVEN = ['square', 'circle', 'poly'];  // as wide as they are tall
const SETS = {
  grid: { write: ['hand', 'type', 'eraser', 'marker', 'pencil'], rulers: ['ruler', 'protractor', 'tri', 'rtri'], extra: ['compass', 'axes'], calc: true, shapes: true },
  lines: { write: ['hand', 'type', 'eraser', 'marker', 'pencil'], rulers: ['ruler'], extra: [], calc: false },
};
// a pencil comes in lead sizes, as mechanical pencils do: 0.3, 0.5, 0.7 and 0.9 mm on an A4-wide page,
// drawn a little bolder than true size so the thin ones still read on the screen
const LEADS = ['0.3', '0.5', '0.7', '0.9'];
const WIDTHS = { pencil: LEADS.map(mm => +(mm * 1.4 / 210).toFixed(4)), marker: [0.015, 0.022, 0.03, 0.04], eraser: [0.012, 0.025, 0.045, 0.07] };
const widthOf = tool => WIDTHS[sizeOf(tool)][kit(sizeOf(tool)).wi];
const HINTS = {
  hand: 'מזיזים ומגדילים את הדף באצבעות. עט של אייפד כותב גם במצב הזה.',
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
  shapes: 'מותחים צורה על הדף, ולוחצים עליה כדי לשנות אותה.',
};
const toolSvg = d => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${d}</svg>`;
const CARET = '<svg class="caret" viewBox="0 0 24 24" aria-hidden="true"><path d="m7 10 5 5 5-5z" fill="currentColor"/></svg>';
// a stroke drawn at the chosen thickness, for the width button and its menu
const widthSvg = i => `<svg class="wsample" viewBox="0 0 64 40" aria-hidden="true"><path d="M6 28c10-14 18-14 26-4s16 10 26-6" fill="none" stroke="currentColor" stroke-linecap="round" stroke-width="${2 + i * 2}"/></svg>`;
// three sizes to choose from, named in words; the pencil's are its lead sizes too (0.3, 0.5, 0.7 mm)
const SIZES = [0, 1, 2];
const LEVELS = { pencil: ['דק', 'רגיל', 'עבה'], marker: ['דק', 'רגיל', 'עבה'], eraser: ['קטן', 'בינוני', 'גדול'] };
const rulerSvg = d => `<svg viewBox="0 0 64 40" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round" aria-hidden="true">${d}</svg>`;

// the colours' names, for VoiceOver; on white paper some come out darker and are called by that
const INK_NAMES = { '#C1C1FF': 'כחול', '#F1F5F9': 'לבן', '#FBBF24': 'צהוב', '#34D399': 'ירוק', '#FB7185': 'ורוד' };
const DARK_NAMES = { '#F1F5F9': 'שחור', '#FBBF24': 'כתום', '#FB7185': 'אדום' };
const inkName = (t, c) => (onWhite && t !== 'marker' && DARK_NAMES[c]) || INK_NAMES[c];
// the marker's own colours: highlighter shades, light enough to read the writing through
const MARKS = ['#FBBF24', '#34D399', '#FB7185', '#C1C1FF'];
// each pen keeps its own colour and size, remembered on this iPad: the pencil writes blue and the marker
// marks yellow until she changes them. The rulers, the compass and the shapes draw with the pencil's.
const KIT = { pencil: { c: INKS[0], wi: 1 }, marker: { c: MARKS[0], wi: 1 }, eraser: { wi: 1 } };
// a size from the time there were four comes back as the thickest of the three
const kit = id => { const k = state.prefs.ink ||= {}; const m = k[id] ||= { ...KIT[id] }; if (m.wi > 2) m.wi = 2; return m; };
const inkOf = tool => tool === 'marker' ? 'marker' : 'pencil';
const sizeOf = tool => tool === 'marker' || tool === 'eraser' ? tool : 'pencil';
// one pen for the lesson, one undo list across its pages; pen.c and pen.wi are the tool in hand's
const pen = {
  tool: 'type', ruler: 'ruler', shape: 'rect',
  get c() { return kit(inkOf(this.tool)).c; },
  set c(v) { kit(inkOf(this.tool)).c = v; saveState(); },
  get wi() { return kit(sizeOf(this.tool)).wi; },
  set wi(v) { kit(sizeOf(this.tool)).wi = v; saveState(); },
};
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
// the page moves as the iPad's pages do: two fingers zoom and scroll it, even with a pen in hand, and
// one finger scrolls it when it isn't drawing. Only the Pencil and a finger that draws are kept from moving it.
// Returns fingers(e): call it on each pointerdown; true when this finger joins another, so it is a zoom
// and not a line (the caller then drops what the first finger started).
export function guardTouch(el, drawing) {
  const stylus = e => [...e.changedTouches].some(t => t.touchType === 'stylus');
  el.addEventListener('touchstart', e => { if (stylus(e)) e.preventDefault(); }, { passive: false });
  el.addEventListener('touchmove', e => { if (stylus(e) || (e.touches.length === 1 && drawing())) e.preventDefault(); }, { passive: false });
  const down = new Set();
  const up = e => down.delete(e.pointerId);
  ['pointerup', 'pointercancel'].forEach(t => el.addEventListener(t, up));
  return e => {
    if (e.pointerType !== 'touch') return false;
    down.add(e.pointerId);
    return down.size > 1;
  };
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
  // each pen is a chip of its own, with a dot of its colour. The pen in hand grows a little: a strip
  // joins it with its colour, its thickness and an arrow, and the arrow opens that pen's own window,
  // colour and thickness for the pencil and the marker, size alone for the eraser.
  const penHTML = t => {
    const name = TOOLS[t][0], ink = t !== 'eraser';
    return `
    <div class="ruler-pick pen-wrap" data-pen="${t}">
      <button class="tool pen-tool" data-tool="${t}">${toolSvg(TOOLS[t][1])}<span>${name}</span><i class="pen-dot${ink ? '' : ' hollow'}" aria-hidden="true"></i></button>
      <button class="pen-more" data-pen-more="${t}" aria-haspopup="menu" aria-expanded="false" aria-label="${ink ? 'צבע ועובי' : 'גודל'} ה${name}">${ink ? '<i class="pen-dot" aria-hidden="true"></i>' : ''}<i class="pen-line" aria-hidden="true"></i>${CARET}</button>
      <div class="ruler-menu ink-menu" role="menu" aria-label="${ink ? 'צבע ועובי' : 'גודל'} ה${name}" hidden>
        <div class="ruler-menu-head"><span class="ink-title">${toolSvg(TOOLS[t][1])}<span>${ink ? 'צבע ועובי — ' + name : 'גודל המחק'}</span></span><button class="icon-btn ink-close" data-inks-close aria-label="סגירה">×</button></div>
        ${ink ? `<div class="pen-inks" role="group" aria-label="צבע ה${name}">${(t === 'marker' ? MARKS : INKS).map(c => `<button class="ink" role="menuitemradio" data-ink-of="${t}" data-ink="${c}" style="--ink:${c}" aria-label="${INK_NAMES[c]}"></button>`).join('')}</div>` : ''}
        <div class="pen-sizes" role="group" aria-label="${ink ? 'עובי ה' + name : 'גודל המחק'}">${SIZES.map(i => `<button role="menuitemradio" data-wi-of="${t}" data-wi="${i}">${widthSvg(i)}<span></span></button>`).join('')}</div>
      </div>
    </div>`;
  };
  const writeBtn = t => ['pencil', 'marker', 'eraser'].includes(t) ? penHTML(t) : btn(t);
  const many = set.rulers.length > 1;
  return `
    <div class="page-tools" role="toolbar" aria-label="כלי כתיבה">
      <div class="tgroup"><span class="look-slot opt-home" data-look-slot data-opt-home="look"></span>${btn('hand')}${['pencil', 'marker', 'eraser'].filter(x => set.write.includes(x)).map(writeBtn).join('')}</div>
      <div class="tgroup">
        <span class="opt-home" data-opt-home="dict"><div class="ruler-pick">
          <button class="tool" data-dict data-default="${lang}" aria-haspopup="menu" aria-expanded="false">${ICON.dict}<span class="dname"></span>${CARET}</button>
          <div class="ruler-menu" role="menu" aria-label="בחירת מילון" hidden>
            <div class="ruler-menu-head"><span>מילון</span><span class="muted-sm">לחיצה ארוכה</span></div>
            <div class="ruler-grid">${Object.keys(DICTS).map(d => `<button role="menuitemradio" data-dpick="${d}">${rulerSvg(DICT_ICONS[d])}<span>${DICTS[d]}</span></button>`).join('')}</div>
          </div>
        </div></span>
        ${set.calc ? `<span class="opt-home" data-opt-home="calc"><button class="tool calc-btn" data-calc title="מחשבון">${ICON.calc}<span>מחשבון</span></button></span>` : ''}
        <span class="opt-home" data-opt-home="ruler"><div class="ruler-pick">
          <button class="tool" data-ruler ${many ? 'aria-haspopup="menu" aria-expanded="false"' : ''}>${toolSvg('<rect x="2" y="8" width="20" height="8" rx="1"/><path d="M6 8v3M10 8v4M14 8v3M18 8v4"/>')}<span class="rname"></span>${many ? CARET : ''}</button>
          ${many ? `<div class="ruler-menu" role="menu" aria-label="בחירת סוג סרגל" hidden>
            <div class="ruler-menu-head"><span>כלי מדידה ושרטוט</span><span class="muted-sm">לחיצה ארוכה</span></div>
            <div class="ruler-grid">${set.rulers.map(r => `<button role="menuitemradio" data-pick="${r}">${rulerSvg(RULERS[r][1])}<span>${RULERS[r][0]}</span></button>`).join('')}</div>
          </div>` : ''}
        </div></span>
        ${set.shapes ? `<span class="opt-home" data-opt-home="shapes"><div class="ruler-pick shape-pick">
          <button class="tool" data-shapes aria-haspopup="menu" aria-expanded="false"><span class="sico"></span><span class="sname"></span>${CARET}</button>
          <div class="ruler-menu" role="menu" aria-label="בחירת צורה" hidden>
            <div class="ruler-menu-head"><span>צורות</span><span class="muted-sm">לחיצה ארוכה</span></div>
            <div class="ruler-grid">${Object.entries(SHAPES).map(([k, v]) => `<button role="menuitemradio" data-shape="${k}">${rulerSvg(v[1])}<span>${v[0]}</span></button>`).join('')}</div>
          </div>
        </div></span>` : ''}
        ${set.extra.map(t => `<span class="opt-home" data-opt-home="${t}">${btn(t)}</span>`).join('')}
        <button class="tool read-tool" data-read-aloud aria-label="הקראת הדף">${ICON.speaker}<span>הקראה</span></button>
        <span class="tsep" aria-hidden="true"></span>
        <button class="tool more-tool" data-more-tools aria-expanded="false" aria-controls="toolDrawer" aria-label="כלי נוסף, מהכלים הנוספים">${ICON.plus}<span>כלי נוסף</span></button>
        <button class="tool undo" data-undo title="ביטול">${ICON.undo}<span>ביטול</span></button>
        <button class="tool redo" data-redo title="ביצוע שוב">${ICON.undo}<span>ביצוע שוב</span></button>
      </div>
    </div>`;
};
const isRuler = t => t in RULERS;
function markToolbar() {
  if (!toolbar) return;  // may still be off-screen: the page is built before it's swapped in
  // a tool not on the bar waits in the lesson's "more tools" drawer (core/tools.js): look there too
  const tq = sel => toolbar.querySelector(sel) || document.querySelector('#toolDrawer ' + sel);
  const tqa = sel => [...toolbar.querySelectorAll(sel), ...document.querySelectorAll('#toolDrawer ' + sel)];
  tqa('[data-tool]').forEach(x => x.setAttribute('aria-pressed', x.dataset.tool === pen.tool));
  // each pen shows its own colour and size, on its button and in its menu: the pencil its lead sizes,
  // the marker and the eraser just get thicker. Colours show as they come out on the page in front of her.
  const name = (t, i) => LEVELS[t][i];
  const said = (t, i) => t === 'pencil' ? `${LEVELS[t][i]}, ${LEADS[i]} מ״מ` : LEVELS[t][i];
  const sample = (t, i) => Math.max(1.5, Math.min(14, WIDTHS[t][i] * (t === 'pencil' ? 1000 : 300)));
  const shown = (t, c) => onWhite && t !== 'marker' ? ON_WHITE[c] || c : c;
  for (const t of ['pencil', 'marker', 'eraser']) {
    const k = kit(t);
    tqa(`[data-wi-of="${t}"]`).forEach(x => {
      const i = +x.dataset.wi;
      x.setAttribute('aria-checked', i === k.wi);
      x.querySelector('span').textContent = name(t, i);
      x.setAttribute('aria-label', said(t, i));
      x.querySelector('path').setAttribute('stroke-width', sample(t, i));
    });
    tqa(`[data-ink-of="${t}"]`).forEach(x => {
      x.setAttribute('aria-checked', x.dataset.ink === k.c);
      x.style.setProperty('--ink', shown(t, x.dataset.ink));
      x.setAttribute('aria-label', inkName(t, x.dataset.ink));
    });
    const b = tq(`.pen-tool[data-tool="${t}"]`);
    if (!b) continue;
    const wrap = b.closest('.pen-wrap');
    wrap.classList.toggle('on', pen.tool === t);
    wrap.querySelectorAll('.pen-dot:not(.hollow)').forEach(d => d.style.setProperty('--ink', shown(t, k.c)));
    const line = wrap.querySelector('.pen-line');
    line.style.setProperty('--ink', t === 'eraser' ? 'currentColor' : shown(t, k.c));
    line.style.setProperty('--thick', Math.round(2 + k.wi * 2) + 'px');
    b.setAttribute('aria-label', `${TOOLS[t][0]}, ${t === 'eraser' ? '' : inkName(t, k.c) + ', '}${said(t, k.wi)}`);
  }
  tqa('[data-pick]').forEach(x => x.setAttribute('aria-checked', x.dataset.pick === pen.ruler));
  tqa('[data-dpick]').forEach(x => x.setAttribute('aria-checked', x.dataset.dpick === dictMode()));
  const db = tq('[data-dict]');
  if (db) {
    db.querySelector('.dname').textContent = dictMode() === 'he' ? 'מילון' : 'עברי–אנגלי';
    db.setAttribute('aria-label', 'מילון ' + DICTS[dictMode()]);
  }
  const rb = tq('[data-ruler]');
  if (rb) {
    rb.setAttribute('aria-pressed', isRuler(pen.tool));
    rb.querySelector('.rname').textContent = { ruler: 'סרגל', rtri: 'ישר זווית' }[pen.ruler] || RULERS[pen.ruler][0];
  }
  const sb = tq('[data-shapes]');
  if (sb) {
    // in hand, the button shows the shape it draws, in picture and in words
    const on = pen.tool === 'shapes', ico = on ? 'shape:' + pen.shape : 'shapes';
    sb.setAttribute('aria-pressed', on);
    sb.setAttribute('aria-label', on ? 'צורות: ' + SHAPES[pen.shape][0] : 'צורות');
    const slot = sb.querySelector('.sico');
    if (slot.dataset.ico !== ico) { slot.dataset.ico = ico; slot.innerHTML = on ? rulerSvg(SHAPES[pen.shape][1]) : toolSvg(SHAPES_ICON); }
    sb.querySelector('.sname').textContent = on ? ({ rtri: 'ישר זווית' }[pen.shape] || SHAPES[pen.shape][0]) : 'צורות';
    tqa('[data-shape]').forEach(x => x.setAttribute('aria-checked', x.dataset.shape === pen.shape));
  }
  tq('[data-undo]').disabled = !history.length;
  tq('[data-redo]').disabled = !redos.length;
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
  if (![...set.write, ...set.rulers, ...set.extra, ...(set.shapes ? ['shapes'] : [])].includes(pen.tool)) pen.tool = 'type';
  // a second tap on the tool in hand puts it down: the hand takes over, and the fingers move the page again
  el.querySelectorAll('[data-tool]').forEach(x => x.onclick = () => { const t = x.dataset.tool; pen.tool = pen.tool === t && t !== 'type' ? 'hand' : t; markAll(); });
  // each pen's window stays open while she sets it; a tap outside or × closes it
  el.querySelectorAll('[data-pen-more]').forEach(b => {
    const open = menuButton(b, o => { pen.tool = b.dataset.penMore; markAll(); o(); });
    b.parentElement.querySelector('[data-inks-close]').onclick = () => open(false);
  });
  el.querySelectorAll('[data-ink-of]').forEach(s => s.onclick = () => { pen.tool = s.dataset.inkOf; pen.c = s.dataset.ink; markAll(); });
  el.querySelectorAll('[data-wi-of]').forEach(s => s.onclick = () => { pen.tool = s.dataset.wiOf; pen.wi = +s.dataset.wi; markAll(); });
  el.querySelector('[data-undo]').onclick = () => { const st = history.pop(); if (st) { st.undo(); redos.push(st); } markToolbar(); };
  el.querySelector('[data-redo]').onclick = () => { const st = redos.pop(); if (st) { st.redo(); history.push(st); } markToolbar(); };
  const calc = el.querySelector('[data-calc]');
  if (calc) { calc.setAttribute('aria-pressed', calcOpen()); calc.onclick = () => toggleCalc(); }

  // the measuring button: a tap picks it up; a tap on the one in hand, or a long press, opens the rulers
  const rulers = menuButton(el.querySelector('[data-ruler]'), open => {
    if (isRuler(pen.tool)) return open();
    pen.tool = pen.ruler; markAll();
  });
  el.querySelectorAll('[data-pick]').forEach(x => x.onclick = () => { pen.ruler = pen.tool = x.dataset.pick; rulers(false); markAll(); });
  // the shapes button works like the measuring one: a tap picks it up, a tap on it in hand opens the shapes
  const shapeBtn = el.querySelector('[data-shapes]');
  if (shapeBtn) {
    const shapes = menuButton(shapeBtn, open => { if (pen.tool === 'shapes') return open(); pen.tool = 'shapes'; markAll(); });
    el.querySelectorAll('[data-shape]').forEach(x => x.onclick = () => { pen.shape = x.dataset.shape; pen.tool = 'shapes'; shapes(false); markAll(); });
  }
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
// a shape's corners in its own frame, before it is turned, as shares of its half-width and half-height.
// The right angle sits at the bottom corner; a polygon stands on a flat side.
function corners(st) {
  if (st.shape === 'tri') return [[0, -1], [1, 1], [-1, 1]];
  if (st.shape === 'rtri') return [[-1, -1], [-1, 1], [1, 1]];
  if (st.shape === 'poly') return Array.from({ length: st.n }, (_, k) => {
    const a = Math.PI / 2 + Math.PI / st.n + 2 * Math.PI * k / st.n;
    return [Math.cos(a), Math.sin(a)];
  });
  return [[-1, -1], [1, -1], [1, 1], [-1, 1]];
}
// from the shape's frame to the page, and a point on the page to the shape's frame (not scaled)
const toPage = (st, [u, v]) => {
  const c = Math.cos(st.rot || 0), n = Math.sin(st.rot || 0), x = u * st.rx, y = v * st.ry;
  return [st.x + x * c - y * n, st.y + x * n + y * c];
};
const turn = ([x, y], r) => [x * Math.cos(r) - y * Math.sin(r), x * Math.sin(r) + y * Math.cos(r)];
const toShape = (st, [px, py]) => turn([px - st.x, py - st.y], -(st.rot || 0));
// a new shape over the box from one corner to the other; a square, a circle and a polygon stay even
function boxShape(st, [x1, y1], [x2, y2]) {
  let dx = x2 - x1, dy = y2 - y1;
  if (EVEN.includes(st.shape)) { const m = Math.max(Math.abs(dx), Math.abs(dy)); dx = (Math.sign(dx) || 1) * m; dy = (Math.sign(dy) || 1) * m; }
  return Object.assign(st, { x: +(x1 + dx / 2).toFixed(4), y: +(y1 + dy / 2).toFixed(4), rx: +Math.abs(dx / 2).toFixed(4), ry: +Math.abs(dy / 2).toFixed(4) });
}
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
  } else if (st.kind === 'shape') {
    g.beginPath();
    if (st.shape === 'circle' || st.shape === 'ellipse') g.ellipse(st.x * s, st.y * s, st.rx * s, st.ry * s, st.rot || 0, 0, Math.PI * 2);
    else corners(st).forEach((p, k) => { const [x, y] = toPage(st, p); k ? g.lineTo(x * s, y * s) : g.moveTo(x * s, y * s); });
    g.closePath(); g.stroke();
    if (st.shape === 'rtri' && st.rx && st.ry) {  // the little square in the right angle
      const k = Math.min(SQ, st.rx * 2 / 3, st.ry * 2 / 3), u = -1 + k / st.rx, v = 1 - k / st.ry;
      g.lineWidth = s * 0.002;
      g.beginPath(); [[u, 1], [u, v], [-1, v]].forEach((p, i) => { const [x, y] = toPage(st, p); i ? g.lineTo(x * s, y * s) : g.moveTo(x * s, y * s); }); g.stroke();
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
  // the shape picked up with the shapes tool, and what the finger or Pencil is doing to it now
  let sel = null, edit = null;
  const bar = document.createElement('div');
  bar.className = 'shape-bar'; bar.hidden = true;
  wrap.append(bar);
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
    if (sel && !b.strokes.includes(sel)) sel = null;  // undone or cleared away
    if (edit?.mode === 'new') shapeLabel(edit.sh);
    if (sel) drawSel();
    placeBar();
    if (arm) {
      const base = Math.atan2(arm.ay - arm.y, arm.ax - arm.x);
      const side = live && live.kind === 'angle' ? Math.sign(Math.sin(Math.atan2(live.by - live.y, live.bx - live.x) - base)) || 1 : -1;
      protractor(ctx, arm.x * w, arm.y * w, base, side, w);
      if (!live) { ctx.strokeStyle = pen.c; ctx.lineWidth = w * 0.004; ctx.beginPath(); ctx.moveTo(arm.x * w, arm.y * w); ctx.lineTo(arm.ax * w, arm.ay * w); ctx.stroke(); }
    }
  };
  // ---------- shapes ----------
  const HANDLE = 22, TURN = 40;  // px: how near a handle a touch counts, and how far above the shape the turning one sits
  // the turning handle sits above the shape, or under it when above would be off the page
  const turnSide = sh => { if (edit?.mode === 'turn' && edit.sh === sh) return -edit.side; const [, dy] = turn([0, -sh.ry - TURN / w], sh.rot || 0); return (sh.y + dy) * w < 16 ? 1 : -1; };
  const turnPoint = sh => { const [dx, dy] = turn([0, turnSide(sh) * (sh.ry + TURN / w)], sh.rot || 0); return [sh.x + dx, sh.y + dy]; };
  const handles = sh => [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(c => ({ c, p: toPage(sh, c) }));
  const near = (a, q) => Math.hypot(a[0] - q[0], a[1] - q[1]) * w < HANDLE;
  const inside = (sh, q) => { const [u, v] = toShape(sh, q), pad = 10 / w; return Math.abs(u) <= sh.rx + pad && Math.abs(v) <= sh.ry + pad; };
  const shapeAt = q => b.strokes.slice().reverse().find(st => st.kind === 'shape' && inside(st, q));
  const keep = sh => ({ x: sh.x, y: sh.y, rx: sh.rx, ry: sh.ry, rot: sh.rot, c: sh.c, w: sh.w, n: sh.n });
  const degOf = sh => Math.round(((deg(sh.rot || 0) % 360) + 360) % 360);
  // the size while it is being drawn or stretched, counted in squares like the ruler
  const shapeLabel = sh => {
    const text = sh.shape === 'circle' ? 'רדיוס ' + len(sh.rx, 0) : sh.shape === 'poly' ? 'צלע ' + len(2 * sh.rx * Math.sin(Math.PI / sh.n), 0)
      : len(2 * sh.rx, 0).split(' ')[0] + ' × ' + len(2 * sh.ry, 0);
    const [x, y] = toPage(sh, [0, 1]);
    label(ctx, text, x * w, y * w + 26, w * 0.022, sh.c);
  };
  // the picked-up shape: a dashed frame, a handle at each corner to stretch it and one above it to turn it
  function drawSel() {
    const sh = sel, f = handles(sh), tp = turnPoint(sh), top = toPage(sh, [0, turnSide(sh)]);
    ctx.save();
    ctx.globalCompositeOperation = 'source-over'; ctx.globalAlpha = 1;
    ctx.strokeStyle = '#A5ACFF'; ctx.lineWidth = 1.5; ctx.setLineDash([6, 5]);
    ctx.beginPath(); f.forEach(({ p }, k) => k ? ctx.lineTo(p[0] * w, p[1] * w) : ctx.moveTo(p[0] * w, p[1] * w)); ctx.closePath();
    ctx.moveTo(top[0] * w, top[1] * w); ctx.lineTo(tp[0] * w, tp[1] * w); ctx.stroke();
    ctx.setLineDash([]);
    const dot = ([x, y], r) => { ctx.beginPath(); ctx.arc(x * w, y * w, r, 0, Math.PI * 2); ctx.fillStyle = '#F1F5F9'; ctx.fill(); ctx.lineWidth = 2.5; ctx.strokeStyle = '#5B5CE6'; ctx.stroke(); };
    f.forEach(({ p }) => dot(p, 9));
    dot(tp, 11);
    // the turning arrow inside the top handle
    ctx.beginPath(); ctx.arc(tp[0] * w, tp[1] * w, 5, -Math.PI * 0.9, Math.PI * 0.4); ctx.lineWidth = 2; ctx.stroke();
    ctx.restore();
    if (edit?.mode === 'turn') label(ctx, degOf(sh) + '°', tp[0] * w, tp[1] * w - 24, w * 0.022, sh.c);
    if (edit?.mode === 'size') shapeLabel(sh);
  }
  // the small bar under the picked-up shape: its sides (a polygon) and deleting it
  function placeBar() {
    if (!sel || edit) { bar.hidden = true; return; }
    const poly = sel.shape === 'poly';
    const want = `${sel.shape}:${sel.n || ''}`;
    if (bar.dataset.for !== want) {
      bar.dataset.for = want;
      bar.innerHTML = `${poly ? `<button class="mini" data-sides="-1" aria-label="פחות צלעות" ${sel.n <= 5 ? 'disabled' : ''}>−</button>
        <span class="shape-name">${POLY[sel.n]}</span>
        <button class="mini" data-sides="1" aria-label="עוד צלע" ${sel.n >= 8 ? 'disabled' : ''}>+</button>` : `<span class="shape-name">${SHAPES[sel.shape][0]}</span>`}
        <button class="mini danger" data-shape-del>מחיקה</button>`;
    }
    bar.hidden = false;
    const ys = [...handles(sel).map(x => x.p[1]), turnPoint(sel)[1]], xs = handles(sel).map(x => x.p[0]);
    const below = Math.max(...ys) * w + 18, mid = (Math.min(...xs) + Math.max(...xs)) / 2 * w;
    const bw = bar.offsetWidth, bh = bar.offsetHeight;
    const top = below + bh > h - 4 ? Math.max(4, Math.min(...ys) * w - bh - 18) : below;
    bar.style.left = Math.max(4, Math.min(w - bw - 4, mid - bw / 2)) + 'px';
    bar.style.top = Math.max(4, Math.min(h - bh - 4, top)) + 'px';
  }
  bar.addEventListener('pointerdown', e => e.stopPropagation());
  bar.addEventListener('click', e => {
    const sides = e.target.closest('[data-sides]'), del = e.target.closest('[data-shape-del]');
    if (sides && sel) { const before = keep(sel); sel.n = Math.max(5, Math.min(8, sel.n + +sides.dataset.sides)); changed(sel, before); redraw(); }
    if (del && sel) dropShape(sel);
  });
  // picking a shape up shows its colour and thickness on the toolbar, so changing them changes the shape
  const follow = sh => { pen.c = sh.c; const i = WIDTHS.pencil.indexOf(sh.w); if (i >= 0) pen.wi = i; };
  const pick = sh => { sel = sh; if (sh) { follow(sh); markAll(); } };
  // one step on the undo list for each change to a shape
  const changed = (sh, before) => {
    const after = keep(sh);
    if (Object.keys(after).every(k => after[k] === before[k])) return;
    // undone while it is still picked up: the toolbar shows its colour again, so the next tap doesn't repaint it
    const show = () => { if (sel === sh) { follow(sh); markToolbar(); } redrawers.get(b)?.(); save(); };
    record({ b, undo: () => { Object.assign(sh, before); show(); }, redo: () => { Object.assign(sh, after); show(); } });
    save();
  };
  const dropShape = sh => {
    const i = b.strokes.indexOf(sh);
    if (i < 0) return;
    b.strokes.splice(i, 1); sel = null;
    const show = () => { redrawers.get(b)?.(); save(); };
    record({ b, undo: () => { b.strokes.splice(Math.min(i, b.strokes.length), 0, sh); show(); }, redo: () => { b.strokes = b.strokes.filter(x => x !== sh); show(); } });
    save(); redraw();
  };
  // a touch with the shapes tool: on a handle, inside a shape, or on clear paper to draw a new one
  function startShape(q, t) {
    if (sel && near(turnPoint(sel), q)) return (edit = { mode: 'turn', sh: sel, before: keep(sel), side: -turnSide(sel) });
    const corner = sel && handles(sel).find(x => near(x.p, q));
    if (corner) return (edit = { mode: 'size', sh: sel, before: keep(sel), c: corner.c, o: toPage(sel, [-corner.c[0], -corner.c[1]]) });
    const hit = shapeAt(q);
    if (hit) { pick(hit); return (edit = { mode: 'move', sh: hit, before: keep(hit), off: [q[0] - hit.x, q[1] - hit.y] }); }
    pick(null);
    const from = snap(q);
    const sh = { t, kind: 'shape', shape: pen.shape, ...(pen.shape === 'poly' && { n: 6 }), x: from[0], y: from[1], rx: 0, ry: 0, rot: 0, c: pen.c, w: widthOf('pencil') };
    live = sh;
    edit = { mode: 'new', sh, from };
  }
  // the turn snaps to whole steps of 15°, the ones a maths book uses, when it comes near one
  const turnTo = r => { let d = deg(r); const k = Math.round(d / 15) * 15; if (Math.abs(d - k) < 5) d = k; return +((d % 360 + 360) % 360 * Math.PI / 180).toFixed(4); };
  const straight = sh => !(sh.rot % (Math.PI / 2) > 0.001 && Math.PI / 2 - sh.rot % (Math.PI / 2) > 0.001);
  function moveShape(q) {
    const { sh } = edit;
    if (edit.mode === 'new') boxShape(sh, edit.from, snap(q));
    else if (edit.mode === 'move') {
      let x = q[0] - edit.off[0], y = q[1] - edit.off[1];
      // on squared paper an upright shape's corner settles on a corner of the squares
      if (straight(sh)) { const [cx, cy] = snap([x - sh.rx, y - sh.ry]); x = cx + sh.rx; y = cy + sh.ry; }
      else [x, y] = snap([x, y]);
      sh.x = +x.toFixed(4); sh.y = +y.toFixed(4);
    } else if (edit.mode === 'turn') sh.rot = turnTo(Math.atan2(q[1] - sh.y, q[0] - sh.x) + edit.side * Math.PI / 2);
    else if (edit.mode === 'size') {
      // the opposite corner stays where it is; the shape spans from it to the finger
      const p = straight(sh) ? snap(q) : q;
      let [dx, dy] = turn([p[0] - edit.o[0], p[1] - edit.o[1]], -(sh.rot || 0));
      dx = (Math.sign(dx) || edit.c[0]) * Math.max(Math.abs(dx), SQ); dy = (Math.sign(dy) || edit.c[1]) * Math.max(Math.abs(dy), SQ);
      if (EVEN.includes(sh.shape)) { const m = Math.max(Math.abs(dx), Math.abs(dy)); dx = Math.sign(dx) * m; dy = Math.sign(dy) * m; }
      const [cx, cy] = turn([dx / 2, dy / 2], sh.rot || 0);
      Object.assign(sh, { x: +(edit.o[0] + cx).toFixed(4), y: +(edit.o[1] + cy).toFixed(4), rx: +Math.abs(dx / 2).toFixed(4), ry: +Math.abs(dy / 2).toFixed(4) });
    }
  }
  function endShape() {
    const { sh, mode, before } = edit;
    edit = null;
    if (mode === 'new') {
      live = null;
      if (sh.rx * w < 8 && sh.ry * w < 8) return;  // a tap on clear paper only puts the shape down
      commit(sh); pick(sh);
    } else changed(sh, before);
  }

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
  const mark = () => {
    wrap.dataset.active = pen.tool; cv.style.cursor = toolCursor(w); if (hint) hint.textContent = HINTS[pen.tool];
    if (pen.tool !== 'protractor' && arm) { arm = null; redraw(); }
    // another tool puts the shape down; a colour or a thickness picked while it is up goes to the shape
    if (sel && pen.tool !== 'shapes') { sel = null; redraw(); }
    else if (sel && (sel.c !== pen.c || sel.w !== widthOf('pencil'))) { const before = keep(sel); sel.c = pen.c; sel.w = widthOf('pencil'); changed(sel, before); redraw(); }
  };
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
  // a finger that draws keeps the page still; a second finger makes it a zoom, and the line it began goes
  const drop = () => {
    if (by?.type !== 'touch') return;
    by = null; live = null; if (arm?.drawing) arm = null;
    if (edit) { if (edit.mode !== 'new') Object.assign(edit.sh, edit.before); edit = null; }
    redraw();
  };
  const fingers = guardTouch(wrap, () => by?.type === 'touch');
  wrap.addEventListener('pointerdown', e => {
    let tool = pen.tool;
    const who = penSeen(e);
    if (fingers(e)) return drop();
    if (who === 'pen') { if (tool === 'type' || tool === 'hand') tool = 'pencil'; }  // the pencil always writes
    else if (tool === 'type' || tool === 'hand') return;          // a finger or mouse types, or moves the page
    else if (who === 'palm') return;                              // a hand on the page
    if (by && by.id !== e.pointerId) {
      if (who !== 'pen' || by.type === 'pen') return;
      live = null; if (arm?.drawing) arm = null;
      if (edit) { if (edit.mode !== 'new') Object.assign(edit.sh, edit.before); edit = null; }
    }
    e.preventDefault();
    const p = at(e), t = Date.now();
    if (tool === 'shapes') {
      try { wrap.setPointerCapture(e.pointerId); } catch (err) {}
      by = { id: e.pointerId, type: e.pointerType };
      startShape(p, t);
      return redraw();
    }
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
    if (edit && by?.id === e.pointerId) { moveShape(at(e)); return redraw(); }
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
    if (edit) { endShape(); return redraw(); }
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
