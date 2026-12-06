// How the writing in a notebook reads: letter size, spacing and the paper's colour.
// Each notebook keeps its own (subject.read), so English can be bigger than maths;
// a new notebook starts from the defaults she picked in settings (prefs.size, prefs.space).

import { esc } from './ui.js';
import { state } from './state.js';

export const SIZES = [0.9, 1, 1.15, 1.3, 1.45];
export const SPACES = {
// rows: how many squares one line of text takes on squared paper (lined paper keeps its own lines)
  tight: { name: 'צפוף', ls: '0', ws: '0', lh: 1.5, rows: 1.5 },
  normal: { name: 'רגיל', ls: '0', ws: '0', lh: 1.7, rows: 2 },
  wide: { name: 'מרווח', ls: '.06em', ws: '.22em', lh: 2, rows: 3 },
};
// the app's own page (white in the light look, dark in the dark one), or a soft light paper; on any
// light paper the pens write in their dark twins
export const TINTS = {
  none: { name: 'כהה' },
  cream: { name: 'שמנת', bg: '#FBF3E0' },
  blue: { name: 'תכלת', bg: '#E4EEF9' },
  green: { name: 'ירוק', bg: '#E5F3E6' },
  rose: { name: 'ורוד', bg: '#FAE8EA' },
  grey: { name: 'אפור', bg: '#ECEDF0' },
};
export const DEFAULT = { size: 1, space: 'normal', tint: 'none' };

export const readOf = subject => ({ ...DEFAULT, size: state.prefs.size, space: state.prefs.space, ...(subject && subject.read) });
const lightLook = () => state.prefs.theme !== 'dark';
const paperOf = r => TINTS[r.tint]?.bg || (lightLook() ? '#FFFFFF' : null);
export const isLight = r => !!paperOf(r);
const tintName = (k, v) => k === 'none' && lightLook() ? 'לבן' : v.name;

export function apply(el, r) {
  const sp = SPACES[r.space] || SPACES.normal;
  el.style.setProperty('--rs', r.size);
  el.style.setProperty('--ls', sp.ls);
  el.style.setProperty('--ws', sp.ws);
  el.style.setProperty('--lh', sp.lh);
  el.style.setProperty('--rows', sp.rows);
  if (isLight(r)) { el.dataset.paperTint = TINTS[r.tint]?.bg ? r.tint : 'white'; el.style.setProperty('--paper', paperOf(r)); }
  else { delete el.dataset.paperTint; el.style.removeProperty('--paper'); }
}

// the "Aa" button and its small menu; onChange gets the new settings on every tap
export function picker(r, who) {
  const step = SIZES.indexOf(r.size);
  return `
    <div class="read-wrap">
      <button class="icon-btn read-btn" id="readBtn" aria-haspopup="true" aria-expanded="false" aria-controls="readMenu" aria-label="גודל, ריווח וצבע">Aa</button>
      <div class="read-menu" id="readMenu" role="dialog" aria-label="איך הדף נראה" hidden>
        <div class="read-row">
          <span class="read-label">גודל הכתב</span>
          <div class="read-size">
            <button class="mini" data-size="-1" aria-label="כתב קטן יותר" ${step <= 0 ? 'disabled' : ''}>א-</button>
            <span class="read-sample" aria-live="polite">${Math.round(r.size * 100)}%</span>
            <button class="mini" data-size="1" aria-label="כתב גדול יותר" ${step >= SIZES.length - 1 ? 'disabled' : ''}>א+</button>
          </div>
        </div>
        <div class="read-row">
          <span class="read-label">ריווח</span>
          <div class="read-seg" role="radiogroup" aria-label="ריווח">
            ${Object.entries(SPACES).map(([k, v]) => `<button class="mini" role="radio" data-space="${k}" aria-checked="${r.space === k}">${v.name}</button>`).join('')}
          </div>
        </div>
        <div class="read-row">
          <span class="read-label">צבע הדף</span>
          <div class="read-tints" role="radiogroup" aria-label="צבע הדף">
            ${Object.entries(TINTS).map(([k, v]) => `<button class="tint" role="radio" data-tint="${k}" aria-checked="${r.tint === k}" style="--sw:${v.bg || 'var(--surface)'}"><span></span>${tintName(k, v)}</button>`).join('')}
          </div>
        </div>
        <p class="muted-sm">נשמר למחברת ${esc(who)}</p>
      </div>
    </div>`;
}

export function bindPicker(root, r, onChange) {
  const btn = root.querySelector('#readBtn'), menu = root.querySelector('#readMenu');
  const show = on => { menu.hidden = !on; btn.setAttribute('aria-expanded', on); btn.setAttribute('aria-pressed', on); };
  btn.onclick = e => { e.stopPropagation(); show(menu.hidden); };
  const outside = e => { if (!menu.hidden && !e.target.closest('.read-wrap')) show(false); };
  const esc = e => { if (e.key === 'Escape' && !menu.hidden) show(false); };
  document.addEventListener('pointerdown', outside);
  document.addEventListener('keydown', esc);
  const mark = () => {
    const i = SIZES.indexOf(r.size);
    menu.querySelector('.read-sample').textContent = Math.round(r.size * 100) + '%';
    menu.querySelector('[data-size="-1"]').disabled = i <= 0;
    menu.querySelector('[data-size="1"]').disabled = i >= SIZES.length - 1;
    menu.querySelectorAll('[data-space]').forEach(b => b.setAttribute('aria-checked', b.dataset.space === r.space));
    menu.querySelectorAll('[data-tint]').forEach(b => b.setAttribute('aria-checked', b.dataset.tint === r.tint));
  };
  menu.addEventListener('click', e => {
    const size = e.target.closest('[data-size]'), space = e.target.closest('[data-space]'), tint = e.target.closest('[data-tint]');
    if (size) r.size = SIZES[Math.max(0, Math.min(SIZES.length - 1, SIZES.indexOf(r.size) + +size.dataset.size))] ?? 1;
    else if (space) r.space = space.dataset.space;
    else if (tint) r.tint = tint.dataset.tint;
    else return;
    mark();
    onChange(r);
  });
  return () => { document.removeEventListener('pointerdown', outside); document.removeEventListener('keydown', esc); };
}
