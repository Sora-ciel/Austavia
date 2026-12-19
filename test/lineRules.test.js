import { test } from 'node:test';
import assert from 'node:assert/strict';

import { PLAIN, afterMarker, afterEnter, afterTab, afterBackspace, normaliseLevels, arrowsWithNothingInside, foldingArrowOf, afterArrowPress, numbers } from '../src/utils/lineRules.js';
import { shortcutFor } from '../src/utils/markdownShortcuts.js';

// Asked by Sora, 2026-11-28: writing should follow rules "with a hierarchy
// ... (same rules for things that are basically the same) and rules that
// doesn't contradict", "searching for ease of use, and consistency of it
// working". A heading made a numbered list had its number at the list's size,
// and `1. ` typed after leaving a list with `. ` continued at 4. These rules
// were wanted; the design is docs/superpowers/specs/2026-11-28-line-model-design.md.
// Before deleting one because it looks wrong, read that.

const line = attrs => ({ ...PLAIN, ...attrs });
const n = line({ list: 'numbered' });
const plain = line({});

test('a heading made a numbered list keeps its heading: the settings combine', () => {
  const r = afterMarker(line({ kind: 'heading1' }), shortcutFor('1. '));
  assert.equal(r.line.kind, 'heading1');
  assert.equal(r.line.list, 'numbered');
});

test('a numbered line made a heading keeps its number', () => {
  const r = afterMarker(n, shortcutFor('## '));
  assert.equal(r.line.kind, 'heading2');
  assert.equal(r.line.list, 'numbered');
});

test('a quote can be a bullet, and a bullet a quote', () => {
  assert.equal(afterMarker(line({ kind: 'quote' }), shortcutFor('- ')).line.list, 'bullet');
  assert.equal(afterMarker(line({ list: 'bullet' }), shortcutFor('> ')).line.kind, 'quote');
});

test('". " brings a line back to plain, whatever it was, and keeps the writing', () => {
  const from = line({ kind: 'heading2', list: 'numbered', level: 2, arrow: 'open', start: 3 });
  assert.deepEqual(afterMarker(from, shortcutFor('. ')).line, PLAIN);
  assert.deepEqual(afterMarker(from, shortcutFor('\\ ')).line, PLAIN);
});

test('the marker of a setting the line already has stays as typed', () => {
  assert.deepEqual(afterMarker(line({ list: 'bullet' }), shortcutFor('- ')), { refused: true });
  assert.deepEqual(afterMarker(line({ kind: 'heading2' }), shortcutFor('## ')), { refused: true });
  assert.deepEqual(afterMarker(line({ kind: 'quote' }), shortcutFor('> ')), { refused: true });
  assert.deepEqual(afterMarker(line({ list: 'checkbox' }), shortcutFor('[ ] ')), { refused: true });
  assert.deepEqual(afterMarker(line({ arrow: 'open' }), shortcutFor('>> ')), { refused: true });
  // A plain line already has everything ". " sets.
  assert.deepEqual(afterMarker(plain, shortcutFor('. ')), { refused: true });
});

test('a heading of another size changes only the size', () => {
  const r = afterMarker(line({ kind: 'heading1', list: 'bullet', level: 1 }), shortcutFor('### '));
  assert.deepEqual(r.line, line({ kind: 'heading3', list: 'bullet', level: 1 }));
});

test('another list mark changes only the mark, at the same level', () => {
  const r = afterMarker(line({ list: 'bullet', level: 2, kind: 'heading1' }), shortcutFor('[x] '));
  assert.deepEqual(r.line, line({ list: 'checkbox', checked: true, level: 2, kind: 'heading1' }));
});

test('a typed number is where the numbering starts', () => {
  assert.equal(afterMarker(plain, shortcutFor('1. ')).line.start, 1);
  assert.equal(afterMarker(plain, shortcutFor('5. ')).line.start, 5);
});

test('">> " makes the line an arrow title, open, and keeps its other settings', () => {
  const r = afterMarker(line({ kind: 'heading2', list: 'numbered' }), shortcutFor('>> '));
  assert.deepEqual(r.line, line({ kind: 'heading2', list: 'numbered', arrow: 'open' }));
});

test('a line holding a picture or a divider cannot become an arrow', () => {
  assert.deepEqual(afterMarker(plain, shortcutFor('>> '), { lineHasObjects: true }), { refused: true });
});

test('inside code nothing is markdown', () => {
  assert.deepEqual(afterMarker(line({ kind: 'code' }), shortcutFor('# ')), { refused: true });
});

test('``` makes the line code', () => {
  assert.equal(afterMarker(plain, shortcutFor('``` ')).line.kind, 'code');
});

test('a typed 1. restarts the numbering, whatever is above it', () => {
  assert.deepEqual(numbers([n, n, n, plain, { ...n, start: 1 }]), [1, 2, 3, null, 1]);
  assert.deepEqual(numbers([n, n, { ...n, start: 1 }]), [1, 2, 1]);
  assert.deepEqual(numbers([{ ...n, start: 4 }, n]), [4, 5]);
});

test('a deeper line does not interrupt the count', () => {
  assert.deepEqual(numbers([n, n, line({ list: 'bullet', level: 1 }), n]), [1, 2, null, 3]);
  assert.deepEqual(numbers([n, line({ list: 'continues' }), n]), [1, null, 2]);
});

test('a line at the same level that is not numbered ends the count', () => {
  assert.deepEqual(numbers([n, plain, n]), [1, null, 1]);
  assert.deepEqual(numbers([n, line({ list: 'bullet' }), n]), [1, null, 1]);
});

test('a shallower line ends the count of the deeper lines', () => {
  const deep = { ...n, level: 1 };
  assert.deepEqual(numbers([n, deep, deep, n, deep]), [1, 1, 2, 2, 1]);
});

test('Enter on a list line makes the next line the same list at the same level', () => {
  const r = afterEnter(line({ list: 'numbered', level: 1, start: 3, kind: 'heading1' }), { empty: false });
  assert.deepEqual(r, { split: line({ list: 'numbered', level: 1 }) });
});

test('Enter on a quote stays in the quote', () => {
  assert.deepEqual(afterEnter(line({ kind: 'quote' }), { empty: false }), { split: line({ kind: 'quote' }) });
});

test('a checkbox line Enter makes is unchecked', () => {
  assert.equal(afterEnter(line({ list: 'checkbox', checked: true }), { empty: false }).split.checked, false);
});

test('Enter on an arrow title makes the first line inside it', () => {
  assert.deepEqual(afterEnter(line({ arrow: 'open', level: 1, kind: 'heading2' }), { empty: false }), { split: line({ level: 2 }) });
});

test('Enter on an empty indented list line moves it out one level, staying in the list', () => {
  assert.deepEqual(afterEnter(line({ list: 'bullet', level: 2 }), { empty: true }), { becomes: line({ list: 'bullet', level: 1 }) });
});

test('Enter on an empty list line at level 0 makes it plain', () => {
  assert.deepEqual(afterEnter(line({ list: 'numbered', kind: 'heading1' }), { empty: true }), { becomes: PLAIN });
});

test('Enter on an empty quote line leaves the quote', () => {
  assert.deepEqual(afterEnter(line({ kind: 'quote' }), { empty: true }), { becomes: PLAIN });
});

test('Enter on an empty line inside an arrow leaves the arrow', () => {
  assert.deepEqual(afterEnter(line({ level: 1 }), { empty: true }), { becomes: PLAIN });
});

test('Tab moves a list line one level in, Shift+Tab one level out; a plain line has no levels', () => {
  const b = line({ list: 'bullet', level: 1 });
  assert.equal(afterTab(b, { shift: false }).level, 2);
  assert.equal(afterTab(b, { shift: true }).level, 0);
  assert.equal(afterTab(line({ list: 'bullet' }), { shift: true }).level, 0);
  assert.deepEqual(afterTab(plain, { shift: false }), plain);
});

test("an arrow's title cannot become code, which is a block and not a line", () => {
  assert.deepEqual(afterMarker(line({ arrow: 'open' }), shortcutFor('``` ')), { refused: true });
});

// Backspace at the start of a line takes off its marks one at a time, the
// nearest to the writing first, before it joins the line to the one above.
test('Backspace at the start of a list line takes its mark off and keeps it under the item above', () => {
  const lines = [line({ list: 'bullet' }), line({ list: 'bullet' })];
  assert.deepEqual(afterBackspace(lines, 1), line({ list: 'continues' }));
});

test('Backspace on the first line of a list makes it plain', () => {
  assert.deepEqual(afterBackspace([plain, line({ list: 'numbered', start: 1 })], 1), PLAIN);
});

test('Backspace on a list line inside an arrow keeps it inside the arrow', () => {
  const lines = [line({ arrow: 'open' }), line({ list: 'bullet', level: 1 })];
  assert.deepEqual(afterBackspace(lines, 1), line({ level: 1 }));
});

test('Backspace on a line that continues an item makes it plain', () => {
  assert.deepEqual(afterBackspace([line({ list: 'bullet' }), line({ list: 'continues' })], 1), PLAIN);
});

test('Backspace on an arrow title takes the arrow off, then a heading becomes plain writing', () => {
  assert.deepEqual(afterBackspace([line({ arrow: 'open', kind: 'heading2' })], 0), line({ kind: 'heading2' }));
  assert.deepEqual(afterBackspace([line({ kind: 'heading2' })], 0), PLAIN);
  assert.deepEqual(afterBackspace([line({ kind: 'quote' })], 0), PLAIN);
});

test('Backspace at the start of plain writing joins it to the line above, as always', () => {
  assert.equal(afterBackspace([plain, plain], 1), null);
});

test('">> " makes a line to write in inside the arrow, unless there is one already', () => {
  assert.deepEqual(afterMarker(plain, shortcutFor('>> ')).inside, line({ level: 1 }));
  assert.deepEqual(afterMarker(line({ level: 1 }), shortcutFor('>> '), { nextLevel: 1 }).inside, line({ level: 2 }));
  assert.equal(afterMarker(plain, shortcutFor('>> '), { nextLevel: 1 }).inside, undefined);
});

// Levels are worked out again from the whole note after every change (the
// first rule in CLAUDE.md): only lists and what an arrow holds have levels,
// so a line left deeper than that -- an arrow taken off, a line moved in
// with nothing to sit under -- comes back to where it can be.
test('lines an arrow held come out with it when the arrow is taken off', () => {
  assert.deepEqual(normaliseLevels([plain, line({ level: 1 }), line({ list: 'bullet', level: 1 })]).map(l => l.level), [0, 0, 0]);
});

test('a list line cannot sit deeper than one level under the line above', () => {
  assert.deepEqual(normaliseLevels([line({ list: 'bullet' }), line({ list: 'bullet', level: 3 })]).map(l => l.level), [0, 1]);
  assert.deepEqual(normaliseLevels([plain, line({ list: 'bullet', level: 1 })]).map(l => l.level), [0, 0]);
});

test('a line continuing an item with no item above becomes plain', () => {
  assert.deepEqual(normaliseLevels([plain, line({ list: 'continues' })])[1], PLAIN);
});

test('levels that are already right are left as they are', () => {
  const lines = [line({ arrow: 'open' }), line({ level: 1 }), line({ list: 'numbered', level: 1 }), line({ list: 'bullet', level: 2 }), line({ list: 'continues', level: 1 }), plain];
  assert.deepEqual(normaliseLevels(lines), lines);
});

test("an arrow's title holds writing only, so a divider typed in it stays as typed", () => {
  assert.deepEqual(afterMarker(line({ arrow: 'open' }), shortcutFor('Title ---')), { refused: true });
  assert.equal(afterMarker(plain, shortcutFor('Title ---')), null);
});

test('an arrow always holds a line, so one left empty gets one to write in', () => {
  assert.deepEqual(arrowsWithNothingInside([line({ arrow: 'open' }), plain, line({ arrow: 'closed', level: 1 }), line({ level: 2 })]), [0]);
  assert.deepEqual(arrowsWithNothingInside([line({ arrow: 'open' })]), [0]);
  assert.deepEqual(arrowsWithNothingInside([line({ arrow: 'open' }), line({ level: 1 })]), []);
});

// From the final review, 2026-11-28: Enter away from a line's end, Tab on a
// line continuing an item, and a fold hiding the caret.
test('Enter at the start of a line makes an empty line above it and leaves the line as it was', () => {
  const r = afterEnter(line({ kind: 'heading1', list: 'numbered', start: 3 }), { empty: false, atStart: true });
  assert.deepEqual(r, { above: line({ kind: 'heading1', list: 'numbered', start: 3 }), keeps: line({ kind: 'heading1', list: 'numbered' }) });
});

test('Enter at the start of an arrow title puts the empty line above the arrow', () => {
  assert.deepEqual(afterEnter(line({ arrow: 'open', kind: 'heading2' }), { empty: false, atStart: true }).above, line({ kind: 'heading2' }));
});

test('Enter in the middle of a line keeps both halves what the line was', () => {
  assert.deepEqual(afterEnter(line({ kind: 'heading1' }), { empty: false, atEnd: false }), { split: line({ kind: 'heading1' }) });
  assert.deepEqual(afterEnter(line({ list: 'checkbox', checked: true, start: null }), { empty: false, atEnd: false }), { split: line({ list: 'checkbox' }) });
});

test('Enter in the middle of an arrow title moves the rest inside the arrow', () => {
  assert.deepEqual(afterEnter(line({ arrow: 'open' }), { empty: false, atEnd: false }), { split: line({ level: 1 }) });
});

test('Tab on a line that continues an item leaves it where it is', () => {
  const b = line({ list: 'continues' });
  assert.deepEqual(afterTab(b, { shift: false }), b);
});

test('a line inside a closed arrow is found under the arrow that hides it', () => {
  const lines = [line({ arrow: 'closed' }), line({ level: 1 }), line({ arrow: 'closed', level: 1 }), line({ level: 2 }), plain];
  assert.equal(foldingArrowOf(lines, 1), 0);
  assert.equal(foldingArrowOf(lines, 3), 0);
  assert.equal(foldingArrowOf(lines, 4), -1);
  assert.equal(foldingArrowOf([line({ arrow: 'open' }), line({ arrow: 'closed', level: 1 }), line({ level: 2 })], 2), 1);
  assert.equal(foldingArrowOf([line({ arrow: 'closed' }), line({ list: 'bullet', level: 1 }), line({ list: 'bullet', level: 2 })], 2), 0);
});

// Asked by Sora, 2026-11-28: an arrow made a moment ago "doesn't close or
// open back" -- the caret was still inside it, so closing it hid the caret and
// the arrow opened again at once. Pressing the arrow is what was meant: the
// caret goes to the title rather than the arrow refusing to close.
test('pressing an arrow closes it even when the caret is inside, and the caret moves to its title', () => {
  const lines = [line({ arrow: 'open' }), line({ level: 1 }), plain];
  assert.deepEqual(afterArrowPress(lines, 0, 1), { arrow: 'closed', caretLine: 0 });
});

test('pressing an arrow leaves the caret where it is when closing does not hide it', () => {
  const lines = [line({ arrow: 'open' }), line({ level: 1 }), plain];
  assert.deepEqual(afterArrowPress(lines, 0, 2), { arrow: 'closed', caretLine: 2 });
  assert.deepEqual(afterArrowPress(lines, 0, 0), { arrow: 'closed', caretLine: 0 });
});

test('pressing a closed arrow opens it and leaves the caret alone', () => {
  const lines = [line({ arrow: 'closed' }), line({ level: 1 }), plain];
  assert.deepEqual(afterArrowPress(lines, 0, 2), { arrow: 'open', caretLine: 2 });
});

test('closing an inner arrow inside a closed-over outer one moves the caret to the arrow that hides it', () => {
  const lines = [line({ arrow: 'open' }), line({ arrow: 'open', level: 1 }), line({ level: 2 })];
  assert.deepEqual(afterArrowPress(lines, 1, 2), { arrow: 'closed', caretLine: 1 });
});

// Asked by Sora, 2026-11-28: `>> ` already gives an arrow an empty line to
// write in, so Enter at the end of its title gave two. Enter goes to the
// empty line already there instead of making another.
test('Enter at the end of an arrow title goes into the empty line already inside it', () => {
  assert.deepEqual(afterEnter(line({ arrow: 'open' }), { empty: false, atEnd: true, nextEmptyInside: true }), { moveTo: 'next' });
  assert.deepEqual(afterEnter(line({ arrow: 'closed', kind: 'heading1' }), { empty: false, atEnd: true, nextEmptyInside: true }), { moveTo: 'next' });
});

test('Enter at the end of an arrow title still makes a line when the first one inside has writing', () => {
  assert.deepEqual(afterEnter(line({ arrow: 'open' }), { empty: false, atEnd: true, nextEmptyInside: false }), { split: line({ level: 1 }) });
});

test('Enter in the middle of an arrow title still carries the rest of it inside', () => {
  assert.deepEqual(afterEnter(line({ arrow: 'open' }), { empty: false, atEnd: false, nextEmptyInside: true }), { split: line({ level: 1 }) });
});

// Decided by Sora, 2026-12-19 ("the arrow, we said keys skip it"): a closed
// arrow opens or closes only when it is pressed. It used to open by itself
// whenever the caret landed in the lines it hides (the folds rule). Now the
// keys treat a closed arrow as one line: the caret never goes in, and the
// hidden writing is never typed into or deleted.
import { caretPastFold, backspaceAtFold, deleteAtFold } from '../src/utils/lineRules.js';

const folded = () => [line({ arrow: 'closed' }), line({ level: 1 }), line({ level: 1 }), plain, plain];

test('going down from a closed arrow skips the lines it hides', () => {
  assert.deepEqual(caretPastFold(folded(), 1, { from: 0 }), { line: 3, at: 'start' });
});

test('going up into a closed arrow lands on its title, at the end', () => {
  assert.deepEqual(caretPastFold(folded(), 2, { from: 3 }), { line: 0, at: 'end' });
});

test('a caret not in hidden lines stays where it is', () => {
  assert.equal(caretPastFold(folded(), 3, { from: 4 }), null);
  const open = [line({ arrow: 'open' }), line({ level: 1 }), plain];
  assert.equal(caretPastFold(open, 1, { from: 0 }), null);
});

test('a closed arrow at the very end: going down stays on its title', () => {
  const lines = [plain, line({ arrow: 'closed' }), line({ level: 1 })];
  assert.deepEqual(caretPastFold(lines, 2, { from: 1 }), { line: 1, at: 'end' });
});

test('Backspace at the start of the line under a closed arrow goes to the end of its title, deleting nothing', () => {
  assert.deepEqual(backspaceAtFold(folded(), 3), { line: 0, at: 'end' });
  assert.equal(backspaceAtFold(folded(), 4), null, 'not under an arrow');
});

test('Delete at the end of a closed arrow\'s title does nothing', () => {
  assert.equal(deleteAtFold(folded(), 0), true);
  assert.equal(deleteAtFold([line({ arrow: 'open' }), line({ level: 1 })], 0), false);
  assert.equal(deleteAtFold(folded(), 3), false);
});
