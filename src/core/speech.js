// Read-aloud with the device's own voices (Web Speech API).
// Works around Safari's habits: dropped utterances, speak() ignored right after cancel(), a stuck engine.

import { state } from './state.js';

const synth = window.speechSynthesis;
let voices = [];
const listeners = [];
export const onVoices = fn => listeners.push(fn);
const loadVoices = () => { voices = synth ? synth.getVoices() : []; listeners.forEach(fn => fn()); };
if (synth) { loadVoices(); synth.onvoiceschanged = loadVoices; }

export const supported = () => !!synth;
// Chrome hands out its voices a moment after the page opens: a tap before that waits for them, a little
const ready = () => voices.length ? Promise.resolve() : new Promise(res => {
  const t = setTimeout(res, 1500);
  listeners.push(() => { clearTimeout(t); res(); });
  loadVoices();
});
export const hasHebrew = () => voices.some(v => v.lang.toLowerCase().startsWith('he'));
export const voicesLoaded = () => voices.length > 0;

const pickVoice = lang => {
  const pre = lang.slice(0, 2);
  const list = voices.filter(v => v.lang.toLowerCase().startsWith(pre));
  // Safari names the download quality in voiceURI (com.apple.voice.premium / .enhanced / .compact)
  const q = v => /premium/i.test(v.voiceURI + v.name) ? 2 : /enhanced|משופר|מורחב/i.test(v.voiceURI + v.name) ? 1 : 0;
  return list.slice().sort((a, b) => q(b) - q(a))[0] || null;
};
// true only where the browser tells us the quality and every Hebrew voice is the basic one
export const onlyBasicHebrew = () => {
  const he = voices.filter(v => v.lang.toLowerCase().startsWith('he'));
  return he.length > 0 && he.every(v => /compact/i.test(v.voiceURI));
};
// how good the device's voice in a language is: 'good' (enhanced or premium), 'basic', 'none',
// or 'unknown' where the voices haven't loaded or the browser doesn't name their quality
export const voiceQuality = lang => {
  if (!voicesLoaded()) return 'unknown';
  const list = voices.filter(v => v.lang.toLowerCase().startsWith(lang));
  if (!list.length) return 'none';
  if (list.some(v => /premium|enhanced|משופר|מורחב/i.test(v.voiceURI + v.name))) return 'good';
  return list.every(v => /compact/i.test(v.voiceURI)) ? 'basic' : 'unknown';
};
// English hints in parentheses help when looking at the screen, but sound wrong in a Hebrew voice
const clean = t => t.replace(/\s*\([^)]*[A-Za-z][^)]*\)/g, '').replace(/←/g, ', ');

// Safari drops utterances that are garbage-collected mid-speech, so keep a reference
let live = [];
let timer = null;
// a second tap on the text being read pauses it, a third resumes
let activeEl = null, paused = false;
// each reading has its own number: lines are handed to the engine one at a time, and a reading that
// was stopped hands over nothing more. Safari's cancel() doesn't always empty a long queue, so the
// queue is never long: stopping really stops, and starting again starts from the first line.
let run = 0, reading = false;
const changes = [];
export const onSpeaking = fn => { changes.push(fn); return () => changes.splice(changes.indexOf(fn), 1); };
export const isSpeaking = () => reading;
const setReading = on => { if (reading !== on) { reading = on; changes.slice().forEach(fn => fn(on)); } };

export function stopSpeaking() {
  run++;
  clearTimeout(timer);
  if (synth && (synth.speaking || synth.pending || paused)) synth.cancel();
  live = [];
  activeEl = null; paused = false;
  document.querySelectorAll('.speaking').forEach(e => e.classList.remove('speaking', 'paused'));
  setReading(false);
}

const togglePause = () => {
  if (paused) { synth.resume(); paused = false; activeEl.classList.remove('paused'); }
  else { synth.pause(); paused = true; activeEl.classList.add('paused'); }
};

// a long text goes to the engine a sentence or a line at a time
export const pieces = text => text.replace(/([.!?:;])\s+/g, '$1\n').split(/\n+/).map(t => t.trim()).filter(Boolean);

// items: [{ text, el }]
export function speakQueue(items) {
  if (!synth) return;
  if (items.length === 1 && items[0].el && items[0].el === activeEl && (synth.speaking || paused)) return togglePause();
  items = items.filter(it => it.text && it.text.trim());
  const busy = synth.speaking || synth.pending;
  stopSpeaking();
  if (!items.length) return;
  const me = run;
  setReading(true);
  // no voices yet (Chrome, just opened): wait for them, or Hebrew goes to the default English voice
  if (!voicesLoaded()) { ready().then(() => { if (me === run) { synth.resume(); queue(items, me, true); } }); return; }
  // when idle, speak right inside the tap, which iPad needs for the first utterance
  if (!busy) { synth.resume(); queue(items, me, true); return; }
  timer = setTimeout(() => { if (me === run) { synth.resume(); queue(items, me, true); } }, 150);
}

let started = false;
function queue(items, me, retry) {
  started = false;
  // watchdog: if nothing started speaking, the engine is stuck; reset it and try once more
  if (retry) timer = setTimeout(() => {
    if (me !== run || started || synth.speaking) return;
    synth.cancel(); live = [];
    setTimeout(() => { if (me === run) { synth.resume(); queue(items, me, false); } }, 100);
  }, 800);
  say(items, 0, me);
}

function say(items, i, me) {
  if (me !== run) return;
  if (i >= items.length) { live = []; return setReading(false); }
  const { text, el } = items[i];
  const latin = (text.match(/[A-Za-z]/g) || []).length;
  const hebrew = (text.match(/[֐-׿]/g) || []).length;
  const lang = latin > hebrew ? 'en-US' : 'he-IL';
  // without a Hebrew voice the browser reads Hebrew in English, which comes out as "dot, dot":
  // say why instead, and how to get the voice
  if (lang === 'he-IL' && voicesLoaded() && !hasHebrew()) {
    stopSpeaking();
    return window.dispatchEvent(new CustomEvent('no-hebrew-voice'));
  }
  const u = new SpeechSynthesisUtterance(lang === 'he-IL' ? clean(text) : text);
  u.lang = lang;
  const v = pickVoice(lang); if (v) u.voice = v;
  u.rate = state.prefs.rate;
  u.onstart = () => {
    if (me !== run) return;
    started = true; activeEl = el;
    if (el) { el.classList.add('speaking'); if (items.length > 1) el.scrollIntoView?.({ block: 'nearest', behavior: 'smooth' }); }
  };
  let done = false;
  u.onend = u.onerror = () => {
    if (done) return; done = true;
    if (me !== run) return;
    if (activeEl === el) { activeEl = null; paused = false; }
    // the same box read in several pieces stays lit until its last piece
    if (el && items[i + 1]?.el !== el) el.classList.remove('speaking', 'paused');
    say(items, i + 1, me);
  };
  live = [u];
  synth.speak(u);
}

export const sayEl = el => speakQueue([{ text: (el.value !== undefined ? el.value : el.textContent).trim(), el }]);
export const sayAll = els => speakQueue([...els].map(el => ({ text: el.textContent.trim(), el })));
