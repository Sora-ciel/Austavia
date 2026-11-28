import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { storedAs } from '../src/utils/noteFormat.js';

// Asked 2026-11-27 (the markdown lab, stage 4: TipTap's own markdown package).
// The old package read every note as markdown with HTML allowed, so it never
// had to tell the two apart; the new one has to be told. A note saved since
// notes became HTML must open as HTML, and one saved before, as markdown --
// or the old ones open as their raw characters.

const fixtures = JSON.parse(readFileSync(new URL('./fixtures/legacyMarkdown.json', import.meta.url), 'utf8'));

test('every note stored as markdown before notes were HTML is read as markdown', () => {
  for (const note of fixtures.notes) assert.equal(storedAs(note.markdown), 'markdown', note.id);
});

test('every note the editor saves now is read as HTML', () => {
  for (const note of fixtures.notes) assert.equal(storedAs(note.expected), 'html', note.id);
  assert.equal(storedAs('<p></p>'), 'html');
  assert.equal(storedAs('  \n<h1>Title</h1>'), 'html', 'space before the first tag');
});

test('an empty note is HTML: there is nothing to read either way', () => {
  assert.equal(storedAs(''), 'html');
  assert.equal(storedAs(null), 'html');
  assert.equal(storedAs(undefined), 'html');
});

// Found by the markdown lab's old-notes check, 2026-11-27: TipTap's markdown
// reader takes a picture alone on its line out of the line -- its pictures
// are blocks. Austavia's sit in a line, so an old note's picture ended up
// outside any line. Whatever belongs in a line is put back into one.
import { wrapLooseInline } from '../src/utils/noteFormat.js';

const isInline = type => ['text', 'image', 'inlineSeparator', 'hardBreak'].includes(type);

test('a picture read out of an old note sits in a line again', () => {
  const doc = { type: 'doc', content: [{ type: 'paragraph', content: [{ type: 'text', text: 'Before' }] }, { type: 'image', attrs: { src: 'x' } }, { type: 'paragraph' }] };
  assert.deepEqual(wrapLooseInline(doc, isInline).content, [
    { type: 'paragraph', content: [{ type: 'text', text: 'Before' }] },
    { type: 'paragraph', content: [{ type: 'image', attrs: { src: 'x' } }] },
    { type: 'paragraph' }
  ]);
});

test('things side by side out of a line go back into one line together', () => {
  const doc = { type: 'doc', content: [{ type: 'image' }, { type: 'image' }] };
  assert.deepEqual(wrapLooseInline(doc, isInline).content, [{ type: 'paragraph', content: [{ type: 'image' }, { type: 'image' }] }]);
});

test('a picture already in a line, and pictures deep in lists, are left as they are', () => {
  const doc = { type: 'doc', content: [{ type: 'bulletList', content: [{ type: 'listItem', content: [{ type: 'image' }] }] }, { type: 'paragraph', content: [{ type: 'image' }] }] };
  const out = wrapLooseInline(doc, isInline);
  assert.deepEqual(out.content[1], { type: 'paragraph', content: [{ type: 'image' }] });
  assert.deepEqual(out.content[0].content[0].content, [{ type: 'paragraph', content: [{ type: 'image' }] }], 'a list item holds lines too');
});

test('a document with nothing out of place comes back unchanged', () => {
  const doc = { type: 'doc', content: [{ type: 'heading', attrs: { level: 1 }, content: [{ type: 'text', text: 'T' }] }] };
  assert.deepEqual(wrapLooseInline(doc, isInline), doc);
});
