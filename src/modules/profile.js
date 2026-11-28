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
  const d = { name: p.name, nick: p.nick, photo: p.photo, look: p.look || (p.photo ? 'photo' : 'letter'), accent: ACCENTS[p.accent] ? p.accent : 'indigo' };
  const preview = () => {
    const was = { ...p };
    Object.assign(p, d);
    const html = avatar('lg'), who = callMe() || 'השם שלך';
    Object.assign(p, was);
    return { html, who };
  };
  const body = `
    ${first
      ? `<div class="set-head"><div><h2>קודם כול, נכיר</h2><p class="set-sub">אפשר לכתוב, או ללחוץ על המיקרופון בתוך השדה ולהגיד את התשובה. הרמקול משמיע את מה שכתוב.</p></div></div>`
      : head('השם, התמונה והצבע שלי', 'איך הקלסר של Owlik יקרא לך וייראה בכל יום.')}
    <article class="set-card">
      <h3>השם והתמונה שלי</h3>
      <div class="me-card">
        <div class="me-preview"><div id="avatarPreview"></div><div><b id="namePreview"></b><span class="set-note">תלמידה ב־Owlik</span></div></div>
        <div class="me-fields">
          ${fieldHTML('name', 'איך קוראים לך?', d.name, { autocomplete: 'given-name' })}
          ${fieldHTML('nick', 'איך תרצי שאקרא לך? (כינוי, לא חובה)', d.nick, { autocomplete: 'nickname' })}
        </div>
      </div>
      <p class="set-sub">בחרי תמונה או סמל</p>
      <div class="av-picks" role="radiogroup" aria-label="תמונה או סמל">
        <button class="av-pick" role="radio" data-look="letter" aria-label="האות הראשונה של השם"><span class="avatar letter sm" id="letterPick"></span><span>האות שלי</span></button>
        <button class="av-pick" role="radio" data-look="owl" aria-label="ינשוף"><span class="avatar owl-av sm">${ICON.logo}</span><span>ינשוף</span></button>
        <label class="av-pick" role="radio" data-look="photo" tabindex="0"><span class="avatar sm" id="photoPick">${ICON.camera}</span><span id="photoName"></span><input type="file" id="photo" accept="image/*" hidden></label>
      </div>
    </article>
    <article class="set-card">
      <h3>הצבע של הקלסר שלי</h3>
      <p class="set-sub">הצבע הראשי לכפתורים ולמחברת הפעילה.</p>
      <div class="set-opts four" role="radiogroup" aria-label="בחירת צבע לקלסר">${Object.entries(ACCENTS).map(([k, name]) => `
        <button class="set-opt accent-pick" role="radio" data-accent="${k}"><span class="accent-dot" data-swatch="${k}" aria-hidden="true"></span><b>${name}</b></button>`).join('')}
      </div>
    </article>
    <p class="privacy">הפרטים נשמרים רק במכשיר הזה, ולא נשלחים לשום מקום.</p>
    <p class="saved-banner" id="savedMsg" aria-live="polite" ${savedNow ? '' : 'hidden'}>${ICON.checkCircle}<span>הפרופיל והצבע נשמרו.</span></p>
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
      <h3>התשובות שלי לשאלון</h3>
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
    main.querySelectorAll('[data-look]').forEach(b => b.setAttribute('aria-checked', b.dataset.look === d.look));
    main.querySelectorAll('[data-accent]').forEach(b => b.setAttribute('aria-checked', b.dataset.accent === d.accent));
    applyLook(d.accent);
  };
  ['name', 'nick'].forEach(id => $('#' + id).addEventListener('input', e => { d[id] = e.target.value; draw(); }));
  main.querySelectorAll('button[data-look]').forEach(b => b.onclick = () => { d.look = b.dataset.look; draw(); });
  main.querySelectorAll('[data-accent]').forEach(b => b.onclick = () => { d.accent = b.dataset.accent; draw(); });
  // a photo she already chose is picked again with a tap; a new one opens the photo picker
  const photoBtn = $('[data-look="photo"]');
  photoBtn.addEventListener('click', e => { if (d.photo && e.target.id !== 'photo' && d.look !== 'photo') { e.preventDefault(); d.look = 'photo'; draw(); } });
  photoBtn.onkeydown = e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); $('#photo').click(); } };
  $('#photo').onchange = e => {
    const f = e.target.files && e.target.files[0];
    if (!f) return;
    const img = new Image();
    img.onload = () => {
      // square crop, small enough to keep in local storage
      const size = 240, c = document.createElement('canvas');
      c.width = c.height = size;
      const s = Math.min(img.width, img.height);
      c.getContext('2d').drawImage(img, (img.width - s) / 2, (img.height - s) / 2, s, s, 0, 0, size, size);
      d.photo = c.toDataURL('image/jpeg', 0.85);
      d.look = 'photo';
      URL.revokeObjectURL(img.src);
      draw();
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
