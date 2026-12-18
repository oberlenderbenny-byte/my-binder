// The lesson's tools, few at a time: typing, dictation and recording are always in the header,
// and the pen's basics (pencil, highlighter, eraser, colours, undo) in its toolbar. Everything else
// waits in the "more tools" drawer, opened by "a tool more" at the end of the pen toolbar, and any of it can be put back on the bar for good.
// The app watches which tools she reaches for: one used often (five times, on two days) is offered
// for the bar once. It is never moved without her yes, so the bar doesn't change under her hand.
//   state.prefs.tools: { pinned: [id], use: { id: { n, days: ['YYYY-MM-DD'] } }, asked: [id] }
// A helper taken from the drawer (a ruler, the calculator…) comes up to the bar while she works with it,
// so she sees what is in her hand and changes it there (another ruler is one tap on its arrow). It stays
// until she takes another helper from the drawer; it is not pinned, and the page forgets it when it closes.
// In the page, a tool's place on the bar is an element with data-opt-home="id" (display: contents);
// the drawer holds the same element while the tool isn't pinned, so it keeps its handlers and menus.

import { state, save } from './state.js';
import { ICON, esc } from './ui.js';

export const NAMES = {
  look: 'גודל ומרווח', page: 'הוספת דף', full: 'מסך מלא',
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
// the drawer is two calm groups of tiles: one tap takes a tool. A small "on the bar" mark shows what is
// already up there; pinning and unpinning wait behind "arrange the bar", so the tiles carry no buttons
export const GROUPS = [['כתיבה ודף', ['page', 'look', 'full']], ['כלי עזר', ['calc', 'ruler', 'shapes', 'compass', 'axes', 'dict']]];
const groupOf = id => GROUPS.findIndex(g => g[1].includes(id));
const HELPERS = GROUPS[1][1];
const tileHTML = id => `
  <div class="tool-tile" data-tile="${id}">
    <div class="tile-tool"></div>
    ${id === 'look' || id === 'full' ? `<span class="tile-name">${NAMES[id]}</span>` : ''}
    <button class="tile-onbar" data-onbar="${id}" hidden><span>${NAMES[id]}</span></button>
    <span class="tile-chip" aria-hidden="true">בשורה</span>
    <button class="tile-pin" data-pin="${id}" aria-pressed="false"></button>
  </div>`;
export const drawerHTML = () => `
  <div class="tool-suggest" id="toolSuggest" role="status" hidden></div>
  <section class="tool-drawer" id="toolDrawer" aria-label="כלים נוספים" hidden>
    <div class="tool-drawer-head">
      <p><b>כלים נוספים</b><span>לחיצה אחת מפעילה כלי. הסימון "בשורה" מראה מה כבר נמצא בשורת הכלים.</span></p>
      <button class="btn ghost small" data-arrange aria-pressed="false">סידור השורה</button>
      <button class="icon-btn" data-drawer-close aria-label="סגירת הכלים הנוספים">×</button>
    </div>
    ${GROUPS.map(([title], g) => `<h3 class="tool-group" data-group-title="${g}">${title}</h3><div class="tool-tiles" data-group="${g}"></div>`).join('')}
  </section>`;

// puts every tool where it belongs now: on the bar (its home) if pinned or forced there, otherwise
// in the drawer. root holds the homes and the drawer; keep: elements that outlive a redraw of the
// toolbar (the reading-look picker); force: ids that must be on the bar at the moment (full screen)
export function arrange(root, { keep = {}, force = [], hand = null } = {}) {
  const drawer = root.querySelector('#toolDrawer');
  if (!drawer) return;
  const tileOf = id => drawer.querySelector(`[data-tile="${id}"]`);
  const homes = {};
  root.querySelectorAll('[data-opt-home]').forEach(h => { homes[h.dataset.optHome] = h; });  // the last one wins: the toolbar's
  const present = [];
  for (const id of ORDER) {
    const home = homes[id];
    const fresh = home?.firstElementChild;
    const inTile = tileOf(id)?.querySelector('.tile-tool')?.firstElementChild;
    const other = [...root.querySelectorAll(`[data-opt-home="${id}"]`)].map(h => h.firstElementChild).find(Boolean);
    const el = fresh || other || keep[id] || inTile;
    if (!home || !el) { tileOf(id)?.remove(); continue; }
    present.push(id);
    let tile = tileOf(id);
    if (!tile) { const box = drawer.querySelector(`.tool-tiles[data-group="${groupOf(id)}"]`); box.insertAdjacentHTML('beforeend', tileHTML(id)); tile = box.lastElementChild; }
    const kept = pinned(id) || force.includes(id), onBar = kept || hand === id;
    if (onBar) home.append(el); else tile.querySelector('.tile-tool').replaceChildren(el);
    home.classList.toggle('in-hand', hand === id && !kept);
    tile.classList.toggle('on-bar', onBar);
    tile.querySelector('.tile-onbar').hidden = !onBar;
    tile.hidden = !!el.hidden;
    const p = tile.querySelector('.tile-pin');
    p.setAttribute('aria-pressed', kept);
    p.disabled = force.includes(id);
    p.innerHTML = kept ? `${ICON.check}<span>בשורה · הסרה</span>` : `${ICON.plus}<span>לשורת הכלים</span>`;
  }
  // in each group, what she uses most comes first; a group with nothing in it is not shown
  drawer.querySelectorAll('.tool-tiles').forEach(box => {
    const ids = [...box.children].map(t => t.dataset.tile);
    byUse(ids).forEach(id => box.append(tileOf(id)));
    const empty = ![...box.children].some(t => !t.hidden);
    box.hidden = empty;
    drawer.querySelector(`[data-group-title="${box.dataset.group}"]`).hidden = empty;
  });
  return present;
}

// wires the drawer once per lesson page; again() re-arranges after the page below is redrawn
export function mount(root, opts) {
  const drawer = root.querySelector('#toolDrawer'), hint = root.querySelector('#toolSuggest');
  let o = opts(), hand = null;
  const open = on => {
    drawer.hidden = !on;
    // the toolbar is redrawn with the page, so its "a tool more" button is looked up each time
    root.querySelectorAll('[data-more-tools]').forEach(b => b.setAttribute('aria-expanded', on));
    if (on) drawer.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
    if (!on) { drawer.classList.remove('arranging'); root.querySelector('[data-arrange]')?.setAttribute('aria-pressed', false); }
  };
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
  const again = () => { o = opts(); suggest(arrange(root, { ...o, hand }) || []); };
  // "a tool more" on the pen's toolbar opens the drawer, and closes it
  root.addEventListener('click', e => { if (e.target.closest('[data-more-tools]')) open(drawer.hidden); });
  // "arrange the bar" shows a pin under each tile; tapping it again hides them
  const arr = root.querySelector('[data-arrange]');
  arr.onclick = () => { const on = arr.getAttribute('aria-pressed') !== 'true'; arr.setAttribute('aria-pressed', on); drawer.classList.toggle('arranging', on); };
  root.querySelector('[data-drawer-close]').onclick = () => open(false);
  drawer.addEventListener('click', e => {
    const p = e.target.closest('[data-pin]');
    if (p) { pin(p.dataset.pin, p.getAttribute('aria-pressed') !== 'true'); again(); return; }
    // a tool that is on the bar: its tile takes it from there
    const b = e.target.closest('[data-onbar]');
    // a tap on a tile beside its button counts as a tap on the tool
    const tile = e.target.closest('.tool-tile');
    if (tile && !b && !e.target.closest('button, label, input, [role="menu"]')) { tile.querySelector('.tile-tool button, .tile-tool label')?.click(); return; }
    if (b) { [...root.querySelectorAll(`[data-opt-home="${b.dataset.onbar}"]`)].map(h => h.firstElementChild).filter(Boolean).pop()?.click(); open(false); }
  });
  // every tap on a tool, on the bar or in the drawer, is a use
  const onTap = e => {
    if (e.target.closest('[data-pin], [data-onbar]')) return;
    const at = e.target.closest('[data-opt-home], [data-tile]');
    if (at && root.contains(at)) used(at.dataset.optHome || at.dataset.tile);
    // a tool taken from the drawer to write with: the drawer closes so the page is free; a button
    // that opens a menu (rulers, shapes, dictionaries) keeps it open until a choice is made
    if (at?.dataset.tile && e.target.closest('[data-tool], [data-ruler], [data-pick], [data-shapes], [data-shape], [data-dict], [data-dpick], [data-calc], #full, #typeMode, #addDraw, [data-add-paper], [data-photo]')) {
      const id = at.dataset.tile;
      // a helper comes up to the bar, in place of the one taken before
      setTimeout(() => { if (HELPERS.includes(id)) { hand = id; again(); } open(false); });
    }
  };
  root.addEventListener('click', onTap, true);
  again();
  return { again, open };
}
