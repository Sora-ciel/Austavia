# The Line Model Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** In Arial Staging, the note editor edits lines whose settings (kind, list, level, checked, start, arrow) follow eight rules that never contradict, while notes are still stored as today's HTML so older versions are untouched.

**Architecture:** The deciding is two plain modules: `src/utils/lineRules.js` (the eight rules: markers, Enter, Tab, numbering) and `src/utils/noteLines.js` (today's nested document <-> lines, and whether a round trip keeps the same lines). The editor gets a second extension set built around one `line` node; when a note opens, its HTML is read with today's extensions (extracted into one shared module), converted to lines, and edited; on save it goes back the same way. A note whose round trip loses anything opens in today's editor unchanged. Staging and dev builds only; production keeps today's editor.

**Tech Stack:** Svelte 5 (legacy syntax), TipTap 3.35.1 / ProseMirror, Node's test runner, the markdown lab (Chromium, WebKitGTK, in-app).

**Spec:** `docs/superpowers/specs/2026-11-28-line-model-design.md`

## Global Constraints

- Notes are stored as today's HTML (stage A). Nothing writes the future form (`data-line`, `data-list`, `data-level`); it is only read.
- Opening a note is never an edit: no change event, no save, no sync.
- A note whose nested -> lines -> nested round trip does not keep the same lines opens in today's editor, unchanged.
- "Same lines" = every line's settings, writing, pictures and marks, in order; not the same markup.
- Kind: plain, heading 1-6, quote. Code stays one block (`codeBlock`) holding several text lines; nothing is markdown inside it.
- List: none, bullet, numbered, checkbox, continues.
- Rule 6: numbered lines at the same level count 1, 2, 3; a deeper line does not interrupt; a typed `n. ` starts at n; a line at the same level or shallower that is not numbered ends the count.
- Rule 7: Enter on an empty indented list line moves it out one level; at level 0 it becomes plain. Tab / Shift+Tab move a list line one level in / out.
- An arrow's title can be a heading (`data-title-kind="headingN"` on `<details>`) or numbered (a list item holding the `<details>`).
- Staging and dev builds only (`import.meta.env.MODE !== 'production'`, settled at build time); production keeps today's editor.
- A task's one-line editor (`variant="inline"`) keeps today's editor.
- `npm test` stays fast and dependency-free; tests are worded as the request.
- Theme colours only for anything drawn (numbers, bullets, checkboxes, arrows take the line's text colour).
- Stage files explicitly; commit messages end with `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`; PENDING updated in the same commit as a fix.

## Review Focus

- **Pasting nested HTML from another app** (lists in quotes in lists): expect every word kept, converted where possible, plain lines otherwise -- Task 6 pins it with a paste test.
- **Undo across a conversion**: history stores HTML; undo after an edit in the line editor must restore exactly the previous lines -- Task 6 pins it in the lab (rule 4 squares run on lines).
- **A note edited on a phone a version behind, then opened here**: today's HTML from an older editor must convert the same as before -- Task 2 round-trips every fixture written by today's editor.
- **Sync of a note open in two devices, one on lines and one not**: the line editor's saved HTML must be read by today's editor as the same writing -- Task 2's `nestedFrom` output is parsed by today's extensions in Task 6's lab check.
- **A long note (a thousand lines)**: conversion on open must not freeze typing -- Task 5 measures open time on Sora's export and the 1000-line benchmark note.

---

### Task 1: The rules (`lineRules.js`)

**Files:**
- Create: `src/utils/lineRules.js`
- Test: `test/lineRules.test.js`

**Interfaces:**
- Consumes: `shortcutFor`, `markShortcutFor` from `src/utils/markdownShortcuts.js` (what a typed run means).
- Produces:
  - `PLAIN = { kind: 'plain', list: 'none', level: 0, checked: false, start: null, arrow: 'none' }`
  - `afterMarker(line, found) -> { line: LineAttrs } | { refused: true }` -- rule 1-4; `found` is a `shortcutFor` result.
  - `afterEnter(line, { empty: boolean }) -> LineAttrs` -- the attrs of the line Enter makes (or, for an empty list line, the attrs the current line takes); rule 7.
  - `afterTab(line, { shift: boolean }) -> LineAttrs` -- rule 7.
  - `numbers(lines: LineAttrs[]) -> Array<number | null>` -- rule 6, the number each line shows.

- [ ] **Step 1: Write failing tests** in Sora's words, header comment quoting the request ("same rules for things that are basically the same ... rules that don't contradict"):
  - `'a heading made a numbered list keeps its heading: the settings combine'` -- `afterMarker({...PLAIN, kind:'heading1'}, shortcutFor('1. ')).line` has `kind:'heading1', list:'numbered'`.
  - `'". " brings a line back to plain, whatever it was, and keeps the writing'` -- from `{kind:'heading2', list:'numbered', level:2, arrow:'open'}` gives `PLAIN`.
  - `'the marker of a setting the line already has stays as typed'` -- bullet on bullet -> `{ refused: true }`.
  - `'a typed 1. restarts the numbering, whatever is above it'` -- `numbers([n, n, n, plainLine, {...n, start:1}])` -> `[1,2,3,null,1]` where `n = {...PLAIN, list:'numbered'}`.
  - `'a deeper line does not interrupt the count'` -- `[n, n, {...PLAIN, list:'bullet', level:1}, n]` -> `[1,2,null,3]`.
  - `'a line at the same level that is not numbered ends the count'` -- `[n, plain, n]` -> `[1,null,1]`.
  - `'Enter on a list line makes the next line the same list at the same level'`; `'Enter on an empty indented list line moves it out one level, staying in the list'` (level 2 -> level 1, list kept); `'at level 0 it becomes plain'`.
  - `'Tab moves a list line one level in, Shift+Tab one level out; a plain line has no levels'`.
  - `'a checkbox line Enter makes is unchecked'`; `'Enter on an arrow title makes the first line inside it'` (level +1, arrow none).
- [ ] **Step 2:** `node --test test/lineRules.test.js` -- expected FAIL (module missing).
- [ ] **Step 3: Implement** the five exports; `afterMarker` maps `found.kind` heading/paragraph/blockquote/bulletList/orderedList/taskList/details to the one setting each owns (spec table), `refusedIn` semantics carried over.
- [ ] **Step 4:** `npm test` -- PASS.
- [ ] **Step 5: Commit** `Lines: the eight rules, decided in one module`.

### Task 2: Nested <-> lines (`noteLines.js`)

**Files:**
- Create: `src/utils/noteLines.js`
- Create: `test/fixtures/nestedNotes.json` -- nested-schema JSON documents covering: paragraphs and headings 1-6; bullet/numbered/checkbox lists nested 3 deep; `ol start=3`; two `ol`s side by side; a list item with a second paragraph; a heading in a list item; a blockquote with two paragraphs; a list inside a blockquote; `details` open and closed with lists inside; a numbered `details`; a heading-titled `details` (`titleKind`); a `codeBlock` at top level and inside a list item; a block `horizontalRule`; a `keptBlock`; pictures and separators inside lines; marks.
- Test: `test/noteLines.test.js`

**Interfaces:**
- Consumes: Task 1's `PLAIN`.
- Produces:
  - `linesFrom(nested: JSONDoc) -> { doc: LinesDoc } | { declined: string }` -- `LinesDoc.content` is a list of `{ type:'line', attrs: LineAttrs & { titleKind?: string }, content? }`, `{ type:'codeBlock', attrs:{ language, level } }`, `{ type:'horizontalRule', attrs:{ level } }`, `{ type:'keptBlock', attrs:{ html, name, level } }`. `declined` names the structure it could not express (e.g. `'a heading inside a quote'`).
  - `nestedFrom(lines: LinesDoc) -> JSONDoc` -- today's schema: lists as `bulletList|orderedList|taskList > listItem|taskItem`, `start` on an `orderedList` whose first line has `start`, a new list wherever `start` is set, quotes as `blockquote` grouping consecutive quote lines at a level, arrows as `details > detailsSummary + detailsContent` with `titleKind` written as `data-title-kind` (an attr on details), numbered arrows as a list item holding the `details`.
  - `sameLines(a: LinesDoc, b: LinesDoc) -> boolean` -- the spec's equivalence.
  - `roundTrip(nested) -> { ok: true, doc } | { ok: false, why }` -- `linesFrom`, `nestedFrom`, `linesFrom` again, `sameLines`.

- [ ] **Step 1: Write failing tests:**
  - `'every structure today\'s editor writes comes back with the same lines'` -- `roundTrip` ok for every fixture except those listed as declining.
  - `'a numbered heading is still a list item holding a heading when saved, so older versions read it as before'` -- `nestedFrom(linesFrom(fixture).doc)` contains `orderedList > listItem > heading`.
  - `'two numbered lists side by side keep their own numbering'` -- second list's first line has `start`.
  - `'a second paragraph in a list item is a line that continues the item'` -- `list:'continues'`, same level.
  - `'what is inside an arrow is one level deeper than its title'`.
  - `'a heading as an arrow\'s title is saved as a mark older versions skip'` -- `details.attrs.titleKind === 'heading2'`.
  - `'a structure lines cannot hold declines, rather than being guessed at'` -- heading inside blockquote -> `{ declined }`.
  - `'nothing is lost: every word of every fixture is in its lines'` (text concatenation equal).
- [ ] **Step 2:** run -- FAIL.
- [ ] **Step 3: Implement.** Walk depth-first carrying `{ level, list, quote, arrowDepth }`; for `nestedFrom`, rebuild with a stack of open containers keyed by level, closing deeper ones as level drops.
- [ ] **Step 4:** `npm test` -- PASS.
- [ ] **Step 5: Commit** `Lines: today's notes to lines and back, losing nothing or declining`.

### Task 3: Sora's notes, measured

**Files:**
- Create: `scripts/lineCorpus.mjs` (`npm run lines:corpus -- <export.json>`)

**Interfaces:**
- Consumes: `roundTrip` (Task 2); today's extensions to parse HTML (in the page, via the lab).
- Produces: a report: notes total, converted, declined with `why` grouped by count. Never writes the export anywhere; never committed.

- [ ] **Step 1:** Write the script: headless Chromium on the dev server's `?lab=markdown`, `generateJSON(content, nestedExtensions)` per note (Task 4's module; until it exists, the editor's own parse via `mountEditor` + `getJSON()`), `roundTrip` each.
- [ ] **Step 2:** Run on `/home/sora/Downloads/A_Home.json` -- record the numbers in PENDING (counts only, no content).
- [ ] **Step 3:** For each declining structure: widen Task 2 (its own commit with a fixture and test) or write its reason in the spec. Expected end: 0 declined, or each reason written.
- [ ] **Step 4: Commit** script and PENDING: `Lines: Sora's notes round-tripped, N of N`.

### Task 4: Today's extensions in one place

**Files:**
- Create: `src/editor/nestedExtensions.js` -- `nestedExtensions({ placeholder }) -> Extension[]`, exactly today's list (StarterKit config, AnyBlockListItem, TaskList, AnyBlockTaskItem, Markdown, ResizableImage, InlineSeparator, Details trio, KeptBlock, KeptInline), plus the editor-only ones passed in by the caller (AtomCaret, SlashTrigger, AggregateMarkdown, Placeholder).
- Modify: `src/components/TipTapEditor.svelte` -- the node definitions move out with it (InlineSeparator, KeptBlock, KeptInline, ResizableImage, AnyBlockListItem, AnyBlockTaskItem, MARKED_HERE) into `src/editor/*.js`; the editor imports them.
- Test: `test/keepUnknown.test.js` (its source scan points at the new files).

**Interfaces:**
- Produces: `nestedExtensions(options)`, and each node exported by name from `src/editor/nodes.js`.

- [ ] **Step 1:** Update `keepUnknown.test.js` to read `src/editor/nodes.js`; run -- FAIL (file missing).
- [ ] **Step 2:** Move the definitions; no behaviour change.
- [ ] **Step 3:** `npm test`, `npm run lab:markdown -- --legacy`, `npm run lab:markdown:webkit` -- all as before (357 of 357, old notes as recorded).
- [ ] **Step 4: Commit** `Editor: today's parts in src/editor, one list for every caller`.

### Task 5: The line editor's parts

**Files:**
- Create: `src/editor/lineExtensions.js` -- `lineExtensions({ placeholder, editorOnly }) -> Extension[]`: Document (`block+`), Text, `Line` node, `codeBlock`/`horizontalRule`/`keptBlock` with a `level` attr, the inline parts and marks from Task 4, Placeholder.
- Create: `src/editor/lineNode.js` -- `Line` (textblock, `inline*`, attrs of Task 1 + `titleKind`); `parseHTML` reads the future form (`p[data-line]`); `renderHTML` writes `<div class="line" data-kind data-list data-level data-checked data-arrow>` for the editor view only (never stored -- saving goes through `nestedFrom`).
- Create: `src/editor/lineView.css` (imported by the editor) -- numbers/bullets/checkboxes drawn in the line's own font (rule 5: `::before` on the line, counters from a `data-number` decoration set by `numbers()`), indents per level, arrows folding the deeper lines after a closed title (a decoration plugin hiding them), all in `currentColor`.
- Test: the lab (Task 7) and `test/lineRules.test.js` for numbering.

**Interfaces:**
- Consumes: Task 1 `numbers`; Task 4 nodes.
- Produces: `lineExtensions(options)`, `Line`.

- [ ] **Step 1:** In the lab page add a "Lines" section that mounts an editor with `lineExtensions` and a fixture from Task 2; screenshot: a numbered heading's number at the heading's size (computed `::before` font-size equals the line's).
- [ ] **Step 2:** Implement the node, the CSS and the numbering/folding decorations.
- [ ] **Step 3:** Verify the screenshot and the computed sizes in Chromium and WebKitGTK; measure opening the 1000-line benchmark note converted to lines (< 100 ms in Chromium, reported).
- [ ] **Step 4: Commit** `Lines: the line part, drawn at its own size`.

### Task 6: The editor switches to lines in staging

**Files:**
- Modify: `src/components/TipTapEditor.svelte` -- `const LINES = import.meta.env.MODE !== 'production' && variant !== 'inline'`; on open: HTML -> nested JSON (today's parse) -> `linesFrom` -> if `declined` or `!roundTrip().ok`, today's editor unchanged; else the editor is built with `lineExtensions` and the lines. `sendUpdate` and history: `nestedFrom(editor.getJSON())` -> HTML (`getHTMLFromFragment` with `nestedExtensions`' schema). Paste: HTML pasted is parsed nested, converted to lines, inserted; anything that will not convert pastes as plain lines with all its writing. Copy: markdown from the nested form.
- Test: lab checks (Task 7); `test/noteLines.test.js` for the paste fallback (`linesFromPaste(nested) -> LinesDoc`, never declines).

**Interfaces:**
- Consumes: Tasks 2, 4, 5.
- Produces: `linesFromPaste(nested) -> LinesDoc` in `noteLines.js`.

- [ ] **Step 1: Failing test** `'pasting what lines cannot hold keeps every word, as plain lines'`.
- [ ] **Step 2:** Implement `linesFromPaste`, then the editor switch.
- [ ] **Step 3:** Lab check `'opening a note in the line editor is not an edit'` (no change event, as the existing quiet-open check); `'what the line editor saves, today\'s editor reads as the same writing'`.
- [ ] **Step 4:** `npm test`; both labs.
- [ ] **Step 5: Commit** `Lines: the note editor edits lines in staging, saved as today's HTML`.

### Task 7: Markers, Enter, Tab and the lab on lines

**Files:**
- Modify: `src/components/TipTapEditor.svelte` (line mode only) -- the input rule carries out `afterMarker`; keymap: Enter -> `afterEnter`, Tab/Shift+Tab -> `afterTab`, Backspace at a line's start with a list -> list none (then kind plain on the next Backspace).
- Modify: `src/utils/markdownCombos.js` -- places become line states (each Task 2 fixture shape that matters), expected results become `LineAttrs`; `src/lab/labRun.js` checks attrs instead of nested shapes, and adds rule 5 (number font-size equals the line's) and rule 6 (`numbers()` against what is drawn).
- Test: `test/markdownCombos.test.js` (rewritten for lines), the lab.

- [ ] **Step 1:** Rewrite the table tests for lines (the counts change); run -- FAIL.
- [ ] **Step 2:** Implement the table, the rule carrying-out and the keymap.
- [ ] **Step 3:** `npm run lab:markdown`, `npm run lab:markdown:webkit` -- all green; Sora's two reports as squares: a numbered heading's number size, and `1. ` after `. ` under a list starting at 1.
- [ ] **Step 4: Commit** `Lines: markers, Enter and Tab follow the rules; the lab checks lines`.

### Task 8: Staging build and the check in the app

- [ ] **Step 1:** `./build_tauri.sh --staging`; copy to `release/Arial-Staging_0.8.702-b6_amd64.deb`.
- [ ] **Step 2:** PENDING section 0: what to look for in Arial Staging (numbered headings, restarts, Enter/Tab, arrows with heading titles, opening old notes unchanged, an older version opening a note saved by lines).
- [ ] **Step 3:** Sora runs the lab in Arial Staging and pastes "Copy the red squares" if any; the result is recorded in PENDING.
- [ ] **Step 4: Commit** `PENDING: the line model in Arial Staging, what to check`.
