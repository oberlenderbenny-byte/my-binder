// Drawn pictures of the iPad Settings screens for the setup steps.
// Each screen shows only what she has to find: the other rows are grey bars, so there is one word
// to read, and it is marked. A step that crosses several screens shows them in a row, right to left.
//   screen: { t: title, b: back, row: label | [labels], k: kind, c: icon colour, at: row position, also: [plain rows] }
//   kind: nav (tap and go in), toggle (should be green), check (pick it), down (download), slider, link

const C = { blue: '#0A84FF', grey: '#8E8E93', purple: '#5E5CE6', teal: '#30B0C7', none: '' };
const DO = { nav: 'לחצי כאן', toggle: 'להדליק', check: 'לבחור', down: 'להוריד', slider: 'להזיז', link: 'לחצי כאן' };

// the screens most steps pass through
const root = (row, c = 'blue') => ({ t: 'הגדרות', row, c, at: row === 'כללי' ? 1 : row === 'ריכוז' ? 3 : 2 });
const ax = (row, at = 2) => ({ t: 'נגישות', b: 'הגדרות', row, c: 'blue', at });
const spoken = (row, k = 'nav', at = 1) => ({ t: 'תוכן מוקרא', b: 'נגישות', row, k, at });
const general = (row, at = 2) => ({ t: 'כללי', b: 'הגדרות', row, c: 'grey', at });
const kb = (row, k = 'nav', at = 1) => ({ t: 'מקלדת', b: 'כללי', row, k, at });

export const SHOTS = {
  'voice-he:0': [root('נגישות'), ax('תוכן מוקרא', 3)],
  'voice-he:1': [spoken('קולות', 'nav', 2), { t: 'קולות', b: 'תוכן מוקרא', row: 'עברית', at: 1 }],
  'voice-he:2': [{ t: 'עברית', b: 'קולות', row: 'כרמית (משופר)', k: 'down', at: 1, also: ['כרמית'] }],
  'voice-he:3': [spoken('קצב דיבור', 'slider', 3)],
  'speak-sel:0': [root('נגישות'), ax('תוכן מוקרא', 3)],
  'speak-sel:1': [spoken('הקראת בחירה', 'toggle', 0)],
  'speak-screen:0': [root('נגישות'), ax('תוכן מוקרא', 3)],
  'speak-screen:1': [spoken('הקראת מסך', 'toggle', 1)],
  'highlight:0': [root('נגישות'), ax('תוכן מוקרא', 3), spoken('הדגשת תוכן', 'nav', 2)],
  'highlight:1': [{ t: 'הדגשת תוכן', b: 'תוכן מוקרא', row: 'הדגשת תוכן', k: 'toggle', at: 0 },
                  { t: 'הדגשת תוכן', b: 'תוכן מוקרא', row: 'מילים ומשפטים', k: 'check', at: 2, also: ['מילים', 'משפטים'] }],
  'text-size:0': [root('נגישות'), ax('תצוגה וגודל טקסט', 2)],
  'text-size:1': [{ t: 'תצוגה וגודל טקסט', b: 'נגישות', row: 'טקסט מודגש', k: 'toggle', at: 0 }],
  'text-size:2': [{ t: 'תצוגה וגודל טקסט', b: 'נגישות', row: 'טקסט גדול יותר', at: 1 },
                  { t: 'טקסט גדול יותר', b: 'תצוגה', row: 'גודל הטקסט', k: 'slider', at: 2 }],
  'ax-reader:0': [root('כללי', 'grey'), general('עדכון תוכנה', 1)],
  'ax-reader:1': [root('נגישות'), ax('קורא נגישות', 4)],
  'ax-reader:3': [ax('קיצור נגישות', 5), { t: 'קיצור נגישות', b: 'נגישות', row: 'קורא נגישות', k: 'check', at: 2 }],
  'dictation:0': [root('כללי', 'grey'), general('מקלדת', 3)],
  'dictation:1': [kb('הכתבה', 'toggle', 3)],
  'dictation:2': [kb('שפות הכתבה', 'nav', 4), { t: 'שפות הכתבה', b: 'מקלדת', row: 'עברית', k: 'check', at: 1 }],
  'spell:0': [root('כללי', 'grey'), general('מקלדת', 3)],
  'spell:1': [kb(['תיקון אוטומטי', 'בדיקת איות', 'טקסט חזוי'], 'toggle', 1)],
  'typing-fb:0': [root('נגישות'), ax('תוכן מוקרא', 3), spoken('משוב הקלדה', 'nav', 3)],
  'typing-fb:1': [{ t: 'משוב הקלדה', b: 'תוכן מוקרא', row: 'הקראת מילים', k: 'toggle', at: 2 }],
  'keyboards:0': [root('כללי', 'grey'), general('מקלדת', 3), kb('מקלדות', 'nav', 0)],
  'keyboards:1': [{ t: 'מקלדות', b: 'מקלדת', row: 'הוספת מקלדת חדשה', k: 'link', at: 2, also: ['עברית', 'אנגלית'] }],
  'voice-en:0': [spoken('קולות', 'nav', 2), { t: 'קולות', b: 'תוכן מוקרא', row: 'אנגלית', at: 0 }],
  'voice-en:1': [spoken('זיהוי שפות', 'toggle', 2)],
  'bg-sounds:0': [root('נגישות'), ax('שמע וחזותי', 5), { t: 'שמע וחזותי', b: 'נגישות', row: 'צלילי רקע', at: 1 }],
  'bg-sounds:1': [{ t: 'צלילי רקע', b: 'שמע וחזותי', row: 'צלילי רקע', k: 'toggle', at: 0 }],
  'focus:0': [root('ריכוז', 'purple')],
  'focus:1': [{ t: 'ריכוז', b: 'הגדרות', row: '+ מצב חדש', k: 'link', at: 3 }],
};

const ROWS = 6;
const end = k => k === 'toggle' ? '<i class="ios-sw on"></i>'
  : k === 'check' ? '<i class="ios-tick">✓</i>'
  : k === 'down' ? '<i class="ios-down">↓</i>'
  : k === 'link' || k === 'slider' ? '' : '<i class="ios-chev">‹</i>';

function screen(s) {
  const marks = [].concat(s.row), k = s.k || 'nav', also = s.also || [];
  const rows = [];
  let a = 0;
  for (let i = 0; i < ROWS; i++) {
    if (i >= s.at && i < s.at + marks.length) {
      const label = marks[i - s.at], tag = i === s.at ? `<span class="ios-tap">${DO[k]}</span>` : '';
      rows.push(k === 'slider'
        ? `<div class="ios-row mark slider"><span>${label}</span><span class="ios-slide" dir="ltr"><i></i><b></b></span>${tag}</div>`
        : `<div class="ios-row mark ${k === 'link' ? 'link' : ''}">${s.c ? `<i class="ios-ico" style="background:${C[s.c]}"></i>` : ''}<span>${label}</span>${end(k)}${tag}</div>`);
    } else if (a < also.length && i < s.at) {
      rows.push(`<div class="ios-row known"><span>${also[a++]}</span></div>`);
    } else rows.push(`<div class="ios-row">${s.c ? '<i class="ios-ico"></i>' : ''}<span class="ios-bar"></span></div>`);
  }
  return `<figure class="ios-shot" role="img" aria-label="מסך ${s.t}: ${marks.join(', ')}">
    <div class="ios-top">${s.b ? `<span class="ios-back">› ${s.b}</span>` : ''}<b>${s.t}</b></div>
    <div class="ios-list">${rows.join('')}</div>
  </figure>`;
}

// the pictures for one step, or nothing when the step happens outside Settings
export const shots = (id, i) => {
  const list = SHOTS[`${id}:${i}`];
  return list ? `<div class="ios-strip">${list.map(screen).join('<span class="ios-then" aria-hidden="true">←</span>')}</div>` : '';
};
