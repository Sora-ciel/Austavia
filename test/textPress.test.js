import { test } from 'node:test';
import assert from 'node:assert/strict';

import { menuBelongsToText } from '../src/utils/textPress.js';

// Asked 2026-12-17, and wanted -- a bug report: "after focusing on a task, the
// text input area listens to double touch as if they were presses, activating
// the pop-up of the task settings. Check it to enable text select back. Also
// the text area when adding new task." On a phone, selecting words sends the
// same menu event a hold does; inside writing it is the writing's.

const at = matches => ({ closest: selector => (matches.some(m => selector.includes(m)) ? {} : null) });

test('a double tap in a task being written selects words, not the task settings', () => {
  assert.equal(menuBelongsToText(at(['[contenteditable="true"]'])), true);
});

test('a double tap in the new task field selects words, not the list menu', () => {
  assert.equal(menuBelongsToText(at(['input'])), true);
  assert.equal(menuBelongsToText(at(['textarea'])), true);
});

test('a hold on a task that is not being written still opens its settings', () => {
  assert.equal(menuBelongsToText(at([])), false);
  assert.equal(menuBelongsToText(null), false);
});
