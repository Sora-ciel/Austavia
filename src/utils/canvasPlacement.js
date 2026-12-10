/**
 * Blocks made in another mode, placed on the Canvas when it is opened.
 *
 * Asked 2026-11-22: "when you add a block but canvas isn't open, when you
 * finally open canva the block is superposed to other blocks not following
 * the logic that makes it so that blocks are added in a manner that doesn't
 * make them superpose." Every block made outside the Canvas was put at
 * 100, 100, on top of whatever was there.
 *
 * Now such a block is marked `canvasUnplaced` and given a stand-in position
 * under everything else (so even a version without this rule shows it clear
 * of the rest). When the Canvas opens, the marked blocks are placed together
 * as a group added on the Canvas is (utils/canvasPacking.js), and the mark
 * comes off. The call site's `place` reads the live view; this decides which
 * blocks, and against what.
 */

export const UNPLACED = 'canvasUnplaced';

/** Whether a block still waits to be placed on the Canvas. */
export const isUnplaced = block => block?.[UNPLACED] === true;

/**
 * The blocks with every waiting one placed. `place(placed, waiting)` answers
 * where the waiting blocks go among the `placed` ones, as one group --
 * `[{ x, y, width, height }]` matching `waiting` -- the same rule a group
 * added on the Canvas follows (utils/canvasPacking.js; asked 2026-12-09:
 * "first time opening the mode the new block should be put following the
 * algorithm"). A picture may come back resized. Returns the same array when
 * nothing waits.
 *
 * `shown` says which blocks the Canvas shows (canvasShown.js): only those
 * are placed, and only those take up room. One not shown waits on.
 */
export function placeWaitingBlocks(blocks, place, { shown = () => true } = {}) {
  const waiting = blocks.filter(block => isUnplaced(block) && shown(block));
  if (!waiting.length) return blocks;
  const placed = blocks.filter(block => !isUnplaced(block) && shown(block));
  const spots = place(placed, waiting);
  const at = new Map(waiting.map((block, i) => [block, spots[i]]));
  return blocks.map(block => {
    const spot = at.get(block);
    if (!spot) return block;
    const { [UNPLACED]: _, ...rest } = block;
    return { ...rest, position: { x: spot.x, y: spot.y }, size: { ...block.size, width: spot.width, height: spot.height } };
  });
}
