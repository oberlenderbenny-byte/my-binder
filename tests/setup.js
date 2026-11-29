// What the app expects from Safari, just enough for its logic to run under Node:
// localStorage, events on window, a document that is never drawn, and the speech voices.
// Run with: node --import ./tests/setup.js --test 'tests/*.test.js'

const store = new Map();
globalThis.localStorage = {
  getItem: k => store.has(k) ? store.get(k) : null,
  setItem: (k, v) => { if (globalThis.localStorage.full) throw new Error('QuotaExceededError'); store.set(k, String(v)); },
  removeItem: k => store.delete(k),
  clear: () => store.clear(),
  full: false,
};

const target = new EventTarget();
globalThis.window = globalThis;
globalThis.addEventListener = target.addEventListener.bind(target);
globalThis.removeEventListener = target.removeEventListener.bind(target);
globalThis.dispatchEvent = target.dispatchEvent.bind(target);

const el = () => ({ style: {}, dataset: {}, classList: { add() {}, remove() {}, toggle() {} }, setAttribute() {}, addEventListener() {}, append() {} });
globalThis.document = {
  addEventListener() {}, removeEventListener() {},
  createElement: el, querySelector: () => null, querySelectorAll: () => [],
  documentElement: { ...el(), style: { setProperty() {} } }, body: el(),
};

// the iPad's voices: a test sets them with setVoices([...]) as Safari would report them
let voices = [];
globalThis.speechSynthesis = {
  getVoices: () => voices,
  speak() {}, cancel() {}, pause() {}, resume() {},
  speaking: false, paused: false, onvoiceschanged: null,
};
globalThis.setVoices = list => { voices = list; globalThis.speechSynthesis.onvoiceschanged?.(); };
