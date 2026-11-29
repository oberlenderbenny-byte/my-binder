// Recording the lesson: the iPad listens while she writes, and the sound stays with the lesson, on the
// iPad only. It is saved every few seconds, so a recording cut short (the iPad locked, the app closed)
// keeps what was heard until then. A bookmark marks what the teacher said that mattered; later she
// plays it back, slower or faster, and jumps to her bookmarks.
//   lesson.recordings: [{ id, at, ms, mime, marks: [ms] }]   the sound itself: db audio rows

import * as db from '../../core/db.js';
import { ICON, twoTap } from '../../core/ui.js';

const PART = 5000;  // ms of sound in each saved row
const SPEEDS = [0.75, 1, 1.25, 1.5];
const JUMP = 15;

export const clock = ms => {
  const t = Math.max(0, Math.floor(ms / 1000)), h = Math.floor(t / 3600), m = Math.floor(t / 60) % 60, s = String(t % 60).padStart(2, '0');
  return h ? `${h}:${String(m).padStart(2, '0')}:${s}` : `${m}:${s}`;
};
// Safari records mp4; other browsers webm. Whatever it picks plays back on the same iPad
export const pickMime = ok => ['audio/mp4', 'audio/webm;codecs=opus', 'audio/webm'].find(t => ok(t)) || '';
const canRecord = () => !!(navigator.mediaDevices?.getUserMedia && window.MediaRecorder);
const hhmm = t => new Date(t).toLocaleTimeString('he-IL', { hour: '2-digit', minute: '2-digit' });

export function mount(box, l, { button }) {
  let live = null;     // { rec, r, stream, start, lock, cut }
  let player = null;   // { rec, a, url }
  let speed = 1, note = '';

  const strip = () => {
    if (!live) return '';
    return `
      <div class="rec-strip" role="status">
        <span class="rec-dot" aria-hidden="true"></span>
        <b>מקליטה את השיעור</b>
        <span class="rec-clock" id="recClock" dir="ltr">${clock(Date.now() - live.start)}</span>
        <button class="btn soft small" id="recMark">${ICON.bookmark}<span>סימנית${live.rec.marks.length ? ` (${live.rec.marks.length})` : ''}</span></button>
        <button class="btn primary small" id="recStop">${ICON.stopSq}<span>עצירה</span></button>
        <p class="rec-note">${note || 'המסך יישאר דלוק. כדי שההקלטה לא תיעצר, לא נועלים את האייפד ולא יוצאים מהשיעור עד הסוף.'}</p>
      </div>`;
  };
  const list = () => {
    const recs = (l.recordings || []).filter(r => !live || r !== live.rec);
    if (!recs.length) return note ? `<p class="rec-note">${note}</p>` : '';
    return `
      <section class="rec-list" aria-label="הקלטות השיעור">
        ${note ? `<p class="rec-note">${note}</p>` : ''}
        ${recs.map(r => player?.rec === r ? playerHTML(r) : `
          <div class="rec-row" data-rec-id="${r.id}">
            <span class="rec-ico" aria-hidden="true">${ICON.mic}</span>
            <span class="grow"><b>הקלטת השיעור</b> <span class="muted-sm">${hhmm(r.at)} · <bdi>${clock(r.ms)}</bdi>${r.marks.length ? ` · ${r.marks.length === 1 ? 'סימנית אחת' : r.marks.length + ' סימניות'}` : ''}</span></span>
            <button class="btn soft small" data-play>${ICON.playTri}<span>השמעה</span></button>
            <button class="mini danger" data-drop>מחיקה</button>
          </div>`).join('')}
      </section>`;
  };
  const playerHTML = r => `
    <div class="rec-player" data-rec-id="${r.id}">
      <div class="rec-controls">
        <button class="icon-btn" data-back aria-label="${JUMP} שניות אחורה" dir="ltr">−${JUMP}</button>
        <button class="rec-big" data-toggle aria-label="${player.a.paused ? 'המשך השמעה' : 'עצירה'}">${player.a.paused ? ICON.playTri : ICON.pause}</button>
        <button class="icon-btn" data-fwd aria-label="${JUMP} שניות קדימה" dir="ltr">+${JUMP}</button>
        <button class="btn soft small" data-speed aria-label="מהירות ההשמעה">מהירות <bdi>×${speed}</bdi></button>
        <span class="grow"></span>
        <button class="mini" data-close>סגירה</button>
      </div>
      <div class="rec-seek" dir="ltr">
        <span id="recAt">${clock(player.a.currentTime * 1000)}</span>
        <input type="range" id="recRange" min="0" max="${Math.max(1, Math.round(r.ms / 1000))}" step="1" value="${Math.floor(player.a.currentTime)}" aria-label="המקום בהקלטה">
        <span>${clock(r.ms)}</span>
      </div>
      ${r.marks.length ? `<div class="rec-marks" role="group" aria-label="הסימניות">${r.marks.map((m, i) => `<button class="mini" data-jump="${m}">${ICON.bookmark}<span>סימנית ${i + 1} · <bdi>${clock(m)}</bdi></span></button>`).join('')}</div>` : ''}
    </div>`;

  const draw = () => {
    box.innerHTML = strip() + list();
    button.setAttribute('aria-pressed', !!live);
    button.classList.toggle('listening', !!live);
    button.querySelector('span:last-child').textContent = live ? 'עצירה' : 'הקלטה';
    button.setAttribute('aria-label', live ? 'עצירת הקלטה' : 'הקלטת שיעור');
    wire();
  };
  const wire = () => {
    box.querySelector('#recStop')?.addEventListener('click', stop);
    box.querySelector('#recMark')?.addEventListener('click', mark);
    box.querySelectorAll('.rec-row').forEach(row => {
      const r = l.recordings.find(x => x.id === row.dataset.recId);
      row.querySelector('[data-play]').onclick = () => play(r);
      twoTap(row.querySelector('[data-drop]'), 'בטוח? ההקלטה תימחק', async () => {
        if (player?.rec === r) closePlayer();
        await db.deleteRecording(l, r.id);
        note = ''; draw();
      });
    });
    const p = box.querySelector('.rec-player');
    if (!p) return;
    const a = player.a;
    p.querySelector('[data-toggle]').onclick = () => { if (a.paused) a.play().catch(() => {}); else a.pause(); };
    p.querySelector('[data-back]').onclick = () => { a.currentTime = Math.max(0, a.currentTime - JUMP); };
    p.querySelector('[data-fwd]').onclick = () => { a.currentTime = Math.min(player.rec.ms / 1000, a.currentTime + JUMP); };
    p.querySelector('[data-speed]').onclick = () => { speed = SPEEDS[(SPEEDS.indexOf(speed) + 1) % SPEEDS.length]; a.playbackRate = speed; draw(); };
    p.querySelector('[data-close]').onclick = () => { closePlayer(); draw(); };
    p.querySelector('#recRange').oninput = e => { a.currentTime = +e.target.value; };
    p.querySelectorAll('[data-jump]').forEach(b => b.onclick = () => { a.currentTime = Math.max(0, +b.dataset.jump / 1000 - 2); a.play().catch(() => {}); });
  };

  // ---------- recording ----------
  const tick = setInterval(() => { const c = box.querySelector('#recClock'); if (c && live) c.textContent = clock(Date.now() - live.start); }, 1000);
  const keepAwake = async () => { try { if (live && navigator.wakeLock) live.lock = await navigator.wakeLock.request('screen'); } catch (e) {} };
  const onVisible = () => { if (document.visibilityState === 'visible' && live) keepAwake(); };
  document.addEventListener('visibilitychange', onVisible);

  async function start() {
    if (live) return;
    if (!canRecord()) { note = 'בדפדפן הזה אי אפשר להקליט.'; return draw(); }
    closePlayer();
    let stream;
    note = 'מבקשת גישה למיקרופון…'; draw();
    try { stream = await navigator.mediaDevices.getUserMedia({ audio: true }); }
    catch (e) { note = 'צריך לאשר גישה למיקרופון כדי להקליט את השיעור.'; return draw(); }
    const mime = pickMime(t => MediaRecorder.isTypeSupported?.(t));
    const r = new MediaRecorder(stream, { ...(mime && { mimeType: mime }), audioBitsPerSecond: 64000 });
    const rec = { id: db.uid(), at: Date.now(), ms: 0, mime: r.mimeType || mime, marks: [] };
    l.recordings = [...(l.recordings || []), rec];
    db.put('lessons', l);
    live = { rec, r, stream, start: Date.now(), lock: null, cut: false, free: db.hold() };
    note = '';
    let n = 0;
    // each piece is written as it comes, in order, with the lesson's note of how long it is so far
    r.ondataavailable = e => {
      if (!e.data.size) return;
      const part = n++, ms = Date.now() - (live ? live.start : rec.at);
      chainOf(rec, () => db.putAudio({ id: `${rec.id}:${part}`, recId: rec.id, n: part, blob: e.data })
        .then(() => { rec.ms = Math.max(rec.ms, ms); return db.put('lessons', l); }));
    };
    r.onstop = () => {
      stream.getTracks().forEach(t => t.stop());
      try { live?.lock?.release(); } catch (e) {}
      const cut = live?.cut;
      live?.free();
      live = null;
      chains.get(rec.id)?.then(() => { if (cut) note = 'ההקלטה נעצרה כשהאייפד ננעל או כשיצאת מהאפליקציה. מה שהוקלט עד אז נשמר.'; if (box.isConnected) draw(); });
      if (box.isConnected) draw();
    };
    // the iPad took the microphone away (locked, another app): what was heard is kept
    stream.getAudioTracks().forEach(t => t.addEventListener('ended', () => { if (live?.r === r) { live.cut = true; r.state !== 'inactive' && r.stop(); } }));
    r.start(PART);
    keepAwake();
    draw();
  }
  const chains = new Map();
  const chainOf = (rec, step) => {
    const next = (chains.get(rec.id) || Promise.resolve()).then(step).catch(() => {
      // the iPad is full: the app says so; the recording stops and what was saved stays
      if (live?.rec === rec) { note = 'אין מספיק מקום באייפד, ולכן ההקלטה נעצרה. מה שהוקלט עד עכשיו נשמר.'; live.r.state !== 'inactive' && live.r.stop(); }
    });
    chains.set(rec.id, next);
    return next;
  };
  function stop() { if (live && live.r.state !== 'inactive') live.r.stop(); }
  function mark() {
    if (!live) return;
    live.rec.marks.push(Date.now() - live.start);
    db.put('lessons', l);
    note = `סימנית נוספה ב־${clock(Date.now() - live.start)}.`;
    draw();
  }
  // going to the background: the last seconds are written before the iPad pauses the app
  const offLeave = db.onLeave(() => {
    if (!live || live.r.state !== 'recording') return chains.get(live?.rec.id);
    const { r, rec } = live;
    return new Promise(res => {
      r.addEventListener('dataavailable', () => setTimeout(() => chains.get(rec.id).then(res), 0), { once: true });
      r.requestData();
      setTimeout(res, 1500);
    });
  });

  // ---------- playing back ----------
  async function play(rec) {
    closePlayer();
    const rows = await db.audioOf(rec.id);
    if (!rows.length) { note = 'ההקלטה הזו לא שמורה באייפד הזה. הקלטות לא עוברות בגיבוי.'; return draw(); }
    const url = URL.createObjectURL(new Blob(rows.map(x => x.blob), { type: rec.mime }));
    const a = new Audio(url);
    a.playbackRate = speed;
    player = { rec, a, url };
    a.ontimeupdate = () => {
      const at = box.querySelector('#recAt'), range = box.querySelector('#recRange');
      if (at) at.textContent = clock(a.currentTime * 1000);
      if (range && document.activeElement !== range) range.value = Math.floor(a.currentTime);
    };
    a.onplay = a.onpause = a.onended = () => { if (player?.a === a) draw(); };
    note = '';
    draw();
    a.play().catch(() => {});
  }
  function closePlayer() {
    if (!player) return;
    player.a.pause();
    URL.revokeObjectURL(player.url);
    player = null;
  }

  button.onclick = () => (live ? stop() : start());
  draw();
  return () => {
    clearInterval(tick);
    document.removeEventListener('visibilitychange', onVisible);
    offLeave();
    stop();
    closePlayer();
  };
}
