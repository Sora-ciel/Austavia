/**
 * The Canvas's own wheel scrolling, gliding.
 *
 * Where the Canvas takes the wheel itself (CanvasMode onWheel: one axis to
 * scroll, or a block refused it), it moved the view a whole notch at once,
 * which read as jumpy -- asked 2026-12-12, "can we have it not being jumpy".
 * Each notch now moves where the view is headed, and the view glides there a
 * share of the way each frame, as the zoom does (utils/canvasZoom.js; that
 * glide is multiplicative, for a scale, so this one is its own).
 */

/** A share of the remaining way per frame: most of a notch in ~6 frames. */
const SHARE = 0.3;
/** Closer than this, in pixels, it is there. */
const SNAP = 0.5;

/** Where the view is headed after a notch of `delta` pixels, within 0..max. */
export function scrollTargetAfterWheel(target, delta, { max }) {
  return Math.max(0, Math.min(max, target + delta));
}

/** One frame of the glide. */
export function glidedScroll(current, target, share = SHARE) {
  const next = current + (target - current) * share;
  return Math.abs(target - next) < SNAP ? target : next;
}

/**
 * Where a turn of the wheel moves the Canvas, as `{ dx, dy }` in pixels, or
 * null when the Canvas has nothing to scroll. `axes` says which ways it can.
 *
 * One way only: the wheel goes that way, whichever way it turns. Both ways
 * (every canvas with blocks, since it reaches a screen past the last one --
 * asked 2026-12-17): down with the wheel, sideways with Shift + wheel or a
 * sideways swipe, so the right-most block can be brought to the middle.
 */
export function wheelGlide({ deltaX = 0, deltaY = 0, deltaMode = 0, shiftKey = false } = {}, { x = false, y = false } = {}) {
  if (!x && !y) return null;
  const px = d => (deltaMode === 1 ? d * 16 : deltaMode === 2 ? d * 800 : d);
  if (x !== y) {
    const amount = Math.abs(deltaY) >= Math.abs(deltaX) ? px(deltaY) : px(deltaX);
    return y ? { dx: 0, dy: amount } : { dx: amount, dy: 0 };
  }
  if (shiftKey && !deltaX) return { dx: px(deltaY), dy: 0 };
  return { dx: px(deltaX), dy: px(deltaY) };
}
