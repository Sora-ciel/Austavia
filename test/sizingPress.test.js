// Which presses put the picture size bar away.
//
// Asked 2026-12-09: pressing elsewhere ends sizing (like Done). Asked
// 2026-12-10: "closing or opening controls buttons shouldn't remove the size
// thing when sliding in multiple images" -- opening and closing the controls
// panel is not leaving the pictures, so the bar stays.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { pressEndsSizing } from '../src/utils/sizingPress.js';

// A stand-in element that sits inside the given containers.
function inside(...classes) {
  return { closest: sel => sel.split(',').some(s => classes.includes(s.trim().slice(1))) ? {} : null };
}

test('pressing on the canvas elsewhere puts the size bar away', () => {
  assert.equal(pressEndsSizing(inside('canvas')), true);
});

test('pressing the size bar itself keeps it', () => {
  assert.equal(pressEndsSizing(inside('picture-size-bar')), false);
});

test('opening or closing the controls keeps the size bar while sliding pictures in', () => {
  assert.equal(pressEndsSizing(inside('right-controls')), false);
});

test('a press with no element ends nothing it cannot see', () => {
  assert.equal(pressEndsSizing(null), true);
});
