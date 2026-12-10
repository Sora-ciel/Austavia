import { test } from 'node:test';
import assert from 'node:assert/strict';

import { placeGroup, GAP, scrollToShow } from '../src/utils/canvasPacking.js';

// Asked by Sora, 2026-12-09, and wanted -- design:
// docs/superpowers/specs/2026-12-09-canvas-placement-design.md.
//
// "sometimes it still does give a bit too much space and also i think
// changing the order of images when you add multiple would be great to find
// the best shape for it to take most of the screen and not go further as most
// possibly as possible without making the blocks to small"
//
// "if there's already blocks on the view it starts from there. but if you are
// looking at a space that is free it starts from the upper left of the view."
//
// "if in the view there's just place for a couple images you put images first
// in the view then the other ... if there's no place. then yeah scroll it at
// that place. not a teleportations but a kind of simple animation"

const VIEW = { x: 0, y: 0, width: 1200, height: 800 };
const picture = (width, height) => ({ width, height: height + 30, scales: true, header: 30 });
const note = { width: 300, height: 200, scales: false, header: 0 };
const block = (x, y, width, height) => ({ position: { x, y }, size: { width, height } });

const rect = p => ({ x: p.x, y: p.y, width: p.width, height: p.height });
const overlaps = (a, b) => !(a.x + a.width <= b.x || b.x + b.width <= a.x || a.y + a.height <= b.y || b.y + b.height <= a.y);
const inView = (p, view = VIEW) => p.x >= view.x && p.y >= view.y && p.x + p.width <= view.x + view.width && p.y + p.height <= view.y + view.height;
const clearOfEdges = (p, view = VIEW) => p.x >= view.x + GAP - 1e-6 && p.y >= view.y + GAP - 1e-6 &&
  p.x + p.width <= view.x + view.width - GAP + 1e-6 && p.y + p.height <= view.y + view.height - GAP + 1e-6;
const asRect = b => ({ x: b.position.x, y: b.position.y, width: b.size.width, height: b.size.height });

function noOverlaps(placed, existing = []) {
  const all = [...existing.map(asRect), ...placed.map(rect)];
  for (let i = 0; i < all.length; i++) {
    for (let j = i + 1; j < all.length; j++) assert.equal(overlaps(all[i], all[j]), false, `${i} and ${j} overlap`);
  }
}

test('blocks added to an empty view start at its upper left', () => {
  const { placed } = placeGroup({ view: { x: 500, y: 300, width: 1200, height: 800 }, existing: [], items: [note] });
  assert.deepEqual([placed[0].x, placed[0].y], [500 + GAP, 300 + GAP]);
});

test('a block added from the menu keeps its size', () => {
  const { placed } = placeGroup({ view: VIEW, existing: [], items: [note] });
  assert.deepEqual([placed[0].width, placed[0].height], [300, 200]);
});

test('blocks added beside blocks in view start next to them, not at the upper left', () => {
  const existing = [block(800, 500, 300, 200)];
  const { placed } = placeGroup({ view: VIEW, existing, items: [note] });
  const there = asRect(existing[0]);
  const gapX = Math.max(placed[0].x - (there.x + there.width), there.x - (placed[0].x + placed[0].width));
  const gapY = Math.max(placed[0].y - (there.y + there.height), there.y - (placed[0].y + placed[0].height));
  assert.equal(Math.max(gapX, gapY), GAP, 'one gap from the block already there');
});

test('a new block sits exactly one gap from its neighbour, never more', () => {
  assert.ok(GAP >= 0 && GAP <= 4, 'Sora: "should alow for 0px ... between 2 and 4px"');
  const existing = [block(GAP, GAP, 300, 200)];
  const { placed } = placeGroup({ view: VIEW, existing, items: [note] });
  assert.equal(placed[0].x, GAP + 300 + GAP);
  assert.equal(placed[0].y, GAP);
});

test('several pictures are ordered and sized to fill the view without going past it', () => {
  const items = [picture(700, 700), picture(1000, 500), picture(500, 1000), picture(800, 600)];
  const { placed, outside } = placeGroup({ view: VIEW, existing: [], items });
  assert.deepEqual(outside, []);
  for (const p of placed) assert.ok(clearOfEdges(p), 'nothing past the view, and a gap from its edges');
  noOverlaps(placed);
  const used = placed.reduce((sum, p) => sum + p.width * p.height, 0);
  assert.ok(used / (VIEW.width * VIEW.height) > 0.5, `takes most of the screen (${Math.round(100 * used / (VIEW.width * VIEW.height))}%)`);
});

test('pictures keep their shape', () => {
  const { placed } = placeGroup({ view: VIEW, existing: [], items: [picture(1000, 500), picture(500, 500)] });
  assert.ok(Math.abs(placed[0].width / (placed[0].height - 30) - 2) < 0.01);
  assert.ok(Math.abs(placed[1].width / (placed[1].height - 30) - 1) < 0.01);
});

test('one picture on an empty view fills it, as today', () => {
  const { placed } = placeGroup({ view: VIEW, existing: [], items: [picture(1100, 700)] });
  assert.ok(placed[0].height >= VIEW.height * 0.9 || placed[0].width >= VIEW.width * 0.9);
  assert.ok(inView(placed[0]));
});

test('a note, clock or calendar keeps its size in a group', () => {
  const calendar = { width: 340, height: 480, scales: false, header: 0 };
  const { placed } = placeGroup({ view: VIEW, existing: [], items: [picture(900, 600), calendar, picture(600, 900)] });
  assert.deepEqual([placed[1].width, placed[1].height], [340, 480]);
});

test('pictures are never made smaller than the floor', () => {
  const items = Array.from({ length: 40 }, () => picture(700, 700));
  const { placed } = placeGroup({ view: VIEW, existing: [], items });
  const floor = Math.min(VIEW.width, VIEW.height) / 4;
  for (const p of placed) assert.ok(Math.sqrt(p.width * (p.height - 30)) >= floor - 0.5, 'not too small');
  noOverlaps(placed);
});

test('when only a couple fit in view, those go in view and the rest just past it', () => {
  // A full view with one free corner.
  const existing = [block(0, 0, 1200, 500), block(0, 500, 600, 300)];
  const items = Array.from({ length: 6 }, () => picture(700, 700));
  const { placed, outside, outsideBox } = placeGroup({ view: VIEW, existing, items });
  const inside = placed.filter((_, i) => !outside.includes(i));
  assert.ok(inside.length >= 1, 'the view takes what it can');
  for (const p of inside) assert.ok(inView(p));
  assert.ok(outside.length >= 1, 'the rest go past it');
  for (const i of outside) assert.equal(inView(placed[i]), false);
  assert.ok(outsideBox, 'says where, so the Canvas can scroll there');
  noOverlaps(placed, existing);
});

test('the rest go to the nearest empty area without landing on blocks out of sight', () => {
  const existing = [block(0, 0, 1200, 800), block(0, 820, 1200, 400)];
  const { placed, outside } = placeGroup({ view: VIEW, existing, items: [picture(700, 700), picture(700, 700)] });
  assert.deepEqual(outside, [0, 1]);
  noOverlaps(placed, existing);
});

test('existing blocks are never moved and nothing overlaps', () => {
  const existing = [block(100, 100, 300, 200), block(600, 50, 400, 400), block(200, 500, 500, 250)];
  const before = JSON.stringify(existing);
  const { placed } = placeGroup({ view: VIEW, existing, items: [picture(800, 600), note, picture(600, 800), note] });
  assert.equal(JSON.stringify(existing), before);
  noOverlaps(placed, existing);
});

test('the Canvas scrolls just far enough to show what landed past the view', () => {
  const to = scrollToShow(VIEW, { x: 4, y: 900, width: 500, height: 300 });
  assert.equal(to.x, 0);
  assert.ok(to.y > 0 && to.y <= 900, 'down, and the first block comes into sight');
  assert.ok(to.y + VIEW.height >= 1200, 'all of it, when it fits');
});

test('nothing to show, nothing scrolls', () => {
  assert.equal(scrollToShow(VIEW, null), null);
  assert.equal(scrollToShow(VIEW, { x: 10, y: 10, width: 100, height: 100 }), null);
});

// Sora, 2026-12-09, on staging b12: "less tidy. even for empty space ... it
// did the second line of blocks a start a lot farther than the others."
// Pictures of different shapes came out at different heights, so the next
// row began under whichever was shortest, part-way across.
test('pictures added together line up in rows, each row starting at the left under the one above', () => {
  const items = [picture(1128, 846), picture(555, 740), picture(1128, 635), picture(740, 740), picture(416, 740), picture(1128, 564)];
  const { placed, outside } = placeGroup({ view: VIEW, existing: [], items });
  assert.deepEqual(outside, []);
  const rows = [...new Set(placed.map(p => Math.round(p.y)))].sort((a, b) => a - b);
  assert.equal(rows[0], GAP, 'the first row at the top');
  rows.forEach((y, r) => {
    const row = placed.filter(p => Math.round(p.y) === y);
    assert.equal(Math.min(...row.map(p => Math.round(p.x))), GAP, `row ${r + 1} starts at the left`);
    if (r > 0) {
      const above = placed.filter(p => Math.round(p.y) === rows[r - 1]);
      assert.equal(y, Math.round(Math.max(...above.map(p => p.y + p.height)) + GAP), `row ${r + 1} right under the one above`);
    }
  });
});

// Asked by Sora, 2026-12-09: a slider after a drop for "how big we want the
// images to be", showing "in reall time the different positions it gets".
import { pictureHeightFor, shareOfHeight } from '../src/utils/canvasPacking.js';

test('the size slider runs from the smallest a picture may be to the height of the view', () => {
  assert.equal(Math.round(pictureHeightFor(0, VIEW)), Math.round(Math.min(VIEW.width, VIEW.height) / 4));
  assert.ok(pictureHeightFor(1, VIEW) > VIEW.height * 0.85 && pictureHeightFor(1, VIEW) <= VIEW.height);
  assert.ok(Math.abs(shareOfHeight(pictureHeightFor(0.4, VIEW), VIEW) - 0.4) < 1e-9);
});

test('with a size chosen, the pictures are that height', () => {
  const h = pictureHeightFor(0.3, VIEW);
  const { placed } = placeGroup({ view: VIEW, existing: [], items: [picture(700, 700), picture(900, 600)], pictureHeight: h });
  for (const p of placed) assert.ok(Math.abs(p.height - 30 - h) < 0.5);
});

test('a bigger size puts fewer in view, and the rest just past it', () => {
  const items = Array.from({ length: 6 }, () => picture(700, 700));
  const small = placeGroup({ view: VIEW, existing: [], items, pictureHeight: pictureHeightFor(0, VIEW) });
  const big = placeGroup({ view: VIEW, existing: [], items, pictureHeight: pictureHeightFor(1, VIEW) });
  assert.deepEqual(small.outside, []);
  assert.ok(big.outside.length > 0);
  noOverlaps(big.placed);
});

test('the best fit says what size it chose, so the slider can start there', () => {
  const { pictureHeight } = placeGroup({ view: VIEW, existing: [], items: [picture(700, 700), picture(900, 600)] });
  assert.ok(pictureHeight > 0);
});

// Sora, 2026-12-09, on staging b16: "if there's not enough place on the
// second line to put the other it put's it after the view on the screen when
// it should still put the other line after the one before. also ... the
// algorithm should try for different heights on blocks to try and get the
// most in the view ... right now it's all one line is each block is the same
// height."

test('when a row has no room, the next row still starts right under the row before, even past the view', () => {
  const items = Array.from({ length: 7 }, (_, i) => picture(i % 2 ? 1000 : 700, 700));
  const { placed } = placeGroup({ view: VIEW, existing: [], items, pictureHeight: pictureHeightFor(0.8, VIEW) });
  const rows = [...new Set(placed.map(p => Math.round(p.y)))].sort((a, b) => a - b);
  assert.ok(rows.length >= 3, 'more rows than fit');
  for (let r = 1; r < rows.length; r++) {
    const above = placed.filter(p => Math.round(p.y) === rows[r - 1]);
    assert.equal(rows[r], Math.round(Math.max(...above.map(p => p.y + p.height)) + GAP), `row ${r + 1} right under row ${r}`);
  }
});

test('rows take different heights, each filling the width, to get the most in view', () => {
  const items = [picture(1600, 500), picture(1600, 500), picture(500, 800), picture(500, 800), picture(500, 800), picture(800, 800)];
  const { placed, outside } = placeGroup({ view: VIEW, existing: [], items });
  assert.deepEqual(outside, [], 'all in view');
  const rows = [...new Set(placed.map(p => Math.round(p.y)))];
  const heights = new Set(rows.map(y => Math.round(placed.find(p => Math.round(p.y) === y).height)));
  assert.ok(heights.size > 1, 'not one height for every row');
  for (const y of rows) {
    const row = placed.filter(p => Math.round(p.y) === y);
    assert.equal(new Set(row.map(p => Math.round(p.height))).size, 1, 'one height within a row');
  }
  const used = placed.reduce((sum, p) => sum + p.width * p.height, 0);
  assert.ok(used / (VIEW.width * VIEW.height) > 0.7, `fills the view (${Math.round(100 * used / (VIEW.width * VIEW.height))}%)`);
});

test('no row is ever wider than the view', () => {
  const items = Array.from({ length: 30 }, (_, i) => (i % 2 ? picture(1128, 635) : picture(416, 740)));
  for (const pictureHeight of [null, pictureHeightFor(0, VIEW), pictureHeightFor(0.5, VIEW), pictureHeightFor(1, VIEW)]) {
    const { placed } = placeGroup({ view: VIEW, existing: [], items, pictureHeight });
    for (const p of placed) assert.ok(p.x + p.width <= VIEW.width - GAP + 0.5, `past the right edge at ${pictureHeight}`);
    noOverlaps(placed);
  }
});
