// A new version of the app waits for her work: for a recording to end, and for every save to be written.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { hold, busy } from '../src/core/db.js';

test('a recording holds the app until it ends, even when two overlap', () => {
  assert.equal(busy(), false);
  const a = hold(), b = hold();
  assert.equal(busy(), true);
  a();
  assert.equal(busy(), true);
  b();
  assert.equal(busy(), false);
  b();  // letting go twice changes nothing
  assert.equal(busy(), false);
});
