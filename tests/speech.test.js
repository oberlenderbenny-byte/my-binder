// How good the iPad's voice is, as the setup screen reports it.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { voiceQuality, hasHebrew, onlyBasicHebrew } from '../src/core/speech.js';

const v = (lang, voiceURI, name = '') => ({ lang, voiceURI, name });

test('before the voices load, nothing is claimed', () => {
  setVoices([]);
  assert.equal(voiceQuality('he'), 'unknown');
  assert.equal(hasHebrew(), false);
});

test('only the basic Hebrew voice', () => {
  setVoices([v('he-IL', 'com.apple.voice.compact.he-IL.Carmit'), v('en-US', 'com.apple.voice.premium.en-US.Zoe')]);
  assert.equal(voiceQuality('he'), 'basic');
  assert.equal(onlyBasicHebrew(), true);
  assert.equal(voiceQuality('en'), 'good');
});

test('an enhanced or premium Hebrew voice is good', () => {
  setVoices([v('he-IL', 'com.apple.voice.compact.he-IL.Carmit'), v('he-IL', 'com.apple.voice.enhanced.he-IL.Carmit')]);
  assert.equal(voiceQuality('he'), 'good');
  assert.equal(onlyBasicHebrew(), false);
  setVoices([v('he-IL', 'x', 'כרמית (משופר)')]);
  assert.equal(voiceQuality('he'), 'good');
});

test('no Hebrew voice at all', () => {
  setVoices([v('en-US', 'com.apple.voice.compact.en-US.Samantha')]);
  assert.equal(voiceQuality('he'), 'none');
  assert.equal(hasHebrew(), false);
});

test('a browser that doesn\'t name the quality is not guessed', () => {
  setVoices([v('he-IL', 'Google עברית')]);
  assert.equal(voiceQuality('he'), 'unknown');
  assert.equal(onlyBasicHebrew(), false);
});
