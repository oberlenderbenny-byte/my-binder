// Boost on one topic: a short explanation, one sentence per step (from Wikipedia, in the notebook's
// reading look), and a quick practice made from the words she saved in the notebook's dictionary:
// "what does this word mean?" with three answers to choose from. A simpler explanation written for
// her, and new exercises on the topic, need a language model (core/ai.js) and wait for one.

import * as db from '../core/db.js';
import { ICON, esc, aiSoon } from '../core/ui.js';
import { speakQueue } from '../core/speech.js';
import { cheer, compare } from '../core/cheer.js';
import { setTips } from '../core/owl.js';
import * as reading from '../core/reading.js';
import { wiki, openFor } from './sources.js';

const soon = aiSoon();
const ROUND = 3;
const shuffle = a => { a = [...a]; for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
const steps = text => text.split(/(?<=[.!?])\s+/).map(x => x.trim()).filter(Boolean).slice(0, 3);

export async function view(desk, go, s, topic, { subjIco, lang }) {
  const look = reading.readOf(s), src = lang === 'en' ? 'Simple English Wikipedia' : 'ויקיפדיה';
  let found = null, status = 'loading';
  setTips(['קוראים את ההסבר צעד אחרי צעד, ואז מתרגלים את המילים של הנושא.', 'אפשר לשמוע כל צעד בלחיצה על הרמקול.']);

  // the practice: words with a meaning, a round of three questions
  const words = (s.glossary || []).filter(w => w.text);
  let round = [], at = 0, right = 0, picked = null, options = [];
  const newRound = () => { round = shuffle(words).slice(0, ROUND); at = 0; right = 0; ask(); };
  const ask = () => {
    picked = null;
    const w = round[at], others = shuffle(words.filter(x => x !== w)).slice(0, 2);
    options = shuffle([w, ...others]).map(x => ({ text: x.text, ok: x === w }));
  };

  const explainHTML = () => {
    if (status === 'loading') return `<p class="dict-note">מחפשת הסבר על "${esc(topic)}"…</p>`;
    if (status === 'offline') return `<p class="dict-note err">${navigator.onLine ? 'המקור לא ענה. אפשר לנסות שוב בעוד רגע.' : 'אין חיבור לאינטרנט. ההסבר צריך אינטרנט.'}</p>`;
    if (!found) return `<p class="dict-note">לא מצאתי הסבר על "${esc(topic)}". אפשר לחפש מילה אחרת במקורות הפתוחים.</p>`;
    return `
      <ol class="bsteps" id="steps">${steps(found.text).map((t, n) => `
        <li class="bstep">
          <span class="ex-num">${n + 1}</span>
          <p class="src-text" dir="auto">${esc(t)}</p>
          <button class="icon-btn" data-say-step="${n}" aria-label="הקראת צעד ${n + 1}">${ICON.speaker}</button>
        </li>`).join('')}</ol>
      <p class="muted-sm">מתוך "${esc(found.title)}" ב${src}. <a class="link" href="${esc(found.url)}" target="_blank" rel="noopener">לקריאה המלאה</a></p>`;
  };

  const practiceHTML = () => {
    if (words.length < 3) return `
      <p class="dict-note">התרגול המהיר נבנה מהמילים ששמרת במילון המחברת. כששומרים לפחות 3 מילים (בכפתור "שמירה במילון המחברת" שבמילון), יופיעו כאן שאלות.</p>
      <p class="muted-sm">תרגילים חדשים על הנושא עצמו ${soon}</p>`;
    if (at >= round.length) return `
      <div class="ex-empty">${ICON.checkCircle}<p>ענית נכון על ${right} מתוך ${round.length}.${right === round.length ? ' מעולה!' : ' אפשר לנסות עוד סיבוב.'}</p></div>
      <div class="nav"><button class="btn primary" id="again">${ICON.undo}<span>עוד סיבוב</span></button></div>`;
    const w = round[at], chosen = picked !== null && options[picked];
    return `
      <div class="pq">
        <p class="pq-q" id="pq">מה הפירוש של המילה <bdi class="pq-word">${esc(w.word)}</bdi>?</p>
        <button class="icon-btn" id="sayQ" aria-label="הקראת השאלה">${ICON.speaker}</button>
      </div>
      <div class="pq-opts" role="group" aria-label="בחירת תשובה">${options.map((o, n) => `
        <button class="pq-opt ${picked === n ? (o.ok ? 'ok' : 'no') : ''}" data-opt="${n}" dir="auto" ${chosen && chosen.ok ? 'disabled' : ''}>${esc(o.text)}</button>`).join('')}</div>
      ${chosen ? `<p class="pq-fb ${chosen.ok ? 'ok' : 'no'}" aria-live="polite">${chosen.ok
        ? `מעולה! ${esc(w.word)}${w.sub ? ` (${esc(w.sub)})` : ''}: ${esc(w.text)}`
        : `קרוב! נסי שוב.${w.example ? ` רמז מהשיעור: "${esc(w.example)}"` : w.sub ? ` רמז: באנגלית ${esc(w.sub)}.` : ''}`}</p>` : ''}
      <div class="nav">
        <button class="btn primary" id="nextQ" ${chosen && chosen.ok ? '' : 'disabled'}>${at < round.length - 1 ? 'לשאלה הבאה' : 'סוף הסיבוב'} ${ICON.arrowLeft}</button>
        <button class="btn soft" id="similar">${ICON.undo}<span>עוד תרגיל דומה</span></button>
      </div>`;
  };

  const savedHere = () => !!found && (s.sources || []).some(x => x.url === found.url);
  const draw = () => {
    desk.innerHTML = `
      <header class="desk-head">
        <div class="who">${subjIco(s, 'lg')}<div>
          <p class="sub"><button class="link" id="back">חזרה</button> · <span class="badge info">${esc(topic)}</span> · ${src}</p>
          <h1>עוד הסברים על הנושא – ${esc(s.name)}</h1>
        </div></div>
        <div class="head-acts">
          <button class="btn lead" id="readAll" ${found ? '' : 'disabled'}>${ICON.speaker}<span>הקראת ההסבר</span></button>
          <button class="btn soft" id="keep" ${!found || savedHere() ? 'disabled' : ''}>${savedHere() ? ICON.checkCircle : ICON.bookmark}<span>${savedHere() ? 'נשמר במחברת' : 'שמירה במחברת'}</span></button>
        </div>
      </header>
      <div class="split boost">
        <section class="split-a panel-card" aria-label="הסבר קצר לנושא" id="explain">
          <div class="row-head"><h2>הסבר קצר, צעד אחרי צעד</h2><span class="muted-sm">הסבר פשוט יותר ${soon}</span></div>
          ${explainHTML()}
          <button class="btn soft" id="more">${ICON.books}<span>עוד הסברים על הנושא</span></button>
        </section>
        <section class="split-b panel-card strong" aria-label="תרגול מהיר לחיזוק">
          <div class="row-head"><h2>תרגול מהיר לחיזוק</h2>${words.length >= 3 && at < round.length ? `<span class="badge info">${at + 1} / ${round.length}</span>` : ''}</div>
          ${practiceHTML()}
        </section>
      </div>`;
    reading.apply(desk.querySelector('#explain'), look);
    wire();
  };

  const wire = () => {
    const $ = x => desk.querySelector(x);
    $('#back').onclick = () => history.length > 1 ? history.back() : go(`subject/${s.id}/sources`);
    $('#more').onclick = () => openFor(s, topic, go);
    if (found) {
      const list = steps(found.text);
      $('#readAll').onclick = () => speakQueue([{ text: found.title, el: null }, ...list.map((t, n) => ({ text: t, el: desk.querySelectorAll('.bstep')[n] }))]);
      desk.querySelectorAll('[data-say-step]').forEach(b => b.onclick = () => speakQueue([{ text: list[+b.dataset.sayStep], el: b.closest('.bstep') }]));
      $('#keep').onclick = async () => {
        s.sources = [{ title: found.title, url: found.url, src, text: found.text, topic, at: Date.now() }, ...(s.sources || []).filter(x => x.url !== found.url)];
        await db.put('subjects', s);
        draw();
      };
    }
    if ($('#sayQ')) $('#sayQ').onclick = () => speakQueue([{ text: `מה הפירוש של המילה ${round[at].word}?`, el: $('#pq') }, ...options.map((o, n) => ({ text: `${n + 1}. ${o.text}`, el: desk.querySelectorAll('.pq-opt')[n] }))]);
    desk.querySelectorAll('[data-opt]').forEach(b => b.onclick = () => {
      const first = picked === null;
      picked = +b.dataset.opt;
      if (options[picked].ok && first) right++;
      draw();
    });
    if ($('#nextQ')) $('#nextQ').onclick = () => {
      at++;
      if (at < round.length) ask();
      else cheer('practice', { right, of: round.length, before: compare(`words:${s.id}`, right, round.length) });
      draw();
    };
    if ($('#similar')) $('#similar').onclick = () => {
      // another word in place of this one, same place in the round
      const rest = words.filter(w => !round.includes(w));
      if (rest.length) round[at] = shuffle(rest)[0];
      ask(); draw();
    };
    if ($('#again')) $('#again').onclick = () => { newRound(); draw(); };
  };

  if (words.length >= 3) newRound();
  draw();
  try { found = (await wiki(lang, topic))[0] || null; status = 'ok'; } catch (e) { status = 'offline'; }
  if (desk.isConnected) draw();
}
