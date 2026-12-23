// Opening a PDF on the iPad itself with Mozilla's pdf.js: the file never leaves the device.
// Each page is drawn into a picture, so in the lesson it is a photographed page like any other, to
// write on, measure and hear. The reader downloads the first time a PDF is opened (about 2 MB) and
// the browser keeps it after that.
// A PDF made on a computer carries its text; that text is kept beside the page when it reads well,
// so "read the page" needs no guessing from the picture.

const V = '6.5.438';
const CDN = `https://cdn.jsdelivr.net/npm/pdfjs-dist@${V}/`;
const MAX = 1800;        // longest side of a page picture, like a photo
export const PAGES = 20; // pages taken from one file at most

let loading = null;
const load = () => loading ||= import(/* @vite-ignore */ CDN + 'legacy/build/pdf.min.mjs')
  .then(lib => { lib.GlobalWorkerOptions.workerSrc = CDN + 'legacy/build/pdf.worker.min.mjs'; return lib; })
  .catch(e => { loading = null; throw e; });

export const isPdf = f => !!f && (f.type === 'application/pdf' || /\.pdf$/i.test(f.name || ''));

// the text of a page, line by line; null when there is none worth keeping.
// pdf.js hands the pieces of a line in their order on the screen, left to right, each piece in
// reading order. A Hebrew line is read from the right, so its pieces are put right to left; a full
// stop beside a number ("7.") comes in front of it and goes back to its end.
const HEB = /[\u0590-\u05FF]/;
export function pageText(items) {
  const rows = [];
  for (const it of items) {
    if (typeof it.str !== 'string' || !it.str) continue;
    const x = it.transform[4], y = it.transform[5];
    let row = rows.find(r => Math.abs(r.y - y) < 3);
    if (!row) rows.push(row = { y, parts: [] });
    row.parts.push({ x, str: it.str, ltr: it.dir !== 'rtl' });
  }
  rows.sort((a, b) => b.y - a.y);
  const lines = rows.map(({ parts }) => {
    const rtl = parts.some(p => HEB.test(p.str));
    parts.sort((a, b) => rtl ? b.x - a.x : a.x - b.x);
    return parts.map(p => rtl && p.ltr ? p.str.replace(/^([.,:;!?]+)(.+)$/, '$2$1') : p.str).join('');
  });
  const text = lines.map(l => l.replace(/\s+/g, ' ').trim()).filter(Boolean).join('\n');
  // a scanned PDF has pictures and no text, or a few stray marks
  return (text.match(/[\p{L}\p{N}]/gu) || []).length >= 20 ? text : null;
}

// resolves with the pages, in order: { image, text } and how many the file has in all.
// say(n, of) tells how far it has got.
export async function readPdf(file, { say = () => {} } = {}) {
  if (!navigator.onLine && !loading) {
    try { await load(); } catch (e) { throw new Error('offline'); }
  }
  const lib = await load();
  const task = lib.getDocument({
    data: new Uint8Array(await file.arrayBuffer()),
    cMapUrl: CDN + 'cmaps/', cMapPacked: true,
    standardFontDataUrl: CDN + 'standard_fonts/',
    isEvalSupported: false,
  });
  const doc = await task.promise;
  try {
    const n = Math.min(doc.numPages, PAGES), pages = [];
    for (let i = 1; i <= n; i++) {
      say(i, n);
      const page = await doc.getPage(i);
      const one = page.getViewport({ scale: 1 });
      const vp = page.getViewport({ scale: MAX / Math.max(one.width, one.height) });
      const c = Object.assign(document.createElement('canvas'), { width: Math.round(vp.width), height: Math.round(vp.height) });
      const g = c.getContext('2d');
      g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height);
      await page.render({ canvasContext: g, canvas: c, viewport: vp }).promise;
      let text = null;
      try { text = pageText((await page.getTextContent()).items); } catch (e) {}
      pages.push({ image: c.toDataURL('image/jpeg', 0.85), text });
      page.cleanup();
    }
    return { pages, total: doc.numPages };
  } finally { task.destroy(); }
}
