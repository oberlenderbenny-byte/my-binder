// A photographed or scanned page that the lesson is written on top of: pen strokes over its
// diagrams, measurements, text boxes and recorded voice notes pinned to a spot.
//   scan block: { id, type: 'scan', title, at, image, strokes: [...], marks: [...], ocr?, ocrSure?, ocrMarks? }
//   ocr: the text read off the page; ocrSure: how sure the reader was (0-100); ocrMarks: highlighted lines
//   mark: { id, t, kind: 'text' | 'measure' | 'voice' | 'part', x, y, x2?, y2?, text?, audio? }
//   a part is a box she drew around a piece of the page to hear only it; its text is kept to hear again
// Positions are fractions of the page's width, so everything stays in place at any size.

import { esc, ICON } from '../core/ui.js';
import { speakQueue, stopSpeaking, isSpeaking, onSpeaking, pieces } from '../core/speech.js';
import { onPen, penTool, penStroke, remember, toolCursor, penSeen, guardTouch } from './draw.js';
import { readText } from '../core/ocr.js';

const MAX = 1800;            // longest side kept, in pixels: sharp enough to read, small enough to store
const BOX = 0.36;            // width of a text box, as a share of the page
const MEASURE = '#D97706';
// writing uses the lesson's toolbar: its pencil, marker or eraser. Above the photo there are only
// "read the page", "read a part" and a ⋯ menu; measuring, a text box and a voice note are one-off
// tools from that menu, used once and then the page is back to writing or scrolling.
const ONCE = [['measure', 'מדידה'], ['text', 'תיבת טקסט'], ['voice', 'הערה קולית']];
const HINTS = {
  view: '',
  pen: '',
  part: 'מסמנים מלבן סביב החלק שרוצים לשמוע.',
  erase: 'מעבירים על קו כדי למחוק אותו. לחיצה על טקסט, מידה או הערה מוחקת אותם.',
  measure: 'מותחים קו בין שתי נקודות, ואז כותבים את המידה.',
  text: 'לוחצים במקום שבו הטקסט יתחיל.',
  voice: 'לוחצים על מקום בדף כדי להקליט שם הערה. לחיצה על הסימן עוצרת.',
};

const loadImg = src => new Promise((res, rej) => { const i = new Image(); i.onload = () => res(i); i.onerror = rej; i.src = src; });
const canvasOf = (w, h) => Object.assign(document.createElement('canvas'), { width: w, height: h });
const uid = () => 'm' + Date.now().toString(36) + Math.random().toString(36).slice(2, 5);

// ---------- getting the page in ----------
export async function importImage(file) {
  const url = URL.createObjectURL(file);
  try {
    const img = await loadImg(url);
    const k = Math.min(1, MAX / Math.max(img.naturalWidth, img.naturalHeight));
    const c = canvasOf(Math.round(img.naturalWidth * k), Math.round(img.naturalHeight * k));
    c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
    return c.toDataURL('image/jpeg', 0.85);
  } finally { URL.revokeObjectURL(url); }
}

// make a photo look scanned: grey, the paper white and the writing dark
async function enhance(src) {
  const img = await loadImg(src);
  const c = canvasOf(img.naturalWidth, img.naturalHeight), ctx = c.getContext('2d');
  ctx.drawImage(img, 0, 0);
  const d = ctx.getImageData(0, 0, c.width, c.height), px = d.data;
  const hist = new Uint32Array(256);
  for (let i = 0; i < px.length; i += 4) hist[(px[i] * 0.3 + px[i + 1] * 0.59 + px[i + 2] * 0.11) | 0]++;
  const at = share => { let n = 0; const goal = share * px.length / 4; for (let v = 0; v < 256; v++) if ((n += hist[v]) >= goal) return v; return 255; };
  const lo = at(0.02), hi = Math.max(lo + 1, at(0.6));  // most of a page is paper, so its brightness sits high
  for (let i = 0; i < px.length; i += 4) {
    const g = Math.min(1, Math.max(0, ((px[i] * 0.3 + px[i + 1] * 0.59 + px[i + 2] * 0.11) - lo) / (hi - lo)));
    px[i] = px[i + 1] = px[i + 2] = 255 * g ** 1.4;
  }
  ctx.putImageData(d, 0, 0);
  return c.toDataURL('image/jpeg', 0.85);
}

export async function rotate(src) {
  const img = await loadImg(src);
  const c = canvasOf(img.naturalHeight, img.naturalWidth), ctx = c.getContext('2d');
  ctx.translate(c.width, 0); ctx.rotate(Math.PI / 2);
  ctx.drawImage(img, 0, 0);
  return c.toDataURL('image/jpeg', 0.85);
}

// ---------- the card ----------
export const toolsHTML = (id = 'scan') => `
  <div class="scan-tools">
    <button class="btn primary" data-ocr>${ICON.speaker}<span>הקראת הדף</span></button>
    <button class="btn soft" data-mode="part" aria-pressed="false">${ICON.search}<span>הקראת חלק</span></button>
    <div class="pop-wrap">
      <button class="icon-btn scan-more" data-pop aria-haspopup="menu" aria-expanded="false" aria-controls="scanMenu-${id}" aria-label="עוד פעולות על התמונה">⋯</button>
      <div class="pop-menu scan-menu" id="scanMenu-${id}" role="menu" hidden>
        ${ONCE.map(([m, label]) => `<button role="menuitem" data-mode="${m}">${label}</button>`).join('')}
        <div class="menu-sep"></div>
        <button role="menuitem" data-rotate>סיבוב</button>
        <button role="menuitem" data-enhance>שיפור התמונה</button>
        <button role="menuitem" data-export>שמירה כתמונה</button>
      </div>
    </div>
  </div>`;

export const stageHTML = () => `
  <p class="scan-hint" aria-live="polite"></p>
  <div class="scan-stage" data-mode="view">
    <img alt="הדף המצולם">
    <canvas></canvas>
    <div class="scan-marks"></div>
  </div>`;

export function mount(box, b, { save, name, lang = 'he', onRead = null }) {
  b.strokes ||= []; b.marks ||= [];
  const stage = box.querySelector('.scan-stage');
  const img = stage.querySelector('img');
  const cv = stage.querySelector('canvas'), ctx = cv.getContext('2d');
  const layer = stage.querySelector('.scan-marks');
  const hint = box.querySelector('.scan-hint');
  let mode = 'view', w = 0, live = null, rec = null, playing = null, by = null;

  const erasing = () => mode === 'pen' && penTool() === 'eraser';
  // the page's own way: writing with the toolbar's pen, or scrolling while typing is picked
  const FROM_TOOL = { pencil: 'pen', marker: 'pen', eraser: 'pen', ruler: 'measure' };
  const base = () => FROM_TOOL[penTool()] || 'view';
  const setMode = m => {
    mode = m; stage.dataset.mode = m; hint.textContent = HINTS[erasing() ? 'erase' : m];
    if (m !== base() && m !== 'pen') {
      // a one-off tool says what to do and how to leave it
      const done = Object.assign(document.createElement('button'), { className: 'mini', textContent: 'ביטול' });
      done.onclick = () => setMode(base());
      hint.append(' ', done);
    }
    cv.style.cursor = mode === 'pen' ? toolCursor(w || stage.clientWidth) : '';
    box.querySelectorAll('[data-mode="part"]').forEach(x => x.setAttribute('aria-pressed', m === 'part'));
  };
  const offPen = onPen(() => setMode(base()));

  // strokes and measuring lines are drawn; text, labels and voice notes are elements on top
  const paintStroke = (g, st, s) => {
    const p = st.pts;
    g.globalCompositeOperation = st.erase ? 'destination-out' : 'source-over';
    g.globalAlpha = st.a || 1;
    g.strokeStyle = st.c; g.lineWidth = st.w * s;
    g.beginPath(); g.moveTo(p[0] * s, p[1] * s);
    if (p.length === 2) g.lineTo(p[0] * s + 0.1, p[1] * s);
    for (let k = 2; k < p.length; k += 2) g.lineTo(p[k] * s, p[k + 1] * s);
    g.stroke();
  };
  const paintMeasure = (g, m, s) => {
    const [x1, y1, x2, y2] = [m.x * s, m.y * s, m.x2 * s, m.y2 * s];
    const len = Math.hypot(x2 - x1, y2 - y1) || 1, nx = -(y2 - y1) / len * s * 0.012, ny = (x2 - x1) / len * s * 0.012;
    g.globalCompositeOperation = 'source-over';
    g.globalAlpha = 1;
    g.strokeStyle = MEASURE; g.lineWidth = s * 0.003;
    g.beginPath();
    g.moveTo(x1, y1); g.lineTo(x2, y2);
    g.moveTo(x1 - nx, y1 - ny); g.lineTo(x1 + nx, y1 + ny);
    g.moveTo(x2 - nx, y2 - ny); g.lineTo(x2 + nx, y2 + ny);
    g.stroke();
  };
  const redraw = () => {
    w = stage.clientWidth;
    const h = stage.clientHeight, dpr = window.devicePixelRatio || 1;
    cv.width = w * dpr; cv.height = h * dpr;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.lineCap = ctx.lineJoin = 'round';
    b.strokes.forEach(st => paintStroke(ctx, st, w));
    b.marks.filter(m => m.kind === 'measure').forEach(m => paintMeasure(ctx, m, w));
    if (live && live.kind === 'measure') paintMeasure(ctx, live, w);
    if (live && live.kind === 'part') {
      ctx.globalCompositeOperation = 'source-over'; ctx.globalAlpha = 1;
      ctx.setLineDash([8, 6]); ctx.strokeStyle = '#2563EB'; ctx.lineWidth = 3;
      ctx.strokeRect(live.x * w, live.y * w, (live.x2 - live.x) * w, (live.y2 - live.y) * w);
      ctx.setLineDash([]);
    }
    stage.style.setProperty('--u', w / 100 + 'px');
  };

  // ---------- marks ----------
  const pos = (x, y) => `left:calc(var(--u) * ${x * 100});top:calc(var(--u) * ${y * 100})`;
  const voices = () => b.marks.filter(m => m.kind === 'voice');
  const markHTML = m => {
    if (m.kind === 'part') return `<button class="scan-part" data-mark="${m.id}" style="${pos(Math.min(m.x, m.x2), Math.min(m.y, m.y2))};width:calc(var(--u) * ${Math.abs(m.x2 - m.x) * 100});height:calc(var(--u) * ${Math.abs(m.y2 - m.y) * 100})" aria-label="הקראת החלק המסומן"></button>`;
    if (m.kind === 'text') return `<textarea class="scan-text" id="mk-${m.id}" data-mark="${m.id}" style="${pos(Math.max(m.x, BOX) - BOX, m.y)}" placeholder="כתבי כאן">${esc(m.text)}</textarea>`;
    if (m.kind === 'measure') return `<input class="scan-measure" data-mark="${m.id}" style="${pos((m.x + m.x2) / 2, (m.y + m.y2) / 2)}" value="${esc(m.text)}" placeholder="מידה" aria-label="מידה">`;
    const n = voices().indexOf(m) + 1;
    const state = rec && rec.m === m ? 'recording' : playing && playing.m === m ? 'playing' : m.audio ? '' : 'empty';
    return `<button class="scan-voice ${state}" data-mark="${m.id}" style="${pos(m.x, m.y)}" aria-label="הערה קולית ${n}">${state === 'recording' ? '■' : n}</button>`;
  };
  const grow = ta => { ta.style.height = 'auto'; ta.style.height = ta.scrollHeight + 'px'; };
  const remove = m => { b.marks = b.marks.filter(x => x !== m); renderMarks(); redraw(); save(); };
  // the toolbar's undo takes back what was added here too
  const added = st => {
    const show = () => { if (box.isConnected) { renderMarks(); redraw(); } save(); };
    remember(
      () => { if (st.kind) b.marks = b.marks.filter(x => x !== st); else b.strokes = b.strokes.filter(x => x !== st); show(); },
      () => { if (st.kind) b.marks.push(st); else b.strokes.push(st); show(); },
      b);
  };
  const renderMarks = () => {
    layer.innerHTML = b.marks.map(markHTML).join('');
    layer.querySelectorAll('[data-mark]').forEach(el => {
      const m = b.marks.find(x => x.id === el.dataset.mark);
      el.addEventListener('pointerdown', e => { if (erasing()) { e.preventDefault(); remove(m); } });
      if (m.kind === 'voice') el.onclick = () => !erasing() && voiceTap(m);
      else if (m.kind === 'part') el.onclick = () => !erasing() && hearPart(m);
      else {
        if (el.tagName === 'TEXTAREA') requestAnimationFrame(() => grow(el));
        el.addEventListener('input', () => { m.text = el.value; delete m.waiting; if (el.tagName === 'TEXTAREA') grow(el); save(); });
        // an empty box left behind is just clutter
        el.addEventListener('blur', () => { if (m.kind === 'text' && !m.text.trim() && !m.waiting) remove(m); else if (!m.counted) { m.counted = true; added(m); } });
      }
    });
  };
  const focusMark = m => requestAnimationFrame(() => layer.querySelector(`[data-mark="${m.id}"]`)?.focus());

  // ---------- voice notes ----------
  const toDataURL = blob => new Promise(res => { const r = new FileReader(); r.onload = () => res(r.result); r.readAsDataURL(blob); });
  async function startRecording(m) {
    if (!navigator.mediaDevices?.getUserMedia || !window.MediaRecorder) {
      hint.textContent = 'בדפדפן הזה אי אפשר להקליט. אפשר להוסיף טקסט במקום.';
      return remove(m);
    }
    let stream;
    hint.textContent = 'מבקשת גישה למיקרופון…';
    try { stream = await navigator.mediaDevices.getUserMedia({ audio: true }); }
    catch (e) { hint.textContent = 'צריך לאשר גישה למיקרופון כדי להקליט.'; return remove(m); }
    const r = new MediaRecorder(stream), chunks = [];
    r.ondataavailable = e => e.data.size && chunks.push(e.data);
    r.onstop = async () => {
      stream.getTracks().forEach(t => t.stop());
      clearTimeout(rec?.timer);
      rec = null;
      if (chunks.length) { m.audio = await toDataURL(new Blob(chunks, { type: r.mimeType })); save(); }
      else b.marks = b.marks.filter(x => x !== m);
      renderMarks();
      hint.textContent = m.audio ? 'ההערה נשמרה. לחיצה על הסימן משמיעה אותה.' : HINTS[mode];
    };
    r.start();
    rec = { m, r, timer: setTimeout(() => r.state === 'recording' && r.stop(), 90000) };
    hint.textContent = 'מקליטה… לחיצה על הסימן האדום עוצרת.';
    renderMarks();
  }
  function voiceTap(m) {
    if (rec) { if (rec.m === m) rec.r.stop(); return; }
    if (playing) { playing.a.pause(); const was = playing.m; playing = null; renderMarks(); if (was === m) return; }
    if (!m.audio) return startRecording(m);
    const a = new Audio(m.audio);
    playing = { m, a };
    a.onended = a.onerror = () => { playing = null; renderMarks(); };
    a.play().catch(() => { playing = null; renderMarks(); });
    renderMarks();
  }

  // ---------- touching the page ----------
  const at = e => { const r = cv.getBoundingClientRect(); return [+((e.clientX - r.left) / w).toFixed(4), +((e.clientY - r.top) / w).toFixed(4)]; };
  // a finger that draws holds the page still; a second finger makes it a zoom, and the line it began goes
  const fingers = guardTouch(cv, () => by?.type === 'touch');
  const drop = () => {
    if (by?.type !== 'touch') return;
    if (live && !live.kind) b.strokes = b.strokes.filter(x => x !== live);
    by = null; live = null; redraw();
  };
  cv.addEventListener('pointerdown', e => {
    let how = mode;
    const who = penSeen(e);
    if (fingers(e)) return drop();
    if (who === 'pen') { if (how === 'view') how = 'pen'; }  // the Apple Pencil always writes
    else if (how === 'view') return;
    else if (who === 'palm' && how === 'pen') return;  // a hand on the page
    // one pointer at a time: another finger never joins its line, but the Pencil takes over from a finger
    if (by && by.id !== e.pointerId) {
      if (who !== 'pen' || by.type === 'pen' || !live) return;
      if (!live.kind) b.strokes = b.strokes.filter(x => x !== live);
      live = null;
    }
    e.preventDefault();
    const [x, y] = at(e);
    if (how === 'text') {
      const m = { id: uid(), t: Date.now(), kind: 'text', x, y, text: '' };
      b.marks.push(m); setMode(base()); renderMarks(); focusMark(m);
      return;
    }
    if (how === 'voice') {
      if (rec) return;
      const m = { id: uid(), t: Date.now(), kind: 'voice', x, y };
      b.marks.push(m); setMode(base()); renderMarks(); startRecording(m);
      return;
    }
    try { cv.setPointerCapture(e.pointerId); } catch (err) {}
    by = { id: e.pointerId, type: e.pointerType };
    live = how === 'measure' || how === 'part'
      ? { id: uid(), t: Date.now(), kind: how, x, y, x2: x, y2: y, text: '' }
      : { t: Date.now(), ...penStroke(), pts: [x, y] };
    if (!live.kind) b.strokes.push(live);
    redraw();
  });
  cv.addEventListener('pointermove', e => {
    if (!live || by?.id !== e.pointerId) return;
    const evs = e.getCoalescedEvents?.() || [];
    if (live.kind) [live.x2, live.y2] = at(e);
    else for (const ev of evs.length ? evs : [e]) live.pts.push(...at(ev));
    redraw();
  });
  const end = e => {
    if (by?.id !== e.pointerId) return;
    by = null;
    if (!live) return;
    const m = live; live = null;
    if (m.kind === 'part') {
      redraw();
      if (Math.abs(m.x2 - m.x) < 0.03 || Math.abs(m.y2 - m.y) < 0.015) return;  // a tap, not a box
      b.marks.push(m); renderMarks(); added(m); save();
      setMode(base());
      return readPart(m);
    }
    if (m.kind === 'measure') {
      if (Math.hypot(m.x2 - m.x, m.y2 - m.y) < 0.02) return redraw();  // a tap, not a line
      b.marks.push(m); renderMarks(); focusMark(m);
      if (mode !== base()) setMode(base());
    }
    added(m);
    redraw(); save();
  };
  cv.addEventListener('pointerup', end);
  cv.addEventListener('pointercancel', end);

  // ---------- tools ----------
  box.querySelectorAll('[data-mode]').forEach(x => x.onclick = () => setMode(mode === x.dataset.mode ? base() : x.dataset.mode));
  const busy = async (btn, fn) => { const label = btn.innerHTML; btn.disabled = true; btn.textContent = 'רגע…'; try { await fn(); } finally { btn.disabled = false; btn.innerHTML = label; } };
  // turning the page would move everything written on it, so it only turns while it is clean
  const rotBtn = box.querySelector('[data-rotate]');
  rotBtn.onclick = () => {
    if (b.strokes.length || b.marks.length) { hint.textContent = 'אפשר לסובב רק דף שעוד לא כתבו עליו. אפשר לבטל את מה שנכתב עם "ביטול" בסרגל הכלים.'; return; }
    busy(rotBtn, async () => {
      b.image = await rotate(b.image);
      if (b.original) b.original = await rotate(b.original);
      img.src = b.image; save();
    });
  };
  const enBtn = box.querySelector('[data-enhance]');
  enBtn.onclick = () => busy(enBtn, async () => {
    b.original ||= b.image;
    b.image = b.enhanced ? b.original : await enhance(b.original);
    b.enhanced = !b.enhanced;
    if (!b.enhanced) delete b.original;
    img.src = b.image; save();
    enBtn.setAttribute('aria-pressed', !!b.enhanced);
  });
  enBtn.setAttribute('aria-pressed', !!b.enhanced);
  // "read the page": the printed text is read off the photo once, shown big beside it and read aloud.
  // Once read, the button opens that text again and reads it, without reading the photo once more.
  const ocrBtn = box.querySelector('[data-ocr]');
  ocrBtn.onclick = () => b.ocr !== undefined ? onRead?.({ listen: true }) : busy(ocrBtn, async () => {
    hint.textContent = 'מכינה את קורא הטקסט… בפעם הראשונה זה לוקח קצת זמן.';
    try {
      const { text, confidence } = await readText(b.image, { lang, onProgress: p => { hint.textContent = `קוראת את הדף… ${Math.round(p * 100)}%`; } });
      if (!text) { hint.textContent = 'לא מצאתי טקסט בדף. אפשר לנסות "שיפור התמונה" ואז שוב.'; return; }
      hint.textContent = HINTS[mode];
      b.ocr = text; b.ocrSure = Math.round(confidence); b.ocrMarks = [];
      save(); onRead?.({ listen: true });
    } catch (e) {
      hint.textContent = navigator.onLine ? 'קריאת הטקסט לא הצליחה. נסי שוב.' : 'אין חיבור לאינטרנט. קורא הטקסט צריך אינטרנט עד שהוא נשמר באייפד. נסי שוב כשיש חיבור.';
    }
  });
  // ---------- hearing one part of the page ----------
  // the box is cut out of the photo and only that is read: smaller is quicker and reads better
  const crop = async m => {
    const pic = await loadImg(b.image), k = pic.naturalWidth;
    const x = Math.min(m.x, m.x2) * k, y = Math.min(m.y, m.y2) * k;
    const cw = Math.abs(m.x2 - m.x) * k, ch = Math.abs(m.y2 - m.y) * k;
    // small text reads better a little bigger
    const z = Math.max(1, Math.min(3, 900 / cw));
    const c = canvasOf(Math.round(cw * z), Math.round(ch * z));
    const g = c.getContext('2d');
    g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height);
    g.drawImage(pic, x, y, cw, ch, 0, 0, c.width, c.height);
    return c.toDataURL('image/png');
  };
  let panel = null;
  const showPart = (m, text) => {
    panel?.remove();
    panel = document.createElement('div');
    panel.className = 'scan-heard';
    panel.innerHTML = `<p class="scan-heard-text" ${lang === 'en' ? 'lang="en" dir="ltr"' : ''}></p>
      <div class="scan-heard-acts"><button class="btn soft small" data-again>${ICON.speaker}<span>שוב</span></button>
      <button class="icon-btn" data-heard-close aria-label="סגירה">×</button></div>`;
    const p = panel.querySelector('p');
    const rows = pieces(text).map(t => Object.assign(document.createElement('span'), { textContent: t + ' ' }));
    p.append(...rows);
    stage.after(panel);
    const say = () => speakQueue(rows.map(el => ({ text: el.textContent, el })));
    panel.querySelector('[data-again]').onclick = () => isSpeaking() ? stopSpeaking() : say();
    panel.querySelector('[data-heard-close]').onclick = () => { stopSpeaking(); panel.remove(); panel = null; };
    panel.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
    say();
  };
  async function readPart(m) {
    hint.textContent = 'קוראת את החלק המסומן…';
    try {
      const { text } = await readText(await crop(m), { lang, onProgress: p => { hint.textContent = `קוראת את החלק המסומן… ${Math.round(p * 100)}%`; } });
      hint.textContent = '';
      if (!text) { hint.textContent = 'לא מצאתי טקסט במלבן. אפשר לסמן מלבן קצת גדול יותר.'; return; }
      m.text = text; save();
      showPart(m, text);
    } catch (e) {
      hint.textContent = navigator.onLine ? 'קריאת הטקסט לא הצליחה. נסי שוב.' : 'אין חיבור לאינטרנט. קורא הטקסט צריך אינטרנט עד שהוא נשמר באייפד.';
    }
  }
  // a tap on a marked part reads it again; a part read before shows its text at once
  const hearPart = m => m.text ? showPart(m, m.text) : readPart(m);
  const offSpeak = onSpeaking(on => {
    const again = panel?.querySelector('[data-again]');
    if (again) again.innerHTML = on ? `${ICON.stopSq}<span>עצירה</span>` : `${ICON.speaker}<span>שוב</span>`;
  });

  const exBtn = box.querySelector('[data-export]');
  exBtn.onclick = () => busy(exBtn, () => exportPNG(b, (b.title || name || 'דף מצולם').replace(/[\\/:*?"<>|]/g, ' ')));

  const ro = new ResizeObserver(() => { if (stage.clientWidth && stage.clientWidth !== w) redraw(); });
  img.onload = () => redraw();
  img.src = b.image;
  ro.observe(stage);
  renderMarks();
  setMode(FROM_TOOL[penTool()] === 'pen' ? 'pen' : 'view');

  // dictating on a scan writes into a text box on the page, under the last one
  const addTextBox = () => {
    const below = b.marks.filter(m => m.kind === 'text').reduce((y, m) => Math.max(y, m.y + 0.08), 0.04);
    const m = { id: uid(), t: Date.now(), kind: 'text', x: 0.96, y: +below.toFixed(4), text: '', waiting: true };
    b.marks.push(m); renderMarks();
    added(m); m.counted = true;
    return 'mk-' + m.id;
  };

  return {
    addTextBox,
    dispose: () => {
      ro.disconnect(); offPen(); offSpeak();
      if (panel && isSpeaking()) stopSpeaking();
      if (rec && rec.r.state === 'recording') rec.r.stop();
      if (playing) playing.a.pause();
    },
  };
}

// ---------- one picture with everything on it ----------
function wrap(g, text, max) {
  const lines = [];
  for (const para of text.split('\n')) {
    let line = '';
    for (const word of para.split(' ')) {
      const next = line ? line + ' ' + word : word;
      if (g.measureText(next).width > max && line) { lines.push(line); line = word; } else line = next;
    }
    lines.push(line);
  }
  return lines;
}

export async function exportPNG(b, name) {
  const img = await loadImg(b.image);
  const W = img.naturalWidth, H = img.naturalHeight;
  const c = canvasOf(W, H), g = c.getContext('2d');
  g.drawImage(img, 0, 0);
  // strokes on their own layer, so the eraser removes ink and not the page
  const ink = canvasOf(W, H), ig = ink.getContext('2d');
  ig.lineCap = ig.lineJoin = 'round';
  for (const st of b.strokes) {
    const p = st.pts;
    ig.globalCompositeOperation = st.erase ? 'destination-out' : 'source-over';
    ig.globalAlpha = st.a || 1;
    ig.strokeStyle = st.c; ig.lineWidth = st.w * W;
    ig.beginPath(); ig.moveTo(p[0] * W, p[1] * W);
    if (p.length === 2) ig.lineTo(p[0] * W + 0.1, p[1] * W);
    for (let k = 2; k < p.length; k += 2) ig.lineTo(p[k] * W, p[k + 1] * W);
    ig.stroke();
  }
  g.drawImage(ink, 0, 0);

  const font = px => `600 ${px}px Heebo, Arial, sans-serif`;
  g.direction = 'rtl';
  const label = (text, x, y, px, color) => {
    g.font = font(px);
    const tw = g.measureText(text).width, pad = px * 0.35;
    g.fillStyle = 'rgba(255,255,255,0.92)';
    g.fillRect(x - tw / 2 - pad, y - px * 0.85 - pad, tw + pad * 2, px * 1.1 + pad * 2);
    g.fillStyle = color; g.textAlign = 'center';
    g.fillText(text, x, y);
  };
  let n = 0;
  for (const m of b.marks) {
    if (m.kind === 'measure') {
      const [x1, y1, x2, y2] = [m.x * W, m.y * W, m.x2 * W, m.y2 * W];
      const len = Math.hypot(x2 - x1, y2 - y1) || 1, nx = -(y2 - y1) / len * W * 0.012, ny = (x2 - x1) / len * W * 0.012;
      g.strokeStyle = MEASURE; g.lineWidth = W * 0.003; g.lineCap = 'round';
      g.beginPath();
      g.moveTo(x1, y1); g.lineTo(x2, y2);
      g.moveTo(x1 - nx, y1 - ny); g.lineTo(x1 + nx, y1 + ny);
      g.moveTo(x2 - nx, y2 - ny); g.lineTo(x2 + nx, y2 + ny);
      g.stroke();
      if (m.text.trim()) label(m.text.trim(), (x1 + x2) / 2, (y1 + y2) / 2 - W * 0.012, W * 0.022, MEASURE);
    }
    if (m.kind === 'text' && m.text.trim()) {
      const px = W * 0.026, right = Math.max(m.x, BOX) * W, top = m.y * W;
      g.font = font(px);
      const lines = wrap(g, m.text.trim(), BOX * W - px);
      g.fillStyle = 'rgba(255,255,255,0.88)';
      g.fillRect(right - BOX * W, top, BOX * W, lines.length * px * 1.5 + px * 0.6);
      g.fillStyle = '#1E1B4B'; g.textAlign = 'right';
      lines.forEach((line, i) => g.fillText(line, right - px * 0.5, top + px * 1.25 + i * px * 1.5));
    }
    if (m.kind === 'voice') {
      const r = W * 0.016;
      g.fillStyle = '#5B5CE6';
      g.beginPath(); g.arc(m.x * W, m.y * W, r, 0, Math.PI * 2); g.fill();
      g.fillStyle = '#FFFFFF'; g.font = font(r * 1.2); g.textAlign = 'center';
      g.fillText(String(++n), m.x * W, m.y * W + r * 0.42);
    }
  }

  const blob = await new Promise(res => c.toBlob(res, 'image/png'));
  const url = URL.createObjectURL(blob);
  const a = Object.assign(document.createElement('a'), { href: url, download: name + '.png' });
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 10000);
}
