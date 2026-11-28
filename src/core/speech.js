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

export function stopSpeaking() {
  clearTimeout(timer);
  if (synth && (synth.speaking || synth.pending)) synth.cancel();
  live = [];
  activeEl = null; paused = false;
  document.querySelectorAll('.speaking').forEach(e => e.classList.remove('speaking', 'paused'));
}

const togglePause = () => {
  if (paused) { synth.resume(); paused = false; activeEl.classList.remove('paused'); }
  else { synth.pause(); paused = true; activeEl.classList.add('paused'); }
};

// items: [{ text, el }]
export function speakQueue(items) {
  if (!synth) return;
  if (items.length === 1 && items[0].el && items[0].el === activeEl && (synth.speaking || paused)) return togglePause();
  const busy = synth.speaking || synth.pending;
  stopSpeaking();
  // when idle, speak right inside the tap, which iPad needs for the first utterance
  if (!busy) { synth.resume(); queue(items, true); return; }
  timer = setTimeout(() => { synth.resume(); queue(items, true); }, 150);
}

let started = false;
function queue(items, retry) {
  started = false;
  // watchdog: if nothing started speaking, the engine is stuck; reset it and try once more
  if (retry) timer = setTimeout(() => {
    if (started || synth.speaking) return;
    synth.cancel(); live = [];
    setTimeout(() => { synth.resume(); queue(items, false); }, 100);
  }, 800);
  items.forEach(({ text, el }) => {
    const latin = (text.match(/[A-Za-z]/g) || []).length;
    const hebrew = (text.match(/[֐-׿]/g) || []).length;
    const lang = latin > hebrew ? 'en-US' : 'he-IL';
    const u = new SpeechSynthesisUtterance(lang === 'he-IL' ? clean(text) : text);
    u.lang = lang;
    const v = pickVoice(lang); if (v) u.voice = v;
    u.rate = state.prefs.rate;
    u.onstart = () => { started = true; activeEl = el; el && el.classList.add('speaking'); };
    u.onend = u.onerror = () => {
      if (activeEl === el) { activeEl = null; paused = false; }
      el && el.classList.remove('speaking', 'paused');
    };
    live.push(u);
    synth.speak(u);
  });
}

export const sayEl = el => speakQueue([{ text: (el.value !== undefined ? el.value : el.textContent).trim(), el }]);
export const sayAll = els => speakQueue([...els].map(el => ({ text: el.textContent.trim(), el })));
