// Small app state (profile, preferences, setup progress) kept in localStorage.
// Binder content lives in IndexedDB (see db.js).

// the sample binder (the link with ?demo) keeps everything under names of its own, so on the same
// iPad it never sees or touches her real binder, and her binder never sees it
export const DEMO = typeof location !== 'undefined' && new URLSearchParams(location.search).has('demo');
export const KEY = DEMO ? 'lomda-demo-v1' : 'lomda-v1';
const OLD_KEY = 'ipad-setup-v1';

export const AVATAR_COLORS = ['#6366F1', '#7C3AED', '#EC4899', '#F43F5E', '#F59E0B', '#10B981', '#06B6D4', '#3B82F6'];
// the bright ones read better with a dark letter
export const AVATAR_INK = { '#F59E0B': '#0F172A', '#10B981': '#0F172A', '#06B6D4': '#0F172A' };

export const state = {
  prefs: {
    auto: true, rate: 0.9, lastBackup: null, lastIn: null,
    // languages, reading and writing (settings.js); size and space are the starting look of every notebook
    level: null, size: 1, space: 'normal', en: true, voice: true, pen: true,
    // parents and backup
    parentEmail: '', friday: false, sentAt: null, backupNag: true,
    // an Apple Pencil was used on this iPad: from then on a resting palm never draws, on any page
    pencil: false,
    // she closed the offer to put Owlik on the home screen (modules/install.js)
    installHide: false,
    // the look of the whole app: a white page with blue around it, or the dark one (profile.js)
    theme: 'light',
    // the "more tools" drawer: what is on the bar and how often each tool is used (core/tools.js)
    tools: null,
    // each pen's own colour and size: { pencil: { c, wi }, marker: { c, wi }, eraser: { wi } } (items/draw.js)
    ink: null,
    // the last practice result on each thing, to tell her when she improves (core/cheer.js)
    scores: null,
  },
  profile: { name: '', nick: '', color: AVATAR_COLORS[0], photo: null, skipped: false, pin: null, look: null, accent: 'indigo', as: 'f' },
  // as: how the app speaks to the student, 'f' (את) or 'm' (אתה); chosen on the profile page
  setup: { answers: {}, idx: 0, done: {}, doneAt: {}, stuck: {}, t0: null },
  // the weekly timetable (core/timetable.js): bell times, and the notebook in each period
  timetable: {
    periods: [['08:00', '08:45'], ['08:45', '09:30'], ['09:50', '10:35'], ['10:35', '11:20'], ['11:40', '12:25'], ['12:25', '13:10'], ['13:20', '14:05'], ['14:05', '14:50']],
    cells: {},
  },
};

const merge = (target, src) => { if (src) Object.keys(target).forEach(k => src[k] !== undefined && (target[k] = src[k])); };

export function load() {
  try {
    const s = JSON.parse(localStorage.getItem(KEY));
    if (s) { merge(state.prefs, s.prefs); merge(state.profile, s.profile); merge(state.setup, s.setup); merge(state.timetable, s.timetable); }
    else if (!DEMO) {
      // first run after the single-page version: carry its answers over
      const old = JSON.parse(localStorage.getItem(OLD_KEY));
      if (old) {
        merge(state.prefs, old);
        merge(state.profile, old.profile);
        merge(state.setup, old);
      }
    }
  } catch (e) {}
  if (!AVATAR_COLORS.includes(state.profile.color)) state.profile.color = AVATAR_COLORS[0];
}

// a failed save (storage full, private browsing) is reported to the app, which tells her
export function save() {
  try { localStorage.setItem(KEY, JSON.stringify(state)); return true; }
  catch (e) { window.dispatchEvent(new CustomEvent('save-failed', { detail: e })); return false; }
}
