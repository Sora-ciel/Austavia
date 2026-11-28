# The Markdown Lab Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** A lab, present only in Arial Staging and dev builds, that types every markdown marker into every place in the real editor and checks seven rules; then the editor fixed until every square is green, the official markdown package swapped in, and the fold-away arrow added.

**Architecture:** The deciding goes in a plain module (`src/utils/markdownCombos.js`: places, markers, expected result per pair), tested by `npm test`. The doing is checked by a Svelte lab page that mounts the real `TipTapEditor.svelte`, drives it through ProseMirror's text-input path, measures, and shows a grid. A headless runner drives the lab in Chromium. Every route into the lab sits behind `import.meta.env.MODE !== 'production'`, which Vite settles at build time, and a post-build check proves a production build carries none of it.

**Tech Stack:** Svelte 5 (legacy syntax), TipTap 3.29 / ProseMirror, Vite, Node's test runner, playwright-core with `/snap/bin/chromium`.

**Spec:** `docs/superpowers/specs/2026-11-27-markdown-lab-design.md`

## Global Constraints

- The lab is absent from production builds, not hidden: "so that it doesn't hold space in the real app".
- The lab mounts the real `src/components/TipTapEditor.svelte`; no second editor.
- `npm test` stays fast and dependency-free; the lab and its runner are not part of it.
- New UI takes theme colours only (`--app-text`, `--app-bg`, `--app-surface`, `--app-border`), no hardcoded hex.
- Notes stay stored as HTML.
- Arrow open/closed state is saved in the note (`persist: true`); `>> ` makes an arrow; `> ` stays a quote.
- Undo after a shortcut: one undo returns the typed characters as plain text, a second removes them.
- Tests are worded as the request and say in the file that the behaviour was asked for (CLAUDE.md).
- Stage files explicitly; never `git commit -a`. Commit messages end with `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`.
- When a fix lands, its PENDING entry changes in the same commit.

## Review Focus

- **The lab leaking into production through a static import** (an `import` at the top of App/RightControls/AdvancedSettingsPage): expect the post-build check to fail. Task 3 pins it.
- **A square that passes in the text-input path but fails on a real keyboard** (IME/beforeinput differences, especially after a picture): expect the runner's real-key sample to flag it. Task 4 pins it.
- **Rule 3 measured on a line whose first letter is not text** (a line starting with a picture or a divider): expect the edge measured from the line's first inline child, not to crash or measure 0. Task 2 pins it.
- **Old notes stored as markdown opening differently after the package swap**: expect identical HTML for a fixture of legacy markdown notes. Task 6 pins it.
- **An older version opening a note with an arrow**: expect the arrow kept whole (KeptBlock) and shown with its marker. Task 7 pins it.

---

### Task 1: The table

**Files:**
- Create: `src/utils/markdownCombos.js`
- Test: `test/markdownCombos.test.js`

**Interfaces:**
- Produces:
  - `PLACES: Array<{ id: string, label: string, html: string, caret: 'end' | 'afterPicture' | 'beforePicture' }>` -- the 16 places of the spec, ids `emptyLine, afterWriting, heading1, heading2, heading3, bulletItem, numberedItem, taskItem, quote, codeBlock, afterPicture, writingThenPicture, afterSeparator, nestedList, headingInList, afterBold`, each as the HTML a fresh editor is set to and where the caret goes. A picture in `html` is `<img src="LAB_PICTURE">`; the lab substitutes a real data URL.
  - `MARKERS: Array<{ id: string, typed: string, kind: string }>` -- the 16 markers of the spec, ids `h1, h2, h3, bullet, numbered, task, taskChecked, quote, code3, separator, bold, italic, strike, code, backslash, dot`; `kind` is one of `heading1|heading2|heading3|bulletList|orderedList|taskList|taskListChecked|blockquote|codeBlock|separator|bold|italic|strike|code|paragraph`. (`>> `/`details` is added in Task 7.)
  - `INDENTING_KINDS: Set<string>` -- `bulletList, orderedList, taskList, taskListChecked, blockquote, codeBlock`.
  - `expectedFor(placeId: string, markerId: string) -> { outcome: 'applies' | 'refused', shape: object | null }` -- `shape` is a partial ProseMirror JSON the result must contain (matched by `containsShape`), `null` when refused.
  - `containsShape(docJson: object, shape: object) -> boolean` -- true when every key/value of `shape` is found at the same path; arrays match when `shape`'s items match items in order.
  - `squares() -> Array<{ place, marker, expected }>` -- every pair.

Rules for `expectedFor` (derive, do not list 256 cases by hand):
- Inside `codeBlock`: every marker refused.
- Block markers (`heading*`, lists, `blockquote`, `codeBlock`, `paragraph`) apply only where the caret is at the line's effective start (empty line, start of a list item / quote / heading, straight after a picture); after writing they are refused.
- In a list item or quote, a block marker combines: the line becomes that kind inside the item (heading inside a list item is the case that must work).
- `separator` applies after writing, after a picture, on an empty line; refused inside a heading only if the editor's schema refuses it there (check, then state it in the table).
- Mark markers apply everywhere except inside `codeBlock` and inline `code`.

- [ ] **Step 1: Write the failing tests** in `test/markdownCombos.test.js`, header comment: asked 2026-11-27, "make combos of markdown we should be able to have work well, and those who doesn't work, being stable".

```js
test('every marker meets every place: 16 places by 16 markers', () => {
  assert.equal(PLACES.length, 16); assert.equal(MARKERS.length, 16);
  assert.equal(squares().length, 256);
});
test('a heading typed in a list item becomes a heading inside that item', () => {
  const e = expectedFor('bulletItem', 'h1');
  assert.equal(e.outcome, 'applies');
  assert.ok(containsShape({ type: 'doc', content: [{ type: 'bulletList', content: [{ type: 'listItem', content: [{ type: 'heading', attrs: { level: 1 } }] }] }] }, e.shape));
});
test('nothing is markdown inside a code block: the characters stay as typed', () => {
  for (const m of MARKERS) assert.equal(expectedFor('codeBlock', m.id).outcome, 'refused');
});
test('a line marker after writing is refused, not half-applied', () => {
  assert.equal(expectedFor('afterWriting', 'h1').outcome, 'refused');
});
test('bold works straight after a picture', () => {
  assert.equal(expectedFor('afterPicture', 'bold').outcome, 'applies');
});
test('containsShape matches a partial shape and rejects a different one', () => { /* two asserts */ });
```

- [ ] **Step 2: Run** `node --test test/markdownCombos.test.js` -- expected FAIL (module missing).
- [ ] **Step 3: Implement** `src/utils/markdownCombos.js` per the Interfaces; the marker strings come from `markdownShortcuts.js`'s patterns (reuse `shortcutFor`/`markShortcutFor` in a test that each `typed` is recognised as its `kind`, so the two cannot drift).
- [ ] **Step 4: Run** `npm test` -- expected all pass.
- [ ] **Step 5: Commit** `src/utils/markdownCombos.js test/markdownCombos.test.js`, message `Markdown lab: the table of places, markers and what each pair should give`.

### Task 2: The lab page

**Files:**
- Create: `src/lab/MarkdownLab.svelte` (grid, replay), `src/lab/labRun.js` (running one square; DOM-bound, not in `npm test`)
- Modify: `src/components/TipTapEditor.svelte` -- add `export function editorForLab() { return editor; }` beside `focusAt` (line ~230)
- Modify: `src/main.js` -- the lab route

**Interfaces:**
- Consumes: Task 1's `squares`, `INDENTING_KINDS`, `containsShape`.
- Produces:
  - `runSquare(square, { mountEditor, slow = false }) -> Promise<{ place, marker, pass: boolean, broken: Array<{ rule: 1..7, found: string }> }>`
  - `window.__markdownLab = { run(): Promise<results[]>, results }` -- what the headless runner reads.
  - The lab route: in `main.js`, `if (import.meta.env.MODE !== 'production' && new URLSearchParams(location.search).get('lab') === 'markdown')` mounts `import('./lab/MarkdownLab.svelte')` instead of the App.

How `runSquare` checks each rule:
1. Marker gone: the line's text contains none of `marker.typed`'s non-space characters that were typed (compare text before/after).
2. Shape: `containsShape(editor.getJSON(), expected.shape)`; for refused squares, the doc equals the place's doc plus the typed characters as plain text.
3. Writing stays put: left edge of the line's first inline child (text node range rect, or the first element's rect when it is a picture/separator) before typing vs after; allowed delta 0 (±0.5px) unless `INDENTING_KINDS.has(kind)`, then exactly that kind's indent, read once per kind from a reference editor and reported in the grid header.
4. Undo: `Ctrl+Z` dispatched as a keydown to the editor's DOM (goes through `handleHistoryKeys`); first undo -> line text equals place text + `typed`; second -> place text. The lab waits past the history's grouping window before pressing it.
5. Save: `getHTML()` set into a second fresh editor; its `getHTML()` is identical.
6. Caret: selection is a TextSelection inside the expected node (for applied squares) or right after the typed text (refused).
7. Refused squares: rules 2 and 3 with delta 0 are the check.

Typing: each character through `view.someProp('handleTextInput', f => f(view, from, to, ch))`, falling back to `view.dispatch(state.tr.insertText(ch))` when no prop handles it -- the path input rules run on.

- [ ] **Step 1: Add `editorForLab`** and the `main.js` route; open `http://localhost:5173/?lab=markdown` -- expected: the lab mounts, the app does not.
- [ ] **Step 2: Write `labRun.js`** per the Interfaces and rule list; one fresh editor per square, destroyed after.
- [ ] **Step 3: Write `MarkdownLab.svelte`**: a "Run all" button, a grid (places down, markers across), each square green/red, a red square's title listing its broken rules and findings, a "Replay" that runs it with `slow: true` (300 ms per character) in a visible editor. Theme colours only.
- [ ] **Step 4: Verify in the preview**: run all; expected every square has a result and the run finishes; screenshot the grid.
- [ ] **Step 5: Commit** the three files and `main.js`, message `Markdown lab: the page, in staging and dev builds only`.

### Task 3: Settings entry, and proof it is absent from production

**Files:**
- Modify: `src/advanced-param/AdvancedSettingsPage.svelte` -- a "Markdown lab" button inside `{#if import.meta.env.MODE !== 'production'}`, opening `?lab=markdown` (desktop/APK: `location.search = '?lab=markdown'`)
- Create: `scripts/checkNoLab.mjs`
- Modify: `package.json` -- `"postbuild": "node scripts/checkNoLab.mjs"`

**Interfaces:**
- Produces: `scripts/checkNoLab.mjs` exits 1 and names the file when any file under `dist/` contains `MarkdownLab` or `__markdownLab`; exits 0 otherwise. (`npm run build` is the production build; `build:staging` does not trigger `postbuild`.)

- [ ] **Step 1: Write `checkNoLab.mjs`** with its header comment quoting the request.
- [ ] **Step 2: Prove it can fail**: temporarily add a static `import '../lab/MarkdownLab.svelte'` to `AdvancedSettingsPage.svelte`, run `npm run build` -- expected FAIL naming a dist file. Remove the import.
- [ ] **Step 3: Add the Settings button** behind the condition.
- [ ] **Step 4: Run** `npm run build` -- expected PASS; run `npm run build:staging` and grep `dist` for `MarkdownLab` -- expected found.
- [ ] **Step 5: Commit** the three files, message `Markdown lab: opened from Advanced settings in staging; a production build is checked to carry none of it`.

### Task 4: The headless runner, and the first grid written down

**Files:**
- Create: `scripts/markdownLab.mjs`
- Modify: `package.json` -- `"lab:markdown": "node scripts/markdownLab.mjs"`
- Modify: `PENDING.md` -- under "The markdown lab", the first run's red squares

**Interfaces:**
- Consumes: `window.__markdownLab` from Task 2.
- Produces: `npm run lab:markdown [-- --url http://localhost:5173]` prints `N of 256 green`, then one line per red square: `place · marker · rule n: found`; exits 1 if any red. With `--keys 20` it also types 20 sampled squares (always including every `afterPicture` square) with Playwright's real `keyboard.type`, and reports any square whose result differs from the text-input path.

- [ ] **Step 1: Write the runner** (playwright-core, `executablePath: '/snap/bin/chromium'`, headless).
- [ ] **Step 2: Run** against the dev server -- expected a list; record the counts.
- [ ] **Step 3: Write the red squares into PENDING**, grouped by broken rule, as the starting list.
- [ ] **Step 4: Commit** runner, `package.json`, `PENDING.md`, message `Markdown lab: headless runner; the first grid, N of 256 green`.

### Task 5: Fixing the reds (repeat until green)

**Files:** decided per fault: `src/utils/markdownShortcuts.js` and `src/utils/markdownCombos.js` for the deciding, `TipTapEditor.svelte` (AggregateMarkdown, CSS at ~1642-1660) for the doing.

One round per kind of fault (one broken rule with one cause), each:

- [ ] **Step 1:** Pick the largest group of reds sharing a cause; replay one in the lab to see it.
- [ ] **Step 2:** If the deciding is wrong, add a failing test to `markdownShortcuts.test.js` or `markdownCombos.test.js` worded as the request.
- [ ] **Step 3:** Fix. Known starting suspects: StarterKit's own input rules and AggregateMarkdown both firing on one keystroke (rule 2); list/quote indents not one value per kind (rule 3); the input-rule conversion not being its own undo step in `utils/textHistory.js` (rule 4).
- [ ] **Step 4:** Run `npm test` and `npm run lab:markdown` -- expected the group green and no square that was green turned red.
- [ ] **Step 5:** Commit the fix, its test and the PENDING update together.

### Task 6: The official markdown package

**Files:**
- Modify: `package.json` (add `@tiptap/markdown` at the version matching `@tiptap/core` 3.29.x, remove `tiptap-markdown`), `src/components/TipTapEditor.svelte` (the `Markdown.configure` block, ~1071), any other importer of `tiptap-markdown` (`grep -rn tiptap-markdown src`)
- Modify: `src/utils/markdownCombos.js` + lab -- a "paste markdown" column and an "old note" column
- Test: `test/keepUnknown.test.js` (a case), `test/fixtures/legacyMarkdownNotes.json` (create: 10 notes as stored before HTML, covering headings, nested lists, tasks, pictures, dividers)

**Interfaces:**
- Consumes: the lab (Task 2), runner (Task 4).
- Produces: same `emit: 'html' | 'markdown'` behaviour of `TipTapEditor`; copy/paste as markdown preserved.

- [ ] **Step 1:** Before the swap, record each fixture note's `getHTML()` from the lab's old-note column into the fixture's `expectedHtml`.
- [ ] **Step 2:** Swap the package; map `html: true, transformCopiedText, transformPastedText` to the official package's equivalents.
- [ ] **Step 3:** Run the lab -- expected old-note column identical to `expectedHtml`, paste column green, no other square changed.
- [ ] **Step 4:** Run `npm test` -- expected pass.
- [ ] **Step 5:** Commit, message `Writing: TipTap's own markdown package in place of the community one`.

### Task 7: The fold-away arrow

**Files:**
- Modify: `package.json` (add `@tiptap/extension-details` matching core 3.29.x), `TipTapEditor.svelte` (extensions list; `MARKED_HERE` at line 472; CSS), `src/utils/markdownShortcuts.js` (`details` rule for `>> `, before `blockquote`), `src/utils/markdownCombos.js` (place `insideArrow`, marker `arrow`)
- Test: `test/markdownShortcuts.test.js`, `test/markdownCombos.test.js`, `test/keepUnknown.test.js`

**Interfaces:**
- Consumes: Task 1's table shape; Task 2's lab.
- Produces: `shortcutFor('>> ') -> { kind: 'details', ... }`; `shortcutFor('> ')` still `blockquote`. Details configured `persist: true`; its HTML carries `data-austavia-node="details"`; `MARKED_HERE` includes `details`, `detailsSummary`, `detailsContent`.

- [ ] **Step 1: Failing tests:** `'>> makes a fold-away arrow, and > is still a quote'`; `'an arrow remembers whether it is open, in the note'` (getHTML after closing contains the persisted closed state; set into a fresh editor it opens closed); keepUnknown: a note with an arrow passed through an editor without the extension comes back unchanged.
- [ ] **Step 2: Run** -- expected FAIL.
- [ ] **Step 3:** Add the extension, the rule, the AggregateMarkdown case, the marking, CSS (arrow takes `currentColor`).
- [ ] **Step 4:** Run `npm test` and `npm run lab:markdown` -- expected pass; the new row and column green.
- [ ] **Step 5:** Commit; PENDING: the arrow moves to section 0 (to check on a device), the lab entry says done.
