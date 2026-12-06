// "דף שיעור חדש" opens a window with every kind of page a lesson can start on: squared, lined or plain
// paper (the notebook's usual one first), or a photo: a page from the camera or the photos, or a photo
// read straight into text. The choice waits in `waiting` until the lesson opens and makes its first page.

import { ICON, esc } from '../../core/ui.js';
import { paperOf, PAPER_NAME } from './common.js';

// lesson id → { paper } or { file, toText }; the lesson page takes it once
export const waiting = new Map();

const PAPER_SAY = { grid: 'למתמטיקה, גרפים וטבלאות', lines: 'לכתיבה ולסיכומים', plain: 'לציור ולשרטוט חופשי' };

// resolves with the choice, or null when the window is closed without one
export function pickPage(s) {
  const usual = paperOf(s);
  const papers = [usual, ...['grid', 'lines', 'plain'].filter(p => p !== usual)];
  const photo = (kind, camera, icon, name, say) => `
    <label class="np-tile" data-np-photo="${kind}">
      <span class="np-thumb" aria-hidden="true">${icon}</span>
      <span class="np-name"><b>${name}</b><span>${say}</span></span>
      <input type="file" accept="image/*" ${camera ? 'capture="environment"' : ''} hidden>
    </label>`;
  const dlg = document.createElement('dialog');
  dlg.className = 'np-dialog';
  dlg.setAttribute('aria-labelledby', 'npTitle');
  dlg.innerHTML = `
    <div class="np-head">
      <h2 id="npTitle">איזה דף לפתוח?</h2>
      <button class="icon-btn" data-np-close aria-label="סגירה">×</button>
    </div>
    <h3 class="np-sec">דף ריק</h3>
    <div class="np-tiles papers">
      ${papers.map(p => `
        <button class="np-tile" data-np-paper="${p}">
          <span class="np-thumb paper-${p}" aria-hidden="true"></span>
          <span class="np-name"><b>דף ${esc(PAPER_NAME[p])}</b><span>${p === usual ? 'הדף הרגיל של המחברת' : PAPER_SAY[p]}</span></span>
        </button>`).join('')}
    </div>
    <h3 class="np-sec">מצילום</h3>
    <div class="np-tiles">
      ${photo('page', true, ICON.camera, 'צילום דף', 'מצלמים דף מהכיתה')}
      ${photo('page', false, ICON.images, 'דף מהתמונות', 'תמונה שכבר צילמתי')}
      ${photo('text', true, ICON.notes, 'צילום לטקסט', 'המילים מהתמונה, להקראה')}
      ${photo('text', false, ICON.images, 'טקסט מתמונה', 'מתמונה שכבר צילמתי')}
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
      input.onchange = () => { const f = input.files[0]; if (f) end({ file: f, toText: t.dataset.npPhoto === 'text' }); };
    });
    dlg.showModal();
    dlg.querySelector('[data-np-paper]').focus();
  });
}
