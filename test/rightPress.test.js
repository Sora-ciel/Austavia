import { test } from 'node:test';
import assert from 'node:assert/strict';

import { onMenuEvent, onRightRelease } from '../src/utils/rightPress.js';

// Wanted, and asked about by Sora 2026-12-09 on the Linux app: "i feel like we
// had a control button and right l click button behaviour to roam easily in
// the canvas mode did that disappear?" Holding the right button and dragging
// roams the Canvas; a right-click without moving opens a block's menu.
//
// On Linux the menu event comes the moment the button is pressed (on Windows,
// when it is let go), and treating it as the end of the press stopped every
// roam before it began.

test('on Linux, holding the right button and dragging still roams the Canvas', () => {
  assert.equal(onMenuEvent({ pressed: true, panned: false }), 'later', 'the menu waits for the release');
  assert.equal(onRightRelease({ menuWaiting: true, panned: true }), 'nothing', 'a roam opens no menu');
});

test('on Linux, a right-click without moving still opens the menu, once let go', () => {
  assert.equal(onMenuEvent({ pressed: true, panned: false }), 'later');
  assert.equal(onRightRelease({ menuWaiting: true, panned: false }), 'open');
});

test('on Windows the menu event comes after the release: it opens at once, unless it was a roam', () => {
  assert.equal(onMenuEvent({ pressed: false, panned: false }), 'open');
  assert.equal(onMenuEvent({ pressed: false, panned: true }), 'nothing');
  assert.equal(onRightRelease({ menuWaiting: false, panned: false }), 'nothing');
});
