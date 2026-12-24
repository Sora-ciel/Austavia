/**
 * Which key a phone keyboard's input stands for, when it stands for one.
 *
 * A phone keyboard often sends Enter as an input (`beforeinput`), not as a
 * key the editor's keymap hears, and the browser then carries it out itself.
 * In the line editor that meant copying the line's writing inside the same
 * line, and the copies split its width between them (reported 2026-12-24,
 * test/phoneEnter.test.js). editor/lineInput.js takes the input instead and
 * runs the key this names, so a phone's Enter follows the same line rules as
 * a computer's.
 *
 * Returns 'Enter', 'Shift-Enter', or null for an input to leave alone --
 * including one the browser does not allow to be cancelled.
 */
export function enterFromInput({ inputType, data = null, cancelable = true } = {}) {
  if (!cancelable) return null;
  if (inputType === 'insertParagraph') return 'Enter';
  if (inputType === 'insertLineBreak') return 'Shift-Enter';
  if (inputType === 'insertText' && (data === '\n' || data === '\r\n')) return 'Enter';
  return null;
}
