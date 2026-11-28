/**
 * What a note's writing is stored as, said by the editor that holds it, for
 * code that reaches the editor rather than its component (Page mode's "/"
 * finds it through the page's DOM). `html(fragment)` is a piece of the
 * document as stored HTML; `put(html)` puts stored HTML in, as the
 * component does. Today's editor stores its own HTML; the line editor
 * stores today's, not its own view (the final review of the line model,
 * 2026-11-28: a "/" split wrote the line editor's view markup into a note).
 * TipTapEditor.svelte fills both in.
 */
import { Extension } from '@tiptap/core';

export const StoredForm = Extension.create({
  name: 'storedForm',
  addStorage() {
    return { html: null, put: null };
  }
});
