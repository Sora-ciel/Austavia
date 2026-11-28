# The line model: one set of rules for writing

Settled with Sora, 2026-11-28.

## Why

The markdown lab made every combination hold, and Sora still found writing
inconsistent: a heading made a numbered list has its number at the list's
size, not the title's; leaving a numbered list with `. ` and typing `1. `
under it continues at 4. Both come from the editor nesting things the way
HTML does -- a list holds items, an item holds lines -- so the number belongs
to the item, not to the line, and numbering belongs to the whole list.

Sora asked for rules with a hierarchy that never contradict: things that are
basically the same follow the same rule; a line's style applies to the whole
line, its number included; `. ` or `\ ` brings a line back to plain. "Ease of
use and consistency of it working."

## Approaches

- **The line model, stored as today's HTML (A), then a new stored form (C)
  later.** Picked by Sora: "A for a moment then change to C after a while".
- Keep the nesting and patch each case. Rejected: the next combination
  finds the next contradiction.
- A new stored form at once (C now), or a second copy for older versions
  (B). Rejected: older versions could not open notes, or every note doubles
  and sync has two copies to keep in step.

## The model

Every line is one thing with a few settings, each about one thing only:

| Setting | Values | What it does |
| --- | --- | --- |
| kind | plain, heading 1-6, quote, code | the line's size, weight and look -- for the whole line, its number or bullet included |
| list | none, bullet, numbered, checkbox, continues | the mark at the start of the line; *continues* is a line that belongs to the list item above, with no mark of its own, at its text (today's second paragraph in a list item) |
| level | 0, 1, 2, ... | how far in the line sits; only lists and arrow contents have levels above 0 |
| checked | yes / no | checkbox lines only |
| start | a number, or none | a numbered line where the numbering restarts; set by typing `n. ` |
| arrow | none, open, closed | the line is an arrow's title; the lines after it at a deeper level are what it folds |

Pictures, dividers and marks (bold, italic, strike, code, colour) stay
inside a line as they are today.

### The rules

1. A marker typed at the start of a line sets one setting, and only that
   one: `#`/`##`/`###` the kind, `- ` `1. ` `[ ] ` `[x] ` the list, `> ` the
   kind (quote), `` ``` `` the kind (code), `>> ` the arrow.
2. Settings combine: a heading can be numbered, a quote can be a bullet.
   None of them changes another.
3. `. ` and `\ ` make the line plain: kind plain, list none, level 0, no
   arrow. The writing stays.
4. Typing the marker of the setting the line already has leaves the
   characters as typed (the rule the lab already holds).
5. A line's kind sets the size of everything on it, its number or bullet
   included.
6. Numbering: numbered lines at the same level count 1, 2, 3. A deeper line
   between them does not interrupt the count (Sora, 2026-11-28: as Word and
   Google Docs, and existing notes keep their numbers). A line typed `n. `
   starts the count at n, whatever is above it. A line at the same level or
   shallower that is not numbered ends the count.
7. Enter on a list line makes the next line the same list at the same
   level. Enter on an empty list line moves it out one level, staying in
   the list; at level 0 it becomes plain (Sora, 2026-11-28: as Google Docs
   and Notion, and as today). Tab and Shift+Tab move a list line one level
   in or out.
8. Undo after a marker gives back what was typed, then removes it (as
   today).

These are written once, in a plain module (`src/utils/lineRules.js`), tested
in the words of the request, and the editor only carries them out.

## Stored as today's HTML (stage A)

Notes are saved exactly as now. The editor converts when a note opens and
when it saves:

- **Opening:** today's HTML is read as today, into the nested form, and
  turned into lines (`src/utils/noteLines.js`, `linesFrom(nested)`).
- **Saving:** lines are turned back into the nested form
  (`nestedFrom(lines)`) and written as today's HTML. A numbered heading is
  still `<ol><li><h1>`; a numbering restart is a new `<ol start="n">`; an
  arrow is `<details>`; levels are lists inside list items.
- Older versions get exactly the files they always had and show them the old
  way (a numbered title's number still small there).
- **Declining beats guessing (CLAUDE.md):** a note whose nested form does not
  come back identical from the round trip (nested -> lines -> nested) opens
  in the current editor, unchanged, rather than being converted and losing
  something. How many of Sora's notes that is gets measured on their export
  before anything ships.

## The way to C, built now

- **Readers before writers.** Stage A also ships the reader for the future
  stored form: HTML where each line carries its settings
  (`<p data-line="heading1" data-list="numbered" data-level="1">`). A note
  in that form is read straight into lines. Nothing writes it yet.
- **C is a later decision, not part of this project.** It is worth doing
  only when something wanted does not fit today's HTML (indenting a plain
  line is the first candidate). When it comes: a minimum version, and a
  device below it told to update before editing a note in the new form,
  instead of breaking it. Written into PENDING.

## Where it applies

- The note editor everywhere it is a block of writing: Canvas text blocks,
  Page mode, Single Note.
- Not a task's one-line editor (`variant="inline"`): one line, no lists.
- Shipped in Arial Staging first; production keeps today's editor until Sora
  has confirmed it in the staging app.

## How it is checked

- `npm test`: `lineRules.js` (every rule above, in Sora's words), and
  `noteLines.js` round trips on fixtures covering every structure today's
  HTML holds.
- The markdown lab, rebuilt for lines: every marker in every line state,
  the existing seven rules plus rule 5 (number at the line's size) and
  rule 6 (numbering and restarts), in Chromium, WebKitGTK, and in the
  Arial Staging app itself (Sora's instruction, 2026-11-27).
- Sora's export (`A_Home.json`) converted round trip, locally, not
  committed: how many notes open in the new editor, how many decline.

## Goals, non-goals, anti-goals

- Goal: Sora's rules, and nothing that contradicts them, in new versions.
- Non-goals: a new stored form (C); indenting plain lines; tables.
- Anti-goals: an older version losing anything; a note that opens changed;
  a second editor kept for the same job without a reason written beside it
  (the inline task editor and the declined-note fallback are the two
  reasons, both temporary until stage C).

## Left to the builder

- How lines are represented inside ProseMirror (one line node with
  attributes, or today's paragraph/heading/code nodes with attributes
  added), provided the rules live in `lineRules.js`.
- How numbers and bullets are drawn so they take the line's size (CSS
  counters on the line are the expected way).
- The lab's new place list.

## Calls made after the builder check (2026-11-28)

- **What "comes back identical" means.** The same lines: every line's
  settings and its writing, pictures and marks, in order. Not the same
  markup. Two lists side by side that look like one may be written back as
  one -- only on the first save after an edit, never on opening (opening is
  quiet, as now). Older versions read the written form as they always did.
- **A second paragraph in a list item** is a line with list *continues*,
  so it converts instead of declining.
- **Code** stays one block holding several lines of text: the one kind that
  is not per line. Inside it nothing is markdown and Enter makes a new line
  of code (as now).
- **Headings 4-6** are kinds of their own, read and written as today.
- **Quote with a list** is written as `<blockquote><ul>`; both forms are
  read.
- **A bullet or numbered line inside an arrow** is one level deeper than
  the arrow's title, written inside `<details>`.
- **Pasting** goes through the same conversion as opening; anything that
  will not convert pastes as plain lines with all its writing.
- **Declined notes.** The aim is none on Sora's export. Any structure that
  declines there is either converted by widening the model (its own stage,
  before shipping) or written here with its reason.

## Decided by Sora, 2026-11-28

1. Enter on an empty indented list line moves it out one level (rule 7).
2. A deeper line does not interrupt the numbering (rule 6).
3. **An arrow's title can be a heading or numbered, now** ("as long as it
   doesn't break the whole note, it just shows as different -- it's only one
   specific situation"). A numbered arrow is saved as a list item holding the
   arrow -- today's HTML, so older versions show the number too. A heading
   title is saved as `data-title-kind="heading2"` on the `<details>`: older
   versions show a plain title and keep the rest of the note; if one of them
   edits and saves that note, the title's size is lost, the writing kept.
