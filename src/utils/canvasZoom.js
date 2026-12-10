/**
 * Zooming the Canvas with Ctrl + the wheel (and two fingers).
 *
 * Asked by Sora, 2026-12-09: "when i scroll in our out the canvas that it
 * doesn't jump weirdly ... have the zoom smooth and not weirdly buggy and
 * jumpy". Two things made it jump: the view was scrolled to keep the pointer's
 * point still before the board had grown to the new zoom, so the browser cut
 * the scroll short; and each turn of the wheel was one hard step. Now the
 * zoom glides to where the wheel says, a part of the way each frame, and the
 * scroll is set once the board has its new size (CanvasMode.svelte, zoomTo).
 *
 * This decides; CanvasMode.svelte carries it out. Tests in Sora's words:
 * test/canvasZoom.test.js.
 */

export const WHEEL_ZOOM_SENSITIVITY = 0.0015;

/** How far a wheel event turned, in pixels, whatever it counts in. */
export function wheelPixels({ deltaY = 0, deltaMode = 0 } = {}) {
  if (deltaMode === 1) return deltaY * 16; // lines
  if (deltaMode === 2) return deltaY * 800; // pages
  return deltaY;
}

/** Where the zoom is headed after a turn of `pixels`, from where it was headed. */
export function zoomTargetAfterWheel(target, pixels, { min, max }) {
  const next = target * Math.exp(-pixels * WHEEL_ZOOM_SENSITIVITY);
  return Math.max(min, Math.min(max, next));
}

/** One frame of the glide: a share of the way, and exactly there once close. */
export function easedScale(current, target, share = 0.35) {
  const next = current * Math.pow(target / current, share);
  return Math.abs(next / target - 1) < 0.002 ? target : next;
}

/**
 * The scroll that keeps the board point under the pointer (`anchorX`,
 * `anchorY`, from the view's corner) where it is, going from zoom `from` to
 * `to`.
 */
export function scrollKeepingAnchor({ scrollLeft, scrollTop, anchorX, anchorY, from, to }) {
  const x = (scrollLeft + anchorX) / from;
  const y = (scrollTop + anchorY) / from;
  return { left: Math.max(0, x * to - anchorX), top: Math.max(0, y * to - anchorY) };
}
