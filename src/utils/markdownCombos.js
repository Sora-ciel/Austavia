/**
 * What every markdown marker should give in every place it can be typed.
 *
 * Asked 2026-11-27: some markdown does not work in some places, some pushes
 * the writing to the right, and each fix was made for the case in front of
 * it. "Make an environment, only in Arial Staging, to test the different
 * combinations and make them follow simple rules ... and those who doesn't
 * work, being stable." This is the table; the markdown lab (src/lab, staging
 * and dev builds only) types every marker into every place in the real editor
 * and checks the result against it. Design:
 * docs/superpowers/specs/2026-11-27-markdown-lab-design.md.
 *
 * markdownShortcuts.js decides what a typed run of characters *means*; this
 * says what should *come of it* in each place. A pair is either:
 *
 * - `applies` -- the marker goes and `shape` (partial editor JSON) appears;
 * - `refused` -- the characters stay as typed, plain, and nothing else moves.
 *
 * The rules, rather than 256 answers written out:
 *
 * - Inside a code block nothing is markdown.
 * - A line marker (heading, list, checkbox, quote, code, back-to-plain) only
 *   means something at the start of a line, and a picture or a divider counts
 *   as one (markdownShortcuts.js, BLOCK_START). After writing it is refused.
 * - It combines with what the line already is: a heading typed in a list item
 *   is a heading inside that item, a list typed on a heading keeps the heading.
 * - Back to plain (`\\ `, `. `) lifts a line out of lists and quotes; an
 *   arrow keeps its lines.
 * - The marker of the list or quote you are already in is refused -- the
 *   editor's toggle would otherwise take you *out* of it, which nobody typing
 *   "- " in a bullet list means.
 * - The divider and the marks need the start of the line, a space, a picture
 *   or a divider before them, and work everywhere but in code.
 */

import { refusedIn } from './markdownShortcuts.js';

/** Where the caret goes in a place's HTML. */
export const CARET = '‸';
/** Stands in for a picture in a place's HTML; the lab swaps in a real one. */
export const LAB_PICTURE = 'LAB_PICTURE';

const P = `<img src="${LAB_PICTURE}">`;
const SEP = '<span data-inline-separator></span>';

/**
 * `path` is what wraps the line, outermost first; `block` what the line is;
 * `lineStart` whether the caret sits where a line effectively begins.
 */
export const PLACES = [
  { id: 'emptyLine', label: 'an empty line', html: `<p>${CARET}</p>`, path: [], block: 'paragraph', lineStart: true },
  { id: 'afterWriting', label: 'after writing', html: `<p>Some writing ${CARET}</p>`, path: [], block: 'paragraph', lineStart: false },
  { id: 'heading1', label: 'heading 1', html: `<h1>${CARET}Title</h1>`, path: [], block: 'heading', level: 1, lineStart: true },
  { id: 'heading2', label: 'heading 2', html: `<h2>${CARET}Title</h2>`, path: [], block: 'heading', level: 2, lineStart: true },
  { id: 'heading3', label: 'heading 3', html: `<h3>${CARET}Title</h3>`, path: [], block: 'heading', level: 3, lineStart: true },
  { id: 'bulletItem', label: 'a bullet item', html: `<ul><li><p>${CARET}Item</p></li></ul>`, path: ['bulletList', 'listItem'], block: 'paragraph', lineStart: true },
  { id: 'numberedItem', label: 'a numbered item', html: `<ol><li><p>${CARET}Item</p></li></ol>`, path: ['orderedList', 'listItem'], block: 'paragraph', lineStart: true },
  { id: 'taskItem', label: 'a checkbox item', html: `<ul data-type="taskList"><li data-type="taskItem" data-checked="false"><p>${CARET}Task</p></li></ul>`, path: ['taskList', 'taskItem'], block: 'paragraph', lineStart: true },
  { id: 'quote', label: 'a quote', html: `<blockquote><p>${CARET}Quote</p></blockquote>`, path: ['blockquote'], block: 'paragraph', lineStart: true },
  { id: 'codeBlock', label: 'a code block', html: `<pre><code>code ${CARET}</code></pre>`, path: [], block: 'codeBlock', lineStart: false },
  { id: 'afterPicture', label: 'straight after a picture', html: `<p>${P}${CARET}</p>`, path: [], block: 'paragraph', lineStart: true },
  { id: 'writingThenPicture', label: 'between writing and a picture', html: `<p>Text ${CARET}${P}</p>`, path: [], block: 'paragraph', lineStart: false },
  { id: 'afterSeparator', label: 'after a divider', html: `<p>Before ${SEP}${CARET}</p>`, path: [], block: 'paragraph', lineStart: true },
  { id: 'nestedList', label: 'a list inside a list', html: `<ul><li><p>Outer</p><ul><li><p>${CARET}Inner</p></li></ul></li></ul>`, path: ['bulletList', 'listItem', 'bulletList', 'listItem'], block: 'paragraph', lineStart: true },
  { id: 'headingInList', label: 'a heading inside a list', html: `<ul><li><h2>${CARET}Title</h2></li></ul>`, path: ['bulletList', 'listItem'], block: 'heading', level: 2, lineStart: true },
  { id: 'afterLineBreak', label: 'after a line break', html: `<p>Some writing<br>${CARET}</p>`, path: [], block: 'paragraph', lineStart: true },
  { id: 'afterBold', label: 'after bold writing', html: `<p><strong>Bold</strong> ${CARET}</p>`, path: [], block: 'paragraph', lineStart: false },
  { id: 'taskInBullet', label: 'a checkbox list inside a bullet item', html: `<ul><li><p>Outer</p><ul data-type="taskList"><li data-type="taskItem" data-checked="false"><p>${CARET}Task</p></li></ul></li></ul>`, path: ['bulletList', 'listItem', 'taskList', 'taskItem'], block: 'paragraph', lineStart: true },
  { id: 'bulletInTask', label: 'a bullet list inside a checkbox item', html: `<ul data-type="taskList"><li data-type="taskItem" data-checked="false"><p>Outer</p><ul><li><p>${CARET}Item</p></li></ul></li></ul>`, path: ['taskList', 'taskItem', 'bulletList', 'listItem'], block: 'paragraph', lineStart: true },
  { id: 'arrowTitle', label: "an arrow's title", html: `<details open data-austavia-node="details"><summary>${CARET}Title</summary><div data-type="detailsContent"><p>Inside</p></div></details>`, path: ['details'], block: 'detailsSummary', lineStart: true },
  { id: 'insideArrow', label: 'inside an arrow', html: `<details open data-austavia-node="details"><summary>Title</summary><div data-type="detailsContent"><p>${CARET}Inside</p></div></details>`, path: ['details', 'detailsContent'], block: 'paragraph', lineStart: true }
];

export const MARKERS = [
  { id: 'h1', typed: '# ', kind: 'heading1' },
  { id: 'h2', typed: '## ', kind: 'heading2' },
  { id: 'h3', typed: '### ', kind: 'heading3' },
  { id: 'bullet', typed: '- ', kind: 'bulletList' },
  { id: 'numbered', typed: '1. ', kind: 'orderedList' },
  { id: 'task', typed: '[ ] ', kind: 'taskList' },
  { id: 'taskChecked', typed: '[x] ', kind: 'taskListChecked' },
  { id: 'quote', typed: '> ', kind: 'blockquote' },
  { id: 'arrow', typed: '>> ', kind: 'details' },
  { id: 'code3', typed: '``` ', kind: 'codeBlock' },
  { id: 'separator', typed: '---', kind: 'separator' },
  { id: 'bold', typed: '**bold**', kind: 'bold' },
  { id: 'italic', typed: '*italic*', kind: 'italic' },
  { id: 'strike', typed: '~~strike~~', kind: 'strike' },
  { id: 'code', typed: '`code`', kind: 'code' },
  { id: 'backslash', typed: '\\ ', kind: 'paragraph' },
  { id: 'dot', typed: '. ', kind: 'paragraph' }
];

export const INDENTING_KINDS = new Set(['bulletList', 'orderedList', 'taskList', 'taskListChecked', 'blockquote', 'codeBlock', 'details']);

const LISTS = { bulletList: 'listItem', orderedList: 'listItem', taskList: 'taskItem', taskListChecked: 'taskItem' };
const MARK_TEXT = { bold: 'bold', italic: 'italic', strike: 'strike', code: 'code' };

/** Nest `inner` inside the node types of `path`, outermost first. */
function wrap(path, inner) {
  return path.reduceRight((child, type) => ({ type, content: [child] }), inner);
}

function line(place, content) {
  const node = { type: place.block };
  if (place.level) node.attrs = { level: place.level };
  if (content) node.content = content;
  return node;
}

const applies = node => ({ outcome: 'applies', shape: { type: 'doc', content: [node] } });
const REFUSED = Object.freeze({ outcome: 'refused', shape: null });

function lineMarker(place, kind) {
  if (!place.lineStart) return REFUSED;
  const kept = line(place); // what the line is now, kept inside what it becomes

  // The same rules the editor follows (markdownShortcuts.js, refusedIn),
  // before anything is decided: the marker of the list or quote the line is
  // already in, anything in code or in an arrow's title, stays as typed.
  const ancestors = [place.block, ...[...place.path].reverse()];
  // In the editor's names: heading1-3 are all 'heading', a ticked checkbox a 'taskList'.
  const list = kind === 'taskListChecked' ? 'taskList' : kind.startsWith('heading') ? 'heading' : kind;
  const lineHasObjects = place.html.includes(LAB_PICTURE) || place.html.includes('data-inline-separator');
  if (refusedIn(list, ancestors, { lineHasObjects })) return REFUSED;

  if (kind.startsWith('heading')) {
    return applies(wrap(place.path, { type: 'heading', attrs: { level: Number(kind.slice(-1)) } }));
  }
  // Back to plain lifts the line out of lists and quotes, but an arrow keeps
  // its lines: it holds many, and lifting one out of the middle would split
  // it in two.
  if (kind === 'paragraph') {
    const inArrow = place.path.lastIndexOf('detailsContent');
    return applies(wrap(inArrow >= 0 ? place.path.slice(0, inArrow + 1) : [], { type: 'paragraph' }));
  }
  if (kind === 'codeBlock') return applies(wrap(place.path, { type: 'codeBlock' }));


  if (kind === 'details') {
    return applies(wrap(place.path, {
      type: 'details',
      attrs: { open: true },
      content: [{ type: 'detailsSummary' }, { type: 'detailsContent', content: [{ type: 'paragraph' }] }]
    }));
  }

  if (kind === 'blockquote') return applies(wrap([...place.path, 'blockquote'], kept));

  // A list.
  const item = LISTS[kind];
  const innermostList = [...place.path].reverse().find(t => t in LISTS);
  const inner = { type: item, content: [kept] };
  if (kind === 'taskListChecked') inner.attrs = { checked: true };
  // Typed in another kind of list, that list becomes this kind; elsewhere
  // the line is wrapped in a new one.
  const path = innermostList
    ? [...place.path.slice(0, place.path.lastIndexOf(innermostList)), list]
    : [...place.path, list];
  return applies(wrap(path, inner));
}

/** What `markerId` typed in `placeId` should give. */
export function expectedFor(placeId, markerId) {
  const place = PLACES.find(p => p.id === placeId);
  const marker = MARKERS.find(m => m.id === markerId);
  if (!place || !marker) throw new Error(`no such square: ${placeId} · ${markerId}`);
  if (place.block === 'codeBlock') return REFUSED;

  if (marker.kind in MARK_TEXT) {
    const text = marker.typed.replace(/[*~`]/g, '');
    return applies(wrap(place.path, line(place, [{ type: 'text', text, marks: [{ type: MARK_TEXT[marker.kind] }] }])));
  }
  if (marker.kind === 'separator') {
    if (refusedIn('horizontalRule', [place.block, ...[...place.path].reverse()])) return REFUSED;
    return applies(wrap(place.path, line(place, [{ type: 'inlineSeparator' }])));
  }
  return lineMarker(place, marker.kind);
}

/**
 * Whether `actual` (editor JSON) contains `shape`: every key of `shape` at the
 * same place with an equal value, objects compared by their keys alone, and an
 * array matched when `shape`'s items match items of `actual` in order.
 */
export function containsShape(actual, shape) {
  if (shape === null || typeof shape !== 'object') return actual === shape;
  if (Array.isArray(shape)) {
    if (!Array.isArray(actual)) return false;
    let i = 0;
    for (const want of shape) {
      while (i < actual.length && !containsShape(actual[i], want)) i += 1;
      if (i === actual.length) return false;
      i += 1;
    }
    return true;
  }
  if (!actual || typeof actual !== 'object') return false;
  return Object.keys(shape).every(key => containsShape(actual[key], shape[key]));
}

/** Every place with every marker. */
export function squares() {
  return PLACES.flatMap(place => MARKERS.map(marker => ({ place, marker, expected: expectedFor(place.id, marker.id) })));
}
