// Names and text she types are shown inside HTML, so they are escaped first.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { esc, callMe } from '../src/core/ui.js';
import { state } from '../src/core/state.js';

test('the five HTML characters are escaped', () => {
  assert.equal(esc(`<img src=x onerror="a('b')">&`), '&lt;img src=x onerror=&quot;a(&#39;b&#39;)&quot;&gt;&amp;');
});

test('empty values become empty text', () => {
  assert.equal(esc(null), '');
  assert.equal(esc(undefined), '');
  assert.equal(esc(0), '0');
});

test('she is called by her nickname, else her name, escaped', () => {
  state.profile.name = 'אלי'; state.profile.nick = '';
  assert.equal(callMe(), 'אלי');
  state.profile.nick = '  <b>אלי</b> ';
  assert.equal(callMe(), '&lt;b&gt;אלי&lt;/b&gt;');
});
