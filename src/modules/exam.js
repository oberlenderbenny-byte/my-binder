// Exam prep: will gather items from the binder into practice and sample exams.

import { sayLine } from '../core/ui.js';

export function render(main) {
  main.innerHTML = `
    <section class="panel">
      <h1>הכנה למבחן</h1>
      ${sayLine('כאן תוכלי לבחור שיעורים מהקלסר, לצלם דפי תרגול וסיכומים, ולקבל תרגילים ומבחן לדוגמה.', 'p', 'why')}
      ${sayLine('החלק הזה עוד בבנייה.', 'p', 'empty')}
    </section>`;
}
