// Reading the text off a photographed page (OCR), on the iPad itself with Tesseract.js: the picture
// never leaves the device. The reader and its Hebrew and English data download the first time
// (a few MB) and the browser keeps them after that.

const SRC = 'https://cdn.jsdelivr.net/npm/tesseract.js@5.1.1/dist/tesseract.min.js';
let loading = null;
const load = () => loading ||= new Promise((res, rej) => {
  if (window.Tesseract) return res(window.Tesseract);
  const s = Object.assign(document.createElement('script'), { src: SRC, async: true });
  s.onload = () => res(window.Tesseract);
  s.onerror = () => { loading = null; rej(new Error('load')); };
  document.head.appendChild(s);
});

// the page's own language first: Hebrew for most notebooks, English for the English one.
// Gives the text and how sure the reader was of it (0-100), to say when it is worth checking.
// without a connection it only works once a reading has finished on this iPad (the parts are then
// in the browser's cache); before that it says so at once instead of trying
const READY = 'owlik-ocr-ready';
const ready = () => { try { return localStorage.getItem(READY) === '1'; } catch (e) { return false; } };
export async function readText(image, { lang = 'he', onProgress = () => {} } = {}) {
  if (!navigator.onLine && !ready()) throw new Error('offline');
  const T = await load();
  const worker = await T.createWorker(lang === 'en' ? ['eng', 'heb'] : ['heb', 'eng'], 1, {
    logger: m => { if (m.status === 'recognizing text') onProgress(m.progress); },
  });
  try {
    const { data } = await worker.recognize(image);
    try { localStorage.setItem(READY, '1'); } catch (e) {}
    return { text: tidy(data.text), confidence: data.confidence };
  } finally { worker.terminate(); }
}

// the lines stay as they were on the page (a worksheet's questions each have their own);
// only stray spaces and runs of empty lines go
const tidy = text => text.replace(/\r/g, '').split('\n').map(l => l.replace(/[ \t]+/g, ' ').trim())
  .join('\n').replace(/\n{3,}/g, '\n\n').trim();
