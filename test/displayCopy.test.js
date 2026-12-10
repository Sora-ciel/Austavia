// Pictures shown at the size they are drawn, not the size they were taken.
//
// Reported 2026-12-10: with many pictures on the Canvas, pictures flashed out
// while scrolling, in the Linux app only (the browser is smooth), and one
// picture more or less turned it on or off. None of WebKit's drawing settings
// changed it (DMABUF, compositing, Wayland, CPU rendering), so the Canvas
// shows a copy sized to how big each picture is drawn. Sora's worry, the same
// day: "if we put smaller pictures when people zoom they would have a lower
// quality image from the base one" -- so zooming in asks for a bigger copy,
// up to the original itself, and the original is what opens full screen.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { copyWidthFor, copyStillServes } from '../src/utils/displayCopy.js';

test('a big photo drawn small is shown from a copy about the size it is drawn', () => {
  const w = copyWidthFor({ naturalWidth: 4000, drawnWidth: 300, scale: 1, pixelRatio: 1 });
  assert.ok(w >= 300 && w < 600, `got ${w}`);
});

test('the copy is sharp on a high-density screen', () => {
  const w = copyWidthFor({ naturalWidth: 4000, drawnWidth: 300, scale: 1, pixelRatio: 2 });
  assert.ok(w >= 600, `got ${w}`);
});

test('zooming in asks for a bigger copy, so it is not blurry', () => {
  const near = copyWidthFor({ naturalWidth: 4000, drawnWidth: 300, scale: 1, pixelRatio: 1 });
  const zoomed = copyWidthFor({ naturalWidth: 4000, drawnWidth: 300, scale: 3, pixelRatio: 1 });
  assert.ok(zoomed >= 900 && zoomed > near);
});

test('zoomed in as far as the original goes, the original itself is shown', () => {
  assert.equal(copyWidthFor({ naturalWidth: 1200, drawnWidth: 300, scale: 4, pixelRatio: 1 }), 0);
});

test('a picture already about the size it is drawn is shown as it is', () => {
  assert.equal(copyWidthFor({ naturalWidth: 400, drawnWidth: 380, scale: 1, pixelRatio: 1 }), 0);
});

test('before anything is known, the original is shown', () => {
  assert.equal(copyWidthFor({ naturalWidth: 0, drawnWidth: 300 }), 0);
  assert.equal(copyWidthFor({ naturalWidth: 4000, drawnWidth: 0 }), 0);
  assert.equal(copyWidthFor(), 0);
});

test('small changes in size do not make a new copy each time', () => {
  const a = copyWidthFor({ naturalWidth: 4000, drawnWidth: 301 });
  const b = copyWidthFor({ naturalWidth: 4000, drawnWidth: 320 });
  assert.equal(a, b);
});

test('a copy big enough and not far too big is kept', () => {
  assert.equal(copyStillServes(512, 512), true);
  assert.equal(copyStillServes(1024, 512), true, 'zooming out a little keeps the sharper copy');
});

test('a copy too small for the zoom is replaced', () => {
  assert.equal(copyStillServes(512, 768), false);
});

test('zooming far out swaps to a smaller copy, which is the point with many pictures', () => {
  assert.equal(copyStillServes(2048, 512), false);
});

test('when the original is wanted, no copy serves', () => {
  assert.equal(copyStillServes(512, 0), false);
  assert.equal(copyStillServes(0, 0), true);
});
