// A dictionary that floats over the page: Hebrew–Hebrew, and Hebrew–English both ways
// (it reads which language the word is in). Words come from Wiktionary,
// which is free and needs no account; only the word looked up leaves the iPad.

import { ICON, esc } from './ui.js';
import { speakQueue } from './speech.js';
import { state } from './state.js';

const HE = /[֐-׿]/;
const POS = { Noun: 'שם עצם', Verb: 'פועל', Adjective: 'שם תואר', Adverb: 'תואר הפועל', Pronoun: 'כינוי', Preposition: 'מילת יחס', Interjection: 'מילת קריאה', Conjunction: 'מילת חיבור', Phrase: 'ביטוי', 'Proper noun': 'שם פרטי', Numeral: 'מספר' };
const cache = new Map();

// ---------- reading Wiktionary ----------
const api = (site, params) => fetch(`https://${site}.wiktionary.org/w/api.php?` + new URLSearchParams({ format: 'json', formatversion: 2, origin: '*', ...params })).then(r => r.json());
const wikitext = async (site, page) => {
  const d = await api(site, { action: 'parse', page, prop: 'wikitext', redirects: 1 });
  return d.parse ? d.parse.wikitext : null;
};
const textOf = html => new DOMParser().parseFromString(html, 'text/html').body.textContent.replace(/\s+/g, ' ').trim();
// wiki markup to plain words: templates out, links to their text
function plain(s) {
  let prev;
  do { prev = s; s = s.replace(/\{\{[^{}]*\}\}/g, ''); } while (s !== prev);
  return s.replace(/<ref[^>]*\/>|<ref[^>]*>[\s\S]*?<\/ref>/g, '').replace(/<[^>]+>/g, '')
    .replace(/\[\[(?:[^\]|]*\|)?([^\]]*)\]\]/g, '$1').replace(/'{2,}/g, '').replace(/\s+/g, ' ').replace(/\s+([,.;:])/g, '$1').trim();
}
// a short meaning reads better: the long explanations in brackets go
const short = s => s.replace(/\s*\((?:[^()]|\([^()]*\))*\)/g, '').replace(/\s+([,.;:])/g, '$1').trim();

// Hebrew–Hebrew: the Hebrew Wiktionary, one entry per spelling with vowel points
async function heHe(word) {
  let text = await wikitext('he', word);
  if (!text) {
    const s = await api('he', { action: 'query', list: 'search', srsearch: word, srlimit: 1 });
    const title = s.query?.search?.[0]?.title;
    if (title) text = await wikitext('he', title);
  }
  if (!text) return [];
  return text.split(/^==(?!=)\s*(.+?)\s*==\s*$/m).slice(1).reduce((out, part, i, a) => {
    if (i % 2) return out;
    const defs = a[i + 1].split('\n').filter(l => /^#(?![:*])/.test(l)).map(l => plain(l.slice(1))).filter(Boolean).slice(0, 4);
    if (defs.length) out.push({ word: plain(part), meanings: defs });
    return out;
  }, []).slice(0, 3);
}

// Hebrew to English: the English Wiktionary's Hebrew entry
async function heEn(word) {
  const r = await fetch(`https://en.wiktionary.org/api/rest_v1/page/definition/${encodeURIComponent(word)}`);
  if (!r.ok) return [];
  const d = await r.json();
  return (d.he || []).map(e => ({
    word, kind: POS[e.partOfSpeech] || '',
    meanings: e.definitions.map(x => short(textOf(x.definition))).filter(Boolean).slice(0, 4),
  })).filter(e => e.meanings.length).slice(0, 3);
}

// English to Hebrew: the translation tables of the English entry, one per sense
async function enHe(word) {
  let page = word.toLowerCase(), text = await wikitext('en', page);
  if (!text && page !== word) text = await wikitext('en', page = word);
  if (!text) return [];
  const read = wt => {
    const out = [];
    let gloss = '';
    for (const line of wt.split('\n')) {
      const top = line.match(/\{\{trans-top\|(?:id=[^|}]*\|)?([^}|]*)/);
      if (top) gloss = plain(top[1]);
      if (/^\*\s*Hebrew:/.test(line)) {
        const words = [...line.matchAll(/\{\{tt?\+?\|he\|([^|}]+)/g)].map(m => m[1]);
        if (words.length) out.push({ word, gloss, meanings: [...new Set(words)] });
      }
    }
    return out;
  };
  let out = read(text);
  // common words keep their translations on a page of their own
  if (!out.length && /translation subpage/.test(text)) out = read((await wikitext('en', page + '/translations')) || '');
  return out.slice(0, 5);
}

// English to English: a short explanation of an English word
async function enDef(word) {
  const r = await fetch(`https://en.wiktionary.org/api/rest_v1/page/definition/${encodeURIComponent(word.toLowerCase())}`);
  if (!r.ok) return [];
  const d = await r.json();
  return (d.en || []).map(e => ({ kind: POS[e.partOfSpeech] || '', meanings: e.definitions.map(x => short(textOf(x.definition)).split(/(?<=\.)\s/)[0]).filter(Boolean).slice(0, 3) }))
    .filter(e => e.meanings.length);
}
const settled = p => p.then(v => v, () => []);
const firstPart = s => s.split(/[;,]/)[0].trim();

// one card for a word: the word, a line under it, and labelled sections of meanings
async function lookCard(mode, word) {
  if (HE.test(word)) {
    const [he, en] = await Promise.all([settled(heHe(word)), state.prefs.en ? settled(heEn(word)) : []]);
    if (!he.length && !en.length) return null;
    const head = he[0]?.word || word, eng = [...new Set(en.flatMap(e => e.meanings))];
    if (mode === 'he' || !eng.length) return {
      word: head, sub: eng[0] ? firstPart(eng[0]) : '', kind: en[0]?.kind || '',
      sections: [
        he.length && { label: 'הסבר פשוט', items: he[0].meanings.slice(0, 2) },
        he[0]?.meanings.length > 2 && { label: 'עוד פירושים', items: he[0].meanings.slice(2), small: true },
        !he.length && { label: 'באנגלית', items: eng.slice(0, 3) },
      ].filter(Boolean),
    };
    return {
      word: head, sub: '', kind: en[0]?.kind || '',
      sections: [{ label: 'באנגלית', items: eng.slice(0, 3) }, he.length && { label: 'הסבר בעברית', items: he[0].meanings.slice(0, 1), small: true }].filter(Boolean),
    };
  }
  const [tr, def] = await Promise.all([settled(enHe(word)), settled(enDef(word))]);
  if (!tr.length && !def.length) return null;
  const heb = [...new Set(tr.flatMap(t => t.meanings))];
  return {
    word, sub: heb.slice(0, 2).join(', '), kind: def[0]?.kind || '',
    sections: [
      heb.length && { label: 'בעברית', items: heb.slice(0, 5) },
      def.length && { label: 'הסבר באנגלית', items: def[0].meanings.slice(0, 2), small: true },
    ].filter(Boolean),
  };
}

async function look(mode, word) {
  const key = mode + ':' + word;
  if (!cache.has(key)) {
    const p = lookCard(mode, word);
    cache.set(key, p);
    p.catch(() => cache.delete(key));
  }
  return cache.get(key);
}

// the open lesson tells the dictionary its text (for an example) and its notebook (for saving words)
let context = null;
export const setDictContext = ctx => { context = ctx; refresh(); };
const plainHe = s => s.replace(/[֑-ׇ]/g, '');
function exampleFor(word) {
  if (!context) return '';
  const w = plainHe(word).toLowerCase();
  return context.text().split(/(?<=[.!?])\s+|\n+/).map(x => x.trim()).find(x => x && plainHe(x).toLowerCase().includes(w)) || '';
}

// ---------- the panel ----------
export const DICTS = { he: 'עברית–עברית', en: 'עברית–אנגלית' };
let panel = null, lastBox = null, mode = 'he', refresh = () => {};
document.addEventListener('focusin', e => {
  const el = e.target;
  if ((el.tagName === 'TEXTAREA' || el.tagName === 'INPUT') && !el.closest('.dict') && !el.closest('.calc')) lastBox = el;
});

function build() {
  panel = document.createElement('section');
  panel.className = 'calc dict';
  panel.setAttribute('aria-label', 'מילון מונגש');
  panel.innerHTML = `
    <header class="calc-head">
      <span class="dict-ico">${ICON.dict}</span>
      <h2>מילון מונגש <span class="muted-sm dict-mode"></span></h2>
      <button class="calc-close" aria-label="סגירת המילון">×</button>
    </header>
    <form class="dict-find">
      <label class="dict-search">${ICON.search}<input class="dict-in" data-no-voice dir="auto" type="search" autocomplete="off" autocapitalize="off" spellcheck="false" aria-label="חיפוש מילה במילון"></label>
      <button class="btn primary" type="submit">חיפוש</button>
    </form>
    <div class="dict-out" aria-live="polite"></div>`;
  document.body.appendChild(panel);
  const input = panel.querySelector('.dict-in'), out = panel.querySelector('.dict-out');
  const hintFor = () => mode === 'he' ? 'כותבים מילה בעברית ומקבלים הסבר פשוט, ומתחתיו את המילה באנגלית.' : 'כותבים מילה באנגלית או בעברית ומקבלים את התרגום.';
  const markModes = () => {
    panel.querySelector('.dict-mode').textContent = DICTS[mode];
    input.placeholder = mode === 'he' ? 'מילה בעברית' : 'מילה באנגלית או בעברית';
    if (!input.value.trim()) out.innerHTML = `<p class="dict-note">${hintFor()}</p>`;
  };

  let found = null, example = '', asked = 0;
  const savedHere = w => !!context && context.saved().some(x => x.word === w);
  const show = (word, c) => {
    found = c;
    if (!c) { out.innerHTML = `<p class="dict-note">לא מצאתי את "${esc(word)}". כדאי לבדוק את האיות.</p>`; return; }
    example = exampleFor(word);
    const dirOf = t => HE.test(t) ? 'rtl' : 'ltr';
    out.innerHTML = `
      <article class="dict-card">
        <div class="dict-top">
          <div class="dict-word">
            <bdi class="dict-head">${esc(c.word)}</bdi>
            ${c.sub ? `<span class="dict-sub" dir="${dirOf(c.sub)}">${esc(c.sub)}</span>` : ''}
            ${c.kind ? `<span class="muted-sm">${esc(c.kind)}</span>` : ''}
          </div>
          <button class="btn primary small" data-say>${ICON.speaker}<span>הקראה</span></button>
        </div>
        ${c.sections.map(sec => `
          <div class="dict-sec ${sec.small ? 'small' : ''}">
            <span class="dict-label">${sec.label}</span>
            <ul class="dict-meanings">${sec.items.map(m => `<li dir="${dirOf(m)}">${esc(m)}</li>`).join('')}</ul>
          </div>`).join('')}
        ${example ? `<div class="dict-example"><span class="dict-label">דוגמה מהשיעור</span><p>"${esc(example)}"</p></div>` : ''}
      </article>
      <div class="dict-acts">
        ${context ? `<button class="btn soft" data-keep ${savedHere(c.word) ? 'disabled' : ''}>${ICON.checkCircle}<span>${savedHere(c.word) ? 'שמור במילון המחברת' : 'שמירה במילון המחברת'}</span></button>` : ''}
        <button class="btn soft" data-put>הוספה לדף</button>
      </div>`;
  };
  const find = async () => {
    const word = input.value.trim();
    if (!word) return input.focus();
    if (mode === 'he' && !HE.test(word)) { out.innerHTML = '<p class="dict-note">במילון עברית–עברית כותבים מילה בעברית.</p>'; return; }
    const my = ++asked;
    out.innerHTML = '<p class="dict-note">מחפשת…</p>';
    try { const c = await look(mode, word); if (my === asked) show(word, c); }
    catch (e) { if (my === asked) out.innerHTML = `<p class="dict-note err">${navigator.onLine ? 'המילון לא ענה. נסי שוב בעוד רגע.' : 'אין חיבור לאינטרנט. המילון צריך אינטרנט.'}</p>`; }
  };
  panel.querySelector('.dict-find').addEventListener('submit', e => { e.preventDefault(); find(); });
  refresh = () => { markModes(); if (input.value.trim()) find(); };
  panel.querySelector('.calc-close').onclick = () => toggleDict(false);
  out.addEventListener('click', async e => {
    if (!found) return;
    const c = found, main = c.sections[0]?.items || [];
    if (e.target.closest('[data-say]')) {
      speakQueue([{ text: c.word, el: null }, ...(c.sub ? [{ text: c.sub, el: null }] : []), ...main.slice(0, 2).map(m => ({ text: m, el: null }))]);
    }
    const keep = e.target.closest('[data-keep]');
    if (keep && context) {
      await context.save({ word: c.word, sub: c.sub, text: main[0] || '', example, at: Date.now() });
      keep.disabled = true;
      keep.querySelector('span').textContent = 'שמור במילון המחברת';
    }
    const put = e.target.closest('[data-put]');
    if (put) {
      if (!lastBox || !lastBox.isConnected) { put.textContent = 'קודם לוחצים על הדף'; return; }
      const line = `${c.word} – ${(c.sub ? [c.sub] : []).concat(main.slice(0, 1)).join(': ')}`;
      const at = lastBox.selectionStart ?? lastBox.value.length;
      const before = lastBox.value.slice(0, at), sep = before && !before.endsWith('\n') ? '\n' : '';
      lastBox.value = before + sep + line + '\n' + lastBox.value.slice(lastBox.selectionEnd ?? at);
      lastBox.dispatchEvent(new Event('input', { bubbles: true }));
      put.textContent = 'נוסף לדף ✓';
    }
  });

  // drag it by its title bar, out of the way of the page
  const head = panel.querySelector('.calc-head');
  head.addEventListener('pointerdown', e => {
    if (e.target.closest('button')) return;
    const r = panel.getBoundingClientRect(), dx = e.clientX - r.left, dy = e.clientY - r.top;
    try { head.setPointerCapture(e.pointerId); } catch (err) {}
    const move = ev => {
      panel.style.left = Math.max(0, Math.min(innerWidth - r.width, ev.clientX - dx)) + 'px';
      panel.style.top = Math.max(0, Math.min(innerHeight - 60, ev.clientY - dy)) + 'px';
      panel.style.right = panel.style.bottom = 'auto';
    };
    head.addEventListener('pointermove', move);
    head.addEventListener('pointerup', () => head.removeEventListener('pointermove', move), { once: true });
  });
  markModes();
}

export function toggleDict(open) {
  const first = !panel;
  if (first) build();
  const on = open ?? (first || panel.hidden);
  panel.hidden = !on;
  document.querySelectorAll('[data-dict]').forEach(b => b.setAttribute('aria-pressed', on));
  if (on) panel.querySelector('.dict-in').focus({ preventScroll: true });
}
export const dictOpen = () => !!panel && !panel.hidden;
// which dictionary: the toolbar's menu picks it, each notebook starts on its own language's
export const dictMode = () => mode;
export const setDictMode = m => { if (m === mode) return; mode = m; if (panel) refresh(); };
