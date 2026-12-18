import { test } from 'node:test';
import assert from 'node:assert/strict';

import { canvasExtent } from '../src/utils/canvasFit.js';
import { draggedPosition } from '../src/utils/blockGeometry.js';

// Reported 2026-10-26, Canvas mode: "a block shouldn't be able to go farther
// than the screen's left. It shouldn't be able to go out of the canvas, like
// it does when you put it on top -- it doesn't go further."

const block = (x, y = 0, width = 200, height = 100) => ({ position: { x, y }, size: { width, height } });
const opts = { marginLeft: 5, marginRight: 5, marginBottom: 20, minWidth: 0, minHeight: 0 };

test('a block cannot go past the left edge, as it cannot go past the top', () => {
  // The furthest left a drag can put a block is x = 0; on screen that is the
  // margin, never less -- whatever else is on the board.
  const { x } = draggedPosition({ x: -300, y: 50 }, { x: 0, y: 0 });
  assert.equal(x, 0);
  for (const others of [[], [block(40)], [block(400), block(900)]]) {
    const { offsetX } = canvasExtent([block(x), ...others], opts);
    assert.ok(x + offsetX >= 0, `drawn at ${x + offsetX}`);
  }
});

test('the board is not slid left to hide empty space, as it is not slid up', () => {
  // The old rule moved the board 35px left here, putting x = 0 off screen.
  assert.equal(canvasExtent([block(40)], opts).offsetX, 5);
  assert.equal(canvasExtent([block(0, 300)], opts).height, 420);
});

test('a block an older build left at a negative x is moved back into reach', () => {
  const { offsetX, width } = canvasExtent([block(-60), block(100)], opts);
  assert.equal(offsetX, 65);
  assert.equal(width, 100 + 200 + 65 + 5);
});

test('an empty board is the minimum size, unshifted', () => {
  assert.deepEqual(canvasExtent([], { minWidth: 1080, minHeight: 320 }), { width: 1080, height: 320, offsetX: 0 });
});

// Asked 2026-12-17, and wanted -- not an accident: "Canvas mode: with shift
// scroll or right click, we should be able to centre the block that is the
// most to the right. So the canvas is considered bigger to the right and
// below by the equivalent of a screen, or more simply 1920 pixels."
import { CANVAS_ROOM } from '../src/utils/canvasFit.js';

test('the canvas reaches a screen past the right-most block, so it can be brought to the middle', () => {
  const room = { roomRight: CANVAS_ROOM.right, roomBottom: CANVAS_ROOM.bottom };
  const { width } = canvasExtent([block(1000)], { ...opts, ...room });
  assert.equal(CANVAS_ROOM.right, 1920);
  assert.equal(width, 5 + 1000 + 200 + 5 + 1920);
});

test('and a screen below the lowest block', () => {
  const room = { roomRight: CANVAS_ROOM.right, roomBottom: CANVAS_ROOM.bottom };
  const { height } = canvasExtent([block(0, 600)], { ...opts, ...room });
  assert.equal(CANVAS_ROOM.bottom, 1080);
  assert.equal(height, 600 + 100 + 20 + 1080);
});

test('an empty canvas is not made bigger', () => {
  const { width, height } = canvasExtent([], { minWidth: 1080, minHeight: 320, roomRight: 1920, roomBottom: 1080 });
  assert.deepEqual([width, height], [1080, 320]);
});
