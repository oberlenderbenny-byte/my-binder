// Open sources for a notebook: a short explanation from Wikipedia (Simple English Wikipedia
// in the English notebook), and ready searches in open, trusted places: videos with subtitles,
// open textbooks, interactive practice. Free, with no account; only the topic leaves the iPad.
// What she keeps is saved in the notebook (subject.sources).

import * as db from '../core/db.js';
import { ICON, esc, sayLine, twoTap } from '../core/ui.js';
import { setTips } from '../core/owl.js';
import { speakQueue } from '../core/speech.js';
import * as reading from '../core/reading.js';

const MATHLIKE = /מתמטיק|חשבון|גאומטר|גיאומטר|הנדס|פיזיק|כימי|סטטיסטיק|math/i;
const DEFAULT_NAME = /^שיעור \d/;   // "שיעור 27 בנובמבר" names a day, not a topic
const enc = encodeURIComponent;

// a topic another screen asked for ("תגבור" on a lesson or a sheet)
let asked = '';
export function openFor(s, topic, go) { asked = (topic || '').trim(); go(`subject/${s.id}/sources`); }
// the boost screen: a short explanation in steps and a quick practice, on one topic
export const openBoost = (s, topic, go) => go(`boost/${s.id}/${enc((topic || s.name).trim())}`);
export const topicOfLesson = (s, l) => (l && (l.unit || (!DEFAULT_NAME.test(l.name) && l.name))) || s.name;

// topics to offer: the notebook's units, then lesson names that say what was learned
function topicsOf(s, lessons) {
  const seen = new Set(), out = [];
  const add = t => { t = (t || '').trim(); if (t && !seen.has(t)) { seen.add(t); out.push(t); } };
  [...lessons].reverse().forEach(l => add(l.unit));
  [...lessons].reverse().forEach(l => !DEFAULT_NAME.test(l.name) && add(l.name));
  return out.slice(0, 6);
}

// ---------- Wikipedia: the first sentences of the best matches ----------
const cache = new Map();
const tidy = t => t.replace(/\s*\((?:[^()]|\([^()]*\))*\)/g, '').replace(/\s+([,.;:])/g, '$1').replace(/\s+/g, ' ').trim();
export async function wiki(lang, q) {
  const site = lang === 'en' ? 'simple.wikipedia.org' : 'he.wikipedia.org', key = site + ':' + q;
  if (!cache.has(key)) {
    const params = new URLSearchParams({ action: 'query', format: 'json', formatversion: 2, origin: '*', generator: 'search', gsrsearch: q, gsrlimit: 4, prop: 'extracts|info', exintro: 1, explaintext: 1, exsentences: 3, exlimit: 4, inprop: 'url' });
    const p = fetch(`https://${site}/w/api.php?${params}`).then(r => r.json()).then(d =>
      (d.query?.pages || []).sort((a, b) => a.index - b.index)
        .map(pg => ({ title: pg.title, url: pg.fullurl, text: tidy(pg.extract || '') })).filter(x => x.text));
    cache.set(key, p);
    p.catch(() => cache.delete(key));
  }
  return cache.get(key);
}

// ready searches in open places; each opens in Safari
function places(s, q, lang) {
  const out = [
    { id: 'video', src: 'YouTube', ico: ICON.play, title: lang === 'en' ? 'Videos with subtitles' : 'סרטוני הסבר עם כתוביות', text: lang === 'en' ? 'Short explanations; turn on the subtitles and slow the speed down.' : 'סרטונים שיש להם כתוביות. אפשר להאט את המהירות בהגדרות הסרטון.', meta: 'סרטון', act: 'צפייה',
      url: `https://www.youtube.com/results?search_query=${enc(q + (lang === 'en' ? ' explained' : ' הסבר'))}&sp=EgIoAQ%253D%253D` },
  ];
  if (lang === 'en' || MATHLIKE.test(s.name)) out.push(lang === 'en'
    ? { id: 'khan', src: 'Khan Academy', ico: ICON.books, title: 'Lessons and practice', text: 'Free lessons with practice questions and instant feedback.', meta: 'תרגול', act: 'פתיחה', url: `https://www.khanacademy.org/search?page_search_query=${enc(q)}` }
    : { id: 'geogebra', src: 'GeoGebra', ico: ICON.quiz, title: 'תרגול אינטראקטיבי', text: 'שרטוטים שאפשר להזיז ולשחק בהם, כדי לראות איך הנושא עובד.', meta: 'תרגול', act: 'פתיחה', url: `https://www.geogebra.org/search/${enc(q)}` });
  out.push(lang === 'en'
    ? { id: 'wikibooks', src: 'Wikibooks', ico: ICON.notebook, title: 'Open textbooks', text: 'Free textbooks written by teachers and students.', meta: 'ספר פתוח', act: 'פתיחה', url: `https://en.wikibooks.org/w/index.php?search=${enc(q)}` }
    : { id: 'wikibooks', src: 'ויקיספר', ico: ICON.notebook, title: 'ספרי לימוד פתוחים', text: 'ספרי לימוד חופשיים בעברית, פרק אחרי פרק.', meta: 'ספר פתוח', act: 'פתיחה', url: `https://he.wikibooks.org/w/index.php?search=${enc(q)}` });
  return out;
}

export const headButtons = () => `<button class="btn primary" id="boost">${ICON.sparkle}<span>תגבור ממקורות פתוחים</span></button>`;

export async function tab(body, desk, go, s, { lessons, lang }) {
  const topics = topicsOf(s, lessons), look = reading.readOf(s);
  let topic = asked || topics[0] || s.name;
  asked = '';
  let found = [], status = 'loading', shown = null;
  setTips(['בוחרים נושא, או כותבים מילה בחיפוש, ומקבלים הסבר קצר וקישורים למקורות פתוחים.', 'מה שאהבת שומרים במחברת, ואפשר לחזור אליו בכל זמן.']);

  const saved = () => s.sources || [];
  const isSaved = url => saved().some(x => x.url === url);
  const keep = async item => {
    s.sources = [{ ...item, topic, at: Date.now() }, ...saved().filter(x => x.url !== item.url)];
    await db.put('subjects', s);
  };
  const drop = async url => { s.sources = saved().filter(x => x.url !== url); await db.put('subjects', s); };
  const saveBtn = (url, i) => isSaved(url)
    ? `<button class="btn soft small" disabled>${ICON.checkCircle}<span>נשמר במחברת</span></button>`
    : `<button class="btn soft small" data-keep="${i}">${ICON.bookmark}<span>שמירה במחברת</span></button>`;

  const featured = () => {
    if (status === 'loading') return `<p class="dict-note">מחפשת הסבר על "${esc(topic)}"…</p>`;
    if (status === 'offline') return `<section class="soon-card">${sayLine(navigator.onLine ? 'המקורות לא ענו. אפשר לנסות שוב בעוד רגע.' : 'אין חיבור לאינטרנט. המקורות הפתוחים צריכים אינטרנט.', 'p', 'why')}</section>`;
    const f = found[0];
    if (!f) return `<section class="soon-card">${sayLine(`לא מצאתי הסבר על "${topic}". אפשר לנסות מילה אחרת, או את המקורות שלמטה.`, 'p', 'why')}</section>`;
    return `
      <article class="src-feature" id="feature">
        <div class="src-feature-head">
          <div>
            <span class="badge">${lang === 'en' ? 'Simple English Wikipedia' : 'ויקיפדיה'} · הסבר קצר</span>
            <h3 dir="auto">${esc(f.title)}</h3>
          </div>
          <div class="head-acts">
            <button class="btn lead small" id="readFeature">${ICON.speaker}<span>הקראת ההסבר</span></button>
            ${saveBtn(f.url, 'f')}
          </div>
        </div>
        <p class="src-text" dir="auto">${esc(f.text)}</p>
        <div><a class="link" href="${esc(f.url)}" target="_blank" rel="noopener">לערך המלא</a></div>
      </article>
      ${found.length > 1 ? `
        <div class="src-more">
          <span class="dict-label">עוד ערכים קרובים</span>
          ${found.slice(1).map((x, i) => `<button class="mini" data-other="${i + 1}" dir="auto">${esc(x.title)}</button>`).join('')}
        </div>` : ''}`;
  };

  const placeCards = () => (shown = places(s, topic, lang)).map((p, i) => `
    <article class="res-card">
      <div class="res-top"><span class="badge">${esc(p.src)}</span><span class="res-ico">${p.ico}</span></div>
      <h3 dir="auto">${esc(p.title)}</h3>
      <p dir="auto">${esc(p.text)}</p>
      <div class="res-foot">
        <span class="muted-sm">${p.meta} · ${esc(topic)}</span>
        <div class="head-acts">${saveBtn(p.url, i)}<a class="btn soft small" href="${esc(p.url)}" target="_blank" rel="noopener">${p.act}</a></div>
      </div>
    </article>`).join('');

  const keptList = () => saved().length ? `
    <section class="toc-unit" aria-label="שמרתי במחברת">
      <header class="toc-head"><div><h3>שמרתי במחברת</h3><p class="toc-sub">${saved().length === 1 ? 'מקור אחד' : saved().length + ' מקורות'}</p></div></header>
      <div class="toc-rows">${saved().map(x => `
        <div class="toc-row" data-kept="${esc(x.url)}">
          <span class="toc-ico" aria-hidden="true">${ICON.books}</span>
          <div class="toc-text"><span class="toc-title" dir="auto">${esc(x.title)}</span><span class="toc-sub">${esc(x.src)} · ${esc(x.topic || '')}</span></div>
          <div class="toc-acts">
            ${x.text ? `<button class="icon-btn" data-say-kept aria-label="הקראה">${ICON.speaker}</button>` : ''}
            <button class="mini" data-drop-kept>הסרה</button>
            <a class="btn soft small" href="${esc(x.url)}" target="_blank" rel="noopener">פתיחה</a>
          </div>
        </div>`).join('')}</div>
    </section>` : '';

  const draw = () => {
    body.innerHTML = `
      <div class="toc-bar">
        <div class="filters" role="group" aria-label="נושאים מהמחברת">
          ${topics.map(t => `<button class="mini" data-topic="${esc(t)}" aria-pressed="${t === topic}">${esc(t)}</button>`).join('')}
        </div>
        <form class="toc-tools" id="srcFind">
          <label class="toc-search">${ICON.search}<input type="search" id="srcQ" value="${esc(topic)}" placeholder="חיפוש נושא או מושג…" aria-label="חיפוש במקורות פתוחים" dir="auto"></label>
          <button class="mini" type="submit">חיפוש</button>
        </form>
      </div>
      ${featured()}
      <div class="res-grid">${placeCards()}</div>
      <p class="privacy">רק הנושא שמחפשים יוצא מהאייפד. הקישורים נפתחים בספארי.</p>
      ${keptList()}`;
    reading.apply(body.querySelector('#feature') || body, look);
    wire();
  };

  const search = async q => {
    topic = q.trim() || topic;
    status = 'loading'; found = [];
    draw();
    const my = topic;
    try { found = await wiki(lang, topic); status = 'ok'; } catch (e) { status = 'offline'; }
    if (my === topic) draw();
  };

  const wire = () => {
    body.querySelectorAll('[data-topic]').forEach(b => b.onclick = () => search(b.dataset.topic));
    body.querySelector('#srcFind').addEventListener('submit', e => { e.preventDefault(); search(body.querySelector('#srcQ').value); });
    body.querySelectorAll('[data-other]').forEach(b => b.onclick = () => {
      const i = +b.dataset.other;
      [found[0], found[i]] = [found[i], found[0]];
      draw();
    });
    const rf = body.querySelector('#readFeature');
    if (rf) rf.onclick = () => speakQueue([{ text: found[0].title, el: rf }, { text: found[0].text, el: body.querySelector('.src-text') }]);
    body.querySelectorAll('[data-keep]').forEach(b => b.onclick = async () => {
      const k = b.dataset.keep;
      if (k === 'f') await keep({ title: found[0].title, url: found[0].url, src: lang === 'en' ? 'Simple English Wikipedia' : 'ויקיפדיה', text: found[0].text });
      else { const p = shown[+k]; await keep({ title: `${p.title} – ${topic}`, url: p.url, src: p.src, text: '' }); }
      draw();
    });
    body.querySelectorAll('[data-say-kept]').forEach(b => b.onclick = () => {
      const x = saved().find(v => v.url === b.closest('[data-kept]').dataset.kept);
      speakQueue([{ text: x.title, el: b.closest('.toc-row') }, { text: x.text, el: b.closest('.toc-row') }]);
    });
    body.querySelectorAll('[data-drop-kept]').forEach(b => twoTap(b, 'בטוח?', async () => { await drop(b.closest('[data-kept]').dataset.kept); draw(); }));
  };

  // the header's button: what the latest lesson was about
  const boost = desk.querySelector('#boost');
  if (boost) boost.onclick = () => openBoost(s, topicOfLesson(s, [...lessons].pop()), go);
  search(topic);
}
