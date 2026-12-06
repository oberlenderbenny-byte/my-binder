// Profile: name, nickname, picture (her initial, the owl or a photo), the binder's colour,
// her login code, and her setup answers. On the first run the same page stands alone, without the menu.

import { state, save } from '../core/state.js';
import { ICON, sayLine, fieldHTML, avatar, callMe, esc, twoTap } from '../core/ui.js';
import { frame, head, bindRead, applyLook, ACCENTS } from './settings.js';
import { setPin, clearPin, validPin } from './login.js';
import { visibleQs, answerOf } from './setup/setup.js';

let savedNow = false;

export function render(main, { go, pattern }) {
  const first = pattern === 'profile/first';
  const p = state.profile;
  const answered = visibleQs().filter(answerOf);
  // a draft until "שמירת השינויים"; the colour shows on the page right away
  const d = { name: p.name, nick: p.nick, photo: p.photo, look: p.look || (p.photo ? 'photo' : 'letter'), accent: ACCENTS[p.accent] ? p.accent : 'indigo', as: p.as === 'm' ? 'm' : 'f' };
  // the words on this page that change with the choice of את or אתה
  const G = as => as === 'm'
    ? { nick: 'איך תרצה שאקרא לך? (כינוי, לא חובה)', pick: 'בחר תמונה או סמל', who: 'תלמיד ב־Owlik', eg: ['לדוגמה: יונתן', 'לדוגמה: יוני'] }
    : { nick: 'איך תרצי שאקרא לך? (כינוי, לא חובה)', pick: 'בחרי תמונה או סמל', who: 'תלמידה ב־Owlik', eg: ['לדוגמה: נועה', 'לדוגמה: נועי'] };
  const preview = () => {
    const was = { ...p };
    Object.assign(p, d);
    const html = avatar('lg'), who = callMe() || 'השם שלך';
    Object.assign(p, was);
    return { html, who };
  };
  const body = `
    ${first
      ? `<div class="set-head"><div><h2>קודם כול, נכיר</h2><p class="set-sub">אפשר לכתוב, או ללחוץ על המיקרופון בתוך השדה ולהגיד את התשובה. הרמקול משמיע את מה שכתוב.</p></div><button class="icon-btn say-round" data-read-page aria-label="הקראת ההסבר">${ICON.speaker}</button></div>`
      : head('השם, התמונה והצבע שלי', 'איך הקלסר של Owlik יקרא לך וייראה בכל יום.')}
    <article class="set-card">
      <h3>השם והתמונה שלי</h3>
      <div class="me-card">
        <div class="me-preview"><div id="avatarPreview"></div><div><b id="namePreview"></b><span class="set-note" id="whoNote"></span></div></div>
        <div class="me-fields">
          ${fieldHTML('name', 'איך קוראים לך?', d.name, { autocomplete: 'given-name' })}
          ${fieldHTML('nick', G(d.as).nick, d.nick, { autocomplete: 'nickname' })}
          <div class="field">
            ${sayLine('איך לפנות אליך?', 'p', 'set-sub')}
            <div class="set-opts two as-picks" role="radiogroup" aria-label="איך לפנות אליך">
              <button class="set-opt" role="radio" data-as="f"><b>את</b><span class="set-note">בלשון נקבה</span><span class="pick-check" aria-hidden="true">${ICON.checkCircle}</span></button>
              <button class="set-opt" role="radio" data-as="m"><b>אתה</b><span class="set-note">בלשון זכר</span><span class="pick-check" aria-hidden="true">${ICON.checkCircle}</span></button>
            </div>
          </div>
        </div>
      </div>
      <hr class="me-sep">
      <p class="set-sub" id="pickNote"></p>
      <div class="av-picks" role="radiogroup" aria-label="תמונה או סמל">
        <button class="av-pick" role="radio" data-look="letter" aria-label="האות הראשונה של השם"><span class="avatar letter sm" id="letterPick"></span><span>האות שלי</span><span class="pick-check" aria-hidden="true">${ICON.checkCircle}</span></button>
        <button class="av-pick" role="radio" data-look="owl" aria-label="ינשוף"><span class="avatar owl-av sm">${ICON.logo}</span><span>ינשוף</span><span class="pick-check" aria-hidden="true">${ICON.checkCircle}</span></button>
        <label class="av-pick" role="radio" data-look="photo" tabindex="0"><span class="avatar sm" id="photoPick">${ICON.camera}</span><span id="photoName"></span><span class="pick-check" aria-hidden="true">${ICON.checkCircle}</span><input type="file" id="photo" accept="image/*" hidden></label>
      </div>
      <div class="crop-panel" id="cropPanel" hidden>
        ${sayLine('גוררים את התמונה באצבע עד שהפנים באמצע העיגול. הכפתורים מגדילים ומקטינים.', 'p', 'set-sub')}
        <div class="crop-row">
          <div class="crop-circle" id="cropCircle" aria-label="התמונה בתוך העיגול. גוררים כדי להזיז"><img id="cropImg" alt="" draggable="false"></div>
          <div class="crop-zoom" dir="ltr">
            <button class="icon-btn" id="zoomOut" aria-label="הקטנה">−</button>
            <input type="range" id="zoom" min="1" max="3" step="0.01" value="1" aria-label="גודל התמונה בעיגול">
            <button class="icon-btn" id="zoomIn" aria-label="הגדלה">+</button>
          </div>
        </div>
        <div class="nav">
          <button class="btn primary" id="cropOk">${ICON.check}<span>זה טוב</span></button>
          <button class="btn ghost" id="cropCancel">ביטול</button>
        </div>
      </div>
    </article>
    <article class="set-card">
      <h3>איך Owlik נראית</h3>
      <p class="set-sub">דף לבן ובהיר, או מסך כהה שנוח בערב. נשמר מיד.</p>
      <div class="set-opts two" role="radiogroup" aria-label="מראה">
        <button class="set-opt theme-pick" role="radio" data-theme-pick="light"><span class="theme-dot light" aria-hidden="true"></span><b>בהיר</b><span class="pick-check" aria-hidden="true">${ICON.checkCircle}</span></button>
        <button class="set-opt theme-pick" role="radio" data-theme-pick="dark"><span class="theme-dot dark" aria-hidden="true"></span><b>כהה</b><span class="pick-check" aria-hidden="true">${ICON.checkCircle}</span></button>
      </div>
    </article>
    <article class="set-card">
      <h3>הצבע של הקלסר שלי</h3>
      <p class="set-sub">הצבע הראשי לכפתורים ולמחברת הפעילה.</p>
      <div class="set-opts four" role="radiogroup" aria-label="בחירת צבע לקלסר">${Object.entries(ACCENTS).map(([k, name]) => `
        <button class="set-opt accent-pick" role="radio" data-accent="${k}"><span class="accent-dot" data-swatch="${k}" aria-hidden="true"></span><b>${name}</b><span class="pick-check" aria-hidden="true">${ICON.checkCircle}</span></button>`).join('')}
      </div>
    </article>
    <p class="privacy">הפרטים נשמרים רק במכשיר הזה, ולא נשלחים לשום מקום.</p>
    <p class="saved-banner" id="savedMsg" aria-live="polite" ${savedNow ? '' : 'hidden'}>${ICON.checkCircle}<span>השם, התמונה והצבע נשמרו.</span></p>
    <div class="set-foot">
      ${first ? '<span class="set-foot-alt"><a class="btn ghost" href="#/start">אחר כך, ישר לקלסר</a><button class="btn ghost" data-go="backup">יש לי גיבוי מאייפד אחר</button></span>' : '<span></span>'}
      <button class="btn primary" id="saveProfile">${ICON.checkCircle}<span>${first ? 'המשך' : 'שמירת השינויים'}</span></button>
    </div>
    ${first ? '' : `
    <article class="set-card" id="pinPanel">
      <h3>קוד אישי לכניסה</h3>
      ${p.pin
        ? `${sayLine('יש לך קוד אישי. בכל פעם שפותחים את Owlik, כותבים אותו כדי להיכנס.', 'p', 'why')}
           <div class="nav"><button class="btn ghost" id="newPin">החלפת הקוד</button><button class="btn ghost" id="dropPin">ביטול הקוד</button></div>`
        : sayLine('רוצה שרק את תוכלי להיכנס למחברות? בוחרים קוד של 4 עד 6 ספרות. כדאי לספר אותו גם להורה.', 'p', 'why')}
      <div class="pin-set" id="pinSet" ${p.pin ? 'hidden' : ''}>
        <label for="pin" class="label">הקוד החדש</label>
        <div class="pin-row">
          <input id="pin" class="pin-in" type="text" inputmode="numeric" pattern="[0-9]*" maxlength="6" autocomplete="off" data-no-voice>
          <button class="btn primary" id="savePin">שמירת הקוד</button>
        </div>
        <p class="login-msg" id="pinMsg" aria-live="polite"></p>
      </div>
    </article>`}
    ${!first && answered.length ? `
    <article class="set-card">
      <h3>מה עניתי בהתחלה</h3>
      <dl class="prefs">${answered.map(q => `<div><dt>${esc(q.text)}</dt><dd>${esc(answerOf(q))}</dd></div>`).join('')}</dl>
      <div class="nav"><button class="btn ghost" data-go="setup">לשנות תשובות</button></div>
    </article>` : ''}`;
  main.innerHTML = first ? `<section class="set-page">${body}</section>` : frame('profile', body);
  savedNow = false;

  const $ = x => main.querySelector(x);
  const draw = () => {
    const { html, who } = preview();
    $('#avatarPreview').innerHTML = html;
    $('#namePreview').textContent = who;
    $('#letterPick').textContent = (d.nick || d.name).trim().charAt(0) || 'א';
    $('#photoPick').style.backgroundImage = d.photo ? `url('${d.photo}')` : '';
    $('#photoPick').innerHTML = d.photo ? '' : ICON.camera;
    $('#photoName').textContent = d.photo ? 'התמונה שלי' : 'תמונה שלי';
    const w = G(d.as);
    $('#whoNote').textContent = w.who;
    $('#pickNote').textContent = w.pick;
    $('label[for="nick"]').textContent = w.nick;
    $('#name').placeholder = w.eg[0];
    $('#nick').placeholder = w.eg[1];
    main.querySelectorAll('[data-as]').forEach(b => b.setAttribute('aria-checked', b.dataset.as === d.as));
    main.querySelectorAll('[data-look]').forEach(b => b.setAttribute('aria-checked', b.dataset.look === d.look));
    main.querySelectorAll('[data-accent]').forEach(b => b.setAttribute('aria-checked', b.dataset.accent === d.accent));
    main.querySelectorAll('[data-theme-pick]').forEach(b => b.setAttribute('aria-checked', b.dataset.themePick === (state.prefs.theme === 'dark' ? 'dark' : 'light')));
    applyLook(d.accent);
  };
  ['name', 'nick'].forEach(id => $('#' + id).addEventListener('input', e => { d[id] = e.target.value; draw(); }));
  main.querySelectorAll('button[data-look]').forEach(b => b.onclick = () => { d.look = b.dataset.look; draw(); });
  main.querySelectorAll('[data-as]').forEach(b => b.onclick = () => { d.as = b.dataset.as; draw(); });
  main.querySelectorAll('[data-accent]').forEach(b => b.onclick = () => { d.accent = b.dataset.accent; draw(); });
  // the look is a setting of this iPad, not part of the draft: it changes and is kept at once
  main.querySelectorAll('[data-theme-pick]').forEach(b => b.onclick = () => { state.prefs.theme = b.dataset.themePick; save(); draw(); });
  // a photo she already chose is picked again with a tap; a new one opens the photo picker
  const photoBtn = $('[data-look="photo"]');
  photoBtn.addEventListener('click', e => { if (d.photo && e.target.id !== 'photo' && d.look !== 'photo') { e.preventDefault(); d.look = 'photo'; draw(); } });
  photoBtn.onkeydown = e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); $('#photo').click(); } };
  // a new photo opens in the circle: she drags it and zooms until her face is in the middle
  const V = 200, panel = $('#cropPanel'), circle = $('#cropCircle'), cimg = $('#cropImg'), zoom = $('#zoom');
  let crop = null;
  const fit = () => {
    const { img, z } = crop, sc = V / Math.min(img.width, img.height) * z;
    const mx = (img.width * sc - V) / 2, my = (img.height * sc - V) / 2;
    crop.x = Math.max(-mx, Math.min(mx, crop.x)); crop.y = Math.max(-my, Math.min(my, crop.y));
    cimg.style.width = img.width * sc + 'px';
    cimg.style.transform = `translate(calc(-50% + ${crop.x}px), calc(-50% + ${crop.y}px))`;
    zoom.value = z;
    return sc;
  };
  const setZoom = z => { if (crop) { crop.z = Math.max(1, Math.min(3, z)); fit(); } };
  const closeCrop = () => { if (crop) URL.revokeObjectURL(crop.img.src); crop = null; panel.hidden = true; $('#photo').value = ''; };
  zoom.oninput = () => setZoom(+zoom.value);
  $('#zoomOut').onclick = () => setZoom(crop.z - 0.25);
  $('#zoomIn').onclick = () => setZoom(crop.z + 0.25);
  let drag = null;
  circle.onpointerdown = e => { if (!crop || drag) return; drag = { id: e.pointerId, x: e.clientX - crop.x, y: e.clientY - crop.y }; circle.setPointerCapture(e.pointerId); };
  circle.onpointermove = e => { if (drag?.id !== e.pointerId) return; crop.x = e.clientX - drag.x; crop.y = e.clientY - drag.y; fit(); };
  circle.onpointerup = circle.onpointercancel = e => { if (drag?.id === e.pointerId) drag = null; };
  circle.onwheel = e => { e.preventDefault(); setZoom(crop.z - e.deltaY / 400); };
  $('#cropCancel').onclick = closeCrop;
  $('#cropOk').onclick = () => {
    // what shows in the circle, small enough to keep in local storage
    const size = 240, k = size / V, sc = fit(), { img } = crop, c = document.createElement('canvas');
    c.width = c.height = size;
    const w = img.width * sc * k, h = img.height * sc * k;
    c.getContext('2d').drawImage(img, size / 2 + crop.x * k - w / 2, size / 2 + crop.y * k - h / 2, w, h);
    d.photo = c.toDataURL('image/jpeg', 0.85);
    d.look = 'photo';
    closeCrop();
    draw();
  };
  $('#photo').onchange = e => {
    const f = e.target.files && e.target.files[0];
    if (!f) return;
    const img = new Image();
    img.onload = () => {
      if (crop) URL.revokeObjectURL(crop.img.src);
      crop = { img, z: 1, x: 0, y: 0 };
      cimg.src = img.src;
      panel.hidden = false;
      fit();
      panel.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
    };
    img.src = URL.createObjectURL(f);
  };
  $('#saveProfile').onclick = () => {
    d.name = d.name.trim(); d.nick = d.nick.trim();
    if (first && !d.name) { $('#name').focus(); return; }
    Object.assign(p, d);
    save(); applyLook();
    if (first) return go('setup');
    savedNow = true;
    go('profile');
  };
  bindRead(main);
  draw();
  if (!first) {
    const pinIn = main.querySelector('#pin'), pinMsg = main.querySelector('#pinMsg');
    main.querySelector('#savePin').onclick = async () => {
      const code = pinIn.value.trim();
      if (!validPin(code)) { pinMsg.textContent = 'הקוד צריך להיות 4 עד 6 ספרות.'; return pinIn.focus(); }
      await setPin(code);
      render(main, { go, pattern });
    };
    const np = main.querySelector('#newPin');
    if (np) np.onclick = () => { main.querySelector('#pinSet').hidden = false; pinIn.focus(); };
    const dp = main.querySelector('#dropPin');
    if (dp) twoTap(dp, 'בטוח? לוחצים שוב', () => { clearPin(); render(main, { go, pattern }); });
  }
}
