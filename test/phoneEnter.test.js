import { test } from 'node:test';
import assert from 'node:assert/strict';

import { enterFromInput } from '../src/utils/phoneEnter.js';

// Reported 2026-12-24: "changing new line on phone in single note mode seems
// to just ... divide all the lines width". A phone keyboard's Enter arrives
// as an input, not a key, and the browser carried it out by copying the
// line's writing inside the same line: the copies shared its width. So the
// line editor takes that input and runs its own Enter, as a key would.

test('a new line from a phone keyboard is Enter', () => {
  assert.equal(enterFromInput({ inputType: 'insertParagraph' }), 'Enter');
});

test('a line break from a phone keyboard is Shift+Enter, as on a computer', () => {
  assert.equal(enterFromInput({ inputType: 'insertLineBreak' }), 'Shift-Enter');
});

test('a keyboard that types the new line as text is Enter too', () => {
  assert.equal(enterFromInput({ inputType: 'insertText', data: '\n' }), 'Enter');
  assert.equal(enterFromInput({ inputType: 'insertText', data: '\r\n' }), 'Enter');
});

test('anything else typed is left to the editor', () => {
  assert.equal(enterFromInput({ inputType: 'insertText', data: 'a' }), null);
  assert.equal(enterFromInput({ inputType: 'insertCompositionText', data: '\n' }), null);
  assert.equal(enterFromInput({ inputType: 'deleteContentBackward' }), null);
});

test('one the browser will not let us take is left alone', () => {
  assert.equal(enterFromInput({ inputType: 'insertParagraph', cancelable: false }), null);
});
