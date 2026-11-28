// The way in: a warm hello with her name, and her personal code if she set one.
// Nothing leaves the iPad: the code is kept only as a salted fingerprint in this iPad's storage.
// It keeps a brother or a friend out of her notebooks; it is not a safe for secrets.

import { state, save } from '../core/state.js';
import { ICON, esc, callMe } from '../core/ui.js';
import { speakQueue } from '../core/speech.js';

let unlocked = false, wanted = '';
const today = () => new Date().toDateString();

// with a code: every time the app opens. Without one: a hello once a day, one tap to get in
export const needsLogin = () => {
  if (unlocked) return false;
  if (state.profile.pin) return true;
  return !!state.profile.name && state.prefs.lastIn !== today();
};
export const remember = path => { if (!wanted && path !== 'login') wanted = path; };
export const unlock = () => { unlocked = true; state.prefs.lastIn = today(); save(); };

async function fingerprint(code, salt) {
  const bytes = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(salt + ':' + code));
  return [...new Uint8Array(bytes)].map(b => b.toString(16).padStart(2, '0')).join('');
}
export async function setPin(code) {
  const salt = crypto.getRandomValues(new Uint32Array(2)).join('-');
  state.profile.pin = { salt, hash: await fingerprint(code, salt) };
  save();
}
export const clearPin = () => { state.profile.pin = null; save(); };
const pinOk = async code => !!state.profile.pin && await fingerprint(code, state.profile.pin.salt) === state.profile.pin.hash;
export const validPin = code => /^\d{4,6}$/.test(code);

export function render(main, { go }) {
  const name = callMe(), hasPin = !!state.profile.pin;
  const hello = name ? `היי ${name}, כיף שחזרת` : 'היי, כיף שחזרת';
  const how = hasPin ? 'כדי להיכנס, כותבים את הקוד האישי ולוחצים על "כניסה ל־Owlik".' : 'לוחצים על "כניסה ל־Owlik" ומתחילים.';
  main.innerHTML = `
    <section class="login-card" aria-label="כניסה ל־Owlik">
      <header class="login-head">
        <span class="login-logo" id="logo">${ICON.logo}<span class="login-word" lang="en">Owlik</span></span>
        <h1>${esc(hello)}</h1>
        <p class="muted">המחברת החכמה שלך מוכנה לשיעור</p>
        <button class="chip" id="sayHow" type="button">${ICON.speaker}<span>הקראה</span></button>
      </header>
      <form class="login-form" id="loginForm" novalidate>
        ${hasPin ? `
          <div class="login-field">
            <div class="login-label"><label for="code">הקוד האישי שלי</label><button class="link" type="button" id="forgot">שכחתי קוד?</button></div>
            <div class="code-box">
              <input id="code" type="password" inputmode="numeric" pattern="[0-9]*" maxlength="6" autocomplete="off" data-no-voice aria-describedby="loginMsg">
              <button class="icon-btn" type="button" id="peek" aria-label="הצגת הקוד" aria-pressed="false">${ICON.eye}</button>
            </div>
          </div>` : ''}
        <p class="login-msg" id="loginMsg" aria-live="polite"></p>
        <button class="btn primary login-go" type="submit"><span>כניסה ל־Owlik</span>${ICON.arrowLeft}</button>
      </form>
      <div class="restore-card" id="reset" hidden>
        <p>לאפס את הקוד האישי? המחברות עצמן לא נמחקות. אחר כך אפשר לבחור קוד חדש בפרופיל.</p>
        <div class="nav"><button class="btn primary" id="resetYes">איפוס הקוד</button><button class="btn ghost" id="resetNo">ביטול</button></div>
      </div>
      ${hasPin ? '' : `
        <footer class="login-foot">רוצה שרק את תוכלי להיכנס? <button class="link" type="button" id="makePin">הגדרת קוד אישי</button></footer>`}
    </section>`;

  const msg = main.querySelector('#loginMsg'), code = main.querySelector('#code');
  const enter = () => { unlock(); const to = wanted; wanted = ''; go(to); };
  main.querySelector('#sayHow').onclick = e => speakQueue([{ text: hello + '.', el: e.currentTarget }, { text: how, el: e.currentTarget }]);
  main.querySelector('#loginForm').addEventListener('submit', async e => {
    e.preventDefault();
    if (!hasPin) return enter();
    if (!code.value) { msg.textContent = 'קודם כותבים את הקוד.'; return code.focus(); }
    if (await pinOk(code.value)) return enter();
    msg.textContent = 'הקוד לא נכון. אפשר לנסות שוב.';
    code.value = '';
    code.focus();
  });
  if (hasPin) {
    setTimeout(() => code.focus({ preventScroll: true }), 50);
    const peek = main.querySelector('#peek');
    peek.onclick = () => {
      const show = code.type === 'password';
      code.type = show ? 'text' : 'password';
      peek.innerHTML = show ? ICON.eyeOff : ICON.eye;
      peek.setAttribute('aria-label', show ? 'הסתרת הקוד' : 'הצגת הקוד');
      peek.setAttribute('aria-pressed', show);
    };
    main.querySelector('#forgot').onclick = () => {
      msg.textContent = 'אפשר לבקש מההורה: לחיצה ארוכה על הינשוף, עד שמופיעה שאלה.';
      speakQueue([{ text: msg.textContent, el: msg }]);
    };
    // a parent's way out: hold the owl for three seconds
    const logo = main.querySelector('#logo'), reset = main.querySelector('#reset');
    let hold;
    logo.addEventListener('pointerdown', () => { hold = setTimeout(() => { reset.hidden = false; }, 3000); });
    ['pointerup', 'pointerleave', 'pointercancel'].forEach(t => logo.addEventListener(t, () => clearTimeout(hold)));
    logo.addEventListener('contextmenu', e => e.preventDefault());
    main.querySelector('#resetNo').onclick = () => { reset.hidden = true; };
    main.querySelector('#resetYes').onclick = () => { clearPin(); enter(); };
  } else {
    main.querySelector('#makePin').onclick = () => { unlock(); wanted = ''; go('profile'); };
  }
}
