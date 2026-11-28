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

test('every marker meets every place: 16 places by 16 markers', () => {
  assert.equal(PLACES.length, 16);
  assert.equal(MARKERS.length, 16);
  assert.equal(squares().length, 256);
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

test('lists, checkboxes, quotes and code indent; nothing else does', () => {
  assert.deepEqual([...INDENTING_KINDS].sort(), ['blockquote', 'bulletList', 'codeBlock', 'orderedList', 'taskList', 'taskListChecked']);
});

test('containsShape matches a partial shape, in order, and rejects a different one', () => {
  const d = doc({ type: 'paragraph' }, { type: 'heading', attrs: { level: 2, id: 'x' } });
  assert.ok(containsShape(d, doc({ type: 'heading', attrs: { level: 2 } })));
  assert.ok(!containsShape(d, doc({ type: 'heading', attrs: { level: 1 } })));
  assert.ok(!containsShape(d, doc({ type: 'heading' }, { type: 'paragraph' })), 'order matters');
});
