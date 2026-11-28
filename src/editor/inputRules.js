/**
 * Input rules both editors share (one of everything, CLAUDE.md): the finder
 * TipTap wants, and the mark shortcuts -- **bold**, *italic*, ~~strike~~,
 * `code` -- which work everywhere, a picture included (markdownShortcuts.js).
 */
import { InputRule } from '@tiptap/core';
import { markShortcutFor } from '../utils/markdownShortcuts.js';

/**
 * TipTap wants { index, text, data } back from a finder — an object, not a
 * match array. Handing it an array makes it read `.text` off it, get
 * undefined, and throw on the length of it.
 */
export const finder = decide => text => {
  const found = decide(text);
  return found ? { index: found.index, text: found.text, data: found } : null;
};

export function markShortcutRule() {
  return new InputRule({
    find: finder(markShortcutFor),
    handler: ({ chain, range, match }) => {
      const found = match.data;
      const mark = { bold: 'bold', italic: 'italic', strike: 'strike', code: 'code' }[found.kind];
      if (!mark) return;
      chain()
        .deleteRange(range)
        .insertContent({ type: 'text', marks: [{ type: mark }], text: found.content })
        // Or everything typed afterwards is bold as well.
        .unsetMark(mark)
        .run();
    }
  });
}
