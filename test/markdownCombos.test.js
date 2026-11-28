import { test } from 'node:test';
import assert from 'node:assert/strict';

import {
  PLACES,
  MARKERS,
  CARET,
  INDENTING_KINDS,
  expectedFor,
  containsShape,
  squares
} from '../src/utils/markdownCombos.js';
import { shortcutFor, markShortcutFor } from '../src/utils/markdownShortcuts.js';

// Asked 2026-11-27: "make an environment, only in Arial Staging, to be able to
// test the different combinations and make them follow simple rules -- combos
// of markdown we should be able to have work well, and those who doesn't work,
// being stable and work well." This is the table the markdown lab checks the
// real editor against: what every marker should give in every place. A square
// that is refused must leave the typed characters as plain text and change
// nothing else -- that is "stable".

const doc = (...content) => ({ type: 'doc', content });

test('every marker meets every place: 21 places by 17 markers', () => {
  assert.equal(PLACES.length, 21);
  assert.equal(MARKERS.length, 17);
  assert.equal(squares().length, 357);
});

test('every place says where the caret goes, once', () => {
  for (const place of PLACES) {
    assert.equal(place.html.split(CARET).length, 2, place.id);
  }
});

test('every marker is one the editor itself recognises as that kind', () => {
  // So the table and markdownShortcuts.js cannot drift apart.
  for (const m of MARKERS) {
    const found = shortcutFor(m.typed) || markShortcutFor(m.typed);
    assert.ok(found, `${m.id} is not recognised`);
    const kind = found.kind === 'heading' ? `heading${found.level}`
      : found.kind === 'horizontalRule' ? 'separator'
      : found.kind === 'taskList' && found.checked ? 'taskListChecked'
      : found.kind;
    assert.equal(kind, m.kind, m.id);
  }
});

test('a heading typed in a list item becomes a heading inside that item', () => {
  const e = expectedFor('bulletItem', 'h1');
  assert.equal(e.outcome, 'applies');
  const result = doc({ type: 'bulletList', content: [{ type: 'listItem', content: [{ type: 'heading', attrs: { level: 1 }, content: [{ type: 'text', text: 'Item' }] }] }] });
  assert.ok(containsShape(result, e.shape));
});

test('a title can be turned into a list: the heading stays a heading inside it', () => {
  const e = expectedFor('heading1', 'bullet');
  assert.equal(e.outcome, 'applies');
  assert.ok(containsShape(doc({ type: 'bulletList', content: [{ type: 'listItem', content: [{ type: 'heading', attrs: { level: 1 } }] }] }), e.shape));
});

test('nothing is markdown inside a code block: the characters stay as typed', () => {
  for (const m of MARKERS) assert.equal(expectedFor('codeBlock', m.id).outcome, 'refused', m.id);
});

test('a line marker after writing is refused, not half-applied', () => {
  assert.equal(expectedFor('afterWriting', 'h1').outcome, 'refused');
  assert.equal(expectedFor('afterWriting', 'h1').shape, null);
});

test('the marker of the list you are already in is refused, not a toggle out of it', () => {
  assert.equal(expectedFor('bulletItem', 'bullet').outcome, 'refused');
  assert.equal(expectedFor('numberedItem', 'numbered').outcome, 'refused');
});

test('bold works straight after a picture', () => {
  const e = expectedFor('afterPicture', 'bold');
  assert.equal(e.outcome, 'applies');
  assert.ok(containsShape(doc({ type: 'paragraph', content: [{ type: 'image' }, { type: 'text', text: 'bold', marks: [{ type: 'bold' }] }] }), e.shape));
});

test('a separator goes after writing, on the same line', () => {
  const e = expectedFor('afterWriting', 'separator');
  assert.equal(e.outcome, 'applies');
  assert.ok(containsShape(doc({ type: 'paragraph', content: [{ type: 'text', text: 'Some writing ' }, { type: 'inlineSeparator' }] }), e.shape));
});

test('lists, checkboxes, quotes, code and arrows indent; nothing else does', () => {
  assert.deepEqual([...INDENTING_KINDS].sort(), ['blockquote', 'bulletList', 'codeBlock', 'details', 'orderedList', 'taskList', 'taskListChecked']);
});

test('containsShape matches a partial shape, in order, and rejects a different one', () => {
  const d = doc({ type: 'paragraph' }, { type: 'heading', attrs: { level: 2, id: 'x' } });
  assert.ok(containsShape(d, doc({ type: 'heading', attrs: { level: 2 } })));
  assert.ok(!containsShape(d, doc({ type: 'heading', attrs: { level: 1 } })));
  assert.ok(!containsShape(d, doc({ type: 'heading' }, { type: 'paragraph' })), 'order matters');
});

test('>> on a line makes it the title of an open arrow, with a line inside', () => {
  const e = expectedFor('emptyLine', 'arrow');
  assert.equal(e.outcome, 'applies');
  assert.ok(containsShape(doc({ type: 'details', attrs: { open: true }, content: [{ type: 'detailsSummary' }, { type: 'detailsContent', content: [{ type: 'paragraph' }] }] }), e.shape));
});

test('a line with a picture cannot become an arrow\'s title', () => {
  assert.equal(expectedFor('afterPicture', 'arrow').outcome, 'refused');
  assert.equal(expectedFor('afterSeparator', 'arrow').outcome, 'refused');
});

test('markdown works inside an arrow: a heading there stays inside it', () => {
  const e = expectedFor('insideArrow', 'h1');
  assert.ok(containsShape(doc({ type: 'details', content: [{ type: 'detailsSummary' }, { type: 'detailsContent', content: [{ type: 'heading', attrs: { level: 1 } }] }] }), e.shape));
});

test('an arrow indents what it holds', () => {
  assert.ok(INDENTING_KINDS.has('details'));
});

test('back to plain inside an arrow leaves the line in the arrow', () => {
  // An arrow holds many lines; lifting one out would split it in two.
  const e = expectedFor('insideArrow', 'backslash');
  assert.ok(containsShape(doc({ type: 'details', content: [{ type: 'detailsSummary' }, { type: 'detailsContent', content: [{ type: 'paragraph' }] }] }), e.shape));
  assert.ok(!containsShape(doc({ type: 'paragraph' }), e.shape));
});

test('a checkbox line in a list nested in a bullet item becomes a bullet list inside that item', () => {
  // Found by the final review, 2026-11-27.
  const e = expectedFor('taskInBullet', 'bullet');
  assert.equal(e.outcome, 'applies');
  assert.ok(containsShape(doc({ type: 'bulletList', content: [{ type: 'listItem', content: [{ type: 'paragraph' }, { type: 'bulletList', content: [{ type: 'listItem', content: [{ type: 'paragraph' }] }] }] }] }), e.shape));
});

test('in an arrow\'s title only marks apply; line markers and dividers stay as typed', () => {
  assert.equal(expectedFor('arrowTitle', 'separator').outcome, 'refused');
  assert.equal(expectedFor('arrowTitle', 'h1').outcome, 'refused');
  assert.equal(expectedFor('arrowTitle', 'bold').outcome, 'applies');
});

test('a heading typed after a line break becomes its own line, under the writing', () => {
  // Reported 2026-11-27 in Single Note: "# anymore" after <br><br> stayed text.
  const e = expectedFor('afterLineBreak', 'h1');
  assert.equal(e.outcome, 'applies');
  assert.ok(containsShape(doc({ type: 'paragraph' }, { type: 'heading', attrs: { level: 1 } }), e.shape));
});
