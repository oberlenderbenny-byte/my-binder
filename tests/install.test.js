// Which way this browser puts Owlik on the home screen.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { where } from '../src/modules/install.js';

const IPAD = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/26.0 Safari/605.1.15';
const IPAD_CHROME = 'Mozilla/5.0 (iPad; CPU OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) CriOS/131.0 Mobile/15E148 Safari/604.1';
const MAC_SAFARI = IPAD;
const MAC_CHROME = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36';
const FIREFOX = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64; rv:133.0) Gecko/20100101 Firefox/133.0';

test('Chrome or Edge that offers to install: one tap', () => {
  assert.equal(where(MAC_CHROME, 0, true), 'prompt');
});
test('Safari on the iPad (it says Macintosh, but has a touch screen): the drawn guide', () => {
  assert.equal(where(IPAD, 5, false), 'ios');
});
test('Chrome on the iPad: open Owlik in Safari', () => {
  assert.equal(where(IPAD_CHROME, 5, false), 'ios-other');
});
test('Safari on a Mac: File, Add to Dock', () => {
  assert.equal(where(MAC_SAFARI, 0, false), 'mac');
});
test('a browser that can\'t: nothing is offered', () => {
  assert.equal(where(FIREFOX, 0, false), 'none');
  assert.equal(where(MAC_CHROME, 0, false), 'none');
});
