// Small app state (profile, preferences, setup progress) kept in localStorage.
// Binder content lives in IndexedDB (see db.js).

const KEY = 'lomda-v1';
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
  },
  profile: { name: '', nick: '', color: AVATAR_COLORS[0], photo: null, skipped: false, pin: null, look: null, accent: 'indigo' },
  setup: { answers: {}, idx: 0, done: {}, doneAt: {}, stuck: {}, t0: null },
};

const merge = (target, src) => { if (src) Object.keys(target).forEach(k => src[k] !== undefined && (target[k] = src[k])); };

export function load() {
  try {
    const s = JSON.parse(localStorage.getItem(KEY));
    if (s) { merge(state.prefs, s.prefs); merge(state.profile, s.profile); merge(state.setup, s.setup); }
    else {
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

export function save() {
  try { localStorage.setItem(KEY, JSON.stringify(state)); } catch (e) {}
}
