import { test } from 'node:test';
import assert from 'node:assert/strict';

import {
  shortcutFor,
  markShortcutFor,
  separatorFillsLine,
  LEAF
} from '../src/utils/markdownShortcuts.js';

// Named after the request: "make it so that we can aggregate markdowns, so that
// for example we can use the '# ' markdown to have a title and then add '- ' to
// have it making a list. Make sure all markdowns can work with that. There's
// the separator which should be cool to be able to put after in the same line,
// there's also images where it would be cool we can use styling and separation
// after too."

test('a title can be turned into a list without starting a new line', () => {
  // The heading is the block; "- " is typed into it. The editor refused this
  // because a list item has to start with a paragraph.
  const found = shortcutFor('- ');
  assert.equal(found?.kind, 'bulletList');
});

test('a separator can go after writing, on the same line', () => {
  const found = shortcutFor('some writing ---');
  assert.equal(found?.kind, 'horizontalRule');
  assert.equal(found.text, '---', 'the space before it is not part of the marker');
  assert.equal(found.index, 'some writing '.length);
});

test('a separator can go straight after a picture', () => {
  const found = shortcutFor(`${LEAF}---`);
  assert.equal(found?.kind, 'horizontalRule');
  assert.equal(found.index, LEAF.length, 'the picture stays where it is');
  assert.equal(found.text, '---');
});

test('a picture is whatever the editor says it is', () => {
  // The editor stands a leaf node in as the literal "%leaf%". Written down
  // because assuming U+FFFC instead is a silent failure next to every picture.
  assert.equal(LEAF, '%leaf%');
});

test('styling works straight after a picture too', () => {
  assert.equal(markShortcutFor(`${LEAF}**loud**`)?.kind, 'bold');
  assert.equal(markShortcutFor(`${LEAF}*quiet*`)?.kind, 'italic');
  assert.equal(markShortcutFor(`${LEAF}\`code\``)?.kind, 'code');
  assert.equal(markShortcutFor(`${LEAF}~~gone~~`)?.kind, 'strike');
});

test('the marker is what gets replaced, not the picture before it', () => {
  const found = markShortcutFor(`${LEAF}**loud**`);
  assert.equal(found.index, LEAF.length);
  assert.equal(found.text, '**loud**');
  assert.equal(found.content, 'loud');
});

test('every heading level is a heading', () => {
  for (let level = 1; level <= 6; level += 1) {
    const found = shortcutFor(`${'#'.repeat(level)} `);
    assert.equal(found?.kind, 'heading');
    assert.equal(found.level, level);
  }
  assert.equal(shortcutFor('####### '), null, 'seven is not a heading');
});

test('an ordered list keeps the number it was started at', () => {
  assert.deepEqual(
    { kind: shortcutFor('7. ')?.kind, start: shortcutFor('7. ')?.start },
    { kind: 'orderedList', start: 7 }
  );
  assert.equal(shortcutFor('3) ')?.kind, 'orderedList');
});

test('the other block shortcuts are all still shortcuts', () => {
  assert.equal(shortcutFor('- ')?.kind, 'bulletList');
  assert.equal(shortcutFor('* ')?.kind, 'bulletList');
  assert.equal(shortcutFor('+ ')?.kind, 'bulletList');
  assert.equal(shortcutFor('> ')?.kind, 'blockquote');
  assert.equal(shortcutFor('``` ')?.kind, 'codeBlock');
  assert.equal(shortcutFor('```js ')?.kind, 'codeBlock');
  assert.equal(shortcutFor('```js ')?.language, 'js');
});

test('ordinary writing is left alone', () => {
  assert.equal(shortcutFor('just writing'), null);
  assert.equal(shortcutFor('a-b '), null, 'a dash inside a word is a dash');
  assert.equal(shortcutFor('5---10'), null, 'a range is not a separator');
  assert.equal(shortcutFor('#tag '), null, 'a hash with no space is a tag');
  assert.equal(markShortcutFor('nothing here'), null);
  assert.equal(shortcutFor(''), null);
  assert.equal(shortcutFor(), null);
  assert.equal(markShortcutFor(), null);
});

test('a separator needs its own space, not the middle of a word', () => {
  assert.equal(shortcutFor('well---known'), null);
  assert.equal(shortcutFor('done ---')?.kind, 'horizontalRule');
  assert.equal(shortcutFor('---')?.kind, 'horizontalRule', 'on its own line as well');
});

// Asked for later: a shortcut back to ordinary writing, a separator that can
// share a line, and the bullet taking the weight of the title it belongs to.

test('a line that was waiting to be a title can be put back to normal text', () => {
  assert.equal(shortcutFor('\\ ')?.kind, 'paragraph');
  assert.equal(shortcutFor('. ')?.kind, 'paragraph', 'and without reaching for a backslash');
});

test('turning a line back to normal is not something ordinary writing does', () => {
  assert.equal(shortcutFor('...'), null);
  assert.equal(shortcutFor('1. ')?.kind, 'orderedList', 'a numbered list still wins');
  assert.equal(shortcutFor('a. '), null, 'a lettered point is writing, not a shortcut');
});

// Reported later: "after an image we should be able to put a title, I saw that
// this doesn't work". It was not only the title. An image here is an inline
// node, so it sits inside the paragraph and the text these rules are handed
// starts with the picture — and every block shortcut was anchored to the start
// of the string, so none of them fired after one.

test('a title can be started straight after a picture', () => {
  const found = shortcutFor(`${LEAF}# `);
  assert.equal(found?.kind, 'heading');
  assert.equal(found.level, 1);
  assert.equal(found.index, LEAF.length, 'the picture stays where it is');
  assert.equal(found.text, '# ', 'and only the marker is replaced');
});

test('every kind of title works after a picture, not just the big one', () => {
  for (let level = 1; level <= 6; level += 1) {
    const found = shortcutFor(`${LEAF}${'#'.repeat(level)} `);
    assert.equal(found?.kind, 'heading');
    assert.equal(found.level, level);
  }
});

test('the other block shortcuts work after a picture too', () => {
  // Same anchor, same bug. Fixing it for titles alone would have left the rest
  // to be reported one at a time.
  assert.equal(shortcutFor(`${LEAF}- `)?.kind, 'bulletList');
  assert.equal(shortcutFor(`${LEAF}1. `)?.kind, 'orderedList');
  assert.equal(shortcutFor(`${LEAF}> `)?.kind, 'blockquote');
  assert.equal(shortcutFor(`${LEAF}\`\`\` `)?.kind, 'codeBlock');
  assert.equal(shortcutFor(`${LEAF}. `)?.kind, 'paragraph');
});

test('a picture is the start of a line, and nothing else is', () => {
  // The anchor is still an anchor. It can only give way at the beginning of
  // the text or immediately after a picture, so writing is left alone.
  assert.equal(shortcutFor('some writing # '), null);
  assert.equal(shortcutFor('a-b '), null);
  assert.equal(shortcutFor('see item 1. '), null);
  assert.equal(shortcutFor(`${LEAF}####### `), null, 'seven is still not a heading');
});

test('a separator on an empty line fills the whole line, as it always did', () => {
  assert.equal(separatorFillsLine(), true);
});

test('a separator after writing starts there and runs to the far edge', () => {
  assert.equal(separatorFillsLine({ hasContentAfter: false }), true);
});

test('a separator with something already beside it is a short divider', () => {
  // Filling the line would shove whatever followed onto the next one.
  assert.equal(separatorFillsLine({ hasContentAfter: true }), false);
});


// Asked 2026-10-25: "add a checkbox that actually works to our tiptap, so that
// everywhere you can also just add a checkbox."

test('typing [ ] at the start of a line makes a checkbox', () => {
  const found = shortcutFor('[ ] ');
  assert.equal(found?.kind, 'taskList');
  assert.equal(found.checked, false);
});

test('typing [x] makes one that is already ticked', () => {
  assert.equal(shortcutFor('[x] ')?.checked, true);
  assert.equal(shortcutFor('[X] ')?.checked, true);
});

test('a checkbox can follow a picture, like every other line shortcut', () => {
  assert.equal(shortcutFor(`${LEAF}[ ] `)?.kind, 'taskList');
});

test('brackets in the middle of writing stay brackets', () => {
  assert.equal(shortcutFor('see [ ] '), null);
});

// Asked 2026-11-27 with the markdown lab: a combination that does not apply
// stays as the characters typed. Typing the marker of the list or quote you
// are already in is one: the editor's toggle took the line out of the list,
// which nobody typing "- " in a bullet list means.
import { refusedIn } from '../src/utils/markdownShortcuts.js';

test('the marker of the list you are already in stays as typed, not a toggle out of it', () => {
  assert.equal(refusedIn('bulletList', ['paragraph', 'listItem', 'bulletList']), true);
  assert.equal(refusedIn('orderedList', ['paragraph', 'listItem', 'orderedList']), true);
  assert.equal(refusedIn('taskList', ['paragraph', 'taskItem', 'taskList']), true);
  assert.equal(refusedIn('blockquote', ['paragraph', 'blockquote']), true);
});

test('another kind of list, or a quote inside a list, still applies', () => {
  assert.equal(refusedIn('orderedList', ['paragraph', 'listItem', 'bulletList']), false);
  assert.equal(refusedIn('taskList', ['heading', 'listItem', 'bulletList']), false);
  assert.equal(refusedIn('blockquote', ['paragraph', 'listItem', 'bulletList']), false);
  assert.equal(refusedIn('heading', ['paragraph', 'listItem', 'bulletList']), false);
});

test('only the innermost list counts: a bullet list inside a numbered one refuses "- "', () => {
  assert.equal(refusedIn('bulletList', ['paragraph', 'listItem', 'bulletList', 'listItem', 'orderedList']), true);
  assert.equal(refusedIn('orderedList', ['paragraph', 'listItem', 'bulletList', 'listItem', 'orderedList']), false);
});

test('nothing is markdown inside code', () => {
  assert.equal(refusedIn('heading', ['codeBlock']), true);
  assert.equal(refusedIn('bold', ['codeBlock']), true);
});

// Asked 2026-11-27: "we should be able to add in tiptap those kind of arrows,
// that make it possible to close a paragraph or open the arrow to show all the
// writing inside" -- and `>> ` makes one (Sora's choice; `> ` stays a quote).
test('>> makes a fold-away arrow, and > is still a quote', () => {
  assert.equal(shortcutFor('>> ')?.kind, 'details');
  assert.equal(shortcutFor('> ')?.kind, 'blockquote');
});

test('a line holding a picture or a divider cannot become an arrow: >> stays as typed', () => {
  // An arrow's title holds text only.
  assert.equal(refusedIn('details', ['paragraph'], { lineHasObjects: true }), true);
  assert.equal(refusedIn('details', ['paragraph'], { lineHasObjects: false }), false);
});

test('an arrow\'s title holds text only: line markers typed in it stay as typed', () => {
  assert.equal(refusedIn('heading', ['detailsSummary', 'details']), true);
  assert.equal(refusedIn('bulletList', ['detailsSummary', 'details']), true);
  assert.equal(refusedIn('details', ['paragraph', 'detailsContent', 'details']), false, 'an arrow inside an arrow is fine');
});

// Found by the final review of the markdown lab, 2026-11-27. What the editor
// does with a shortcut in a list is decided here, not in the editor, so a
// test can reach it (CLAUDE.md).
import { listSwitch, onlyRemovesMarker } from '../src/utils/markdownShortcuts.js';

test('a checkbox line in a list nested in a bullet item becomes a bullet, not plain writing', () => {
  // Lifted out of its checkbox list, the line sat in the outer bullet item,
  // and the editor's toggle then read "already a bullet list" and took it out.
  // So it is wrapped in the new list, never toggled.
  assert.deepEqual(listSwitch('bulletList', ['paragraph', 'taskItem', 'taskList', 'listItem', 'bulletList']), { lift: 'taskItem', wrap: 'bulletList' });
  assert.deepEqual(listSwitch('taskList', ['paragraph', 'listItem', 'bulletList', 'taskItem', 'taskList']), { lift: 'listItem', wrap: 'taskList' });
});

test('bullet and numbered switch in place: nothing to lift', () => {
  assert.equal(listSwitch('orderedList', ['paragraph', 'listItem', 'bulletList']), null);
  assert.equal(listSwitch('bulletList', ['paragraph']), null, 'not in a list');
});

test('a heading already at the level typed only loses its marker', () => {
  assert.equal(onlyRemovesMarker({ kind: 'heading', level: 2 }, { type: 'heading', level: 2 }), true);
  assert.equal(onlyRemovesMarker({ kind: 'heading', level: 1 }, { type: 'heading', level: 2 }), false);
  assert.equal(onlyRemovesMarker({ kind: 'heading', level: 2 }, { type: 'paragraph' }), false);
});

test('a divider typed in an arrow\'s title stays as typed', () => {
  assert.equal(refusedIn('horizontalRule', ['detailsSummary', 'details']), true);
  assert.equal(refusedIn('horizontalRule', ['paragraph', 'detailsContent', 'details']), false);
});

test('the shortcuts TipTap\'s own rules gave still work: ~~~ for code, a long dash and a dash for a divider', () => {
  // Some keyboards turn "---" into "—-" as it is typed.
  assert.equal(shortcutFor('~~~ ')?.kind, 'codeBlock');
  assert.equal(shortcutFor('—-')?.kind, 'horizontalRule');
});

// Reported 2026-11-27 (Sora's log note, Single Note): "# anymore" typed on a
// line that looked new stayed as text. The line came after a line break
// inside one long paragraph -- `already.<br><br># anymore` -- and the editor
// hands a break to the rules as "\n", which did not count as a line's start.
test('a line after a line break is the start of a line: "# " there makes a heading', () => {
  const found = shortcutFor('Alright, a lot better already.\n\n# ');
  assert.equal(found?.kind, 'heading');
  assert.equal(found.afterLineBreak, true, 'the editor turns the break into a new line first');
  assert.equal(found.text, '# ');
});

test('a line marker at the true start of a line is not after a break', () => {
  assert.equal(shortcutFor('# ')?.afterLineBreak, false);
  assert.equal(shortcutFor('%leaf%# ')?.afterLineBreak, false);
});
