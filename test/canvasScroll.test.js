// Asked 2026-12-12, on staging b23 (Linux): "the scrolling is jumpy. can we
// have it not being jumpy". Where the Canvas takes the wheel itself (one axis
// to scroll, or a block refused it), each notch moved the view at once by a
// whole notch; now it glides there, as the zoom does (utils/canvasZoom.js).

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { scrollTargetAfterWheel, glidedScroll } from '../src/utils/canvasScroll.js';

test('a wheel notch on the Canvas glides there instead of jumping', () => {
  const next = glidedScroll(0, 100);
  assert.ok(next > 0 && next < 100, `moved part of the way: ${next}`);
});

test('the glide arrives exactly, and does not creep for ever', () => {
  let at = 0;
  for (let frame = 0; frame < 60 && at !== 100; frame++) at = glidedScroll(at, 100);
  assert.equal(at, 100);
});

test('the glide is over in a fraction of a second', () => {
  let at = 0, frames = 0;
  while (at !== 300 && frames < 100) { at = glidedScroll(at, 300); frames++; }
  assert.ok(frames <= 20, `${frames} frames`);
});

test('notches turned quickly add up, rather than each starting from where the glide is', () => {
  const afterOne = scrollTargetAfterWheel(100, 100, { max: 5000 });
  assert.equal(scrollTargetAfterWheel(afterOne, 100, { max: 5000 }), 300);
});

test('the glide never heads past either end of the Canvas', () => {
  assert.equal(scrollTargetAfterWheel(4950, 100, { max: 5000 }), 5000);
  assert.equal(scrollTargetAfterWheel(30, -100, { max: 5000 }), 0);
});

test('going up glides up', () => {
  const next = glidedScroll(500, 400);
  assert.ok(next < 500 && next > 400);
});
