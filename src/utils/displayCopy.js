/**
 * How big a copy of a picture to show, for the size it is drawn.
 *
 * Reported 2026-12-10: with many pictures on the Canvas they flashed out while
 * scrolling, in the Linux app only, and one picture more or less turned it on
 * or off -- a memory budget in WebKitGTK, not a drawing setting (DMABUF,
 * compositing, Wayland and CPU rendering were each tried and changed
 * nothing). A photo is held decoded at its full size however small it is
 * drawn, so the Canvas shows a copy about the size it is drawn instead
 * (utils/displayCopies.js makes them; ImgBlock.svelte shows them).
 *
 * "if we put smaller pictures when people zoom they would have a lower quality
 * image from the base one" (Sora, the same day): the size asked for includes
 * the zoom and the screen's density, so zooming in asks for a bigger copy, and
 * past what the original holds the original itself is shown. The original is
 * also what opens full screen, and what is stored.
 */

/** Copies come in steps, so a block resized by a few pixels keeps its copy. */
export const STEP = 256;

/** Closer than this to the original's width, a copy saves too little to make. */
const NEAR_ORIGINAL = 0.8;

/** The width of copy to show, or 0 for the original. */
export function copyWidthFor({ naturalWidth = 0, drawnWidth = 0, scale = 1, pixelRatio = 1 } = {}) {
  const needed = drawnWidth * (scale > 0 ? scale : 1) * (pixelRatio > 0 ? pixelRatio : 1);
  if (!(naturalWidth > 0) || !(needed > 0)) return 0;
  const width = Math.ceil(needed / STEP) * STEP;
  return width >= naturalWidth * NEAR_ORIGINAL ? 0 : width;
}

/**
 * Whether the copy already shown (`have`, 0 for the original) will do for
 * what is wanted now. A sharper one is kept while zooming out a little; one
 * more than twice too big is swapped, since many pictures in view at once is
 * exactly when memory runs short.
 */
export function copyStillServes(have, want) {
  if (want === 0) return have === 0;
  return have >= want && have <= want * 2;
}
