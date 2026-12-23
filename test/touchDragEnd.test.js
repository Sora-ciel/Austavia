import { test } from 'node:test';
import assert from 'node:assert/strict';

import { whenTouchLifts } from '../src/utils/touchDragEnd.js';

// Asked 2026-12-23: "fix changing the position in simplenote mode of a block
// not doing it when removing the touch. sometimes it just doesn't swap it
// stays selected". The card a finger carries is often rebuilt mid-gesture (a
// save or a sync bumps every block's version, and the list is keyed by it),
// and the touch's own end then goes to a card that no longer exists. So the
// lift is also heard on the window, which a pointer event reaches whatever
// happened to the card.

function lift(win, type = 'pointerup', pointerType = 'touch') {
  const event = new Event(type);
  event.pointerType = pointerType;
  win.dispatchEvent(event);
}

test('a carried card is put down when the finger lifts, even if the card it started on was rebuilt', () => {
  const win = new EventTarget();
  const ends = [];
  whenTouchLifts(win, end => ends.push(end));
  lift(win);
  assert.deepEqual(ends, [{ cancelled: false }]);
});

// Measured 2026-12-23 in Chromium: when the card under the finger is taken
// out of the page, the browser cancels the pointer -- no pointerup ever comes.
// So the cancel is the very case to hear, told apart from a lift so the card
// is only put down when it already had somewhere to go.
test('a card rebuilt under the finger is heard as a cancel, told apart from a lift', () => {
  const win = new EventTarget();
  const ends = [];
  whenTouchLifts(win, end => ends.push(end));
  lift(win, 'pointercancel');
  assert.deepEqual(ends, [{ cancelled: true }]);
});

test('it is heard once, and not again for the next touch', () => {
  const win = new EventTarget();
  let count = 0;
  whenTouchLifts(win, () => count++);
  lift(win);
  lift(win);
  assert.equal(count, 1);
});

test('a mouse button let go is not a finger lifting', () => {
  const win = new EventTarget();
  let count = 0;
  whenTouchLifts(win, () => count++);
  lift(win, 'pointerup', 'mouse');
  assert.equal(count, 0);
});

test('stopping it before the lift means nothing is heard', () => {
  const win = new EventTarget();
  let count = 0;
  const stop = whenTouchLifts(win, () => count++);
  stop();
  lift(win);
  assert.equal(count, 0);
});
