// Backup: the whole binder and its settings in one file, to keep safe or to open on another iPad.
// The file goes where she sends it (Files, iCloud Drive, AirDrop); nothing is uploaded from here.
//   file: { app: 'my-binder', version: 1, savedAt, state: { prefs, profile, setup }, subjects, lessons, items }

import * as db from '../core/db.js';
import { state, save } from '../core/state.js';
import { ICON, twoTap } from '../core/ui.js';
import { frame, head, bindRead } from './settings.js';

const APP = 'my-binder', STORES = ['subjects', 'lessons', 'items'];
const fmt = t => new Date(t).toLocaleDateString('he-IL', { day: 'numeric', month: 'long', year: 'numeric' });
const mb = n => n < 1e6 ? Math.max(1, Math.round(n / 1e3)) + ' KB' : (n / 1e6).toFixed(1) + ' MB';

async function pack() {
  const out = { app: APP, version: 1, savedAt: Date.now(), state: structuredClone(state) };
  for (const s of STORES) out[s] = await db.all(s);
  return out;
}
const counts = d => `${d.subjects.length} מחברות · ${d.lessons.length} שיעורים`;

// the whole file is checked before anything here is touched: every row must have its id. Lessons
// whose notebook is gone, and pages whose lesson is gone (left by an interrupted delete), are dropped.
function check(d) {
  if (!d || d.app !== APP || !STORES.every(s => Array.isArray(d[s]))) throw new Error('not ours');
  const ok = r => r && typeof r === 'object' && typeof r.id === 'string' && r.id;
  if (!STORES.every(s => d[s].every(ok))) throw new Error('broken');
  const subjects = new Set(d.subjects.map(x => x.id));
  d.lessons = d.lessons.filter(l => subjects.has(l.subjectId));
  const lessons = new Set(d.lessons.map(x => x.id));
  d.items = d.items.filter(it => lessons.has(it.lessonId) || subjects.has(it.subjectId));
  return d;
}

async function restore(d) {
  await db.replaceAll(Object.fromEntries(STORES.map(s => [s, d[s]])));
  for (const k of ['prefs', 'profile', 'setup', 'timetable']) if (d.state && d.state[k]) Object.assign(state[k], d.state[k]);
  save();
}

export async function render(main, { go }) {
  const now = await pack(), last = state.prefs.lastBackup;
  // how much room the binder takes on the iPad, and whether the browser promised to keep it
  let room = '';
  try {
    const est = await navigator.storage?.estimate?.(), kept = await navigator.storage?.persisted?.();
    if (est?.quota) room = `הקלסר תופס ${mb(est.usage || 0)} באייפד${est.usage / est.quota > 0.8 ? ' — כמעט אין מקום פנוי, כדאי לגבות ולפנות מקום' : ''}.`
      + (kept === false ? ' כדי שהדפדפן לא ימחק אותו, כדאי לפתוח את Owlik מהאייקון במסך הבית.' : '');
  } catch (e) {}
  main.innerHTML = frame('backup', `
    ${head('גיבוי והעברה לאייפד אחר', 'כל המחברות, הדפים, התמונות וההגדרות נשמרים בקובץ אחד. שומרים אותו בקבצים או ב-iCloud, או שולחים ב-AirDrop.')}

    <article class="set-card">
      <div class="row-head wrap">
        <span class="set-row-main"><span class="set-big-ico ${last ? 'ok' : ''}" aria-hidden="true">${last ? ICON.checkCircle : ICON.down}</span>
          <span><h3>${last ? 'הגיבוי האחרון' : 'עוד לא נשמר גיבוי'}</h3>
          <p class="set-sub" id="backupStatus">${last ? `נשמר ב-${fmt(last)} · ` : 'עכשיו בקלסר: '}${counts(now)}</p></span></span>
        <button class="btn primary" id="saveBackup">${ICON.down}<span>גיבוי עכשיו</span></button>
      </div>
      ${room ? `<p class="set-sub">${room}</p>` : ''}
      <p class="saved" id="backupMsg" aria-live="polite"></p>
      <label class="set-opt check ${state.prefs.backupNag ? 'on' : ''}"><span class="set-opt-main"><span><b>תזכורת לגבות פעם בשבוע</b><span class="set-note">נקודה קטנה בתפריט ההגדרות כשעבר שבוע מהגיבוי האחרון</span></span></span>
        <input type="checkbox" id="nag" ${state.prefs.backupNag ? 'checked' : ''}></label>
    </article>

    <article class="set-card">
      <h3>העברה לאייפד אחר</h3>
      <ol class="set-steps">
        <li class="set-sub">כאן לוחצים "גיבוי עכשיו" ושולחים את הקובץ ב-AirDrop לאייפד החדש (או שומרים ב-iCloud Drive).</li>
        <li class="set-sub">באייפד החדש פותחים את Owlik, ובתפריט ההגדרות בוחרים "גיבוי והעברה לאייפד אחר".</li>
        <li class="set-sub">לוחצים "בחירת גיבוי לשחזור" ובוחרים את הקובץ. הכול חוזר כמו שהיה.</li>
      </ol>
      <p class="muted-sm">העברה בקוד קצר, בלי קובץ <span class="badge soon">בקרוב</span></p>
    </article>

    <article class="set-card">
      <div class="row-head wrap">
        <div><h3>שחזור מגיבוי קודם</h3><p class="set-sub">אם חסרה מחברת או סיכום, אפשר לפתוח קובץ גיבוי שנשמר קודם.</p></div>
        <label class="btn soft" id="openBackup">${ICON.up}<span>בחירת גיבוי לשחזור</span><input type="file" accept=".json,application/json" hidden></label>
      </div>
      <div class="restore-card" id="restoreCard" hidden>
        <p class="say" id="restoreWhat"></p>
        <div class="nav">
          <button class="btn primary" id="doRestore">החלפה במה שבקובץ</button>
          <button class="btn ghost" id="cancelRestore">ביטול</button>
        </div>
      </div>
    </article>
    <p class="privacy">הקובץ נשאר אצלך: הוא לא נשלח לשום מקום, אלא אם שולחים אותו בעצמך.</p>`);

  main.querySelector('#nag').onchange = e => { state.prefs.backupNag = e.target.checked; e.target.closest('.set-opt').classList.toggle('on', e.target.checked); save(); };
  bindRead(main);
  const msg = main.querySelector('#backupMsg');
  main.querySelector('#saveBackup').onclick = async () => {
    const d = await pack();
    const text = JSON.stringify(d);
    const name = `הקלסר-שלי-${new Date().toISOString().slice(0, 10)}.json`;
    const file = new File([text], name, { type: 'application/json' });
    const done = () => {
      state.prefs.lastBackup = d.savedAt; save();
      msg.textContent = `נשמר: ${counts(d)} (${mb(text.length)})`;
      main.querySelector('#backupStatus').textContent = `נשמר ב-${fmt(d.savedAt)} · ${counts(d)}`;
    };
    // on the iPad the share sheet offers Files, iCloud Drive and AirDrop; elsewhere it downloads
    if (navigator.maxTouchPoints > 1 && navigator.canShare && navigator.canShare({ files: [file] })) {
      try { await navigator.share({ files: [file], title: 'גיבוי Owlik' }); done(); }
      catch (e) { if (e.name !== 'AbortError') msg.textContent = 'השמירה לא הצליחה. נסי שוב.'; }
      return;
    }
    const a = Object.assign(document.createElement('a'), { href: URL.createObjectURL(file), download: name });
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 4000);
    done();
  };

  // opening a file shows what is in it first; replacing takes a second tap
  let incoming = null;
  const card = main.querySelector('#restoreCard');
  const input = main.querySelector('#openBackup input');
  input.onchange = async () => {
    const f = input.files[0];
    input.value = '';
    if (!f) return;
    try { incoming = check(JSON.parse(await f.text())); }
    catch (e) { msg.textContent = e.message === 'broken' ? 'קובץ הגיבוי פגום, ולכן לא שחזרתי ממנו. הקלסר נשאר כמו שהיה.' : 'זה לא קובץ גיבוי של הקלסר.'; card.hidden = true; return; }
    msg.textContent = '';
    main.querySelector('#restoreWhat').textContent =
      `בקובץ מ-${fmt(incoming.savedAt)}: ${counts(incoming)}. מה שיש כאן עכשיו (${counts(now)}) יוחלף בו.`;
    card.hidden = false;
  };
  twoTap(main.querySelector('#doRestore'), 'בטוח? לחיצה נוספת מחליפה', async () => {
    try { await restore(incoming); }
    catch (e) { msg.textContent = 'השחזור לא הצליח, ולא השתנה כלום בקלסר. אולי אין מספיק מקום באייפד.'; card.hidden = true; return; }
    location.hash = '#/';
    location.reload();
  });
  main.querySelector('#cancelRestore').onclick = () => { incoming = null; card.hidden = true; };
}
