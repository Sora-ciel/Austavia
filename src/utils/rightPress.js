/**
 * The right button on the Canvas: held and dragged, it roams; pressed and let
 * go without moving, it opens the menu of the block under it.
 *
 * Asked about by Sora, 2026-12-09, on the Linux app: "we had a control button
 * and right l click button behaviour to roam easily in the canvas mode did
 * that disappear?" It had, on Linux only: the menu event comes the moment the
 * button is pressed there (on Windows, once it is let go), and the Canvas
 * took that event as the end of the press, so every roam stopped before it
 * began. Now a menu event during the press waits for the release.
 *
 * This decides; CanvasMode.svelte carries it out. Tests:
 * test/rightPress.test.js.
 */

/** The menu event: 'open' now, 'later' at the release, or 'nothing' (it was a roam). */
export function onMenuEvent({ pressed = false, panned = false } = {}) {
  if (panned) return 'nothing';
  return pressed ? 'later' : 'open';
}

/** The right button let go: whether a waiting menu opens now. */
export function onRightRelease({ menuWaiting = false, panned = false } = {}) {
  return menuWaiting && !panned ? 'open' : 'nothing';
}
