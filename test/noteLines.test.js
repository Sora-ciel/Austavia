import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

import { linesFrom, nestedFrom, sameLines, roundTrip, linesFromPaste } from '../src/utils/noteLines.js';

// The line model, stage A (Sora, 2026-11-28): notes stay stored as today's
// HTML "for lower versions, and new versions will use the newer way", so an
// older version is never broken. Every note is turned into lines when it
// opens and back into today's nested form when it saves; one that would not
// come back with the same lines declines rather than being guessed at
// (CLAUDE.md). Design: docs/superpowers/specs/2026-11-28-line-model-design.md.

const fixtures = JSON.parse(readFileSync(new URL('./fixtures/nestedNotes.json', import.meta.url)));
const { notes, declines } = fixtures;

const lines = name => {
  const r = linesFrom(notes[name]);
  assert.ok(r.doc, `${name} declined: ${r.declined}`);
  return r.doc.content;
};
const textOf = node => node.text || (node.content || []).map(textOf).join('') + (node.attrs?.html || '');
const find = (node, path) => {
  if (!path.length) return true;
  return (node.content || []).some(child => child.type === path[0] && find(child, path.slice(1)));
};

test("every structure today's editor writes comes back with the same lines", () => {
  for (const [name, note] of Object.entries(notes)) {
    if (name in declines) continue;
    const r = roundTrip(note);
    assert.ok(r.ok, `${name}: ${r.why}`);
  }
});

test('a structure lines cannot hold declines, rather than being guessed at', () => {
  for (const [name, why] of Object.entries(declines)) {
    assert.deepEqual(linesFrom(notes[name]), { declined: why }, name);
    assert.equal(roundTrip(notes[name]).ok, false);
  }
});

test('nothing is lost: every word of every fixture is in its lines', () => {
  for (const [name, note] of Object.entries(notes)) {
    if (name in declines) continue;
    const r = linesFrom(note);
    assert.equal(textOf(r.doc), textOf(note), name);
    assert.equal(textOf(nestedFrom(r.doc)), textOf(note), name);
  }
});

test('a numbered heading is still a list item holding a heading when saved, so older versions read it as before', () => {
  const [title] = lines('headingInItem');
  assert.equal(title.attrs.kind, 'heading1');
  assert.equal(title.attrs.list, 'numbered');
  assert.ok(find(nestedFrom(linesFrom(notes.headingInItem).doc), ['orderedList', 'listItem', 'heading']));
});

test('two numbered lists side by side keep their own numbering', () => {
  const l = lines('twoListsSideBySide');
  assert.equal(l[2].attrs.start, 1);
  const saved = nestedFrom(linesFrom(notes.twoListsSideBySide).doc);
  assert.equal(saved.content.filter(n => n.type === 'orderedList').length, 2);
});

test('a list that starts at 3 still starts at 3', () => {
  assert.equal(lines('startAtThree')[0].attrs.start, 3);
  assert.equal(nestedFrom(linesFrom(notes.startAtThree).doc).content[0].attrs.start, 3);
});

test('a list that starts at 1 after other writing needs no restart of its own', () => {
  assert.equal(linesFrom({ type: 'doc', content: [{ type: 'paragraph' }, ...notes.startAtThree.content.map(l => ({ ...l, attrs: { ...l.attrs, start: 1 } }))] }).doc.content[1].attrs.start, null);
});

test('a second paragraph in a list item is a line that continues the item', () => {
  const [first, second] = lines('secondParagraph');
  assert.equal(first.attrs.list, 'bullet');
  assert.equal(second.attrs.list, 'continues');
  assert.equal(second.attrs.level, first.attrs.level);
});

test('a list three deep has its lines at levels 0, 1 and 2', () => {
  assert.deepEqual(lines('nestedThreeDeep').map(l => [l.attrs.list, l.attrs.level, l.attrs.checked]), [
    ['bullet', 0, false], ['numbered', 1, false], ['checkbox', 2, true], ['checkbox', 2, false], ['bullet', 0, false]
  ]);
});

test('what is inside an arrow is one level deeper than its title', () => {
  const [title, inside, x] = lines('detailsOpen');
  assert.equal(title.attrs.arrow, 'open');
  assert.equal(inside.attrs.level, 1);
  assert.equal(x.attrs.list, 'bullet');
  assert.equal(x.attrs.level, 1);
  assert.equal(lines('detailsClosed')[0].attrs.arrow, 'closed');
  assert.equal(lines('detailsClosed')[2].attrs.level, 0);
});

test("a heading as an arrow's title is saved as a mark older versions skip", () => {
  const [title] = lines('headingTitledDetails');
  assert.equal(title.attrs.kind, 'heading2');
  const saved = nestedFrom(linesFrom(notes.headingTitledDetails).doc);
  assert.equal(saved.content[0].type, 'details');
  assert.equal(saved.content[0].attrs.titleKind, 'heading2');
});

test('a numbered arrow is saved as a list item holding the arrow', () => {
  const [title] = lines('numberedDetails');
  assert.equal(title.attrs.list, 'numbered');
  assert.equal(title.attrs.arrow, 'open');
  assert.ok(find(nestedFrom(linesFrom(notes.numberedDetails).doc), ['orderedList', 'listItem', 'details']));
});

test('a quote made a list is saved as a list inside a quote', () => {
  const [a] = lines('listInQuote');
  assert.equal(a.attrs.kind, 'quote');
  assert.equal(a.attrs.list, 'bullet');
  assert.ok(find(nestedFrom(linesFrom(notes.listInQuote).doc), ['blockquote', 'bulletList', 'listItem', 'paragraph']));
});

test('code stays one block, and keeps its language', () => {
  const [c] = lines('codeTop');
  assert.equal(c.type, 'codeBlock');
  assert.equal(c.attrs.language, 'js');
  assert.equal(c.attrs.kind, 'code');
});

test('sameLines tells a changed line from an unchanged one', () => {
  const a = linesFrom(notes.secondParagraph).doc;
  const b = JSON.parse(JSON.stringify(a));
  assert.ok(sameLines(a, b));
  b.content[1].attrs.list = 'bullet';
  assert.ok(!sameLines(a, b));
});

test('pasting what lines cannot hold keeps every word, as plain lines', () => {
  for (const name of Object.keys(declines)) {
    const doc = linesFromPaste(notes[name]);
    assert.equal(textOf(doc), textOf(notes[name]), name);
    assert.ok(doc.content.every(line => line.attrs.level === 0 && line.attrs.list === 'none'), name);
  }
});

test('pasting what lines can hold converts it as opening a note does', () => {
  assert.deepEqual(linesFromPaste(notes.nestedThreeDeep), linesFrom(notes.nestedThreeDeep).doc);
});

test('every note, as opened, already has levels it can have, so working them out again changes nothing', async () => {
  const { normaliseLevels } = await import('../src/utils/lineRules.js');
  for (const [name, note] of Object.entries(notes)) {
    if (name in declines) continue;
    const attrs = linesFrom(note).doc.content.map(l => l.attrs);
    assert.deepEqual(normaliseLevels(attrs), attrs, name);
  }
});

// From the final review, 2026-11-28.
test('pasting keeps what converts and makes plain lines only of what does not', async () => {
  const doc = linesFromPaste({ type: 'doc', content: [...notes.nestedThreeDeep.content, ...notes.quoteInQuote.content] });
  assert.equal(doc.content[0].attrs.list, 'bullet');
  assert.equal(doc.content[doc.content.length - 1].attrs.list, 'none');
  assert.equal(textOf(doc), textOf(notes.nestedThreeDeep) + textOf(notes.quoteInQuote));
});

test('pasted lines land at the level of the line they are pasted into', async () => {
  const { placePasted } = await import('../src/utils/noteLines.js');
  const { PLAIN } = await import('../src/utils/lineRules.js');
  const pasted = [{ type: 'line', attrs: { ...PLAIN } }, { type: 'line', attrs: { ...PLAIN } }, { type: 'line', attrs: { ...PLAIN, list: 'bullet' } }];
  // Inside an arrow: plain lines stay inside it.
  const inArrow = placePasted(pasted, { ...PLAIN, level: 1 }, { openEnd: false });
  assert.deepEqual(inArrow.map(l => [l.attrs.level, l.attrs.list]), [[1, 'none'], [1, 'none'], [1, 'bullet']]);
  // In a list item: plain lines continue the item; the last, joined to the
  // rest of the line, keeps the line's own settings.
  const inItem = placePasted(pasted, { ...PLAIN, list: 'bullet' }, { openEnd: true });
  assert.deepEqual(inItem.map(l => [l.attrs.level, l.attrs.list]), [[0, 'continues'], [0, 'continues'], [0, 'bullet']]);
});

test('opening a long note with many lists takes no longer than one with a single list', () => {
  const p = text => ({ type: 'paragraph', content: [{ type: 'text', text }] });
  const many = { type: 'doc', content: Array.from({ length: 2500 }, (_, i) => ({ type: 'orderedList', attrs: { start: 1 + (i % 3), type: null }, content: [{ type: 'listItem', content: [p('a')] }, { type: 'listItem', content: [p('b')] }] })) };
  const t0 = performance.now();
  const r = roundTrip(many);
  const ms = performance.now() - t0;
  assert.ok(r.ok, r.why);
  assert.ok(ms < 400, `${Math.round(ms)} ms for 5000 lines in 2500 lists`);
});
