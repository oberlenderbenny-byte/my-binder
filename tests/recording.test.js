// Recording the lesson: the clock she sees, and the format the iPad records in.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { clock, pickMime } from '../src/modules/binder/recording.js';

test('the clock reads minutes and seconds, and hours in a long recording', () => {
  assert.equal(clock(0), '0:00');
  assert.equal(clock(9_400), '0:09');
  assert.equal(clock(754_000), '12:34');
  assert.equal(clock(2_712_000), '45:12');
  assert.equal(clock(3_725_000), '1:02:05');
  assert.equal(clock(-5), '0:00');
});

test('Safari records mp4, other browsers webm, and an unknown browser its own default', () => {
  assert.equal(pickMime(t => t === 'audio/mp4'), 'audio/mp4');
  assert.equal(pickMime(t => t.startsWith('audio/webm')), 'audio/webm;codecs=opus');
  assert.equal(pickMime(() => false), '');
});
