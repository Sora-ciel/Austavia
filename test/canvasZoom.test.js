import { test } from 'node:test';
import assert from 'node:assert/strict';

import { scrollKeepingAnchor, zoomTargetAfterWheel, easedScale, wheelPixels } from '../src/utils/canvasZoom.js';

// Asked by Sora, 2026-12-09: "when i scroll in our out the canvas that it
// doesn't jump weirdly on the app basically have the zoom smooth and not
// weirdly buggy and jumpy". Wanted: Ctrl + wheel zooms smoothly, about the
// point under the pointer, and that point stays where it is.

test('zooming keeps the point under the pointer where it is', () => {
  // At zoom 1, scrolled to 200,100, the pointer at 300,150 is over board point 500,250.
  const { left, top } = scrollKeepingAnchor({ scrollLeft: 200, scrollTop: 100, anchorX: 300, anchorY: 150, from: 1, to: 2 });
  assert.equal((left + 300) / 2, 500);
  assert.equal((top + 150) / 2, 250);
});

test('zooming out at the top left does not go past the edge', () => {
  const { left, top } = scrollKeepingAnchor({ scrollLeft: 0, scrollTop: 0, anchorX: 10, anchorY: 10, from: 1, to: 0.5 });
  assert.deepEqual([left, top], [0, 0]);
});

test('a turn of the wheel glides to the new zoom rather than jumping there', () => {
  const target = zoomTargetAfterWheel(1, -100, { min: 0.2, max: 16 });
  assert.ok(target > 1);
  const step = easedScale(1, target);
  assert.ok(step > 1 && step < target, 'part of the way this frame');
  let s = 1;
  for (let i = 0; i < 40 && s !== target; i++) s = easedScale(s, target);
  assert.equal(s, target, 'and it arrives');
});

test('turns of the wheel in a row add up, and the zoom stays within its limits', () => {
  let t = 1;
  for (let i = 0; i < 100; i++) t = zoomTargetAfterWheel(t, -100, { min: 0.2, max: 16 });
  assert.equal(t, 16);
  for (let i = 0; i < 200; i++) t = zoomTargetAfterWheel(t, 100, { min: 0.2, max: 16 });
  assert.equal(t, 0.2);
});

test('a wheel that counts in lines zooms as much as one that counts in pixels', () => {
  assert.equal(wheelPixels({ deltaY: 3, deltaMode: 1 }), wheelPixels({ deltaY: 48, deltaMode: 0 }));
});
