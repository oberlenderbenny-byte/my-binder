// Praise for what she finishes: a lesson, a practice round, a worksheet, a backup. A card drops in high on the screen
// with a bright picture (a trophy, a medal, a star...), a short sentence and, where it helps,
// the next step. It is read aloud when automatic reading is on, and goes away by itself.
// The words speak to a girl or a boy, as the profile says (g in ui.js), and are always warm: a low score is "a try that makes you stronger", never a failure.
// Practice results are compared with the last round on the same thing, to tell her she is improving.
//   state.prefs.scores: { key: last share right (0..1) }

import { state, save } from './state.js';
import { callMe, esc, g } from './ui.js';
import { speakQueue } from './speech.js';

// ---------- the pictures: bright, filled, in their own colours on any page ----------
const pic = body => `<svg viewBox="0 0 64 64" aria-hidden="true">${body}</svg>`;
export const PICS = {
  trophy: pic('<path d="M18 10h28v14a14 14 0 0 1-28 0z" fill="#FBBF24" stroke="#B45309" stroke-width="2.5" stroke-linejoin="round"/><path d="M18 14H9v4a9 9 0 0 0 10 9M46 14h9v4a9 9 0 0 1-10 9" fill="none" stroke="#B45309" stroke-width="3" stroke-linecap="round"/><path d="M28 37h8v8h-8z" fill="#F59E0B"/><rect x="20" y="45" width="24" height="8" rx="2.5" fill="#1D4ED8"/><path d="M27 18l2.5 4 4.5.5-3.3 3 .9 4.5-4.1-2.3-4.1 2.3.9-4.5-3.3-3 4.5-.5z" fill="#FFF7D6" transform="translate(5 -2)"/>'),
  medal: pic('<path d="M20 4h10l6 18h-10zM44 4H34l-6 18h10z" fill="#2563EB"/><path d="M30 4h4l-2 8z" fill="#93C5FD"/><circle cx="32" cy="40" r="17" fill="#FBBF24" stroke="#B45309" stroke-width="2.5"/><circle cx="32" cy="40" r="11" fill="none" stroke="#FDE68A" stroke-width="2"/><path d="M32 32l2.6 5.2 5.7.8-4.1 4 1 5.7-5.2-2.7-5.2 2.7 1-5.7-4.1-4 5.7-.8z" fill="#FFF7D6"/>'),
  star: pic('<path d="M32 5l8.2 16.7 18.4 2.7-13.3 13 3.1 18.3L32 47l-16.4 8.7 3.1-18.3-13.3-13 18.4-2.7z" fill="#FBBF24" stroke="#B45309" stroke-width="2.5" stroke-linejoin="round"/><path d="M24 30l3 3 7-7" fill="none" stroke="#FFF7D6" stroke-width="3.5" stroke-linecap="round" stroke-linejoin="round" transform="translate(2 2)"/>'),
  rocket: pic('<path d="M32 4c10 6 14 18 12 30H20C18 22 22 10 32 4z" fill="#E0ECFF" stroke="#1D4ED8" stroke-width="2.5" stroke-linejoin="round"/><circle cx="32" cy="22" r="5" fill="#2563EB" stroke="#1D4ED8" stroke-width="2"/><path d="M20 34l-8 8 10-2M44 34l8 8-10-2" fill="#2563EB" stroke="#1D4ED8" stroke-width="2" stroke-linejoin="round"/><path d="M26 38c0 8 6 16 6 16s6-8 6-16z" fill="#F97316"/><path d="M29 38c0 5 3 10 3 10s3-5 3-10z" fill="#FBBF24"/>'),
  heart: pic('<path d="M32 56S6 40 6 22a13 13 0 0 1 26-4 13 13 0 0 1 26 4c0 18-26 34-26 34z" fill="#FB7185" stroke="#BE123C" stroke-width="2.5" stroke-linejoin="round"/><path d="M17 20a6 6 0 0 1 6-6" fill="none" stroke="#FFE4E6" stroke-width="3.5" stroke-linecap="round"/>'),
  shield: pic('<path d="M32 4l22 8v16c0 14-9 24-22 30C19 52 10 42 10 28V12z" fill="#34D399" stroke="#047857" stroke-width="2.5" stroke-linejoin="round"/><path d="M22 31l7 7 13-14" fill="none" stroke="#FFFFFF" stroke-width="4.5" stroke-linecap="round" stroke-linejoin="round"/>'),
};

// ---------- the words ----------
// a different wording each time, so it never sounds like a machine; pick takes the n-th
const pick = (list, n) => list[((n % list.length) + list.length) % list.length];
const name = () => callMe();
const withName = (s, n) => name() && n % 2 === 0 ? s.replace(/!$/, `, ${name()}!`) : s;

// what to say: kind is 'lesson' | 'practice' | 'sheet' | 'backup'; n picks the wording (any number)
export function message(kind, d = {}, n = 0) {
  if (kind === 'lesson') {
    const week = d.week || 0;
    return {
      pic: week >= 5 ? 'trophy' : week >= 3 ? 'medal' : pick(['star', 'rocket'], n),
      title: withName(pick(['יששש! השיעור נשמר!', 'מעולה, השיעור גמור!', 'יופי של עבודה!'], n), n),
      text: (week >= 2 ? `זה השיעור ה־${week} שסיימת השבוע. ` : '') + (d.next ? 'אפשר להתקדם לשיעור הבא.' : 'הכול שמור בקלסר.'),
    };
  }
  if (kind === 'practice') {
    const { right = 0, of = 0, before = null } = d;
    const share = of ? right / of : 0, better = before !== null && share > before;
    const score = `ענית נכון על ${right} מתוך ${of}.`;
    const up = better ? g(' את משתפרת!', ' אתה משתפר!') : '';
    if (of && right === of) return { pic: 'trophy', title: withName(pick(['מושלם!', 'כל התשובות נכונות!', g('אין עלייך!', 'אין עליך!')], n), n), text: score + (better ? ' שיפור מהסיבוב הקודם!' : '') };
    if (share >= 0.7) return { pic: 'medal', title: withName(pick(['כל הכבוד!', 'עבודה מצוינת!', 'יפה מאוד!'], n), n), text: score + up };
    if (share >= 0.4) return { pic: better ? 'rocket' : 'star', title: pick([g('יפה, את בדרך!', 'יפה, אתה בדרך!'), 'התקדמות יפה!', 'עוד קצת וזה שם!'], n), text: score + (up || ' עוד סיבוב, וזה יישב.') };
    return { pic: 'heart', title: pick(['כל ניסיון מחזק!', 'טוב שניסית!', 'ככה לומדים!'], n), text: score + (up || ' עוד סיבוב יעזור למילים להיזכר.') };
  }
  if (kind === 'sheet') {
    const { answered = 0, of = 0 } = d, all = of && answered === of;
    return {
      pic: all ? 'medal' : 'star',
      title: withName(pick(['התרגיל נשמר!', 'כל הכבוד על ההתמדה!', 'סיימת, יופי!'], n), n),
      text: of ? (all ? `ענית על כל ${of} השאלות.` : `ענית על ${answered} מתוך ${of} שאלות. אפשר לחזור ולהשלים בכל זמן.`) : 'הכול שמור במחברת.',
    };
  }
  if (kind === 'backup') return { pic: 'shield', title: pick(['הגיבוי מוכן!', 'הכול שמור!'], n), text: 'המחברות שלך בטוחות.' };
  return { pic: 'star', title: 'כל הכבוד!', text: '' };
}

// a practice result against the last round on the same thing; remembers this one for next time
export function compare(key, right, of) {
  const s = state.prefs.scores ||= {};
  const before = key in s ? s[key] : null;
  if (of) { s[key] = right / of; save(); }
  return before;
}

// ---------- on the page ----------
let count = 0, timer = null;
// action: { label, run } for the next step (the button sits on the left, where primary buttons go)
export function cheer(kind, d = {}, { action } = {}) {
  const m = message(kind, d, count++);
  document.querySelector('.cheer')?.remove();
  clearTimeout(timer);
  const card = document.createElement('div');
  card.className = 'cheer';
  card.setAttribute('role', 'status');
  card.innerHTML = `
    <span class="cheer-pic" aria-hidden="true">${PICS[m.pic]}<i class="cheer-burst">${'<b></b>'.repeat(8)}</i></span>
    <p class="cheer-say"><b>${m.title}</b>${m.text ? `<span>${esc(m.text)}</span>` : ''}</p>
    ${action ? `<button class="btn primary small cheer-go">${esc(action.label)}</button>` : ''}
    <button class="icon-btn cheer-close" aria-label="סגירה">×</button>`;
  document.body.append(card);
  const close = () => { clearTimeout(timer); card.classList.add('out'); setTimeout(() => card.remove(), 250); };
  card.querySelector('.cheer-close').onclick = close;
  if (action) card.querySelector('.cheer-go').onclick = () => { close(); action.run(); };
  // long enough to read slowly; it stays while a finger or the mouse is on it
  const wait = () => { timer = setTimeout(close, action ? 9000 : 6000); };
  card.addEventListener('pointerenter', () => clearTimeout(timer));
  card.addEventListener('pointerleave', wait);
  wait();
  if (state.prefs.auto) speakQueue([{ text: `${card.querySelector('.cheer-say b').textContent} ${m.text}`, el: card }]);
  return card;
}
