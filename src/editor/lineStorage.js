/**
 * Where the line editor meets the stored note (the line model, stage A,
 * 2026-11-28): notes stay today's HTML, read with today's parts into the
 * nested form and turned into lines (utils/noteLines.js), and written back
 * the same way, so an older version reads exactly what it always did.
 * Copying and pasting go through the same nested form, so another app, or
 * today's editor, gets today's HTML and markdown.
 *
 * Browser only (it reads and writes HTML); what it decides is in noteLines.js.
 */
import { getSchema, createDocument, getHTMLFromFragment } from '@tiptap/core';
import { DOMParser as PMDOMParser, DOMSerializer, Fragment, Node as PMNode, Slice } from '@tiptap/pm/model';
import { MarkdownManager } from '@tiptap/markdown';
import { nestedExtensions } from './nestedExtensions.js';
import { lineExtensions } from './lineExtensions.js';
import { linesFromPaste, nestedFrom, roundTrip, placePasted } from '../utils/noteLines.js';

let nested = null;
/** Today's parts, without an editor: their schema and their markdown writer. */
function today() {
  if (!nested) {
    const extensions = nestedExtensions();
    nested = { extensions, schema: getSchema(extensions), markdown: null };
  }
  return nested;
}

const nestedJSON = (html, { preserveWhitespace = false } = {}) =>
  createDocument(html || '', today().schema, preserveWhitespace ? { preserveWhitespace: true } : {}).toJSON();

/**
 * A stored note as lines -- `{ doc }` -- or why it opens in today's editor
 * instead (`{ declined }`): one that would not come back with the same lines.
 */
let futureSchema = null;
export function linesForStored(html, options = {}) {
  // The stored form of stage C, where each line carries its settings
  // (`<p data-line="heading1" data-list="numbered">`): nothing writes it yet,
  // but a note in it is read straight into lines -- readers before writers
  // (the design), so this version keeps what a later one writes.
  if (/<[a-z]+[^>]*\sdata-line=/i.test(html || '')) {
    futureSchema = futureSchema || getSchema(lineExtensions());
    return { doc: createDocument(html, futureSchema, options.preserveWhitespace ? { preserveWhitespace: true } : {}).toJSON() };
  }
  const r = roundTrip(nestedJSON(html, options));
  return r.ok ? { doc: r.doc } : { declined: r.why };
}

/** Lines as the HTML a note is stored as -- today's, as an older version writes it. */
export function storedFromLines(linesDoc) {
  const { schema } = today();
  return getHTMLFromFragment(PMNode.fromJSON(schema, nestedFrom(linesDoc)).content, schema);
}

/** Lines as markdown, for the plain text a copy carries. */
export function markdownFromLines(linesDoc) {
  const t = today();
  if (!t.markdown) t.markdown = new MarkdownManager({ extensions: t.extensions });
  return t.markdown.serialize(nestedFrom(linesDoc));
}

/**
 * What a copy puts on the clipboard as HTML and what a paste reads: today's
 * nested HTML both ways, converted to and from lines at the edge.
 * `lineSchema` is read when used, as the editor is made after these.
 */
export function lineClipboard(lineSchema) {
  return {
    clipboardSerializer: {
      serializeFragment(fragment, options) {
        const { schema } = today();
        const doc = nestedFrom({ type: 'doc', content: fragment.toJSON() || [] });
        return DOMSerializer.fromSchema(schema).serializeFragment(PMNode.fromJSON(schema, doc).content, options);
      }
    },
    clipboardParser: {
      parseSlice(dom, options = {}) {
        const { schema } = today();
        const pasted = PMDOMParser.fromSchema(schema).parseSlice(dom, { preserveWhitespace: options.preserveWhitespace });
        const lines = linesFromPaste({ type: 'doc', content: pasted.content.toJSON() || [] });
        // Placed where they land: the line pasted into (ProseMirror hands
        // the position as `context`), and whether writing follows the caret,
        // which the last pasted line is joined to.
        const $at = options.context;
        const target = $at && $at.depth >= 1 ? $at.node(1) : null;
        const placed = target?.type.name === 'line'
          ? placePasted(lines.content, target.attrs, { openEnd: lines.content.length > 1 && $at.parentOffset < target.content.size })
          : lines.content;
        const content = Fragment.fromJSON(lineSchema(), placed);
        // Open at a side only where that side is writing, so pasting into the
        // middle of a line joins its first and last lines to it.
        const open = (node, depth) => (depth > 0 && node?.isTextblock ? 1 : 0);
        return new Slice(content, open(content.firstChild, pasted.openStart), open(content.lastChild, pasted.openEnd));
      }
    }
  };
}
