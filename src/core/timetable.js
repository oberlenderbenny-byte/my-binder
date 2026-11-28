// The weekly timetable: the bell times, and which notebook is in each period. Kept in the app's
// state on the iPad (state.timetable), and used to open the right notebook when she opens the app.
//   periods: [['08:00', '08:45'], ...]   cells: { '1-3': subjectId }   (day 0 = Sunday, period from 1)

import { state, save } from './state.js';

export const DAYS = ['א׳', 'ב׳', 'ג׳', 'ד׳', 'ה׳', 'ו׳'];
// the notebook opens a few minutes before the bell, while she is getting her things out
const EARLY = 10;

export const mins = t => { const [h, m] = t.split(':').map(Number); return h * 60 + m; };
export const cellOf = (day, n) => state.timetable.cells[`${day}-${n}`] || null;
export function setCell(day, n, id) {
  const k = `${day}-${n}`;
  if (id) state.timetable.cells[k] = id; else delete state.timetable.cells[k];
  save();
}
export const isEmpty = () => !Object.keys(state.timetable.cells).length;

// the period going on now (or about to start), and the next one with a notebook in it
export function now(date = new Date()) {
  const day = date.getDay(), t = date.getHours() * 60 + date.getMinutes();
  if (day > 5) return null;
  const ps = state.timetable.periods;
  const i = ps.findIndex(([s, e]) => t >= mins(s) - EARLY && t < mins(e));
  if (i < 0 || !cellOf(day, i + 1)) return null;
  const j = ps.findIndex((p, k) => k > i && cellOf(day, k + 1));
  return {
    day, n: i + 1, id: cellOf(day, i + 1), end: ps[i][1],
    next: j < 0 ? null : { n: j + 1, id: cellOf(day, j + 1), start: ps[j][0] },
  };
}
