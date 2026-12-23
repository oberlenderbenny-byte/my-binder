// Text taken from a PDF: pdf.js gives a line's pieces left to right; a Hebrew line must read from the right.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { pageText, isPdf } from '../src/core/pdf.js';

const at = (str, x, y = 600, dir = /[\u0590-\u05FF]/.test(str) ? 'rtl' : 'ltr') => ({ str, dir, transform: [1, 0, 0, 1, x, y] });

test('a Hebrew line with numbers reads in its own order', () => {
  // as Chrome writes "שאלה 1: חשבו את 12 כפול 7." and pdf.js hands it back
  const items = [at('דף עבודה בחשבון', 258, 718), at('.7', 319), at(' ', 338), at('כפול', 344), at(' ', 381), at('12', 388), at(' ', 412),
    at(': חשבו את', 418, 600, 'rtl'), at('1', 509), at(' ', 521), at('שאלה', 527)];
  assert.equal(pageText(items), 'דף עבודה בחשבון\nשאלה 1: חשבו את 12 כפול 7.');
});

test('an English line keeps its order', () => {
  assert.equal(pageText([at('Question 1:', 50), at(' ', 140), at('what is 12 times 7?', 148)]), 'Question 1: what is 12 times 7?');
});

test('a scanned PDF, with no text worth reading, gives none', () => {
  assert.equal(pageText([at('3', 50), at('א', 80)]), null);
  assert.equal(pageText([]), null);
});

test('a PDF is known by its type or its name', () => {
  assert.ok(isPdf({ type: 'application/pdf', name: 'x' }));
  assert.ok(isPdf({ type: '', name: 'דף עבודה.PDF' }));
  assert.ok(!isPdf({ type: 'image/jpeg', name: 'a.jpg' }));
});
