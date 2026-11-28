/**
 * Whether a note's stored writing is HTML or the markdown notes were stored as
 * before they became HTML.
 *
 * Asked 2026-11-27 (the markdown lab, stage 4: TipTap's own markdown package).
 * The old package read everything as markdown with HTML allowed, so it never
 * had to choose; the new one has to be told, and a note told wrong opens as
 * its raw characters. What the editor saves always begins with a tag, and
 * what was typed as markdown does not -- a line of writing, a `#`, a `-`.
 * An empty note is HTML: there is nothing to read either way.
 */
export function storedAs(content) {
  if (typeof content !== 'string') return 'html';
  const start = content.trimStart();
  if (!start || start.startsWith('<')) return 'html';
  return 'markdown';
}

const TEXTBLOCKS = new Set(['paragraph', 'heading', 'codeBlock', 'detailsSummary']);

/**
 * Puts back into a line whatever belongs in one but was read out of it.
 *
 * Found by the markdown lab's old-notes check (2026-11-27): TipTap's
 * markdown reader takes a picture alone on its line out of the line, as its
 * pictures are blocks. Austavia's sit in a line (they can go between words),
 * so an old note's picture ended up outside any line. Runs of such things
 * side by side go into one line; anything already in a line is left alone.
 * `isInline(type)` and `isTextblock(type)` come from the editor's schema.
 */
export function wrapLooseInline(node, isInline, isTextblock = type => TEXTBLOCKS.has(type)) {
  if (!node || !Array.isArray(node.content) || isTextblock(node.type)) return node;
  const content = [];
  let run = null;
  for (const child of node.content) {
    if (isInline(child.type)) {
      if (!run) { run = { type: 'paragraph', content: [] }; content.push(run); }
      run.content.push(child);
    } else {
      run = null;
      content.push(wrapLooseInline(child, isInline, isTextblock));
    }
  }
  return { ...node, content };
}
