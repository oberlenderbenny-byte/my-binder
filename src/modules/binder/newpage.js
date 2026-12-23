// "הוספת דף" opens a window with the kinds of page: squared, lined or plain paper (the notebook's usual
// one first), or a photo of a page. One photo tile: on the iPad it asks "camera or photos" by itself,
// and whether to turn the photo into text is chosen after, on the photo. The choice waits in `waiting`
// until the lesson opens: a new lesson starts on it, today's lesson gets it added.

import { ICON, esc } from '../../core/ui.js';
import { paperOf, PAPER_NAME } from './common.js';

// lesson id → { paper } or { file }; the lesson page takes it once
export const waiting = new Map();

const PAPER_SAY = { grid: 'למתמטיקה, גרפים וטבלאות', lines: 'לכתיבה ולסיכומים', plain: 'לציור ולשרטוט חופשי' };

// resolves with the choice, or null when the window is closed without one
export function pickPage(s) {
  const usual = paperOf(s);
  const papers = [usual, ...['grid', 'lines', 'plain'].filter(p => p !== usual)];
  const dlg = document.createElement('dialog');
  dlg.className = 'np-dialog';
  dlg.setAttribute('aria-labelledby', 'npTitle');
  dlg.innerHTML = `
    <div class="np-head">
      <h2 id="npTitle">על מה נכתוב היום?</h2>
      <button class="icon-btn" data-np-close aria-label="סגירה">×</button>
    </div>
    <div class="np-tiles">
      ${papers.map(p => `
        <button class="np-tile" data-np-paper="${p}">
          <span class="np-thumb paper-${p}" aria-hidden="true"></span>
          <span class="np-name"><b>דף ${esc(PAPER_NAME[p])}</b><span>${p === usual ? 'הדף הרגיל של המחברת' : PAPER_SAY[p]}</span></span>
        </button>`).join('')}
      <label class="np-tile" data-np-photo>
        <span class="np-thumb" aria-hidden="true">${ICON.camera}</span>
        <span class="np-name"><b>מצלמים דף</b><span>צילום, תמונה או PDF</span></span>
        <input type="file" accept="image/*,application/pdf,.pdf" hidden>
      </label>
    </div>`;
  document.body.append(dlg);
  return new Promise(resolve => {
    let done = false;
    const end = v => { if (done) return; done = true; resolve(v); dlg.close(); dlg.remove(); };
    dlg.addEventListener('close', () => end(null));
    dlg.querySelector('[data-np-close]').onclick = () => end(null);
    // a tap on the dim area around the window closes it
    dlg.addEventListener('click', e => { if (e.target === dlg) end(null); });
    dlg.querySelectorAll('[data-np-paper]').forEach(b => b.onclick = () => end({ paper: b.dataset.npPaper }));
    dlg.querySelectorAll('[data-np-photo]').forEach(t => {
      const input = t.querySelector('input');
      input.onchange = () => { const f = input.files[0]; if (f) end({ file: f }); };
    });
    dlg.showModal();
    dlg.querySelector('[data-np-paper]').focus();
  });
}
