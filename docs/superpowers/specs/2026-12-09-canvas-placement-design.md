# Where new blocks land on the Canvas

Asked by Sora, 2026-12-09:

> when you add blocks but not from canvas then you open canvas the blocks are
> not put following the algorithm like when you add them directly in canvas.
> basically a kind of "first time opening the mode the new block should be put
> following the algorithm. and then we'll improve a bit the algorithm. because
> sometimes it still does give a bit too much space and also i think changing
> the order of images when you add multiple would be great to find the best
> shape for it to take most of the screen and not go further as most possibly
> as possible without making the blocks to small

And, choosing how a group is placed:

> go with the last pick [the free space in view if it fits the group at a
> decent size, otherwise the nearest empty area] unless on the screen there's
> enough space to add multiple blocks so that they take the whole space of
> screen. so basically if there's already blocks on the view it starts from
> there. but if you are looking at a space that is free it starts from the
> upper left of the view.

## Intent

New blocks should land where you are looking, as one tidy group that uses the
screen well. That means close to what is already there, with no stray gaps,
and with several pictures arranged and sized to fill the view without
spilling past it. The rule should be the same however a block was added. A
block made in another mode lands, when the Canvas first opens, exactly as it
would have landed had it been made on the Canvas.

## Today

All of this lives in `App.svelte`, where no test can reach it.

- `findFreePosition` sweeps the view on a 28px grid with a 4px pad. A block
  can therefore sit anywhere from 4 to 31px from its neighbour, and that is
  the "a bit too much space".
- `findViewportCenterPosition` is used for menu adds on the Canvas. It puts
  the block at the centre of the view, cascading by 28px.
- `getFittedMediaBlockSize` sizes each picture to 94% of the opening view on
  its own. Several pictures each fill a screen, so a drop of five runs five
  screens down.
- A drop or paste of several pictures calls `addImageBlockFromFile` once per
  file. Each picture is placed without knowing about the others, and each one
  is its own undo step.
- Waiting blocks (`utils/canvasPlacement.js`, asked 2026-11-22) are placed one
  by one through `findFreePosition` when the Canvas opens. This is the same
  function a picture added on the Canvas uses, but not the one a menu add
  uses. Waiting pictures also keep the size they were given in the other
  mode.

## Approaches

1. **Rows of equal height** (a photo gallery's layout). Very tidy on an empty
   view. It needs a clean rectangle, though, so with blocks in view it only
   works in the largest empty rectangle and not in the L-shaped gap around
   them.
2. **Pack into the real free space, then grow or shrink to fill (chosen).**
   The group is packed into the free space in view, around existing blocks
   and as close to them as the gap allows. The app tries a few orders, and
   for each finds the largest size at which every block still fits. One rule
   covers an empty view, a busy view and a single block.
3. **Option 2, with option 1 on an empty view.** The neatest result in both
   cases, but two rules to keep in step.

Sora chose 2 (2026-12-09). Its consequence, said before the choice: a block
added from the Canvas menu also follows this rule. It lands at the top left
of an empty view, or next to what is there, instead of the centre of the
screen.

## The rule

A *group* is what one action adds:
- the files of one drop or paste;
- one block from the menu;
- every block waiting for the Canvas when it opens.

**Where it starts.**
- On an empty view, the group starts at the view's upper left and fills the
  view.
- When blocks are in view, the group starts next to them and fills the free
  space around them.
- Existing blocks are never moved or resized.

**Packing.**
- Free space is the view, in canvas units at the current zoom, minus every
  shown block with a gap around it.
- Candidate spots are taken from block edges, not from a grid: the view's
  upper left, and right of and below every block, one gap away.
- On an empty view, each block takes the highest, then leftmost, spot where
  it fits.
- With blocks in view, it takes the spot nearest those blocks (the distance
  between the new block and the nearest block in view), then the highest,
  then the leftmost. "If there's already blocks on the view it starts from
  there": a block at the bottom right of the view pulls the group to it,
  not to the view's top left. *(My call, from the builder check.)*
- So a new block sits exactly one gap from its neighbour, and the 28px grid
  is gone.

**Size.**
- Each picture first gets its fitted size as today (`getFittedMediaBlockSize`:
  as large as fits 94% of the view, keeping its shape), so pictures start
  the same height whatever their pixel size and a small icon is not dwarfed
  by a large photo. A waiting picture starts from the size it was given in
  the other mode, which was fitted the same way. *(My call.)*
- Pictures and videos scale from there. One scale factor is used for all of the group that lands in one place (the view, or the area past it), so
  the pictures keep their sizes relative to each other, and each keeps its
  shape. The 30px media header does not scale.
- The largest scale tried makes a picture 94% of the view, as today.
- Other blocks (notes, clocks, calendars and the rest) keep their size.

**Order.**
- The search tries the group in a few orders: as added, tallest first, widest
  first, and largest first.
- For each order it finds the largest scale at which every block fits in the
  free space in view, by bisection between the floor and the largest scale.
- It keeps the order that reaches the largest scale.
- On a tie it keeps the layout whose blocks sit nearest the view's upper
  left, then the order as added.

**Too small, or no room: the view first, the rest past it.** Sora,
2026-12-09: "if in the view there's just place for a couple images you put
images first in the view then the other ... And if it added things that are
out for example if there's no place. then yeah scroll it at that place. not a
teleportations but a kind of simple animation that scroll where it is".

- If the whole group fits in view at or above the floor, it all goes there
  (above).
- Otherwise the view takes as many as it can: the largest number of the
  group's blocks, in the chosen order, that fit in view at or above the
  floor, at the largest scale they reach. Tried for each order; the order
  that puts the most in view wins, then the larger scale.
- The rest go to the nearest empty area: a view-sized region just below, or
  just right of, the blocks in view, whichever is nearer to the view's
  centre. It is packed against every block on the Canvas, in view or not,
  so nothing off screen is overlapped, and packed as if it were an empty
  view, by the same rule (largest scale that fits, never under the floor).
  If even that region is not enough at the floor, the rest stay at the
  floor and carry on downward.
- A note, clock or calendar that cannot fit in view (a tall calendar on a
  phone) is simply one of the rest.
- **When anything lands out of view, the Canvas scrolls to it** -- a smooth
  scroll, not a jump, so you see where it went. It scrolls just far enough
  to bring the first block past the view into sight, keeping as much of
  the view's blocks on screen as it can. Where the system asks for less
  motion, it moves at once (as PhonePage does). The scroll is the call
  site's (App.svelte, on the Canvas's scroller); the module returns which
  blocks are out of view and the box they make, so the call site knows
  where to scroll.
- Blocks made in another mode follow the same rule when the Canvas first
  opens, scroll included.

**One undo step.** A group added by a drop, paste or menu lands in one
history entry: dropping five pictures is undone in one step, not five.
Placing waiting blocks stays out of the history, as today: it is where the
blocks go, not an edit, and an undo bringing back the mark would only place
them again at once.

**Waiting blocks.**
- Blocks made in another mode keep their `canvasUnplaced` mark, as today.
- When the Canvas first opens with them shown, they are placed as one group
  by this rule, pictures resized included. Then the mark comes off.
- Blocks not shown on the Canvas (inside a page) keep waiting, as today
  (`canvasShown.js`).

## Where the code goes

Following CLAUDE.md, "the part that decides goes somewhere Node can reach":

- **`src/utils/canvasPacking.js`** (new) decides. It reads no DOM. In
  outline:

  ```js
  placeGroup({ view, existing, items, gap, floor })
    // view:     { x, y, width, height } in canvas units
    // existing: [{ position, size }] -- shown blocks only
    // items:    [{ width, height, scales, header }] in the order added
    // returns:  [{ x, y, width, height }] matching `items` by index
  ```

  The exact signature is left to the plan.
- **`src/utils/canvasPlacement.js`** keeps deciding which blocks are waiting.
  `placeWaitingBlocks` hands them to `placeGroup` as one group instead of one
  at a time.
- **`App.svelte`** acts. It reads the view (`getCanvasViewport`), builds the
  items, calls `placeGroup` and writes the positions.
  - `findFreePosition`, `findViewportCenterPosition` and the per-file sizing
    go.
  - A drop or paste reads every file first, then adds them all as one group:
    a new `addMediaBlocksFromFiles(files)`, which `addImageBlockFromFile`
    becomes the one-file case of.
  - Text pasted as a block and menu adds become groups of one.
- **Off the Canvas** (another mode, no view to read), a new block still gets
  the stand-in position under everything else and the mark, as today.

## Tests

Tests go in `test/canvasPacking.test.js`. They are written in the request's
words and say the behaviour was asked for, for example:

- blocks added to an empty view start at its upper left;
- blocks added beside blocks in view start next to them;
- a new block sits exactly one gap (4px) from its neighbour, never more;
- several pictures are ordered and sized to fill the view without going past
  it;
- pictures are never made smaller than the floor;
- when only a couple fit in view, those go in view and the rest go just past
  it, and the module reports the ones past it so the Canvas scrolls there;
- a note, clock or calendar keeps its size in a group;
- existing blocks never move, and nothing overlaps;
- blocks made in another mode land as they would have on the Canvas.

That last one goes in `test/canvasPlacement.test.js`, as a waiting group
against the same view.

Per "a test on the deciding is not a test on the behaviour", the call site is
also checked in the running app:
- a real drop of several pictures and a paste;
- a menu add;
- blocks made in Single Note and Task mode, then opening the Canvas.

Each is checked on an empty view and beside existing blocks, in the browser
and in the staging app.

## Goals, non-goals, anti-goals

- **Goals:**
  - one placement rule for every way of adding;
  - tight, even gaps;
  - several pictures filling the view.
- **Non-goals:**
  - rearranging blocks already on the Canvas;
  - a "tidy up" command;
  - changing how dragging snaps.
- **Anti-goals.** Any of these makes the change a failure even if it works
  otherwise:
  - an existing block moves;
  - a new block overlaps another;
  - a block lands out of sight when it could have fitted in view;
  - something lands out of sight and the Canvas does not show where;
  - pictures become too small to make out.

## Calls I made (Sora to check)

- **Gap: 4 canvas px.** Sora, 2026-12-09: "the gap between blocks should
  alow for 0px i think. and if you want more like a marge id say between 2
  and 4px so that it has more leeway". Blocks may touch (0px is never
  refused: blocks already touching are fine, and the gap is a constant the
  module takes); new blocks are placed 4px apart, the top of that range,
  for the leeway of grabbing an edge.
- **Floor: a picture's height is at least a quarter of the view's
  shorter side** (its shorter side at first; changed after staging b12, as
  a tall narrow picture kept a whole group from shrinking into view). About 200px on a laptop screen, and about 90px across a
  phone.
- **Orders tried:** as added, tallest first, widest first, largest first.
  Four is cheap, and more rarely changes the result.
- **Not reordered in the folder.** Only positions change, so the blocks keep
  their stacking order as made.
- **The "nearest empty area" is a view-sized region** below or to the right
  of what is in view, whichever is nearer.

## Left to the builder

- The candidate-spot bookkeeping and the bisection tolerance (about 1%).
- How long the search may take: it should be well under 50 ms for 30
  pictures. Past that, the builder may try fewer orders.
- Whether `getFittedMediaBlockSize` survives as the "largest scale" helper or
  folds into the module.

## After staging b12

Sora, 2026-12-09: "less tidy. even for empty space ... it did the second line
of blocks a start a lot farther than the others." Pictures of different
shapes came out at different heights, and each next one took the highest
free spot, often under the shortest picture part-way across. Now a group's
pictures share one height (a very wide one is shorter rather than wider
than the view), and where nothing is in view to start from they go in
rows: left to right, the next row at the left just under the row above.

## The size slider (asked 2026-12-09, after staging b13)

Sora: "after sliding the images we might have a scroll that shows ... how
big we want the images to be. and it shows in reall time the different
positions it gets by changing that kind o slide so that the person can kind
of see through a bunch of algorithmic suggestins and stay one the one it
likes the most". Then: it shows for a single picture too ("it does change
their position too"), and "it should start from the last chosen".

- After pictures are dropped or pasted onto the Canvas, a small bar with a
  slider shows at the bottom of the view.
- The slider is the pictures' height: from the floor (a quarter of the
  view's shorter side) to the height of the view.
- Moving it places the group again at that height, live: as many as fit in
  view, the rest just past it (`placeGroup`'s `pictureHeight`).
- It starts from the size last chosen on this device; with none, from the
  best fit, as before.
- It closes on Done, Escape, or anything else done. The drop, at the size
  chosen, stays one Undo step.
- The size last chosen is kept on this device: it is how this device lays
  pictures out, not something somebody made.

## After staging b16: gallery rows

Sora, 2026-12-09: "if there's not enough place on the second line to put the
other it put's it after the view on the screen when it should still put the
other line after the one before. also ... the algorithm should try for
different heights on blocks to try and get the most in the view".

- On an empty view, pictures go in gallery rows: each row is scaled to fill
  the width exactly, so rows have their own heights; the last row keeps the
  height aimed for. Every height from the floor up is tried, in each order,
  and the one that keeps the most in view, covering the most of it, wins.
  The slider sets the height rows aim for.
- Rows follow each other with one gap, past the bottom of the view if they
  must; with blocks in view, what does not fit starts right under what is
  there, not at the bottom of the view.
- The floor is now on a picture's size (the side of a square of its area):
  two wide pictures side by side are short but easy to make out, and a
  floor on height kept them apart.
