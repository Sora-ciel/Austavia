import { test } from 'node:test';
import assert from 'node:assert/strict';

import { isDismissTap, installPopupTapGuard, POPUP_ATTRIBUTE } from '../src/utils/popupTap.js';
import { LONG_PRESS_MS } from '../src/utils/longPress.js';

// Asked 2026-12-23, and wanted -- not an accident: "to get out of menu modes
// or settings pop up, we'll have the touch outside of it to close them not
// focus or do the thing inside of the modes. it will just serve at removing
// the mode ... because else the keyboard will show instantly every time and
// it's annoying. but it doesn't include long press and pc clicks." Then:
// "swipes stay the same, do all the pop ups".

const tap = { pointerType: 'touch', popupOpen: true, inPopup: false, onBar: false, duration: 120, moved: false };

test('a tap outside an open pop-up only closes it', () => {
  assert.equal(isDismissTap(tap), true);
});

test('a tap inside the pop-up does what it says', () => {
  assert.equal(isDismissTap({ ...tap, inPopup: true }), false);
});

test('a tap on the bar still reaches its button', () => {
  assert.equal(isDismissTap({ ...tap, onBar: true }), false);
});

test('with no pop-up open, a tap is an ordinary tap', () => {
  assert.equal(isDismissTap({ ...tap, popupOpen: false }), false);
});

test('a long press outside a pop-up is left as it is', () => {
  assert.equal(isDismissTap({ ...tap, duration: LONG_PRESS_MS }), false);
});

test('a swipe outside a pop-up is left as it is', () => {
  assert.equal(isDismissTap({ ...tap, moved: true }), false);
});

test('a click with a mouse is left as it is', () => {
  assert.equal(isDismissTap({ ...tap, pointerType: 'mouse' }), false);
});

// The deciding is not the doing (CLAUDE.md): what makes the tap do nothing is
// cancelling the finger's lift, which is what the browser turns into a click
// and a focus -- and the keyboard.
function fakePage({ popupOpen = true } = {}) {
  const listeners = {};
  const dispatched = [];
  const popup = { [POPUP_ATTRIBUTE]: true };
  const note = { closest: sel => (sel.includes(POPUP_ATTRIBUTE) || sel.includes('.controls') ? null : note) };
  const inside = { closest: sel => (sel.includes(POPUP_ATTRIBUTE) ? popup : null) };
  const view = {
    addEventListener: (type, fn) => { (listeners[type] ||= []).push(fn); },
    removeEventListener() {}
  };
  const doc = {
    defaultView: view,
    documentElement: { dispatchEvent: e => dispatched.push(e.type) },
    querySelectorAll: sel => (sel.includes(POPUP_ATTRIBUTE) ? [{ getClientRects: () => [] }, ...(popupOpen ? [{ getClientRects: () => [1] }] : [])] : [])
  };
  let t = 0;
  const fire = (type, event) => { for (const fn of listeners[type] || []) fn(event); };
  const lift = target => {
    let prevented = false;
    let stopped = false;
    const end = { target, preventDefault() { prevented = true; }, stopPropagation() { stopped = true; }, cancelable: true };
    fire('touchend', end);
    return { prevented, stopped };
  };
  const press = (target, { ms = 100, dx = 0 } = {}) => {
    t = 1000;
    fire('pointerdown', { pointerType: 'touch', target, clientX: 10, clientY: 10 });
    if (dx) fire('pointermove', { pointerType: 'touch', clientX: 10 + dx, clientY: 10 });
    t += ms;
    fire('pointerup', { pointerType: 'touch', target, clientX: 10 + dx, clientY: 10 });
    return lift(target);
  };
  installPopupTapGuard(doc, { now: () => t, MouseEvent: class { constructor(type) { this.type = type; } } });
  return { press, note, inside, dispatched };
}

test('the tap that closes a pop-up never reaches the note under it, so no keyboard opens', () => {
  const page = fakePage();
  const { prevented, stopped } = page.press(page.note);
  assert.equal(prevented, true, 'the lift is cancelled: no click, no focus');
  assert.equal(stopped, true);
  assert.deepEqual(page.dispatched, ['click'], 'the pop-ups that close on a click are told it was outside');
});

test('a tap inside the pop-up goes through untouched', () => {
  const page = fakePage();
  assert.equal(page.press(page.inside).prevented, false);
  assert.deepEqual(page.dispatched, []);
});

test('a swipe and a long press outside go through untouched', () => {
  const page = fakePage();
  assert.equal(page.press(page.note, { dx: 40 }).prevented, false);
  assert.equal(page.press(page.note, { ms: LONG_PRESS_MS + 50 }).prevented, false);
});

test('with no pop-up open, nothing is cancelled', () => {
  const page = fakePage({ popupOpen: false });
  assert.equal(page.press(page.note).prevented, false);
});
