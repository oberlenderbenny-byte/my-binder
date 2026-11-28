// The owl: one button in the top bar that holds every tip, instead of boxes on the page.
// Each screen sets its own tips with setTips(); voice tips are added here.

import { state } from './state.js';
import { supported, voicesLoaded, hasHebrew, onlyBasicHebrew, onVoices, speakQueue, stopSpeaking } from './speech.js';
import { sayLine, isMacDesktop } from './ui.js';

let pageTips = [];

// returns [{ text, important }]; important tips light the dot on the owl
function tips() {
  const t = [];
  if (!supported()) t.push({ text: 'הדפדפן הזה לא תומך בהקראה. כדאי לפתוח את המערכת בספארי.', important: true });
  else if (voicesLoaded() && !hasHebrew())
    t.push({ text: 'לא מצאתי קול עברי במכשיר הזה. ההקראה תעבוד אחרי שתורידי קול עברי. ההסבר נמצא בהגדרות האייפד.', important: true });
  else if (onlyBasicHebrew())
    t.push({ important: true, text: isMacDesktop()
      ? 'הקול העברי במחשב הוא הגרסה הבסיסית, ולכן הוא נשמע רובוטי. בהגדרות המערכת ← נגישות ← תוכן מוקרא ← קול המערכת ← ניהול קולות ← עברית, אפשר להוריד בחינם את כרמית (משופר). אחרי ההורדה צריך לסגור ולפתוח מחדש את ספארי.'
      : 'הקול העברי באייפד הוא הגרסה הבסיסית, ולכן הוא נשמע רובוטי. בהגדרות ← נגישות ← תוכן מוקרא ← קולות ← עברית ← כרמית, אפשר להוריד בחינם גרסה משופרת שנשמעת טבעית יותר. אחרי ההורדה צריך לרענן את הדף.' });
  t.push(...pageTips.map(text => ({ text })));
  t.push({ text: 'אפשר ללחוץ על כל טקסט כדי לשמוע אותו. לחיצה נוספת עוצרת, ועוד לחיצה ממשיכה.' });
  return t;
}

export function refresh() {
  const box = document.getElementById('owlTips');
  if (!box) return;
  const list = tips();
  box.innerHTML = list.map(x => sayLine(x.text)).join('');
  // something worth reading: a soft ring in the bulb's colour around the owl, not an alarm
  const btn = document.getElementById('owlBtn'), news = list.some(x => x.important);
  btn?.classList.toggle('has-news', news);
  btn?.setAttribute('aria-label', news ? 'טיפים מהינשוף, יש משהו חדש' : 'טיפים מהינשוף');
}
onVoices(refresh);

export function setTips(list) { pageTips = list; refresh(); }

export function toggle(open) {
  const panel = document.getElementById('owlPanel'), btn = document.getElementById('owlBtn');
  if (!panel) return;
  open = open === undefined ? panel.hidden : open;
  panel.hidden = !open;
  btn.setAttribute('aria-expanded', open);
  if (open && state.prefs.auto) speakQueue([...panel.querySelectorAll('.owl-tips .say')].map(el => ({ text: el.textContent.trim(), el })));
  if (!open) stopSpeaking();
}
