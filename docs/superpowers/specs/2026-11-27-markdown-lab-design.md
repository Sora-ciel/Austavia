# The markdown lab, and markdown that holds in every combination

Settled with Sora, 2026-11-27.

## Why

Typing markdown in the editor is unreliable: some markers do nothing in some
places, and some combinations push the writing a little to the right. Each fix
so far was made for the case in front of it, and nothing checks the others, so
a fix in one place can break another unseen.

Sora asked whether someone has already done this better. Researched the same
day: no editor has everything Austavia's does. BlockNote has the fold-away arrow
and resizable pictures, but a line cannot be a heading and numbered at once,
and pictures always take a line of their own. Milkdown is markdown-first but
had no fold-away arrow or resizing that could be confirmed. TipTap, already in
use, has an official free fold-away arrow (`@tiptap/extension-details`) and an
official markdown package (`@tiptap/markdown`). What is Austavia's own -- a
heading inside a list, a divider on the same line as writing, pictures inside
a line that float, markdown typed straight after a picture -- exists nowhere
else.

## Approaches

- **A. Stay on TipTap, use its official parts where they exist, build a lab
  that checks every combination against simple rules.** Picked by Sora.
  Keeps what is Austavia's own; ends the case-by-case fixing.
- B. Switch to BlockNote. Arrow and resizing for free; loses numbered
  headings, pictures in a line, dividers on a line; a rewrite of ~1,700 lines
  of editor (pictures by reference, caret, per-block undo, keeping unknown
  parts).
- C. Fix reported cases one at a time. Cheapest, and how it got here.

## Goals

1. **A rules table** saying, for every place a marker can be typed and every
   marker, what should happen.
2. **A lab, in Arial Staging only**, that types every marker into every place
   in the real editor, checks the result against the rules, and shows a grid:
   green holds, red breaks, with the reason. A red square can be replayed on
   screen to watch it happen.
3. **Every square green**: either the combination works, or it is refused
   cleanly (below).
4. TipTap's own parts replace homemade or community ones where they exist:
   the official markdown package for reading, pasting and copying markdown.
5. Then the **fold-away arrow**, from TipTap's own add-on, added to the lab
   as one more place and one more marker.

## Non-goals

- Changing editor, or the look of anything that already works.
- Markdown as the stored format: notes stay stored as HTML.
- The lab in production builds or on austavia.com.

## Anti-goals

- A fix that turns one square green and another red without the lab saying
  so -- the reason the lab exists.
- A second editor for the lab. It mounts the real `TipTapEditor.svelte`,
  as the app does (CLAUDE.md, "one of everything").
- Losing anything in existing notes when the markdown package changes.

## The places and the markers (first version)

Places: an empty line; after writing on a line; heading 1, 2, 3; a bullet
item; a numbered item; a checkbox item; a quote; a code block; straight after
a picture; between writing and a picture; after a divider; a list inside a
list; a heading inside a list; after bold writing.

Markers: `# ` `## ` `### `, `- `, `1. `, `[ ] `, `[x] `, `> `, ` ``` `,
`---`, `**bold**`, `*italic*`, `~~strike~~`, `` `code` ``, and `\ ` / `. `
(back to plain writing).

About 15 places by 17 markers, 255 squares. A place or marker is added by
adding a line to the table.

## The rules every square is checked against

1. **The marker goes.** None of its characters is left in the line.
2. **The right thing appears.** The document's shape is the one the table
   names (compared on the editor's JSON, not on pixels).
3. **The writing stays put.** The left edge of the line's first letter does
   not move -- unless the result is a kind that indents (list, checkbox,
   quote, code), and then by exactly that kind's indent, one value per kind,
   the same everywhere. This is the rule that catches "it moves to the right".
4. **Undo goes back.** One undo returns the line as typed, marker included as
   plain characters; a second removes them. *(Proposed; see open questions.)*
5. **It survives a save.** The HTML read back into a fresh editor gives the
   same HTML.
6. **The caret is in the result**, where the next letter would be typed.
7. **A refused combination is plain text.** Where the table says a marker
   does not apply (`# ` inside a code block, say), the characters stay as
   typed and nothing else changes: no half-conversion, no movement. This is
   "the ones that do not work are stable".

## How it is built

- **Deciding:** `src/utils/markdownCombos.js` holds the table -- places,
  markers, and for each pair the expected result (combines, replaces, or
  refused) and the expected shape. Plain module, tested by `npm test` in the
  words of the request. `markdownShortcuts.js` stays the decider for what a
  typed run means; the table states what should come of it in each place.
- **Doing, checked:** the lab, `src/lab/MarkdownLab.svelte`. For each square:
  a fresh real editor set up as the place, the marker typed character by
  character through the editor's own text-input path (the one input rules
  run on), then rules 1-7 measured. The grid lists each red square's broken
  rule and what was found, and a button replays it slowly on screen.
- **Where it opens:** `?lab=markdown` in a browser on the dev server or the
  staging site, and an entry under Settings > Advanced in staging and dev
  builds (so it opens in the Arial Staging .deb and APK too). Absent from
  production builds, not merely hidden (decision 4 below).
- **Run without a screen:** `npm run lab:markdown` drives the lab in headless
  Chromium against the dev server and prints the red squares, so a change
  can be checked before anyone opens anything. It also types a sample of
  squares with real key presses, to catch where the text-input path and a
  real keyboard differ. Not part of `npm test`, which stays fast and
  dependency-free.
- **The first run is written down** in PENDING as the starting list of red
  squares, before any fixing.

## Stages, each landing on its own

1. The table and its tests.
2. The lab and the headless run; the first grid recorded.
3. Fixing reds, one kind of fault per commit, each with its test.
4. `tiptap-markdown` replaced by `@tiptap/markdown`, with a lab column for
   pasting markdown and for opening old notes stored as markdown, and a case
   in `keepUnknown.test.js`.
5. The fold-away arrow from `@tiptap/extension-details`, written with
   `data-austavia-node` and listed in `MARKED_HERE` so an older version
   keeps it whole; added to the table as a place and a marker.

## Decided by Sora, 2026-11-27

1. **The arrow's open or closed state is saved in the note**, so it syncs
   and every device shows it the same (the extension's `persist: true`).
2. **`>> ` makes an arrow.** `> ` stays a quote.
3. **Undo after a shortcut**: one undo returns the typed characters, marker
   included, as plain text; a second removes them (rule 4 as written).
4. **The lab is not in the real Austavia at all** -- not hidden, absent:
   "so that it doesn't hold space in the real app". Every reference to it
   sits behind a condition Vite settles at build time
   (`import.meta.env.MODE !== 'production'`), so a production build drops the
   lab's code and its Settings entry entirely. Checked by a test that builds
   for production and finds no trace of the lab in the output -- the
   behaviour asked for, not only the condition.

## Left to the builder

- The exact indent value per kind (rule 3) is read from the CSS as it is,
  then made one value per kind if it is not already.
- How each place is set up in a fresh editor (HTML for each, in the table).
- Grid layout and colours: theme colours only (CLAUDE.md).
