// Profile: name, nickname, avatar, and her setup answers as editable preferences.

import { state, save, AVATAR_COLORS } from '../core/state.js';
import { sayLine, fieldHTML, avatar, esc, twoTap } from '../core/ui.js';
import { setPin, clearPin, validPin } from './login.js';
import { visibleQs, answerOf } from './setup/setup.js';

export function render(main, { go, pattern }) {
  const first = pattern === 'profile/first';
  const p = state.profile;
  const answered = visibleQs().filter(answerOf);
  main.innerHTML = `
    <section class="panel">
      <h1>${first ? 'קודם כול, נכיר' : 'הפרופיל שלי'}</h1>
      ${first ? sayLine('אפשר לכתוב, או ללחוץ על המיקרופון בתוך השדה ולהגיד את התשובה. הרמקול משמיע את מה שכתוב.', 'p', 'why') : ''}
      <div class="avatar-row">
        <div id="avatarPreview">${avatar('lg')}</div>
        <div class="avatar-tools">
          <div class="swatches" role="group" aria-label="צבע">
            ${AVATAR_COLORS.map(c => `<button class="swatch" data-color="${c}" style="background-color:${c}" aria-label="צבע" aria-pressed="${!p.photo && p.color === c}"></button>`).join('')}
          </div>
          <div class="file-row">
            <label class="btn ghost" for="photo" style="display:inline-flex;align-items:center;cursor:pointer">תמונה שלי</label>
            <input type="file" id="photo" accept="image/*" hidden>
            ${p.photo ? '<button class="btn ghost" id="removePhoto">בלי תמונה</button>' : ''}
          </div>
        </div>
      </div>
      ${fieldHTML('name', 'איך קוראים לך?', p.name, { autocomplete: 'given-name' })}
      ${fieldHTML('nick', 'איך תרצי שאקרא לך? (כינוי, לא חובה)', p.nick, { autocomplete: 'nickname' })}
      <p class="privacy">הפרטים נשמרים רק במכשיר הזה, ולא נשלחים לשום מקום.</p>
      <div class="nav">
        <button class="btn primary" id="saveProfile">${first ? 'המשך' : 'שמירה'}</button>
        ${first ? '<a class="btn ghost" href="#/start">אחר כך, ישר לקלסר</a>' : '<button class="btn ghost" id="cancelProfile">חזרה</button>'}
      </div>
    </section>
    ${first ? '' : `
    <section class="panel" id="pinPanel">
      <h2>קוד אישי לכניסה</h2>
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
    </section>`}
    ${!first && answered.length ? `
    <section class="panel">
      <h2>ההעדפות שלי</h2>
      <dl class="prefs">${answered.map(q => `<div><dt>${esc(q.text)}</dt><dd>${esc(answerOf(q))}</dd></div>`).join('')}</dl>
      <div class="nav"><button class="btn ghost" data-go="setup">לשנות תשובות</button></div>
    </section>` : ''}`;

  const refreshAvatar = () => {
    main.querySelector('#avatarPreview').innerHTML = avatar('lg');
    main.querySelectorAll('.swatch').forEach(s => s.setAttribute('aria-pressed', !p.photo && s.dataset.color === p.color));
  };
  // live preview of the initial while typing
  ['name', 'nick'].forEach(id => main.querySelector('#' + id).addEventListener('input', e => { p[id] = e.target.value; refreshAvatar(); }));
  main.querySelectorAll('.swatch').forEach(s => s.onclick = () => { p.color = s.dataset.color; p.photo = null; save(); render(main, { go, pattern }); });
  main.querySelector('#photo').onchange = e => {
    const f = e.target.files && e.target.files[0];
    if (!f) return;
    const img = new Image();
    img.onload = () => {
      // square crop, small enough to keep in local storage
      const size = 240, c = document.createElement('canvas');
      c.width = c.height = size;
      const s = Math.min(img.width, img.height);
      c.getContext('2d').drawImage(img, (img.width - s) / 2, (img.height - s) / 2, s, s, 0, 0, size, size);
      p.photo = c.toDataURL('image/jpeg', 0.85);
      URL.revokeObjectURL(img.src);
      save(); render(main, { go, pattern });
    };
    img.src = URL.createObjectURL(f);
  };
  const rp = main.querySelector('#removePhoto');
  if (rp) rp.onclick = () => { p.photo = null; save(); render(main, { go, pattern }); };
  main.querySelector('#saveProfile').onclick = () => {
    p.name = main.querySelector('#name').value.trim();
    p.nick = main.querySelector('#nick').value.trim();
    if (first && !p.name) { main.querySelector('#name').focus(); return; }
    save();
    first ? go('setup') : history.back();
  };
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
  const cp = main.querySelector('#cancelProfile');
  if (cp) cp.onclick = () => history.back();
}
