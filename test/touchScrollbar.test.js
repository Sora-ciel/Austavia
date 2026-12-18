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
