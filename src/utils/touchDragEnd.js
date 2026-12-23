/**
 * Hearing a carried card's touch end from the window, not the card it began on.
 *
 * Touch events belong to the node the touch began on. Simple Note's cards are
 * keyed by their version, and a change from outside the card -- a sync
 * landing, say -- bumps it, so the card under the finger can be a new node
 * before the finger lifts. Svelte takes the old node's listeners with it, its
 * touchend is heard by nobody, and the card stays carried with no swap (asked
 * 2026-12-23, test/touchDragEnd.test.js).
 *
 * The window still hears the pointer. Measured the same day in Chromium: with
 * the node gone the browser sends pointercancel rather than pointerup, so both
 * are heard, and told apart.
 *
 * Calls `onEnd({ cancelled })` once, for the first touch pointer to lift or be
 * cancelled; returns a function that stops listening.
 */
export function whenTouchLifts(win, onEnd) {
  const handle = event => {
    if (event.pointerType !== 'touch') return;
    stop();
    onEnd({ cancelled: event.type === 'pointercancel' });
  };
  function stop() {
    win.removeEventListener('pointerup', handle);
    win.removeEventListener('pointercancel', handle);
  }
  win.addEventListener('pointerup', handle);
  win.addEventListener('pointercancel', handle);
  return stop;
}
