/**
 * Which presses put the picture size bar away (App.svelte acts on it).
 *
 * Pressing elsewhere ends sizing, as Done does (2026-12-09). Presses on the
 * bar itself, and on the controls panel, do not: asked 2026-12-10, "closing or
 * opening controls buttons shouldn't remove the size thing when sliding in
 * multiple images". Undo in the controls still ends it, through the history
 * moving, not through the press.
 */
const KEEPS_SIZING = '.picture-size-bar, .right-controls';

export function pressEndsSizing(target) {
  return !target?.closest?.(KEEPS_SIZING);
}
