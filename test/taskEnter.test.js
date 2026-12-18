import { test } from 'node:test';
import assert from 'node:assert/strict';

import { taskKey, linesToFit } from '../src/utils/taskEnter.js';

// Asked 2026-12-17, and wanted -- not an accident: "when rewriting a task or
// writing a new task (different places) I'm thinking of using shift+enter to
// make a new line and when pressing enter it enters the change instead of
// making a new line, so that it's consistent and you can get out of the task
// focus easily even with just the keyboard. For mobile I'm thinking of maybe
// adding a button that you would press [to] enter, to have that same
// behaviour, or else trying to get a new line would always get you out of the
// task."

const press = (key, more = {}) => ({ key, shiftKey: false, ctrlKey: false, metaKey: false, isComposing: false, ...more });

test('on a computer, Enter keeps what was written and leaves the task', () => {
  assert.equal(taskKey(press('Enter')), 'commit');
});

test('on a computer, Shift+Enter makes a new line in the task', () => {
  assert.equal(taskKey(press('Enter', { shiftKey: true })), null);
});

test('Escape leaves the task as it was', () => {
  assert.equal(taskKey(press('Escape')), 'cancel');
});

test('on a phone, Enter makes a new line, and the Done button keeps the task', () => {
  assert.equal(taskKey(press('Enter'), { touch: true }), null);
});

test('Ctrl+Enter still keeps the task, as before', () => {
  assert.equal(taskKey(press('Enter', { ctrlKey: true })), 'commit');
  assert.equal(taskKey(press('Enter', { ctrlKey: true }), { touch: true }), 'commit');
});

test('an Enter that finishes a word being composed (an accent, a Japanese word) only finishes the word', () => {
  assert.equal(taskKey(press('Enter', { isComposing: true })), null);
});

test('any other key is the writing\'s', () => {
  assert.equal(taskKey(press('a')), null);
});

test('a new task written over several lines grows to show them', () => {
  assert.equal(linesToFit('one'), 1);
  assert.equal(linesToFit('one\ntwo\nthree'), 3);
  assert.equal(linesToFit(''), 1);
});
