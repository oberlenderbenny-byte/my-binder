// The sample binder, at the link with ?demo: a ninth grader's maths and civics notebooks, full as they
// would be a few weeks into the year (lessons with drawings, homework, exam prep, the year's topics,
// saved words and sources, a timetable). It is laid out fresh on every open, in storage of its own
// (state.js, db.js), so whatever a visitor tries is gone next time and her real binder is never touched.

import * as db from '../core/db.js';
import { KEY, DEMO } from '../core/state.js';
import { ICON } from '../core/ui.js';

const DAY = 864e5;
const LINE = 0.045, SQ = LINE / 2;                 // as in items/draw.js
const PEN = 0.0033, BOLD = 0.0047;                 // 0.5 and 0.7 mm leads
const INK = { lav: '#C1C1FF', white: '#F1F5F9', yellow: '#FBBF24', green: '#34D399', pink: '#FB7185' };
// a maths line on a Hebrew page reads left to right: isolated so its order stays as written
const eq = s => `⁦${s}⁩`;

let n = 0;
const id = p => `demo-${p}-${++n}`;
// school time a number of days ago
const ago = (d, h = 9, m = 0) => { const t = new Date(Date.now() - d * DAY); t.setHours(h, m, 0, 0); return t.getTime(); };

// ---------- drawing on a page ----------
// the middle of text line i, as a share of the page's width (the text starts one line down)
const L = i => LINE * (i + 1.5);
// how wide a line of text is, roughly, at the page's letter size
const textWidth = s => [...s.replace(/[⁦⁩]/g, '')].reduce((w, c) => w + (c === ' ' ? 0.0058 : /[.,:;'״׳־–()]/.test(c) ? 0.007 : 0.0125), 0);
const line = (x1, y1, x2, y2, c = INK.lav, w = PEN) => ({ t: 0, kind: 'line', x1, y1, x2, y2, c, w });
const shape = (kind, x, y, rx, ry, c = INK.lav, more = {}) => ({ t: 0, kind: 'shape', shape: kind, x, y, rx, ry, rot: 0, c, w: PEN, ...more });
const wobble = k => Math.sin(k * 2.1) * 0.0012 + Math.sin(k * 5.3) * 0.0006;
// a ring drawn by hand around something, a little past where it started
const ring = (cx, cy, rx, ry, c = INK.pink) => {
  const pts = [];
  for (let k = 0; k <= 44; k++) { const a = 0.3 + k / 44 * (Math.PI * 2 + 0.5); pts.push(+(cx + Math.cos(a) * (rx + wobble(k))).toFixed(4), +(cy + Math.sin(a) * (ry + wobble(k + 9))).toFixed(4)); }
  return { t: 0, c, w: PEN, pts };
};
// a line drawn by hand under text line i, from the start of the line (on the right) as far as the text goes
const underline = (i, text, c = INK.pink) => {
  const y = LINE * (i + 2) - 0.006, x0 = 0.97, x1 = 0.97 - textWidth(text), pts = [];
  for (let k = 0; k <= 16; k++) pts.push(+(x0 + (x1 - x0) * k / 16).toFixed(4), +(y + wobble(k) * 0.8).toFixed(4));
  return { t: 0, c, w: PEN, pts };
};
// the highlighter over the beginning of text line i
const marker = (i, text, c = INK.yellow) => {
  const y = L(i) - 0.002, x0 = 0.975, x1 = 0.965 - textWidth(text), pts = [];
  for (let k = 0; k <= 8; k++) pts.push(+(x0 + (x1 - x0) * k / 8).toFixed(4), +(y + wobble(k) * 0.4).toFixed(4));
  return { t: 0, c, w: 0.03, a: 0.35, pts };
};
const tick = (x, y, c = INK.green) => ({ t: 0, c, w: BOLD, pts: [x, y, x + 0.008, y + 0.01, x + 0.026, y - 0.014] });
// a small set of axes in the empty part of the page, one unit to so many of the page's width
function axes(ox, oy, unit, [x0, x1], [y0, y1], c = INK.white) {
  const out = [line(ox + x0 * unit, oy, ox + x1 * unit + 0.01, oy, c, 0.002), line(ox, oy - y0 * unit, ox, oy - y1 * unit - 0.01, c, 0.002)];
  const ax = ox + x1 * unit + 0.01, ay = oy - y1 * unit - 0.01, h = 0.008;
  out.push(line(ax - h, oy - h * 0.6, ax, oy, c, 0.002), line(ax - h, oy + h * 0.6, ax, oy, c, 0.002));
  out.push(line(ox - h * 0.6, ay + h, ox, ay, c, 0.002), line(ox + h * 0.6, ay + h, ox, ay, c, 0.002));
  for (let i = x0; i <= x1; i++) if (i) out.push(line(ox + i * unit, oy - 0.004, ox + i * unit, oy + 0.004, c, 0.002));
  for (let j = y0; j <= y1; j++) if (j) out.push(line(ox - 0.004, oy - j * unit, ox + 0.004, oy - j * unit, c, 0.002));
  return out;
}

const page = (paper, lines, strokes = [], title) => ({
  id: id('b'), type: 'draw', paper, ratio: +Math.max(1.1, LINE * (lines.length + 4)).toFixed(3),
  text: lines.join('\n'), strokes, ...(title && { title }),
});

// ---------- maths ----------
function maths() {
  const s = {
    id: 'demo-math', name: 'מתמטיקה', color: '#3B82F6', order: 0, createdAt: ago(40), started: true,
    syllabus: [
      ['משוואות ממעלה ראשונה', 'done'], ['פונקציה קווית', 'done'], ['מערכת משוואות', 'done'], ['משפט פיתגורס', 'doing'],
      ['דמיון משולשים', 'todo'], ['פונקציה ריבועית', 'todo'], ['טריגונומטריה במשולש ישר זווית', 'todo'], ['סטטיסטיקה והסתברות', 'todo'],
    ].map(([name, status], i) => ({ id: `demo-mt${i}`, name, status })),
  };
  const lessons = [], items = [];
  const lesson = (name, unit, d, status, blocks) => {
    const l = { id: id('l'), subjectId: s.id, name, unit, status, createdAt: ago(d, 9 + (d % 3)), ...(status === 'approved' && { approvedAt: ago(d, 17) }) };
    lessons.push(l);
    items.push({ id: id('nb'), lessonId: l.id, type: 'notebook', title: name, state: { blocks }, createdAt: l.createdAt, updatedAt: ago(d, 17) });
    return l;
  };

  const m1 = lesson('משוואות עם סוגריים', 'משוואות ממעלה ראשונה', 26, 'approved', [page('grid', [
    'פתרון משוואה עם סוגריים – ארבעה שלבים:',
    '1. פותחים סוגריים',
    '2. מעבירים אגפים',
    '3. מכנסים איברים דומים',
    '4. מחלקים במקדם של x',
    '',
    'תרגיל:',
    eq('3(x + 2) = 2x + 10'),
    eq('3x + 6 = 2x + 10'),
    eq('3x − 2x = 10 − 6'),
    eq('x = 4'),
    '',
    `בדיקה: ${eq('3(4 + 2) = 18')} וגם ${eq('2·4 + 10 = 18')}`,
  ], [ring(0.925, L(10), 0.06, 0.022), tick(0.3, L(12))])]);

  lesson('בעיות מילוליות', 'משוואות ממעלה ראשונה', 23, 'approved', [page('grid', [
    'בעיה מילולית – איך מתחילים:',
    '1. מסמנים את מה שלא יודעים ב־x',
    '2. כותבים משוואה לפי הסיפור',
    '3. פותרים ובודקים שהתשובה הגיונית',
    '',
    'דנה גדולה מאחיה ב־4 שנים.',
    'יחד הם בני 30. בני כמה הם?',
    `האח: ${eq('x')}     דנה: ${eq('x + 4')}`,
    eq('x + x + 4 = 30'),
    eq('2x = 26'),
    eq('x = 13'),
    'תשובה: האח בן 13, ודנה בת 17.',
  ], [marker(11, 'תשובה: האח בן 13, ודנה בת 17.')])]);

  // y = 2x + 1 on small axes, with the step that shows the slope
  const o1 = [0.2, 0.44], u1 = LINE, p1 = (x, y) => [+(o1[0] + x * u1).toFixed(4), +(o1[1] - y * u1).toFixed(4)];
  const m3 = lesson('שיפוע של ישר', 'פונקציה קווית', 19, 'approved', [page('grid', [
    `פונקציה קווית: ${eq('y = mx + b')}`,
    `${eq('m')} – השיפוע: בכמה ${eq('y')} עולה`,
    `כשמתקדמים צעד אחד ב־${eq('x')}`,
    `${eq('b')} – איפה הישר חותך את ציר ${eq('y')}`,
    '',
    `דוגמה: ${eq('y = 2x + 1')}`,
    'שיפוע 2: צעד ימינה, שניים למעלה',
    `חותך את ציר ${eq('y')} בנקודה ${eq('(0, 1)')}`,
    '',
    'שיפוע חיובי – הישר עולה',
    'שיפוע שלילי – הישר יורד',
    'שיפוע 0 – ישר שוכב (אופקי)',
  ], [
    ...axes(...o1, u1, [-3, 4], [-2, 6]),
    line(...p1(-1.5, -2), ...p1(2.5, 6), INK.lav, BOLD),
    line(...p1(0, 1), ...p1(1, 1), INK.yellow), line(...p1(1, 1), ...p1(1, 3), INK.yellow),
    shape('circle', ...p1(0, 1), 0.006, 0.006, INK.pink),
  ])]);

  const m4 = lesson('מערכת משוואות – שיטת ההצבה', 'מערכת משוואות', 14, 'approved', [page('grid', [
    'מערכת משוואות – שיטת ההצבה',
    eq('y = x + 2'),
    eq('2x + y = 11'),
    '',
    `1. מבודדים משתנה אחד (כאן כבר יש: ${eq('y')})`,
    '2. מציבים אותו במשוואה השנייה:',
    eq('2x + (x + 2) = 11'),
    eq('3x + 2 = 11'),
    eq('3x = 9'),
    eq('x = 3'),
    `3. מציבים חזרה: ${eq('y = 3 + 2 = 5')}`,
    `הפתרון: ${eq('(3, 5)')}`,
  ], [shape('rect', 0.885, L(11), 0.095, 0.02, INK.green)])]);

  const o2 = [0.07, 0.53], u2 = LINE, p2 = (x, y) => [+(o2[0] + x * u2).toFixed(4), +(o2[1] - y * u2).toFixed(4)];
  lesson('פתרון גרפי של מערכת', 'מערכת משוואות', 9, 'approved', [page('grid', [
    'פתרון גרפי של מערכת משוואות',
    'משרטטים את שני הישרים',
    'באותה מערכת צירים.',
    'הנקודה שבה הם נפגשים – הפתרון.',
    '',
    `הישר הסגול: ${eq('y = x + 2')}`,
    `הישר הצהוב: ${eq('y = −x + 8')}`,
    '',
    `הם נפגשים בנקודה ${eq('(3, 5)')}`,
    `בדיקה: ${eq('5 = 3 + 2')} וגם ${eq('5 = −3 + 8')}`,
  ], [
    ...axes(...o2, u2, [0, 7], [0, 8]),
    line(...p2(0, 2), ...p2(6, 8), INK.lav, BOLD),
    line(...p2(0, 8), ...p2(7, 1), INK.yellow, BOLD),
    ring(...p2(3, 5), 0.016, 0.016),
  ])]);

  // a right triangle, legs of 8 and 6 squares, its hypotenuse drawn over in pink
  const tri = shape('rtri', 0.22, 0.31, 4 * SQ, 3 * SQ);
  const m6 = lesson('משפט פיתגורס', 'משפט פיתגורס', 5, 'approved', [page('grid', [
    'משפט פיתגורס',
    'במשולש ישר זווית:',
    eq('a² + b² = c²'),
    `${eq('a, b')} – הניצבים (ליד הזווית הישרה)`,
    `${eq('c')} – היתר (מול הזווית הישרה)`,
    '',
    'דוגמה: הניצבים 6 ו־8 משבצות',
    eq('6² + 8² = c²'),
    eq('36 + 64 = c²'),
    eq('100 = c²'),
    eq('c = 10'),
    '',
    'היתר הוא תמיד הצלע הארוכה ביותר.',
  ], [tri, line(tri.x - tri.rx, tri.y - tri.ry, tri.x + tri.rx, tri.y + tri.ry, INK.pink, BOLD), ring(0.935, L(10), 0.055, 0.022, INK.green)])]);

  // started this morning: the drawing is there, the answer isn't yet
  const ladder = shape('rtri', 0.2, 0.3, 0.045, 0.06, INK.yellow);
  lesson('פיתגורס בבעיות מילוליות', 'משפט פיתגורס', 0, 'draft', [page('grid', [
    'סולם באורך 5 מטר נשען על קיר.',
    'הרגל שלו רחוקה 3 מטר מהקיר.',
    'לאיזה גובה הסולם מגיע?',
    '',
    'הקיר והרצפה – זווית ישרה',
    'הסולם – היתר',
    eq('3² + h² = 5²'),
    eq('9 + h² = 25'),
    eq('h² = 16'),
  ], [
    line(0.155, 0.2, 0.155, 0.4, INK.white, BOLD), line(0.12, 0.36, 0.3, 0.36, INK.white, BOLD), ladder,
  ])]);

  const q = (text, a = '', self) => ({ id: id('q'), q: text, a, ...(self && { self }) });
  const sheet = (kind, title, from, d, status, questions, more = {}) => ({
    id: id('sh'), type: 'sheet', kind, subjectId: s.id, fromLesson: from ? from.id : null, title, image: null, questions,
    status, at: 0, createdAt: ago(d, 16), updatedAt: ago(d, status === 'saved' ? 19 : 17), ...more,
  });
  // the maths in a question or an answer is marked to read left to right, line by line
  const m = (...lines) => lines.map(t => /[א-ת]/.test(t) ? t : eq(t)).join('\n');
  const hw1 = sheet('homework', 'שיעורי בית – משוואות', m1, 26, 'saved', [
    q(`פתרי: ${eq('5x − 7 = 18')}`, m('5x = 25', 'x = 5'), 'sure'),
    q(`פתרי: ${eq('2(x − 3) = x + 4')}`, m('2x − 6 = x + 4', 'x = 10'), 'sure'),
    q(`פתרי: ${eq('4x + 1 = 2x + 9')}`, m('2x = 8', 'x = 4'), 'sure'),
    q('סכום של שני מספרים עוקבים הוא 41. מה המספרים?', m('x + x + 1 = 41', '2x = 40', 'x = 20', 'המספרים הם 20 ו־21'), 'unsure'),
  ]);
  const hw2 = sheet('homework', 'שיעורי בית – שיפוע', m3, 19, 'saved', [
    q(`מה השיפוע של הישר ${eq('y = 3x − 2')}?`, 'השיפוע הוא 3', 'sure'),
    q(`איפה הישר ${eq('y = −x + 5')} חותך את ציר ${eq('y')}?`, `בנקודה ${eq('(0, 5)')}`, 'sure'),
    q(`ישר עובר בנקודות ${eq('(0, 1)')} ו־${eq('(2, 5)')}. מה השיפוע שלו?`, m('עולה 4 כשהולכים 2 ימינה', 'השיפוע הוא 2'), 'unsure'),
  ]);
  const hw3 = sheet('homework', 'שיעורי בית – מערכת משוואות', m4, 14, 'saved', [
    q(`פתרי בשיטת ההצבה: ${eq('y = 2x')} ו־${eq('x + y = 9')}`, m('x + 2x = 9', '3x = 9', 'x = 3, y = 6'), 'sure'),
    q(`פתרי: ${eq('y = x − 1')} ו־${eq('2x + y = 8')}`, m('2x + x − 1 = 8', '3x = 9', 'x = 3, y = 2'), 'sure'),
  ]);
  const hw4 = sheet('homework', 'שיעורי בית – פיתגורס', m6, 4, 'open', [
    q('הניצבים במשולש ישר זווית הם 5 ו־12. מה אורך היתר?', m('25 + 144 = 169', 'היתר הוא 13'), 'sure'),
    q('היתר הוא 10 וניצב אחד הוא 6. מה הניצב השני?', m('100 − 36 = 64', 'הניצב השני הוא 8'), 'unsure'),
    q('האם משולש עם צלעות 4, 5, 6 הוא ישר זווית? הסבירי.'),
    q('מסך טלוויזיה ברוחב 80 ס״מ ובגובה 60 ס״מ. מה אורך האלכסון?'),
  ]);
  const ex1 = sheet('exam', 'דף חזרה למבחן – משוואות ופונקציות', null, 6, 'open', [
    q(`פתרי: ${eq('3(2x − 1) = 4x + 7')}`, m('6x − 3 = 4x + 7', '2x = 10', 'x = 5'), 'sure'),
    q(`מה השיפוע ומה נקודת החיתוך עם ציר ${eq('y')} של הישר ${eq('y = −2x + 4')}?`, `השיפוע ${eq('−2')}, והישר חותך בנקודה ${eq('(0, 4)')}`, 'sure'),
    q(`פתרי את המערכת: ${eq('y = x + 1')} ו־${eq('x + y = 7')}`, m('x + x + 1 = 7', 'x = 3, y = 4'), 'unsure'),
    q(`שרטטי את הישר ${eq('y = x − 2')} ומצאי איפה הוא חותך את ציר ${eq('x')}.`),
    q('חולצה ומכנסיים עולים יחד 150 ש״ח. המכנסיים יקרים מהחולצה ב־30 ש״ח. כמה עולה כל אחד?'),
  ]);
  const ex2 = sheet('exam', 'מבחן לתרגול – משוואות ושיפוע', null, 3, 'saved', [
    { ...q(hw1.questions[1].q, m('x = 10'), 'sure'), src: hw1.id },
    { ...q(hw2.questions[0].q, 'השיפוע הוא 3', 'sure'), src: hw2.id },
    { ...q(hw3.questions[1].q, m('x = 3, y = 2'), 'sure'), src: hw3.id },
    { ...q(hw1.questions[3].q, 'המספרים הם 20 ו־21', 'sure'), src: hw1.id },
  ], { sample: true, helps: true });
  items.push(hw1, hw2, hw3, hw4, ex1, ex2);

  s.glossary = [
    ['נעלם', `מספר שעוד לא יודעים מה הוא, ומסמנים אותו באות – בדרך כלל ${eq('x')}.`, `במשוואה ${eq('2x = 8')} הנעלם הוא ${eq('x')}.`, m1, 26],
    ['מקדם', 'המספר שכופל את המשתנה.', `ב־${eq('3x')} המקדם הוא 3.`, m1, 25],
    ['שיפוע', `כמה הישר תלול: בכמה ${eq('y')} עולה כשמתקדמים צעד אחד ב־${eq('x')}.`, `לישר ${eq('y = 2x + 1')} יש שיפוע 2.`, m3, 19],
    ['ניצב', 'כל אחת משתי הצלעות שיוצרות את הזווית הישרה במשולש ישר זווית.', 'במשולש 6, 8, 10 הניצבים הם 6 ו־8.', m6, 5],
    ['יתר', 'הצלע הארוכה במשולש ישר זווית, זו שמול הזווית הישרה.', 'במשולש 6, 8, 10 היתר הוא 10.', m6, 4],
  ].map(([word, text, example, l, d]) => ({ word, text, example, lesson: l.name, at: ago(d, 18) }));
  s.sources = [
    { title: 'משפט פיתגורס', url: 'https://he.wikipedia.org/wiki/%D7%9E%D7%A9%D7%A4%D7%98_%D7%A4%D7%99%D7%AA%D7%92%D7%95%D7%A8%D7%A1', src: 'ויקיפדיה', text: 'במשולש ישר זווית, סכום הריבועים של שני הניצבים שווה לריבוע של היתר.', topic: 'משפט פיתגורס', at: ago(5, 19) },
    { title: 'משחקי תרגול – פונקציה קווית', url: 'https://www.geogebra.org/search/%D7%A4%D7%95%D7%A0%D7%A7%D7%A6%D7%99%D7%94%20%D7%A7%D7%95%D7%95%D7%99%D7%AA', src: 'GeoGebra', text: '', topic: 'פונקציה קווית', at: ago(18, 20) },
    { title: 'הסבר בסרטון – מערכת משוואות', url: 'https://www.youtube.com/results?search_query=%D7%9E%D7%A2%D7%A8%D7%9B%D7%AA%20%D7%9E%D7%A9%D7%95%D7%95%D7%90%D7%95%D7%AA%20%D7%94%D7%A1%D7%91%D7%A8&sp=EgIoAQ%253D%253D', src: 'YouTube', text: '', topic: 'מערכת משוואות', at: ago(13, 20) },
  ];
  return { s, lessons, items };
}

// ---------- civics ----------
// the teacher's worksheet, photographed: drawn here as a page of paper with the text on it
const SHEET = [
  'אזרחות – דף עבודה',
  'מגילת העצמאות (קטע)',
  '',
  'מדינת ישראל תהא פתוחה לעליה יהודית ולקיבוץ גלויות;',
  'תשקוד על פיתוח הארץ לטובת כל תושביה;',
  'תהא מושתתה על יסודות החירות, הצדק והשלום',
  'לאור חזונם של נביאי ישראל;',
  'תקיים שויון זכויות חברתי ומדיני גמור לכל אזרחיה',
  'בלי הבדל דת, גזע ומין.',
  '',
  'שאלות:',
  '1. אילו ערכים יהודיים מופיעים בקטע?',
  '2. אילו ערכים דמוקרטיים מופיעים בקטע?',
  '3. האם יכולה להיות סתירה ביניהם? הסבירו.',
];
async function sheetImage() {
  try { await Promise.race([document.fonts.load('600 40px Heebo'), new Promise(r => setTimeout(r, 1500))]); } catch (e) {}
  const cv = document.createElement('canvas'); cv.width = 1200; cv.height = 1500;
  const g = cv.getContext('2d');
  g.fillStyle = '#F4F1EA'; g.fillRect(0, 0, 1200, 1500);
  g.fillStyle = '#FFFFFF'; g.fillRect(40, 30, 1120, 1440);
  g.direction = 'rtl'; g.textAlign = 'right'; g.fillStyle = '#1F2937';
  // her highlighter over the photo: green on the Jewish side of the passage, yellow on the democratic one
  const HL = { 3: INK.green, 7: INK.yellow, 8: INK.yellow }, strokes = [];
  let y = 140;
  SHEET.forEach((t, i) => {
    g.font = i === 0 ? '700 54px Heebo, Arial, sans-serif' : i === 1 ? '600 42px Heebo, Arial, sans-serif' : '400 38px Heebo, Arial, sans-serif';
    if (t) g.fillText(t, 1100, y);
    if (HL[i]) {
      const x0 = 1108 / 1200, x1 = (1092 - g.measureText(t).width) / 1200, yy = (y - 12) / 1200;
      strokes.push({ t: 0, c: HL[i], w: 0.03, a: 0.35, pts: [x0, yy, (x0 + x1) / 2, yy + 0.001, x1, yy].map(v => +v.toFixed(4)) });
    }
    y += i === 0 ? 80 : t ? 66 : 40;
  });
  return { image: cv.toDataURL('image/jpeg', 0.85), strokes };
}

async function civics() {
  const s = {
    id: 'demo-civ', name: 'אזרחות', color: '#F59E0B', order: 1, createdAt: ago(40), started: true,
    syllabus: [
      ['מהי מדינה', 'done'], ['מדינה יהודית ודמוקרטית', 'done'], ['עקרונות הדמוקרטיה', 'done'], ['זכויות האדם והאזרח', 'done'],
      ['הפרדת רשויות', 'doing'], ['הכנסת והבחירות', 'doing'], ['הממשלה ומערכת המשפט', 'todo'], ['החברה הישראלית', 'todo'],
    ].map(([name, status], i) => ({ id: `demo-ct${i}`, name, status })),
  };
  const lessons = [], items = [];
  const lesson = (name, unit, d, status, blocks) => {
    const l = { id: id('l'), subjectId: s.id, name, unit, status, createdAt: ago(d, 11 + (d % 2)), ...(status === 'approved' && { approvedAt: ago(d, 18) }) };
    lessons.push(l);
    items.push({ id: id('nb'), lessonId: l.id, type: 'notebook', title: name, state: { blocks }, createdAt: l.createdAt, updatedAt: ago(d, 18) });
    return l;
  };

  const c1 = lesson('מהי מדינה?', 'מהי מדינה', 27, 'approved', [page('lines', [
    'מהי מדינה? ארבעה דברים שחייבים להיות:',
    '1. טריטוריה – שטח עם גבולות',
    '2. אוכלוסייה – אנשים שגרים בה',
    '3. שלטון – מוסדות שמנהלים אותה',
    '4. ריבונות – עצמאות, בלי שליטה מבחוץ',
    '',
    'עם זה לא מדינה!',
    'עם – קבוצה עם זהות משותפת:',
    'היסטוריה, שפה, תרבות ודת.',
    'אפשר להיות עם בלי מדינה.',
  ], [marker(1, '1. טריטוריה'), marker(2, '2. אוכלוסייה'), marker(3, '3. שלטון'), marker(4, '4. ריבונות'), underline(6, 'עם זה לא מדינה!')])]);

  const photo = await sheetImage();
  const c2 = lesson('מגילת העצמאות', 'מדינה יהודית ודמוקרטית', 24, 'approved', [
    { id: id('b'), type: 'scan', title: 'דף מהמורה', at: ago(24, 11), image: photo.image, strokes: photo.strokes, marks: [],
      ocr: SHEET.join('\n'), ocrSure: 94, ocrMarks: [SHEET[7]] },
    page('lines', [
      'מגילת העצמאות – ה׳ באייר תש״ח',
      'הוכרזה ב־14 במאי 1948, בתל אביב.',
      '',
      'שני הצדדים של המדינה:',
      'יהודית – פתוחה לעלייה, קיבוץ גלויות',
      'דמוקרטית – שוויון זכויות לכל האזרחים,',
      'בלי הבדל דת, גזע ומין',
      '',
      'המגילה היא לא חוק,',
      'אבל בתי המשפט נעזרים בה.',
    ], [marker(4, 'יהודית'), marker(5, 'דמוקרטית', INK.green)], 'הסיכום שלי'),
  ]);

  const c3 = lesson('עקרונות הדמוקרטיה', 'עקרונות הדמוקרטיה', 20, 'approved', [page('lines', [
    'דמוקרטיה = שלטון העם',
    'העם בוחר את הנציגים שלו בבחירות.',
    '',
    'העקרונות של הדמוקרטיה:',
    '• הכרעת הרוב',
    '• שלטון החוק – החוק חל על כולם',
    '• הגבלת השלטון',
    '• פלורליזם – הרבה דעות שונות',
    '• סובלנות – לכבד דעה אחרת',
    '• זכויות אדם ואזרח',
    '',
    'הרוב לא יכול לפגוע בזכויות של המיעוט!',
  ], [marker(0, 'דמוקרטיה = שלטון העם'), underline(11, 'הרוב לא יכול לפגוע בזכויות של המיעוט!')])]);

  const c4 = lesson('זכויות האדם והאזרח', 'זכויות האדם והאזרח', 15, 'approved', [page('lines', [
    'זכות – מה שמגיע לי',
    'חובה – מה שאני צריכה לעשות',
    '',
    'זכויות יסוד:',
    '• הזכות לחיים ולביטחון',
    '• הזכות לשוויון',
    '• חופש הביטוי',
    '• חופש הדת ומהדת',
    '• הזכות לפרטיות',
    '',
    'זכויות הן לא בלי גבול:',
    'חופש הביטוי נגמר',
    'כשהוא פוגע בביטחון של אחרים.',
  ], [marker(0, 'זכות'), marker(1, 'חובה', INK.green)])]);

  lesson('כששתי זכויות מתנגשות', 'זכויות האדם והאזרח', 10, 'approved', [page('lines', [
    'מה קורה כששתי זכויות מתנגשות?',
    'דוגמה: הפגנה ליד בית של שר',
    'חופש הביטוי ↔ הזכות לפרטיות',
    '',
    'בית המשפט מחפש איזון:',
    'מותר להפגין,',
    'אבל לא בלילה ולא ברמקולים.',
    '',
    'מילת המפתח: איזון',
  ], [ring(0.915, L(8), 0.075, 0.022, INK.yellow)])]);

  // the three powers, each watching the other two
  const top = [0.22, 0.2], left = [0.11, 0.38], right = [0.33, 0.38], r = 0.04;
  const join = (a, b) => { const d = Math.hypot(b[0] - a[0], b[1] - a[1]), ux = (b[0] - a[0]) / d, uy = (b[1] - a[1]) / d; return line(+(a[0] + ux * r).toFixed(4), +(a[1] + uy * r).toFixed(4), +(b[0] - ux * r).toFixed(4), +(b[1] - uy * r).toFixed(4), INK.white); };
  const c6 = lesson('הפרדת רשויות', 'הפרדת רשויות', 4, 'approved', [page('lines', [
    'הפרדת רשויות – שלוש רשויות:',
    'צהוב: מחוקקת – הכנסת',
    'ירוק: מבצעת – הממשלה',
    'סגול: שופטת – בתי המשפט',
    '',
    'למה מפרידים?',
    'כדי שלאף רשות לא יהיה יותר מדי כוח.',
    'כל רשות מפקחת על השתיים האחרות:',
    '"איזונים ובלמים"',
  ], [
    shape('circle', ...top, r, r, INK.yellow), shape('circle', ...left, r, r, INK.green), shape('circle', ...right, r, r, INK.lav),
    join(top, left), join(left, right), join(right, top),
  ])]);

  lesson('הכנסת', 'הכנסת והבחירות', 0, 'draft', [page('lines', [
    'הכנסת – בית המחוקקים',
    '120 חברי כנסת',
    'נבחרים פעם בארבע שנים',
    '',
    'התפקידים של הכנסת:',
    '• לחוקק חוקים',
    '• לפקח על הממשלה',
  ])]);

  const q = (text, a = '', self) => ({ id: id('q'), q: text, a, ...(self && { self }) });
  const sheet = (kind, title, from, d, status, questions, more = {}) => ({
    id: id('sh'), type: 'sheet', kind, subjectId: s.id, fromLesson: from ? from.id : null, title, image: null, questions,
    status, at: 0, createdAt: ago(d, 16), updatedAt: ago(d, status === 'saved' ? 20 : 17), ...more,
  });
  const hw1 = sheet('homework', 'שיעורי בית – מהי מדינה', c1, 27, 'saved', [
    q('מהם ארבעת הדברים שחייבים להיות כדי שתהיה מדינה?', 'טריטוריה, אוכלוסייה, שלטון וריבונות.', 'sure'),
    q('מה ההבדל בין עם למדינה?', 'עם הוא קבוצה עם זהות משותפת. מדינה צריכה גם שטח, שלטון וריבונות. אפשר להיות עם בלי מדינה.', 'sure'),
    q('תני דוגמה לעם שאין לו מדינה.', 'הכורדים.', 'unsure'),
  ]);
  const hw2 = sheet('homework', 'שיעורי בית – מגילת העצמאות', c2, 24, 'saved', [
    q('ציטטי משפט מהמגילה שמראה שהמדינה יהודית.', '"מדינת ישראל תהא פתוחה לעליה יהודית ולקיבוץ גלויות"', 'sure'),
    q('ציטטי משפט מהמגילה שמראה שהמדינה דמוקרטית.', '"תקיים שויון זכויות חברתי ומדיני גמור לכל אזרחיה בלי הבדל דת, גזע ומין"', 'sure'),
  ]);
  const hw3 = sheet('homework', 'שיעורי בית – זכויות', c4, 15, 'saved', [
    q('מה ההבדל בין זכות לחובה? תני דוגמה לכל אחת.', 'זכות זה מה שמגיע לי, כמו הזכות לשוויון. חובה זה מה שאני צריכה לעשות, כמו ללכת לבית הספר.', 'sure'),
    q('האם חופש הביטוי הוא בלי גבול? הסבירי.', 'לא. אסור להשתמש בו כדי לפגוע בביטחון של אחרים, למשל להסית לאלימות.', 'unsure'),
  ]);
  const hw4 = sheet('homework', 'שיעורי בית – הפרדת רשויות', c6, 3, 'open', [
    q('מהן שלוש הרשויות, ומה התפקיד של כל אחת?', 'מחוקקת – הכנסת, מחוקקת חוקים. מבצעת – הממשלה, מבצעת את החוקים. שופטת – בתי המשפט, שופטים לפי החוק.', 'sure'),
    q('למה חשוב שהרשויות יהיו נפרדות?'),
    q('תני דוגמה לפיקוח של רשות אחת על רשות אחרת.'),
  ]);
  const ex1 = sheet('exam', 'חזרה למבחן – מדינה, דמוקרטיה וזכויות', null, 7, 'open', [
    q('הסבירי את המושג ריבונות.', 'שהמדינה עצמאית ואף מדינה אחרת לא שולטת בה.', 'sure'),
    q('מהו שלטון החוק? תני דוגמה.', 'החוק חל על כולם, גם על ראש הממשלה.', 'sure'),
    q('הסבירי מה זה פלורליזם ולמה הוא חשוב בדמוקרטיה.'),
    q('קראי את הקטע ממגילת העצמאות וזהי בו ערך יהודי וערך דמוקרטי.'),
  ]);
  const ex2 = sheet('exam', 'מבחן לתרגול – מדינה וזכויות', null, 2, 'saved', [
    { ...q('מה ההבדל בין עם למדינה?', 'עם זו זהות משותפת. מדינה צריכה גם שטח, שלטון וריבונות.', 'sure'), src: hw1.id },
    { ...q('ציטטי משפט מהמגילה שמראה שהמדינה דמוקרטית.', '"שויון זכויות... בלי הבדל דת, גזע ומין"', 'sure'), src: hw2.id },
    { ...q('האם חופש הביטוי הוא בלי גבול? הסבירי.', 'לא, אסור לפגוע בביטחון של אחרים.', 'unsure'), src: hw3.id },
  ], { sample: true, helps: true });
  items.push(hw1, hw2, hw3, hw4, ex1, ex2);

  s.glossary = [
    ['ריבונות', 'עצמאות של מדינה: היא קובעת לעצמה, ואף אחד מבחוץ לא שולט בה.', 'ישראל קיבלה ריבונות ב־1948.', c1, 27],
    ['לאום', 'קבוצה של אנשים עם זהות משותפת: היסטוריה, שפה ותרבות.', 'העם היהודי הוא לאום.', c1, 26],
    ['דמוקרטיה', 'שלטון העם: האזרחים בוחרים את מי שמנהל את המדינה.', 'בישראל יש בחירות לכנסת.', c3, 20],
    ['פלורליזם', 'כשיש בחברה הרבה דעות ודרכי חיים, ומכבדים את כולן.', 'בכנסת יש מפלגות עם דעות שונות.', c3, 19],
    ['סובלנות', 'לכבד ולשמוע גם מי שחושב אחרת ממני.', 'בדיון בכיתה הקשבנו לכל הדעות.', c3, 19],
    ['זכות', 'משהו שמגיע לכל אדם, ואסור לקחת ממנו.', 'הזכות לשוויון.', c4, 15],
    ['חובה', 'משהו שאדם צריך לעשות לפי החוק.', 'חובת לימוד עד גיל 18.', c4, 15],
    ['רשות', 'גוף של המדינה עם תפקיד משלו.', 'הכנסת היא הרשות המחוקקת.', c6, 4],
  ].map(([word, text, example, l, d]) => ({ word, text, example, lesson: l.name, at: ago(d, 19) }));
  s.sources = [
    { title: 'הפרדת רשויות', url: 'https://he.wikipedia.org/wiki/%D7%94%D7%A4%D7%A8%D7%93%D7%AA_%D7%A8%D7%A9%D7%95%D7%99%D7%95%D7%AA', src: 'ויקיפדיה', text: 'חלוקת השלטון לשלוש רשויות – מחוקקת, מבצעת ושופטת – כדי שאף אחת מהן לא תרכז יותר מדי כוח.', topic: 'הפרדת רשויות', at: ago(4, 19) },
    { title: 'מגילת העצמאות', url: 'https://he.wikipedia.org/wiki/%D7%9E%D7%92%D7%99%D7%9C%D7%AA_%D7%94%D7%A2%D7%A6%D7%9E%D7%90%D7%95%D7%AA', src: 'ויקיפדיה', text: 'ההכרזה על הקמת מדינת ישראל, שנקראה בתל אביב ב־14 במאי 1948.', topic: 'מדינה יהודית ודמוקרטית', at: ago(23, 20) },
    { title: 'הסבר בסרטון – עקרונות הדמוקרטיה', url: 'https://www.youtube.com/results?search_query=%D7%A2%D7%A7%D7%A8%D7%95%D7%A0%D7%95%D7%AA%20%D7%94%D7%93%D7%9E%D7%95%D7%A7%D7%A8%D7%98%D7%99%D7%94%20%D7%94%D7%A1%D7%91%D7%A8&sp=EgIoAQ%253D%253D', src: 'YouTube', text: '', topic: 'עקרונות הדמוקרטיה', at: ago(19, 20) },
  ];
  return { s, lessons, items };
}

// ---------- laying it out ----------
// the student's settings: a name, a colour, a timetable, and nothing asking for attention
export function resetState() {
  const today = new Date().toDateString();
  const cells = {};
  [['0-1', 'demo-math'], ['0-2', 'demo-math'], ['1-3', 'demo-civ'], ['2-4', 'demo-math'], ['3-1', 'demo-math'], ['3-5', 'demo-civ'], ['4-2', 'demo-math'], ['4-6', 'demo-civ']]
    .forEach(([k, v]) => { cells[k] = v; });
  try {
    localStorage.setItem(KEY, JSON.stringify({
      prefs: { lastIn: today, lastBackup: Date.now() - 2 * DAY, backupNag: false, pencil: false },
      profile: { name: 'נועה', nick: '', color: '#7C3AED', photo: null, skipped: true, pin: null, look: null, accent: 'indigo', as: 'f' },
      setup: { answers: {}, idx: 0, done: {}, doneAt: {}, stuck: {}, t0: null },
      timetable: { cells },
    }));
  } catch (e) {}
}

// the notebooks, written in one go over whatever the last visit left
export async function seed() {
  n = 0;
  const a = maths(), b = await civics();
  await db.replaceAll({
    subjects: [a.s, b.s],
    lessons: [...a.lessons, ...b.lessons],
    items: [...a.items, ...b.items],
    audio: [],
  });
}

export const strip = () => `
  <div class="demo-strip" role="note">
    <span>${ICON.notebook}<b>קלסר לדוגמה</b><span class="demo-note">אפשר לנסות הכול. בכל פתיחה הקלסר חוזר להתחלה.</span></span>
    <button class="btn soft small" data-demo-reset>להתחיל מחדש</button>
  </div>`;
// starting over goes back to the front of the binder, laid out afresh
if (DEMO) document.addEventListener('click', e => { if (e.target.closest('[data-demo-reset]')) { location.hash = '#/'; location.reload(); } });
