import { test } from 'node:test';
import assert from 'node:assert/strict';

import { LINE_PLACES, MARKERS, lineExpectedFor, lineSquares } from '../src/utils/lineCombos.js';

// The markdown lab's table for the line editor: what every marker typed in
// every kind of line should give, worked out from utils/lineRules.js. Sora's
// two reports of 2026-11-28 are squares in it, and these tests say so.

test('every kind of line meets every marker', () => {
  assert.equal(lineSquares().length, LINE_PLACES.length * MARKERS.length);
});

test("a numbered title's number belongs to the title: # on a numbered line keeps the number", () => {
  const r = lineExpectedFor('numbered', 'h1');
  assert.equal(r.outcome, 'applies');
  assert.equal(r.lines[0].settings.kind, 'heading1');
  assert.equal(r.lines[0].settings.list, 'numbered');
  assert.equal(r.lines[0].text, 'Item');
});

test('1. typed under a numbered list starts at 1, not where the list stopped', () => {
  const r = lineExpectedFor('afterList', 'numbered');
  assert.equal(r.outcome, 'applies');
  assert.equal(r.lines[3].settings.list, 'numbered');
  assert.equal(r.lines[3].settings.start, 1);
});

test('". " on a plain line stays as typed; on a numbered title it makes the line plain', () => {
  assert.equal(lineExpectedFor('emptyLine', 'dot').outcome, 'refused');
  const r = lineExpectedFor('numberedHeading', 'dot');
  assert.equal(r.outcome, 'applies');
  assert.equal(r.lines[0].settings.kind, 'plain');
  assert.equal(r.lines[0].settings.list, 'none');
});

test("an arrow's title can be made a heading or numbered (Sora, 2026-11-28)", () => {
  assert.equal(lineExpectedFor('arrowTitle', 'h2').lines[0].settings.kind, 'heading2');
  assert.equal(lineExpectedFor('arrowTitle', 'numbered').lines[0].settings.list, 'numbered');
});

test('a marker after a line break starts a line of its own', () => {
  const r = lineExpectedFor('afterLineBreak', 'h1');
  assert.equal(r.lines.length, 2);
  assert.equal(r.lines[0].text, 'Some writing');
  assert.equal(r.lines[1].settings.kind, 'heading1');
  assert.deepEqual(r.caret, { line: 1, offset: 0 });
});

test('inside code nothing is markdown', () => {
  for (const m of MARKERS) assert.equal(lineExpectedFor('code', m.id).outcome, 'refused', m.id);
});

test('a marker typed after writing stays as typed, a divider and marks excepted', () => {
  assert.equal(lineExpectedFor('afterWriting', 'h1').outcome, 'refused');
  assert.equal(lineExpectedFor('afterWriting', 'separator').outcome, 'separator');
  assert.equal(lineExpectedFor('afterWriting', 'bold').outcome, 'mark');
});
