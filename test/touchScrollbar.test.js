import { test } from 'node:test';
import assert from 'node:assert/strict';

import { thumbBox, scrollTopForDrag, MIN_THUMB_PX } from '../src/utils/touchScrollbar.js';

// Asked 2026-12-17, and wanted -- not an accident: "Playlist mode: make a
// minimum scrollbar length for you to be able to scroll on phone and have it
// for all modes all scrollbar work." On a phone, the system's own scrollbar
// cannot be held at all, and over a library of thousands of tracks it is a
// sliver; this is the handle that replaces it, in every scroller.

test('a scrollbar is never shorter than a finger can hold', () => {
  // 3000 tracks of 48px in a 600px list: in proportion it would be 2.5px.
  const box = thumbBox({ scrollTop: 0, scrollHeight: 144000, clientHeight: 600 });
  assert.equal(box.length, MIN_THUMB_PX);
  assert.ok(MIN_THUMB_PX >= 44, 'at least the size of a fingertip');
});

test('a short list keeps a scrollbar in proportion to what it shows', () => {
  const box = thumbBox({ scrollTop: 0, scrollHeight: 1200, clientHeight: 600 });
  assert.equal(box.length, 300);
});

test('the scrollbar sits at the top at the top, and at the bottom at the bottom', () => {
  const top = thumbBox({ scrollTop: 0, scrollHeight: 144000, clientHeight: 600 });
  const bottom = thumbBox({ scrollTop: 144000 - 600, scrollHeight: 144000, clientHeight: 600 });
  assert.equal(top.offset, 0);
  assert.equal(bottom.offset, 600 - MIN_THUMB_PX);
});

test('nothing to scroll, no scrollbar', () => {
  assert.equal(thumbBox({ scrollTop: 0, scrollHeight: 600, clientHeight: 600 }), null);
});

test('dragging the scrollbar to the bottom reaches the end of the whole list', () => {
  const scrollHeight = 144000, clientHeight = 600;
  const travel = clientHeight - MIN_THUMB_PX;
  assert.equal(scrollTopForDrag({ startScrollTop: 0, dy: travel, scrollHeight, clientHeight }), scrollHeight - clientHeight);
  assert.equal(scrollTopForDrag({ startScrollTop: 0, dy: travel / 2, scrollHeight, clientHeight }), (scrollHeight - clientHeight) / 2);
});

test('dragging past either end stops at the end', () => {
  const args = { scrollHeight: 144000, clientHeight: 600 };
  assert.equal(scrollTopForDrag({ ...args, startScrollTop: 100, dy: -5000 }), 0);
  assert.equal(scrollTopForDrag({ ...args, startScrollTop: 100, dy: 5000 }), 144000 - 600);
});

// Reported 2026-12-19 on b1, with a 4000-line list: "it stutters and takes a
// long time going where your thumb went." A phone reports finger moves faster
// than it draws, and each one moved the list on its own. The deciding is not
// the doing (CLAUDE.md): this drives the installed handle itself.
import { installTouchScrollbar } from '../src/utils/touchScrollbar.js';

function fakePage() {
  const listeners = {};
  const on = (type, fn) => { (listeners[type] ||= []).push(fn); };
  const off = (type, fn) => { listeners[type] = (listeners[type] || []).filter(f => f !== fn); };
  const frames = [];
  const writes = [];
  const handleListeners = {};
  const handle = {
    className: '', style: { setProperty() {}, removeProperty() {} },
    classList: { add() {}, remove() {}, contains: () => false },
    setAttribute() {}, remove() {}, setPointerCapture() {},
    addEventListener: (type, fn) => { handleListeners[type] = fn; }
  };
  let scrollTop = 0;
  const list = {
    nodeType: 1, isConnected: true, scrollHeight: 192000, clientHeight: 600,
    get scrollTop() { return scrollTop; },
    set scrollTop(v) { scrollTop = v; writes.push(v); },
    getBoundingClientRect: () => ({ top: 0, right: 375 })
  };
  const view = {
    matchMedia: () => ({ matches: true }),
    getComputedStyle: () => ({ overflowY: 'auto', getPropertyValue: () => '' }),
    requestAnimationFrame: fn => { frames.push(fn); return frames.length; },
    cancelAnimationFrame: () => {},
    setTimeout: () => 1, clearTimeout: () => {},
    addEventListener: on, removeEventListener: off, innerWidth: 375
  };
  const doc = {
    defaultView: view,
    documentElement: { classList: { add() {}, remove() {} } },
    body: { appendChild() {} },
    createElement: () => handle,
    addEventListener: on, removeEventListener: off
  };
  return { doc, list, listeners, handleListeners, frames, writes, runFrame: () => frames.splice(0).forEach(fn => fn()) };
}

test('dragging the scrollbar moves a long list once a frame, to where the finger is then', () => {
  const page = fakePage();
  installTouchScrollbar(page.doc);
  for (const fn of page.listeners.scroll) fn({ target: page.list });
  const e = y => ({ clientY: y, pointerId: 1, preventDefault() {}, stopPropagation() {} });
  page.handleListeners.pointerdown(e(10));
  for (let y = 20; y <= 300; y += 20) page.handleListeners.pointermove(e(y));
  assert.equal(page.writes.length, 0, 'nothing moved between frames');
  page.runFrame();
  assert.equal(page.writes.length, 1, 'one move for the whole frame');
  const travel = 600 - 48;
  assert.equal(Math.round(page.writes[0]), Math.round(290 * (192000 - 600) / travel), 'to where the finger was last');
});

test('lifting the finger lands the list where it was let go', () => {
  const page = fakePage();
  installTouchScrollbar(page.doc);
  for (const fn of page.listeners.scroll) fn({ target: page.list });
  const e = y => ({ clientY: y, pointerId: 1, preventDefault() {}, stopPropagation() {} });
  page.handleListeners.pointerdown(e(0));
  page.handleListeners.pointermove(e(100));
  page.handleListeners.pointerup(e(100));
  assert.equal(page.writes.length, 1);
});
