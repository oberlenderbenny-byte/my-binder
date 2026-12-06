// The lesson's tools, few at a time: reading aloud, dictation and recording are always in the header,
// and the pen's basics (pencil, highlighter, eraser, colours, undo) in its toolbar. Everything else
// waits in the "more tools" drawer, and any of it can be put back on the bar for good.
// The app watches which tools she reaches for: one used often (five times, on two days) is offered
// for the bar once. It is never moved without her yes, so the bar doesn't change under her hand.
//   state.prefs.tools: { pinned: [id], use: { id: { n, days: ['YYYY-MM-DD'] } }, asked: [id] }
// In the page, a tool's place on the bar is an element with data-opt-home="id" (display: contents);
// the drawer holds the same element while the tool isn't pinned, so it keeps its handlers and menus.

import { state, save } from './state.js';
import { ICON, esc } from './ui.js';

export const NAMES = {
  type: 'הקלדה', look: 'גודל ומרווח', page: 'הוספת דף', full: 'מסך מלא',
  dict: 'מילון', calc: 'מחשבון', ruler: 'סרגל', shapes: 'צורות', compass: 'מחוגה', axes: 'צירים',
};
const ORDER = Object.keys(NAMES);
export const OFTEN = { n: 5, days: 2 };

const prefs = () => {
  const t = state.prefs.tools ||= {};
  t.pinned ||= []; t.use ||= {}; t.asked ||= [];
  return t;
};
export const pinned = id => prefs().pinned.includes(id);
export function pin(id, on = true) {
  const t = prefs();
  t.pinned = t.pinned.filter(x => x !== id);
  if (on) t.pinned.push(id);
  save();
}
const today = (now = Date.now()) => new Date(now).toISOString().slice(0, 10);
// a use: counted once a half minute at most, so a run of taps on the same tool is one use
const last = {};
export function used(id, now = Date.now()) {
  if (!NAMES[id] || now - (last[id] || 0) < 30e3) return;
  last[id] = now;
  const u = prefs().use[id] ||= { n: 0, days: [] };
  u.n++;
  const d = today(now);
  if (!u.days.includes(d)) u.days = [...u.days, d].slice(-14);
  save();
}
// the tool to offer for the bar now, if any: used often, not on the bar, not offered before
export function offer(available = ORDER) {
  const t = prefs();
  return available.filter(id => !t.pinned.includes(id) && !t.asked.includes(id))
    .find(id => { const u = t.use[id]; return u && u.n >= OFTEN.n && u.days.length >= OFTEN.days; }) || null;
}
export const asked = id => { prefs().asked.push(id); save(); };
// the drawer lists what she uses most first
export const byUse = ids => ids.slice().sort((a, b) => ((prefs().use[b]?.n || 0) - (prefs().use[a]?.n || 0)) || ORDER.indexOf(a) - ORDER.indexOf(b));

// ---------- in the page ----------
// a tool that shows its own name (most do) gets no second one under it
const tileHTML = id => `
  <div class="tool-tile" data-tile="${id}">
    <div class="tile-tool"></div>
    ${id === 'look' || id === 'full' ? `<span class="tile-name">${NAMES[id]}</span>` : ''}
    <button class="tile-pin" data-pin="${id}" aria-pressed="false"></button>
  </div>`;
export const drawerHTML = () => `
  <div class="tool-suggest" id="toolSuggest" role="status" hidden></div>
  <section class="tool-drawer" id="toolDrawer" aria-label="כלים נוספים" hidden>
    <div class="tool-drawer-head">
      <p><b>כלים נוספים</b><span>כלי שמשתמשים בו הרבה אפשר להוסיף לשורת הכלים, והוא יישאר שם.</span></p>
      <button class="icon-btn" data-drawer-close aria-label="סגירת הכלים הנוספים">×</button>
    </div>
    <div class="tool-tiles"></div>
  </section>`;
export const buttonHTML = () => `<button class="act tools-btn" id="toolsBtn" aria-expanded="false" aria-controls="toolDrawer">${GRID}<span>עוד כלים</span></button>`;
const GRID = '<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round" aria-hidden="true"><rect x="4" y="4" width="6.5" height="6.5" rx="1.5"/><rect x="13.5" y="4" width="6.5" height="6.5" rx="1.5"/><rect x="4" y="13.5" width="6.5" height="6.5" rx="1.5"/><rect x="13.5" y="13.5" width="6.5" height="6.5" rx="1.5"/></svg>';

// puts every tool where it belongs now: on the bar (its home) if pinned or forced there, otherwise
// in the drawer. root holds the homes and the drawer; keep: elements that outlive a redraw of the
// toolbar (the reading-look picker); force: ids that must be on the bar at the moment (full screen)
export function arrange(root, { keep = {}, force = [] } = {}) {
  const tiles = root.querySelector('.tool-tiles');
  if (!tiles) return;
  const homes = {};
  root.querySelectorAll('[data-opt-home]').forEach(h => { homes[h.dataset.optHome] = h; });  // the last one wins: the toolbar's
  const present = [];
  for (const id of ORDER) {
    const home = homes[id];
    const fresh = home?.firstElementChild;
    const inTile = tiles.querySelector(`[data-tile="${id}"] .tile-tool`)?.firstElementChild;
    const other = [...root.querySelectorAll(`[data-opt-home="${id}"]`)].map(h => h.firstElementChild).find(Boolean);
    const el = fresh || other || keep[id] || inTile;
    if (!home || !el) { tiles.querySelector(`[data-tile="${id}"]`)?.remove(); continue; }
    present.push(id);
    let tile = tiles.querySelector(`[data-tile="${id}"]`);
    if (!tile) { tiles.insertAdjacentHTML('beforeend', tileHTML(id)); tile = tiles.lastElementChild; }
    const onBar = pinned(id) || force.includes(id);
    if (onBar) home.append(el); else tile.querySelector('.tile-tool').replaceChildren(el);
    tile.classList.toggle('on-bar', onBar);
    tile.hidden = !!el.hidden;
    const p = tile.querySelector('.tile-pin');
    p.setAttribute('aria-pressed', onBar);
    p.disabled = force.includes(id);
    p.innerHTML = onBar ? `${ICON.check}<span>בשורה · הסרה</span>` : `${ICON.plus}<span>לשורת הכלים</span>`;
  }
  byUse(present).forEach(id => tiles.append(tiles.querySelector(`[data-tile="${id}"]`)));
  return present;
}

// wires the drawer once per lesson page; again() re-arranges after the page below is redrawn
export function mount(root, opts) {
  const drawer = root.querySelector('#toolDrawer'), btn = root.querySelector('#toolsBtn'), hint = root.querySelector('#toolSuggest');
  let o = opts();
  const open = on => { drawer.hidden = !on; btn.setAttribute('aria-expanded', on); };
  const suggest = present => {
    const id = offer(present);
    hint.hidden = !id;
    if (!id) return;
    hint.innerHTML = `<span class="ts-owl" aria-hidden="true">${ICON.owl}</span>
      <p class="say">השתמשת הרבה בכלי "${esc(NAMES[id])}". להוסיף אותו לשורת הכלים, כדי שיהיה תמיד בהישג יד?</p>
      <button class="btn primary small" data-yes>${ICON.plus}<span>הוספה לשורה</span></button>
      <button class="btn ghost small" data-no>לא עכשיו</button>`;
    hint.querySelector('[data-yes]').onclick = () => { asked(id); pin(id); again(); };
    hint.querySelector('[data-no]').onclick = () => { asked(id); hint.hidden = true; };
  };
  const again = () => { o = opts(); suggest(arrange(root, o) || []); };
  btn.onclick = () => open(drawer.hidden);
  root.querySelector('[data-drawer-close]').onclick = () => open(false);
  drawer.addEventListener('click', e => {
    const p = e.target.closest('[data-pin]');
    if (p) { pin(p.dataset.pin, p.getAttribute('aria-pressed') !== 'true'); again(); }
  });
  // every tap on a tool, on the bar or in the drawer, is a use
  const onTap = e => {
    if (e.target.closest('[data-pin]')) return;
    const at = e.target.closest('[data-opt-home], [data-tile]');
    if (at && root.contains(at)) used(at.dataset.optHome || at.dataset.tile);
    // a tool taken from the drawer to write with: the drawer closes so the page is free; a button
    // that opens a menu (rulers, shapes, dictionaries) keeps it open until a choice is made
    if (at?.dataset.tile && e.target.closest('[data-tool], [data-pick], [data-shape], [data-dpick], [data-calc], #full, #typeMode, #addDraw, [data-add-paper], [data-photo]')) setTimeout(() => open(false));
  };
  root.addEventListener('click', onTap, true);
  again();
  return { again, open };
}
