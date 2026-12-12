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
