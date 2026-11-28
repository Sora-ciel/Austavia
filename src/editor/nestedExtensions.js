/**
 * Today's editor parts, in one list: what reads and writes a note in the
 * nested form it is stored in (lists of items, quotes, arrows). Moved out of
 * TipTapEditor.svelte (the line model, Task 4, 2026-11-28) so every editor,
 * and the line editor's saving, builds from the same list.
 *
 * `editorOnly` is what only an editor somebody types into needs (the caret
 * beside a picture, the "/" menu, markdown shortcuts); it goes in where it
 * always was, after the parts and before the placeholder.
 */
import StarterKit from '@tiptap/starter-kit';
import Placeholder from '@tiptap/extension-placeholder';
// The same package the bullet list already comes from (via StarterKit).
import { TaskList } from '@tiptap/extension-list';
import { Details, DetailsSummary, DetailsContent } from '@tiptap/extension-details';
import { Markdown } from '@tiptap/markdown';
import { AnyBlockListItem, AnyBlockTaskItem, ResizableImage, InlineSeparator, KeptBlock, KeptInline } from './nodes.js';

/**
 * The arrow, with its title's kind: a heading or quote title (the line
 * model, decided by Sora 2026-11-28) is written as data-title-kind, which an
 * older version does not know and skips, showing a plain title and keeping
 * the rest of the note.
 */
const TitledDetails = Details.extend({
  addAttributes() {
    return {
      ...this.parent?.(),
      titleKind: {
        default: null,
        parseHTML: el => el.getAttribute('data-title-kind') || null,
        renderHTML: attrs => (attrs.titleKind ? { 'data-title-kind': attrs.titleKind } : {})
      }
    };
  }
});

export function nestedExtensions({ placeholder, separator = {}, editorOnly = [] } = {}) {
  return [
    // History off: the editor's own would be a second, competing undo
    // stack that dies with the component. Text history is kept per block
    // in utils/textHistory.js instead, so it outlives a remount.
    // The trailing node keeps an empty line at the end, so there is
    // somewhere to type after a list or a divider -- but not after a
    // heading: a block that was one heading line grew an empty line the
    // moment it was tapped, and kept it (reported 2026-11-22, "a big
    // height margin change" for one line of h1 between two pictures).
    StarterKit.configure({ history: false, listItem: false, trailingNode: { notAfter: ['heading'] } }),
    AnyBlockListItem,
    TaskList,
    AnyBlockTaskItem,
    // TipTap's own markdown package (the markdown lab, stage 4, 2026-11-27),
    // in place of the community tiptap-markdown. Notes are stored as HTML
    // (markdown collapses runs of empty lines; HTML keeps every one); this
    // reads the notes stored as markdown before that (utils/noteFormat.js
    // says which), and gives markdown when copying.
    Markdown,
    // inline:true lets an image sit inside a paragraph — after text, between
    // words, anywhere the caret is — instead of being forced onto its own
    // full-width line. allowBase64 so pasted data: URLs render too.
    ResizableImage.configure({ inline: true, allowBase64: true }),
    InlineSeparator.configure(separator),
    // The fold-away arrow, TipTap's own (asked 2026-11-27). Open or
    // closed is saved in the note, so every device shows it the same
    // (Sora's choice), and it is written with the name an older version
    // keeps it whole by.
    TitledDetails.configure({ persist: true, HTMLAttributes: { 'data-austavia-node': 'details' } }),
    DetailsSummary,
    DetailsContent,
    KeptBlock,
    KeptInline,
    ...editorOnly,
    ...(placeholder == null ? [] : [Placeholder.configure({ placeholder })])
  ];
}
