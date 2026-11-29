// Shared building blocks: icons, sayable text, the smart text field, avatar.

import { state } from './state.js';
import { speakQueue, stopSpeaking } from './speech.js';

// Owlik's own icons, drawn in the logo's language: a soft indigo wash inside the shape, the line in the
// logo's light indigo, the part that says what it does in its deep indigo, and a filled dot for the pupils.
// One icon means one thing everywhere, so she can know a button by its picture before reading it.
// Colours come from CSS (.oi), so a green "done" or a white icon on a full button only changes variables.
const oi = body => `<svg viewBox="0 0 32 32" class="oi" aria-hidden="true">${body}</svg>`;
const OI = {
  listen: oi('<path class="o-wash" d="M5.5 13c0-1.2.9-2 2-2h3.2l5.3-4.2c.9-.7 2 0 2 1.1v16.2c0 1.1-1.1 1.8-2 1.1L10.7 21H7.5c-1.1 0-2-.8-2-2v-6z"/><path class="o-accent" d="M21.5 11.5c1.8 2 1.8 7 0 9"/><path class="o-stroke" d="M25 8.5c2.8 3.6 2.8 11.4 0 15"/>'),
  speak: oi('<rect class="o-wash" x="11.5" y="4.5" width="9" height="14" rx="4.5"/><path class="o-accent" d="M7.5 14c1 5 4.2 7.5 8.5 7.5s7.5-2.5 8.5-7.5"/><path class="o-stroke" d="M16 21.5v5.5M11.5 27h9"/>'),
  record: oi('<circle class="o-wash" cx="16" cy="16" r="10.5"/><path class="o-accent" d="M9.5 17.5a6.8 6.8 0 0 0 11 4.5"/><circle class="o-fill" cx="16" cy="16" r="4"/><circle class="o-hole" cx="14.5" cy="14.5" r="1.4"/>'),
  camera: oi('<path class="o-wash" d="M5 11.5c0-1.5 1.2-2.5 2.7-2.5h2.5l1.6-2.5h8.4L21.8 9h2.5c1.5 0 2.7 1 2.7 2.5v11.5c0 1.5-1.2 2.5-2.7 2.5H7.7C6.2 25.5 5 24.5 5 23V11.5z"/><circle class="o-stroke" cx="16" cy="17" r="4.6"/><path class="o-accent" d="M12.5 18.5a4 4 0 0 0 6.5 1.5"/><circle class="o-fill" cx="16" cy="17" r="1.8"/>'),
  photos: oi('<rect class="o-wash" x="5" y="6.5" width="22" height="19" rx="4"/><circle class="o-fill" cx="11.5" cy="12" r="2.2"/><path class="o-stroke" d="M7.5 22.5c2.5-4 4.5-6 6-6s3 2 4.5 3.5c1.5-2 3-4.5 4.5-4.5s2.5 3 3.5 7"/><path class="o-accent" d="M9 22.5h15"/>'),
  page: oi('<path class="o-wash" d="M8.5 7.5c3-1.5 12-1.5 15 0v17c0 1.4-1.1 2.5-2.5 2.5H11c-1.4 0-2.5-1.1-2.5-2.5v-17z"/><path class="o-accent" d="M6 11h4.5M6 16h4.5M6 21h4.5"/><path class="o-stroke" d="M13.5 11.5h7M13.5 16h7M13.5 20.5h4.5"/>'),
  topics: oi('<rect class="o-wash" x="5" y="5.5" width="22" height="21" rx="4"/><path class="o-accent" d="M19.5 10.5l2 2 4-4M19.5 16.5l2 2 4-4"/><path class="o-stroke" d="M8 11h8M8 17h8M8 22.5h8"/><circle class="o-fill" cx="22.5" cy="22.5" r="1.6"/>'),
  chapter: oi('<path class="o-wash" d="M5 10c0-1.5 1.2-2.5 2.7-2.5h5c1 0 1.8.5 2.3 1.3l1.2 1.7H24.3c1.5 0 2.7 1.1 2.7 2.5v10c0 1.4-1.2 2.5-2.7 2.5H7.7C6.2 25.5 5 24.4 5 23V10z"/><path class="o-accent" d="M8.5 14.5c3 1.2 12 1.2 15 0"/>'),
  working: oi('<circle class="o-wash" cx="16" cy="16" r="10"/><path class="o-accent" d="M9.5 18a7 7 0 0 0 12 3"/><path class="o-stroke" d="M16 10.5v5.8l4 2.2"/><circle class="o-fill" cx="16" cy="16" r="1.5"/>'),
  done: oi('<circle class="o-wash" cx="16" cy="16" r="10"/><path class="o-stroke" d="M11 16.5l3.5 3.5 7.5-8"/><path class="o-accent" d="M10 21.5a8 8 0 0 0 11.5.5"/>'),
  explain: oi('<rect class="o-wash" x="6" y="6.5" width="5.5" height="19" rx="2"/><rect class="o-wash" x="13" y="6.5" width="5.5" height="19" rx="2"/><path class="o-wash" d="M20.5 8l4.5-1.2 3.5 17.5-4.5 1.2z"/><path class="o-accent" d="M8.7 11v10M15.7 11v10"/>'),
  dict: oi('<rect class="o-wash" x="7.5" y="5.5" width="17" height="21" rx="3.5"/><path class="o-accent" d="M7.5 21.5h17"/><path class="o-stroke" d="M12 11.5h8M12 15.5h5.5"/><path class="o-fill" d="M19.5 21.5v5l-2-1.5-2 1.5v-5"/>'),
  homework: oi('<path class="o-stroke" d="M5 16c4-3.5 8-7.5 11-9.5 3 2 7 6 11 9.5"/><path class="o-wash" d="M8.5 14v10.5c0 1.1.9 2 2 2h11c1.1 0 2-.9 2-2V14"/><path class="o-accent" d="M13.5 26.5V20c0-1.4 1.1-2.5 2.5-2.5s2.5 1.1 2.5 2.5v6.5"/>'),
  exam: oi('<rect class="o-wash" x="7.5" y="7.5" width="17" height="19" rx="3.5"/><rect class="o-stroke" x="12" y="5" width="8" height="4.5" rx="2"/><path class="o-accent" d="M12 17.5l2.8 2.8 5.5-5.5"/>'),
  calendar: oi('<rect class="o-wash" x="6" y="8" width="20" height="18" rx="3.5"/><path class="o-stroke" d="M11 5.5v4M21 5.5v4"/><path class="o-accent" d="M6 13.5h20"/><circle class="o-fill" cx="11.5" cy="18.5" r="1.5"/><circle class="o-fill" cx="16" cy="18.5" r="1.5"/><circle class="o-glow" cx="20.5" cy="18.5" r="2"/>'),
  me: oi('<circle class="o-wash" cx="16" cy="11.5" r="4.5"/><path class="o-wash" d="M7.5 26c1-4.5 4.2-6.8 8.5-6.8s7.5 2.3 8.5 6.8"/><path class="o-accent" d="M12.5 12.5a3.5 3.5 0 0 0 6.5 1"/>'),
  typing: oi('<rect class="o-wash" x="4.5" y="9" width="23" height="14" rx="4"/><circle class="o-fill" cx="9.5" cy="14" r="1.3"/><circle class="o-fill" cx="13.8" cy="14" r="1.3"/><circle class="o-fill" cx="18.2" cy="14" r="1.3"/><circle class="o-fill" cx="22.5" cy="14" r="1.3"/><path class="o-accent" d="M10.5 18.5h11"/>'),
  settings: oi('<path class="o-stroke" d="M6 10h20M6 16h20M6 22h20"/><circle class="o-knob" cx="20" cy="10" r="2.6"/><circle class="o-knob on" cx="11.5" cy="16" r="2.6"/><circle class="o-knob" cx="18" cy="22" r="2.6"/>'),
  search: oi('<circle class="o-wash" cx="14.5" cy="14" r="7"/><path class="o-accent" d="M10.5 15.5a4.5 4.5 0 0 0 6.5 2"/><path class="o-stroke" d="M19.8 19.3l5.7 5.7"/>'),
  bookmark: oi('<path class="o-wash" d="M9 8c0-1.5 1.2-2.5 2.7-2.5h8.6C21.8 5.5 23 6.5 23 8v18l-7-4.5L9 26V8z"/><circle class="o-fill" cx="16" cy="12.5" r="2.2"/><path class="o-accent" d="M13.5 15.5a3.2 3.2 0 0 0 5 0"/>'),
  contents: oi('<path class="o-wash" d="M8.5 7.5c3-1.5 12-1.5 15 0v17c0 1.4-1.1 2.5-2.5 2.5H11c-1.4 0-2.5-1.1-2.5-2.5v-17z"/><path class="o-accent" d="M6 11h4.5M6 16h4.5M6 21h4.5"/><circle class="o-fill" cx="14" cy="11.5" r="1.2"/><circle class="o-fill" cx="14" cy="16" r="1.2"/><circle class="o-fill" cx="14" cy="20.5" r="1.2"/><path class="o-stroke" d="M17.2 11.5h3.5M17.2 16h3.5M17.2 20.5h3.5"/>'),
};

const svg = (body, extra = '') => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" ${extra}>${body}</svg>`;
export const ICON = {
  speaker: OI.listen,
  mic: OI.speak,
  check: svg('<path d="m5 12 5 5 9-10"/>', 'stroke-width="3"'),
  chev: svg('<path d="m6 9 6 6 6-6"/>', 'class="chev" stroke-width="2.5"'),
  person: OI.me,
  // the owl who gives advice: glasses, a bow tie and a light bulb; on the tips button and in its panel
  owl: `<svg class="logo owl-tip" viewBox="0 0 120 108" fill="none" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><g stroke="#8E90F2" stroke-width="5"><path d="M24 22C20 14 12 16 14 22"/><path d="M24 26C40 12 76 10 92 22"/><path d="M19 48A36 36 0 0 0 38 86"/><path d="M101 48A36 36 0 0 1 82 86"/><path d="M60 68C54 73 55 79 60 87C65 79 66 73 60 68Z"/></g><g stroke="#C7C8FF" stroke-width="5"><circle cx="41" cy="52" r="16"/><circle cx="79" cy="52" r="16"/><path d="M57 50Q60 46 63 50"/></g><circle cx="41" cy="54" r="9" fill="#8E90F2"/><circle cx="79" cy="54" r="9" fill="#8E90F2"/><circle class="glint" cx="44" cy="50.5" r="3.4"/><circle class="glint" cx="82" cy="50.5" r="3.4"/><g fill="#8E90F2"><path d="M47 93 57 98 47 103Z"/><path d="M73 93 63 98 73 103Z"/><rect x="56" y="95" width="8" height="6" rx="2"/></g><circle cx="102" cy="15" r="14" fill="#FBBF24"/><rect x="95" y="28" width="14" height="8" rx="2.5" fill="#F59E0B"/><path d="M98 18Q102 10 106 18" stroke="#92400E" stroke-width="2.2"/></svg>`,
  binder: svg('<rect x="5" y="3" width="15" height="18" rx="2"/><path d="M9 3v18"/><path d="M3 7h4M3 12h4M3 17h4"/>'),
  exam: OI.exam,
  sliders: OI.settings,
  notebook: OI.page,
  worksheet: svg('<path d="M14 3H6v18h12V7z"/><path d="M14 3v4h4M9 12h6M9 16h4"/>'),
  homework: OI.homework,
  plus: svg('<path d="M12 5v14M5 12h14"/>'),
  pen: svg('<path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L8 18l-4 1 1-4z"/><path d="M14.5 5.5l3 3"/>'),
  sparkle: svg('<path d="M12 3l1.8 4.7L18.5 9.5l-4.7 1.8L12 16l-1.8-4.7L5.5 9.5l4.7-1.8z"/><path d="M19 15l.8 2.2L22 18l-2.2.8L19 21l-.8-2.2L16 18l2.2-.8z"/>', 'stroke-width="1.6"'),
  // the Owlik owl, in its own colours; the pupils' glints take the colour of what is behind them
  logo: `<svg class="logo" viewBox="0 0 120 100" fill="none" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><g stroke="#8E90F2" stroke-width="5"><path d="M12 17C28 -1 92 -1 108 17"/><path d="M6 6C6 13 12 17 24 18C40 19 53 25 60 34"/><path d="M114 6C114 13 108 17 96 18C80 19 67 25 60 34"/><path d="M16.7 30.6A26 26 0 1 0 52.7 67.9"/><path d="M103.3 30.6A26 26 0 1 1 67.3 67.9"/><path d="M60 57C52 62 51 70 60 83C69 70 68 62 60 57Z"/></g><g stroke="#5B5CE6" stroke-width="6"><path d="M35.2 32.2A16 16 0 1 0 46 61.9"/><path d="M84.8 32.2A16 16 0 1 1 74 61.9"/></g><circle cx="40" cy="46" r="10" fill="#8E90F2"/><circle cx="80" cy="46" r="10" fill="#8E90F2"/><circle class="glint" cx="44" cy="42.5" r="3.4"/><circle class="glint" cx="84" cy="42.5" r="3.4"/></svg>`,
  // the owl as a robot: the mark for whatever a language model will do (sorting a page, a summary, reading it out)
  owlAi: `<svg class="logo owl-ai" viewBox="0 0 120 110" aria-hidden="true"><g stroke-linecap="round"><path d="M20 50V26M100 50V26" stroke="#8E90F2" stroke-width="3"/><circle cx="20" cy="23" r="4.5" fill="#67E8F9"/><circle cx="100" cy="23" r="4.5" fill="#67E8F9"/></g><rect x="12" y="48" width="16" height="32" rx="6" fill="#6366D8"/><rect x="92" y="48" width="16" height="32" rx="6" fill="#6366D8"/><circle cx="60" cy="63" r="36" fill="#8E90F2"/><path d="M27 31 60 54 55 61 29 44Z" fill="#5B5CE6"/><path d="M93 31 60 54 65 61 91 44Z" fill="#5B5CE6"/><circle cx="60" cy="35" r="4" fill="#67E8F9"/><g stroke="#67E8F9" stroke-width="3"><circle cx="43" cy="64" r="12.5" fill="#1E1B4B"/><circle cx="77" cy="64" r="12.5" fill="#1E1B4B"/></g><circle cx="43" cy="64" r="7" fill="#67E8F9"/><circle cx="77" cy="64" r="7" fill="#67E8F9"/><circle cx="43" cy="64" r="3.5" fill="#0F172A"/><circle cx="77" cy="64" r="3.5" fill="#0F172A"/><circle cx="45" cy="61.5" r="1.8" fill="#FFFFFF"/><circle cx="79" cy="61.5" r="1.8" fill="#FFFFFF"/><path d="M60 70 66 78 60 90 54 78Z" fill="#D9DAFF"/><path d="M44 89H76L70 97H50Z" fill="#5B5CE6"/></svg>`,
  eye: svg('<path d="M2.5 12S6 5 12 5s9.5 7 9.5 7-3.5 7-9.5 7-9.5-7-9.5-7z"/><circle cx="12" cy="12" r="3"/>'),
  eyeOff: svg('<path d="M10.6 5.1A9.7 9.7 0 0 1 12 5c6 0 9.5 7 9.5 7a17 17 0 0 1-2.6 3.5M6.6 6.6C3.9 8.4 2.5 12 2.5 12s3.5 7 9.5 7a9.4 9.4 0 0 0 5.4-1.6"/><path d="M9.9 9.9a3 3 0 0 0 4.2 4.2M3 3l18 18"/>'),
  // "forward": points left in Hebrew, and turns round in a left-to-right page
  arrowLeft: svg('<path d="M19 12H5M11 6l-6 6 6 6"/>', 'class="fwd"'),
  dict: OI.dict,
  books: OI.explain,
  bookmark: OI.bookmark,
  play: svg('<rect x="3" y="5" width="18" height="14" rx="3"/><path d="m10 9 5 3-5 3z" fill="currentColor"/>'),
  quiz: svg('<rect x="4" y="3" width="16" height="18" rx="2"/><path d="M9.5 9a2.5 2.5 0 1 1 3.5 2.3c-.6.3-1 .9-1 1.6V14"/><path d="M12 17.5h0"/>'),
  recDot: OI.record,
  playTri: svg('<path d="M8 5v14l11-7z" fill="currentColor"/>'),
  pause: svg('<path d="M9 6v12M15 6v12"/>', 'stroke-width="3"'),
  stopSq: svg('<rect x="7" y="7" width="10" height="10" rx="1.5" fill="currentColor" stroke="none"/>'),
  images: OI.photos,
  camera: OI.camera,
  checkCircle: OI.done,
  sidebar: svg('<rect x="3" y="4" width="18" height="16" rx="2"/><path d="M15 4v16"/>'),
  expand: svg('<path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5"/>'),
  shrink: svg('<path d="M9 4v5H4M15 4v5h5M9 20v-5H4M15 20v-5h5"/>'),
  up: svg('<path d="m6 15 6-6 6 6"/>', 'stroke-width="2.5"'),
  down: svg('<path d="m6 9 6 6 6-6"/>', 'stroke-width="2.5"'),
  edit: svg('<path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L8 18l-4 1 1-4z"/>'),
  calendar: OI.calendar,
  trash: svg('<path d="M4 7h16M10 11v6M14 11v6M6 7l1 13h10l1-13M9 7V4h6v3"/>'),
  calc: svg('<rect x="5" y="3" width="14" height="18" rx="2"/><path d="M8 7h8M8 12h0M12 12h0M16 12h0M8 16h0M12 16h0M16 16h0"/>', 'stroke-width="2.2"'),
  undo: svg('<path d="M9 14 4 9l5-5"/><path d="M4 9h11a5 5 0 0 1 0 10h-3"/>'),
  notes: svg('<path d="M5 6h14M5 10h14M5 14h14M5 18h9"/>'),
  search: OI.search,
  topics: OI.topics, chapter: OI.chapter, working: OI.working, typing: OI.typing, contents: OI.contents,
  noteAdd: svg('<path d="M14 3H6v18h12V7z"/><path d="M14 3v4h4M12 11v6M9 14h6"/>'),
};

// a part that needs a language model, not connected yet: the robot owl and "בקרוב"
// the icon in its own dark square, as on the logo: for the big places (a tab, a menu row, an empty page)
export const badge = (icon, size = '') => `<span class="oi-badge ${size}">${icon}</span>`;

export const aiSoon = () => `<span class="badge soon ai">${ICON.owlAi}<span>בקרוב</span></span>`;
// a photo of a page: straight from the camera, or one already on the iPad (photos or files).
// Two labels around hidden file inputs with the same attributes, so one handler takes either.
// Where the row is tight (a tab's header), the photos one is a square joined to the camera button
export const photoButtons = (label, attrs = '', { tight = false } = {}) => tight ? `
  <span class="photo-pair">
    <label class="btn soft">${ICON.camera}<span>${label}</span><input type="file" accept="image/*" capture="environment" hidden ${attrs}></label>
    <label class="btn soft photo-lib" title="מהתמונות" aria-label="מהתמונות">${ICON.images}<input type="file" accept="image/*" hidden ${attrs}></label>
  </span>` : `
  <label class="btn soft">${ICON.camera}<span>${label}</span><input type="file" accept="image/*" capture="environment" hidden ${attrs}></label>
  <label class="btn soft">${ICON.images}<span>מהתמונות</span><input type="file" accept="image/*" hidden ${attrs}></label>`;
export const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
export const callMe = () => esc((state.profile.nick || state.profile.name).trim());

// a line of text with a speaker button; tapping the text reads it too
export const sayLine = (text, tag = 'p', cls = '', attrs = '') =>
  `<div class="line"><button class="speak" data-speak aria-label="הקראה">${ICON.speaker}</button><${tag} class="say ${cls}" ${attrs}>${text}</${tag}></div>`;

// ---------- smart text field: listen to what is written, or speak into it ----------
export const fieldHTML = (id, label, value, { multiline = false, autocomplete = 'off', placeholder = '' } = {}) => `
  <div class="field">
    ${label ? sayLine(label, 'label', '', `for="${id}"`) : ''}
    <div class="field-box ${multiline ? 'multi' : ''}">
      ${multiline
        ? `<textarea id="${id}" placeholder="${esc(placeholder)}">${esc(value)}</textarea>`
        : `<input id="${id}" autocomplete="${autocomplete}" placeholder="${esc(placeholder)}" value="${esc(value)}">`}
      <button class="field-tool" data-listen="${id}" aria-label="להשמיע את מה שכתוב">${ICON.speaker}</button>
      <button class="field-tool" data-record="${id}" aria-label="להקליט לתוך השדה">${ICON.mic}</button>
    </div>
    <p class="field-note" id="${id}-note" aria-live="polite"></p>
  </div>`;

// Claude's dictation exists only when the page runs inside claude.ai in Chrome or the desktop app.
// Everywhere else the device keyboard's own microphone does the job.
let dict = null, dictField = null;
const note = (id, text) => { const n = document.getElementById(id + '-note'); if (n) n.textContent = text; };
// a button for one field lights up while that field listens; the lesson's own dictation button (data-record-any) whenever any does
const markRecording = () => {
  document.querySelectorAll('[data-record]').forEach(b => b.classList.toggle('listening', !!dict && dict.active() && b.dataset.record === dictField));
  document.querySelectorAll('[data-record-any]').forEach(b => b.classList.toggle('listening', !!dict && dict.active()));
};
if (window.claude && window.claude.use) window.claude.use('dictation').then(d => {
  if (!d) return;
  dict = d;
  d.onPartial(({ text }) => dictField && note(dictField, text ? text + '…' : ''));
  d.onFinal(({ text }) => {
    const input = dictField && document.getElementById(dictField);
    if (!input) return;
    input.value = input.value ? input.value + text : text.trimStart();
    input.dispatchEvent(new Event('input', { bubbles: true }));
  });
  d.onState(({ state: st }) => {
    if (st === 'idle' && dictField) note(dictField, '');
    if (st === 'listening' && dictField) note(dictField, 'מקשיבה… לחצי שוב על המיקרופון כדי לסיים.');
    markRecording();
  });
}).catch(() => {});

// iPad Safari reports itself as a Mac, so touch support tells them apart
export const isMacDesktop = () => /Macintosh/.test(navigator.userAgent) && navigator.maxTouchPoints < 2;

function keyboardDictation(id) {
  document.getElementById(id).focus();
  const hint = isMacDesktop()
    ? 'לחצי פעמיים על מקש Fn, או על מקש המיקרופון במקלדת, ודברי.'
    : 'לחצי על סמל המיקרופון במקלדת, ודברי.';
  note(id, hint);
  speakQueue([{ text: hint, el: null }]);
}
export function record(id) {
  if (!dict) return keyboardDictation(id);
  if (dict.active() && dictField === id) { dict.stop(); return; }
  dictField = id;
  stopSpeaking();
  // start() must run inside the tap, before anything is awaited
  const en = document.getElementById(id)?.closest('[lang]')?.lang.startsWith('en');
  dict.start({ language: en ? 'en' : 'he' }).catch(e => {
    if (e.code === 'unavailable' || e.code === 'not_granted') { dict = null; keyboardDictation(id); }
    else if (e.code === 'rate_limited' || e.code === 'upstream_error') note(id, 'ההקלטה לא הצליחה. נסי שוב בעוד רגע.');
    markRecording();
  });
  markRecording();
}
export function listen(id) {
  const input = document.getElementById(id);
  speakQueue([{ text: input.value.trim() || 'השדה עדיין ריק.', el: input }]);
}
// Every other text box gets the same two buttons while it is being written in, floating beside it.
// Boxes that already carry their own buttons (smart fields, lesson paragraphs) are left alone.
const OWN_TOOLS = '.field-box, .block-text, [data-no-voice]';
const isTextBox = el => el && (el.tagName === 'TEXTAREA' || (el.tagName === 'INPUT' && /^(text|search|)$/.test(el.type))) && !el.closest(OWN_TOOLS);
let boxCount = 0;
export function initVoicePop() {
  const pop = document.createElement('div');
  pop.className = 'voice-pop';
  pop.hidden = true;
  pop.innerHTML = `<button data-pop="listen">${ICON.speaker}<span>השמעה</span></button><button data-pop="record">${ICON.mic}<span>הקלטה</span></button>`;
  document.body.appendChild(pop);
  let target = null;
  const place = () => {
    if (!target || !target.isConnected) return hide();
    const r = target.getBoundingClientRect(), h = pop.offsetHeight || 48;
    const top = r.top - h - 6 >= 8 ? r.top - h - 6 : r.bottom + 6;
    pop.style.top = top + 'px';
    pop.style.left = Math.max(8, Math.min(r.left, innerWidth - pop.offsetWidth - 8)) + 'px';
  };
  const hide = () => { pop.hidden = true; target = null; };
  document.addEventListener('focusin', e => {
    if (!isTextBox(e.target)) return hide();
    target = e.target;
    target.id ||= 'tb' + ++boxCount;
    pop.querySelector('[data-pop="record"]').dataset.record = target.id;
    pop.hidden = false;
    place();
  });
  document.addEventListener('focusout', () => setTimeout(() => { if (!pop.contains(document.activeElement) && document.activeElement !== target) hide(); }, 150));
  // a tap on the buttons must not take the cursor out of the box
  pop.addEventListener('pointerdown', e => e.preventDefault());
  pop.addEventListener('click', e => {
    const b = e.target.closest('[data-pop]');
    if (!b || !target) return;
    if (b.dataset.pop === 'listen') listen(target.id); else record(target.id);
  });
  addEventListener('scroll', place, true);
  addEventListener('resize', place);
  document.addEventListener('input', e => { if (e.target === target) place(); });
}

export function stopDictation() {
  if (dict && dict.active()) dict.stop();
  dictField = null;
}

export function avatar(size) {
  const p = state.profile, look = p.look || (p.photo ? 'photo' : 'letter');
  if (look === 'photo' && p.photo) return `<span class="avatar ${size}" style="background-image:url('${p.photo}')"></span>`;
  if (look === 'owl') return `<span class="avatar owl-av ${size}">${ICON.logo}</span>`;
  // the letter sits on the binder's own colour
  return `<span class="avatar letter ${size}">${callMe().charAt(0) || ICON.person}</span>`;
}

// destructive buttons ask for a second tap instead of a dialog
// an action that creates something runs once at a time: a second tap while the first is still
// working gets the same result instead of making a second lesson, notebook or sheet
export const oneAtATime = fn => {
  let running = null;
  return (...args) => running || (running = Promise.resolve().then(() => fn(...args)).finally(() => { running = null; }));
};
export function twoTap(btn, question, action) {
  let armed = false;
  const label = btn.textContent;
  btn.onclick = () => {
    if (!armed) { armed = true; btn.textContent = question; setTimeout(() => { armed = false; btn.textContent = label; }, 4000); return; }
    action();
  };
}
