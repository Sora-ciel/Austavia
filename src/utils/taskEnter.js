/**
 * What Enter does while a task is being written -- rewriting one, or writing
 * a new one -- in Task mode, the task block and Simple Note alike.
 *
 * ## What was asked for
 *
 * 2026-12-17: "when rewriting a task or writing a new task (different
 * places) I'm thinking of using shift+enter to make a new line and when
 * pressing enter it enters the change instead of making a new line, so that
 * it's consistent and you can get out of the task focus easily even with
 * just the keyboard. For mobile I'm thinking of maybe adding a button that
 * you would press [to] enter, to have that same behaviour, or else trying to
 * get a new line would always get you out of the task."
 *
 * So on a computer Enter keeps the task and Shift+Enter is a new line. A
 * phone's keyboard has no Shift, so there Enter stays a new line and a
 * button does what Enter does on a computer: Done (TaskDoneButton.svelte)
 * for a task being rewritten, the Add button already beside a new one.
 * Ctrl+Enter, which kept a task before, still does.
 *
 * This decides; the three places carry it out. Tests: test/taskEnter.test.js.
 */

/** 'commit', 'cancel', or null when the key is the writing's own. */
export function taskKey(event, { touch = false } = {}) {
  if (!event || event.isComposing) return null;
  if (event.key === 'Escape') return 'cancel';
  if (event.key !== 'Enter') return null;
  if (event.ctrlKey || event.metaKey) return 'commit';
  if (event.shiftKey || touch) return null;
  return 'commit';
}

/** How many lines a new task's field shows: one per line written, up to eight. */
export function linesToFit(text) {
  return Math.min(8, Math.max(1, String(text ?? '').split('\n').length));
}

/** Whether this screen is a touch screen, where Enter is a new line. */
export function touchScreen() {
  return typeof window !== 'undefined' && Boolean(window.matchMedia?.('(pointer: coarse)').matches);
}

/**
 * Lets go of the writing inside `within`, so an editor that holds back the
 * last letters typed sends them before the task is kept (TipTapEditor
 * flushes on blur).
 */
export function releaseWriting(within) {
  const active = typeof document !== 'undefined' ? document.activeElement : null;
  if (active && within?.contains?.(active)) active.blur?.();
}
