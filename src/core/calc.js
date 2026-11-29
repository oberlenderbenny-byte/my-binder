// A calculator that floats over the page: big keys, angles in degrees, reads the sum aloud,
// and puts the answer into the text box she was writing in.

import { ICON } from './ui.js';
import { speakQueue } from './speech.js';

// the scientific keys sit small on top; the everyday ones are big, four to a row
const SCI = ['sin', 'cos', 'tan', '√', 'x²', '^', 'π', 'Ans'];
const KEYS = [
  'C', '(', ')', '÷',
  '7', '8', '9', '×',
  '4', '5', '6', '−',
  '1', '2', '3', '+',
  '0', '.', '%', '=',
];
const kind = k => /^[\d.]$/.test(k) ? 'num' : k === '=' ? 'eq' : k === 'C' ? 'clr' : '÷×−+'.includes(k) ? 'op' : '';
const SAY = { '+': ' ועוד ', '−': ' פחות ', '-': ' פחות ', '×': ' כפול ', '÷': ' חלקי ', '^': ' בחזקת ', '²': ' בריבוע ', '√': ' שורש ', 'π': ' פאי ', '(': ' סוגריים ', ')': ' סוף סוגריים ', '%': ' אחוז ', '.': ' נקודה ' };

// ---------- the arithmetic: a small parser, never eval ----------
function tokenize(src) {
  const out = [];
  const s = src.replace(/\s+/g, '');
  for (let i = 0; i < s.length;) {
    const rest = s.slice(i);
    const num = rest.match(/^\d+(\.\d*)?|^\.\d+/);
    if (num) { out.push({ n: parseFloat(num[0]) }); i += num[0].length; continue; }
    const fn = rest.match(/^(sin|cos|tan|Ans)/);
    if (fn) { out.push(fn[0] === 'Ans' ? { v: 'Ans' } : { f: fn[0] }); i += fn[0].length; continue; }
    const c = s[i];
    if (c === '√') out.push({ f: '√' });
    else if (c === 'π') out.push({ v: 'π' });
    else if ('+-−×*÷/^()²%'.includes(c)) out.push({ o: { '−': '-', '*': '×', '/': '÷' }[c] || c });
    else throw new Error('bad');
    i++;
  }
  return out;
}
export function evaluate(src, ans) {
  const t = tokenize(src);
  let i = 0;
  const peek = () => t[i], take = () => t[i++];
  const startsValue = k => k && (k.n !== undefined || k.v || k.f || k.o === '(');
  const rad = d => d * Math.PI / 180;
  const clean = x => Math.abs(x) < 1e-12 ? 0 : x;
  function expr() {
    let v = term();
    while (peek() && (peek().o === '+' || peek().o === '-')) v = take().o === '+' ? v + term() : v - term();
    return v;
  }
  function term() {
    let v = unary();
    for (;;) {
      const k = peek();
      if (k && (k.o === '×' || k.o === '÷')) { take(); const r = unary(); v = k.o === '×' ? v * r : v / r; }
      else if (startsValue(k)) v *= power();  // 2π, 3(4+1)
      else return v;
    }
  }
  // the minus sign comes after the power, as in school: −2^2 is −4, and 2^−1 is a half
  function unary() {
    if (peek() && peek().o === '-') { take(); return -unary(); }
    if (peek() && peek().o === '+') { take(); return unary(); }
    return power();
  }
  function power() {
    const v = postfix();
    if (peek() && peek().o === '^') { take(); return v ** unary(); }
    return v;
  }
  function postfix() {
    let v = primary();
    while (peek() && (peek().o === '²' || peek().o === '%')) v = take().o === '²' ? v * v : v / 100;
    return v;
  }
  function primary() {
    const k = take();
    if (!k) throw new Error('end');
    if (k.n !== undefined) return k.n;
    if (k.v === 'π') return Math.PI;
    if (k.v === 'Ans') return ans;
    if (k.o === '(') { const v = expr(); if (peek() && peek().o === ')') take(); return v; }
    if (k.f) {
      const x = postfix();
      return { sin: clean(Math.sin(rad(x))), cos: clean(Math.cos(rad(x))), tan: clean(Math.tan(rad(x))), '√': Math.sqrt(x) }[k.f];
    }
    throw new Error('bad');
  }
  const v = expr();
  if (i < t.length) throw new Error('extra');
  return v;
}
export const fmt = x => {
  if (!Number.isFinite(x)) return null;
  const r = +x.toPrecision(10);
  return Math.abs(r) >= 1e12 ? r.toExponential(6) : String(r);
};
export const sayExpr = s => s.replace(/sin|cos|tan/g, m => ({ sin: ' סינוס של ', cos: ' קוסינוס של ', tan: ' טנגנס של ' })[m]).split('').map(c => SAY[c] || c).join('').replace(/\s+/g, ' ').trim();

// ---------- the panel ----------
let panel = null, lastBox = null, ans = 0;
document.addEventListener('focusin', e => {
  const el = e.target;
  if ((el.tagName === 'TEXTAREA' || el.tagName === 'INPUT') && !el.closest('.calc')) lastBox = el;
});

function build() {
  panel = document.createElement('section');
  panel.className = 'calc';
  panel.setAttribute('aria-label', 'מחשבון');
  panel.innerHTML = `
    <header class="calc-head">
      <h2>מחשבון</h2>
      <span class="calc-deg" title="זוויות במעלות">DEG</span>
      <button class="calc-say" aria-label="הקראת התרגיל">${ICON.speaker}</button>
      <button class="calc-close" aria-label="סגירה">×</button>
    </header>
    <div class="calc-screen" dir="ltr">
      <output class="calc-out" aria-live="polite"></output>
      <div class="calc-line">
        <button class="calc-back" data-k="⌫" aria-label="מחיקת התו האחרון">⌫</button>
        <input class="calc-in" data-no-voice inputmode="none" aria-label="התרגיל" autocomplete="off">
      </div>
    </div>
    <div class="calc-keys calc-sci" dir="ltr">${SCI.map(k => `<button data-k="${k}">${k}</button>`).join('')}</div>
    <div class="calc-keys" dir="ltr">${KEYS.map(k => `<button data-k="${k}" class="${kind(k)}">${k}</button>`).join('')}</div>
    <button class="btn soft calc-put">הוספת התוצאה לדף</button>`;
  document.body.appendChild(panel);
  const input = panel.querySelector('.calc-in'), out = panel.querySelector('.calc-out');
  let done = false;

  const show = () => {
    if (!input.value.trim()) { out.textContent = ''; return; }
    try { const r = fmt(evaluate(input.value, ans)); out.textContent = r === null ? 'אין תוצאה' : '= ' + r; out.classList.toggle('err', r === null); }
    catch (e) { out.textContent = ''; }
  };
  const equals = () => {
    try {
      const r = fmt(evaluate(input.value, ans));
      if (r === null) { out.textContent = 'אין תוצאה'; out.classList.add('err'); return; }
      out.textContent = input.value + ' =';
      out.classList.remove('err');
      input.value = r; ans = +r; done = true;
    } catch (e) { out.textContent = 'התרגיל לא שלם'; out.classList.add('err'); }
  };
  const press = k => {
    if (k === '=') return equals();
    if (k === 'C') { input.value = ''; done = false; return show(); }
    if (k === '⌫') { input.value = input.value.replace(/(sin|cos|tan|Ans)$|.$/, ''); return show(); }
    // after an answer, a digit starts a new sum and an operator carries on from the answer
    if (done && /^[\d.(πs√ct]/.test(k)) input.value = '';
    done = false;
    input.value += { 'x²': '²', sin: 'sin(', cos: 'cos(', tan: 'tan(', '√': '√(' }[k] || k;
    show();
  };
  panel.querySelectorAll('.calc-keys, .calc-back').forEach(x => {
    x.addEventListener('pointerdown', e => e.preventDefault());
    x.addEventListener('click', e => { const b = e.target.closest('[data-k]'); if (b) press(b.dataset.k); });
  });
  input.addEventListener('input', () => { done = false; show(); });
  input.addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); equals(); } });
  panel.querySelector('.calc-close').onclick = () => toggleCalc(false);
  panel.querySelector('.calc-say').onclick = () => {
    const q = done ? out.textContent.replace(/=$/, '').trim() : input.value;
    const r = done ? input.value : (out.textContent.replace(/^= /, '') || '');
    speakQueue([{ text: q ? sayExpr(q) + (r ? ' שווה ' + r : '') : 'המחשבון ריק.', el: null }]);
  };
  panel.querySelector('.calc-put').onclick = () => {
    const r = done ? input.value : out.textContent.replace(/^= /, '');
    if (!r || !lastBox || !lastBox.isConnected) { out.textContent = 'קודם לוחצים על תיבת טקסט בדף'; return; }
    const at = lastBox.selectionStart ?? lastBox.value.length;
    lastBox.value = lastBox.value.slice(0, at) + r + lastBox.value.slice(lastBox.selectionEnd ?? at);
    lastBox.dispatchEvent(new Event('input', { bubbles: true }));
  };

  // drag it by its title bar, out of the way of what she's writing
  const head = panel.querySelector('.calc-head');
  head.addEventListener('pointerdown', e => {
    if (e.target.closest('button')) return;
    const r = panel.getBoundingClientRect(), dx = e.clientX - r.left, dy = e.clientY - r.top;
    head.setPointerCapture(e.pointerId);
    const move = ev => {
      panel.style.left = Math.max(0, Math.min(innerWidth - r.width, ev.clientX - dx)) + 'px';
      panel.style.top = Math.max(0, Math.min(innerHeight - 60, ev.clientY - dy)) + 'px';
      panel.style.right = panel.style.bottom = 'auto';
    };
    head.addEventListener('pointermove', move);
    head.addEventListener('pointerup', () => head.removeEventListener('pointermove', move), { once: true });
  });
}

export function toggleCalc(open) {
  const first = !panel;
  if (first) build();
  const on = open ?? (first || panel.hidden);
  panel.hidden = !on;
  document.querySelectorAll('[data-calc]').forEach(b => b.setAttribute('aria-pressed', on));
}
export const calcOpen = () => !!panel && !panel.hidden;
