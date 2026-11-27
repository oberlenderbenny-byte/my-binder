// Every kind of page in the binder implements the same small interface, so the
// binder, read-aloud, exam prep and (later) the language model can treat them alike:
//
//   create()                     → initial state for a new item
//   mount(el, item, { save })    → controller:
//       getState()               → current state (saved with the item)
//       setState(state)          → load a state
//       readAloud()              → read the page out loud
//       check?(), showAnswer?()  → for pages with answers (worksheets, exams)
//       destroy?()
//   toText(item)                 → plain text of the page, for read-aloud, search and exam prep

import { ICON } from '../core/ui.js';
import * as notebook from './notebook.js';

export const TYPES = {
  notebook: { label: 'דף מחברת', icon: ICON.notebook, impl: notebook },
  worksheet: { label: 'דף עבודה', icon: ICON.worksheet, impl: null },
  homework: { label: 'תרגיל בית', icon: ICON.homework, impl: null },
  exam: { label: 'מבחן', icon: ICON.exam, impl: null },
};
