/**
 * Whether a menu event belongs to the writing it happened in.
 *
 * Asked 2026-12-17: "after focusing on a task, the text input area listens to
 * double touch as if they were presses, activating the pop-up of the task
 * settings. Check it to enable text select back. Also the text area when
 * adding new task." On a phone, selecting a word sends the same menu event
 * a hold does, and Task mode took it for a hold on the task (its settings) or
 * on the list (the list's menu). Inside a field that takes writing, the event
 * is left to the field, so the phone selects and offers copy and paste.
 *
 * This decides; TaskMode.svelte and TaskBlock.svelte carry it out by not
 * opening their menu. Tests: test/textPress.test.js.
 */
const WRITING = 'textarea, [contenteditable="true"], input:not([type="checkbox"]):not([type="radio"]):not([type="range"]):not([type="button"])';

export function menuBelongsToText(target) {
  return Boolean(target?.closest?.(WRITING));
}
