// Backup: the whole binder and its settings in one file, to keep safe or to open on another iPad.
// The file goes where she sends it (Files, iCloud Drive, AirDrop); nothing is uploaded from here.
//   file: { app: 'my-binder', version: 1, savedAt, state: { prefs, profile, setup }, subjects, lessons, items }
// Lesson recordings stay out: their sound is too big for the file, so their lines in the lesson stay
// out too. A restored lesson never lists a recording it can't play.

import * as db from '../core/db.js';
import { state, save } from '../core/state.js';
import { ICON, twoTap } from '../core/ui.js';
import { frame, head, bindRead } from './settings.js';
import { cheer } from '../core/cheer.js';

const APP = 'my-binder', STORES = ['subjects', 'lessons', 'items'];
const fmt = t => new Date(t).toLocaleDateString('he-IL', { day: 'numeric', month: 'long', year: 'numeric' });
const mb = n => n < 1e6 ? Math.max(1, Math.round(n / 1e3)) + ' KB' : (n / 1e6).toFixed(1) + ' MB';

// a lesson as it goes into the file, or comes out of one: without its recordings
export const withoutRecordings = lessons => lessons.map(({ recordings, ...l }) => l);
async function pack() {
  const out = { app: APP, version: 1, savedAt: Date.now(), state: structuredClone(state) };
  for (const s of STORES) out[s] = await db.all(s);
  out.lessons = withoutRecordings(out.lessons);
  return out;
}
const counts = d => `${d.subjects.length} מחברות · ${d.lessons.length} שיעורים`;

// the whole file is checked before anything here is touched. A file from a newer Owlik, a row
// without its id or with the wrong shape, or settings that aren't settings stop the restore with a
// reason; nothing is replaced. Lessons or pages whose notebook or lesson is missing are kept as they
// are (nothing in the file is thrown away) and counted, so the summary can say so.
const isObj = v => v && typeof v === 'object' && !Array.isArray(v);
const str = v => typeof v === 'string' && v.length > 0;
const SHAPE = {
  subjects: r => typeof r.name === 'string',
  lessons: r => str(r.subjectId),
  items: r => str(r.type) && (str(r.lessonId) || str(r.subjectId)),
};
export class Bad extends Error {}
export function check(d) {
  if (!isObj(d) || d.app !== APP) throw new Error('not ours');
  if (typeof d.version !== 'number' || d.version > 1) throw new Bad('newer');
  if (!STORES.every(s => Array.isArray(d[s]))) throw new Bad('broken');
  if (d.state !== undefined && !isObj(d.state)) throw new Bad('broken');
  for (const k of ['prefs', 'profile', 'setup', 'timetable']) if (d.state?.[k] !== undefined && !isObj(d.state[k])) throw new Bad('broken');
  for (const s of STORES) {
    const ids = new Set();
    for (const r of d[s]) {
      if (!isObj(r) || !str(r.id) || !SHAPE[s](r) || ids.has(r.id)) throw new Bad('broken');
      ids.add(r.id);
    }
  }
  const subjects = new Set(d.subjects.map(x => x.id)), lessons = new Set(d.lessons.map(x => x.id));
  d.loose = d.lessons.filter(l => !subjects.has(l.subjectId)).length
    + d.items.filter(it => !lessons.has(it.lessonId) && !subjects.has(it.subjectId)).length;
  return d;
}

// settings from the file are taken key by key, only where they have the kind of value this version
// expects; anything missing (an older file) keeps today's default
const same = (a, b) => a === null || b === null || typeof a === typeof b && Array.isArray(a) === Array.isArray(b);
export const take = (into, from) => { if (isObj(from)) for (const k of Object.keys(into)) if (k in from && same(into[k], from[k])) into[k] = from[k]; };

// the recordings on this iPad go with the binder they belonged to; an older file's lines for
// recordings are dropped, since their sound isn't in it
async function restore(d) {
  await db.replaceAll({ subjects: d.subjects, lessons: withoutRecordings(d.lessons), items: d.items, audio: [] });
  for (const k of ['prefs', 'profile', 'setup', 'timetable']) take(state[k], d.state?.[k]);
  return save();
}

export async function render(main, { go }) {
  const now = await pack(), last = state.prefs.lastBackup;
  const recs = (await db.all('lessons')).reduce((n, l) => n + (l.recordings?.length || 0), 0);
  // how much room the binder takes on the iPad, and whether the browser promised to keep it
  let room = '';
  try {
    const est = await navigator.storage?.estimate?.(), kept = await navigator.storage?.persisted?.();
    if (est?.quota) room = `הקלסר תופס ${mb(est.usage || 0)} באייפד${est.usage / est.quota > 0.8 ? ' — כמעט אין מקום פנוי, כדאי לגבות ולפנות מקום' : ''}.`
      + (kept === false ? ' הדפדפן עוד לא הסכים לשמור אותו לצמיתות. פתיחה מהאייקון במסך הבית מקטינה את הסיכון שימחק, וגיבוי קבוע שומר עליו בכל מקרה.' : '');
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
      <p class="set-note-warn">${ICON.mic}<span><b>הקלטות של שיעורים לא נכנסות לגיבוי</b>, כי הן גדולות מדי. הן נשמרות רק באייפד הזה${recs ? ` (עכשיו יש ${recs === 1 ? 'הקלטה אחת' : recs + ' הקלטות'})` : ''}.</span></p>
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
      cheer('backup');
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
    catch (e) {
      msg.textContent = e.message === 'newer' ? 'הגיבוי נשמר בגרסה חדשה יותר של Owlik. כדאי לעדכן את האפליקציה ולנסות שוב. הקלסר נשאר כמו שהיה.'
        : e instanceof Bad || e instanceof SyntaxError ? 'קובץ הגיבוי פגום או לא שלם, ולכן לא שחזרתי ממנו. הקלסר נשאר כמו שהיה.'
        : 'זה לא קובץ גיבוי של הקלסר.';
      incoming = null; card.hidden = true; return;
    }
    msg.textContent = '';
    main.querySelector('#restoreWhat').textContent =
      `בקובץ ${incoming.savedAt ? `מ-${fmt(incoming.savedAt)}` : 'הזה'}: ${counts(incoming)}. מה שיש כאן עכשיו (${counts(now)}) יוחלף בו.`
      + (incoming.loose ? ` בקובץ יש גם ${incoming.loose} שיעורים או דפים שלא שייכים לאף מחברת. הם יישמרו, אבל לא יופיעו בקלסר.` : '')
      + (recs ? ` שימי לב: ${recs === 1 ? 'הקלטת השיעור שבאייפד הזה תימחק' : `${recs} הקלטות השיעורים שבאייפד הזה יימחקו`}, כי הקלטות לא נשמרות בגיבוי.` : '');
    card.hidden = false;
  };
  twoTap(main.querySelector('#doRestore'), 'בטוח? לחיצה נוספת מחליפה', async () => {
    let settingsOk;
    try { settingsOk = await restore(incoming); }
    catch (e) { msg.textContent = 'השחזור לא הצליח, ולא השתנה כלום בקלסר. אולי אין מספיק מקום באייפד.'; card.hidden = true; return; }
    // the notebooks are back; only the settings couldn't be written, and the save notice already says so
    if (!settingsOk) { msg.textContent = 'המחברות שוחזרו, אבל ההגדרות לא נשמרו. ייתכן שהאחסון מלא.'; card.hidden = true; return; }
    location.hash = '#/';
    location.reload();
  });
  main.querySelector('#cancelRestore').onclick = () => { incoming = null; card.hidden = true; };
}
