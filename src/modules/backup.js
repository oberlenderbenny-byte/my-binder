// Backup: the whole binder and its settings in one file, to keep safe or to open on another iPad.
// The file goes where she sends it (Files, iCloud Drive, AirDrop); nothing is uploaded from here.
//   file: { app: 'my-binder', version: 1, savedAt, state: { prefs, profile, setup }, subjects, lessons, items }

import * as db from '../core/db.js';
import { state, save } from '../core/state.js';
import { ICON, sayLine, twoTap } from '../core/ui.js';

const APP = 'my-binder', STORES = ['subjects', 'lessons', 'items'];
const fmt = t => new Date(t).toLocaleDateString('he-IL', { day: 'numeric', month: 'long', year: 'numeric' });
const mb = n => n < 1e6 ? Math.max(1, Math.round(n / 1e3)) + ' KB' : (n / 1e6).toFixed(1) + ' MB';

async function pack() {
  const out = { app: APP, version: 1, savedAt: Date.now(), state: structuredClone(state) };
  for (const s of STORES) out[s] = await db.all(s);
  return out;
}
const counts = d => `${d.subjects.length} מחברות · ${d.lessons.length} שיעורים`;

function check(d) {
  if (!d || d.app !== APP || !STORES.every(s => Array.isArray(d[s]))) throw new Error('not ours');
  return d;
}

async function restore(d) {
  for (const s of STORES) { await db.clear(s); for (const v of d[s]) await db.put(s, v); }
  for (const k of ['prefs', 'profile', 'setup']) if (d.state && d.state[k]) Object.assign(state[k], d.state[k]);
  save();
}

export async function render(main, { go }) {
  const now = await pack();
  main.innerHTML = `
    <section class="panel">
      <h1>גיבוי והעברה לאייפד אחר</h1>
      ${sayLine('כל המחברות, הדפים, התמונות וההגדרות נשמרים בקובץ אחד. את הקובץ שומרים בקבצים או ב-iCloud, או שולחים ב-AirDrop, ופותחים אותו באייפד השני.', 'p', 'why')}
      <div class="stat-row">
        <div class="stat"><b>${now.subjects.length}</b><span>מחברות</span></div>
        <div class="stat"><b>${now.lessons.length}</b><span>שיעורים</span></div>
        <div class="stat"><b>${state.prefs.lastBackup ? fmt(state.prefs.lastBackup) : 'עוד לא'}</b><span>גיבוי אחרון</span></div>
      </div>
      <div class="nav">
        <button class="btn primary" id="saveBackup">${ICON.down}<span>שמירת קובץ גיבוי</span></button>
        <label class="btn soft" id="openBackup">${ICON.up}<span>פתיחת קובץ גיבוי</span><input type="file" accept=".json,application/json" hidden></label>
      </div>
      <p class="saved" id="backupMsg" aria-live="polite"></p>
      <div class="restore-card" id="restoreCard" hidden>
        <p class="say" id="restoreWhat"></p>
        <div class="nav">
          <button class="btn primary" id="doRestore">החלפה במה שבקובץ</button>
          <button class="btn ghost" id="cancelRestore">ביטול</button>
        </div>
      </div>
      <p class="privacy">הקובץ נשאר אצלך: הוא לא נשלח לשום מקום, אלא אם שולחים אותו בעצמך.</p>
    </section>`;

  const msg = main.querySelector('#backupMsg');
  main.querySelector('#saveBackup').onclick = async () => {
    const d = await pack();
    const text = JSON.stringify(d);
    const name = `הקלסר-שלי-${new Date().toISOString().slice(0, 10)}.json`;
    const file = new File([text], name, { type: 'application/json' });
    const done = () => {
      state.prefs.lastBackup = d.savedAt; save();
      msg.textContent = `נשמר: ${counts(d)} (${mb(text.length)})`;
    };
    // on the iPad the share sheet offers Files, iCloud Drive and AirDrop; elsewhere it downloads
    if (navigator.maxTouchPoints > 1 && navigator.canShare && navigator.canShare({ files: [file] })) {
      try { await navigator.share({ files: [file], title: 'גיבוי הקלסר שלי' }); done(); }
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
    catch (e) { msg.textContent = 'זה לא קובץ גיבוי של הקלסר.'; card.hidden = true; return; }
    msg.textContent = '';
    main.querySelector('#restoreWhat').textContent =
      `בקובץ מ-${fmt(incoming.savedAt)}: ${counts(incoming)}. מה שיש כאן עכשיו (${counts(now)}) יוחלף בו.`;
    card.hidden = false;
  };
  twoTap(main.querySelector('#doRestore'), 'בטוח? לחיצה נוספת מחליפה', async () => {
    await restore(incoming);
    location.hash = '#/';
    location.reload();
  });
  main.querySelector('#cancelRestore').onclick = () => { incoming = null; card.hidden = true; };
}
