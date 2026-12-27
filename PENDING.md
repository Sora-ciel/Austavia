# What is still owed

Everything known-but-not-done, with enough of the why that it can be picked up
cold. Written down because the list has been reconstructed from memory twice,
and both times something fell off it.

Ordered by what to do first. Measurements in here were taken on a desktop; a
phone is several times worse for anything about layout or serialising.

---

## Sora's list, 2026-12-17

Asked in one message; Sora's words kept close so the intent survives. Cross
each off in the commit that lands it.

3. **Backgrounds: three, not two.** A folder can apparently hold three
   backgrounds (computer, tablet, phone) where Sora expected two. Find out what
   decides which one shows, then decide.
   Seen by someone with a tablet, a PC and a phone open on one folder. What
   the code can give (2026-12-19): the folder's wide picture, its tall one
   (by the screen's shape, not the device), and, where the folder has no
   wide picture, the background of the theme chosen on that device -- the
   theme is per device, so three devices can show three. Sora is asking
   them again with proof (all synced, same folder, which theme on each).
   **Found and fixed 2026-12-19:** the Canvas chose its picture by width alone
   when it opened (1024px or less: the tall one), unlike every other mode;
   a tablet held sideways showed the tall picture, or none, on the Canvas
   only. The likeliest cause of the tablet's own background.
## The Bin, the same on every device without downloading it (asked 2026-12-21)

Sora: "if in the bin the folders are in the cloud still, then we can sync at
least the info of the folders in the bin on accounts, so that on any device
you could restore or continue deleting from the bin. The folders won't sync
in a device ... just to show in the bin. They do that only when you restore,
so that it doesn't create more use of bandwidth when they are not being
restored."

Today (cloudBin.js, 'fetch-into-bin'): a folder binned on one device is
marked binnedAt in the cloud's index, and every other device downloads the
whole folder into its own Bin. Wanted: the Bin lists what the cloud's index
says is binned (name, when, how many blocks) on every device; a folder's
contents are fetched only on Restore; Delete for ever works from any device
without fetching it. Fits the sync redesign (each folder/block its own
record) -- design it there, or on its own first if it is wanted sooner.

## The sync, redesigned -- next big piece (decided 2026-12-19)

Sora: "I feel like there's a lot of freaking rules for our sync; wouldn't the
most complex syncing in apps be simpler than all the syncing in my app?"
Agreed: each fault was fixed with a rule of its own (conflict copies, stamps,
owed folders, fingerprinted bases, block then field merges, files split out,
pictures inside / by reference / as links / copied back, bins, renames), and
together they lost a picture today. Mature apps use a few ideas everywhere.

**What it is for -- files first, a hub (Sora, 2026-12-23):** "I was aiming
for, at the end, to be able to go to a file hub and search every image and
text out of folders, and being able to add an image to other folders, and
things etc. So basically files are kind of first, in that hub, and then
folders basically with an inside URL use them to show them -- all media, even
the ones in the text blocks." This was talked through long before (the memory
note `project-content-architecture`, from versions 4 and 5, is lost -- this
paragraph replaces it). So the redesign is the hub, not a tidy-up: items stored
on their own with an id (media named by content), folders holding addresses of
items, items synced one by one; search, "add to another folder", and a Bin
the same everywhere follow from it.

Already in that direction: pictures stored once per device by content
(pictureRefs.js, 2026-11-17/25); every cloud picture kept on each device and
web pictures copied beside their link (2026-12-19); nests hold links, not
copies (2026-11-04); folders keep an id through renames; Single Note's search
across folders. Not yet: in the cloud, pictures belong to a folder and a
block (attachments/<folder>/<block>/..., uploaded again per folder, copied on
rename, swapped between device reference and cloud link); writing lives in a
block in one folder; the sync unit is the whole folder; no hub, no search over
pictures, no "add to another folder"; tasks' pictures still inline; the music
library is a store of its own.

Direction, to design with Sora before any code:
- **Each block its own record in the cloud, with its own version** --
  different blocks never collide, no folder-wide merge or conflict copy.
- **Pictures named by their content, everywhere** -- the same name on every
  device and in the cloud, never inline, never a per-device link; keeping,
  uploading, offline and cleaning up become "is it here? if not, fetch it".
- (Considered, heavier: a CRDT library such as Yjs/Automerge.)

**How it will be worked on (Sora, 2026-12-23):** in two branches, side by
side. The app as it is keeps getting UI/UX work, shipped on the real
Austavia project; the new structure is built on **staging** (arial-staging),
which from then on is for the new structure only. Not before people are more
into the app: **a month or more from 2026-12-23**.

When: **after the next full release, before more people and features pile
onto the old sync** (Sora asked whether to do it early or after more fixes;
early, since every fix to the old sync is thrown away and moving people's
folders over only gets harder). Staged like the pictures-by-reference plan:
both side by side, then the switch, old data kept until it has proven itself.

## Sora's notes on staging 0.8.703-b1, 2026-12-19

3. **Newcomer pages, later** ("when we have nothing else to do or when I
   think about it"): pages of examples, and maybe a seasonal page -- the
   community's page, shown one day each month.
## Bloat, measured 2026-11-21

Asked: "check if our app is bloated ... if we reuse things but have them in
different lines of code, making it bigger than if it was a component."
Measured with a scan for runs of 6+ meaningful lines repeated anywhere in
src/ and functions/ (comments and blank lines ignored): **67 runs, ~540
lines, of ~57,000** -- under 1% copied word for word. The real weight is
features written more than once in different words, which a line scan
misses. In order of what it would save:

1. **The task list is written three times** (~600 lines). TaskBlock.svelte,
   TaskMode.svelte and SimpleNoteMode.svelte each have their own rows, add,
   tick, delete, double-click edit, objective line, drag to reorder, the
   markdown renderer (`new MarkdownIt` x3) and the CSS for it. Task mode
   also draws its row twice, To Do and Done (~70 lines each). CLAUDE.md
   says a mode mounts its block ("a mode only shows blocks"): one
   `TaskList` component -- the rows and what they do -- used by the block,
   by Task mode for each section, and by Simple Note through Block.svelte.
2. **Simple Note draws five block types itself** (~250 lines): text,
   image, music, clock, embed and task have their own markup there, while
   every other type already goes through `<Block placement="page">`, as
   Page mode does for all of them. Moving those five onto Block.svelte
   removes the copies and means a fix to a block reaches Simple Note too.
3. **NotePicker draws each entry twice** (~70 lines): its tile and its row
   are each written out twice, for two lists. One snippet each.
4. **The full-screen picture viewer is wired three times** (~40 lines):
   Canvas, Page and Simple Note each open the Lightbox with the same props,
   and Canvas, Simple Note and Lightbox each fetch a picture to save it.
5. **Small helpers copied** (~60 lines left; the data URL reader, which was
   14 copies, is now utils/dataUrl.js): the picture type to file extension
   (firebaseClient.js, storage.js); the Firebase listener set-up in
   firebaseClient.js (4x); `updateBlock` in Simple Note and Single Note;
   the visible-again re-timer in ClockAlarm and ClockFace; a week's done
   and skipped count in habitStats.js and habitStreaks.js; a custom theme
   made from a payload, twice in App.svelte.

Not bloat, left alone: App.svelte's size (9,400 lines) is mostly the one
place the sync, undo and folders live -- splitting it is a separate
decision; the many small per-file CSS repeats (a button's reset) are a
few lines each and app.css already holds the shared base.

### Built and not used by the app (kept only by their tests)

Not counted above. Each is small (3-10 lines); decide per item whether it
is for later or can go:
- Superseded by the strip and sheet gestures (2026-11-10), most likely can
  go: `neighbourMode`, `swipeDirection`, `slideSteps`, `modeAfterSteps`
  (utils/controlsLayout.js).
- Unclear, to decide: `currentStreak`, `bestStreak` (habitStreaks.js --
  `habitStreaks` is what is used); `habitsToAdopt` (habitStore.js);
  `describeSnapshot` (folderSnapshots.js); `skipDownload` (folderMoves.js);
  `canGoBack` (shuffleHistory.js); `forgetTextHistory`, `textHistorySize`
  (textHistory.js); `themeChanged` (themeSync.js); `withoutFile`,
  `modeSurfaceKey` (scrollMemory.js); `scaleFor`, `isDefault`, `baseFor`
  (typeScale.js, `baseFor` not even tested); `typeOfDataUrl`
  (clipboardPicture.js); `getCurrentUser`, `resolveAttachmentURL`
  (firebaseClient.js, neither tested).

## Sora's list, 2026-11-21

Built and seen working in a browser; to confirm on the phone:
- [x] Page mode, edit mode: a block's dot is on its left everywhere, and
  between two blocks side by side it sits in the gap, on neither (ae07879).
- [x] Page mode: the line at the end to write on is not a block until
  written on; a block made from it and left empty goes again (ae07879).
- [x] Swiping between modes survives a sync redrawing under the finger
  (658460c). Only the cause found by reading is fixed: a touch's events
  stay with the element it began on, and a redrawn element no longer
  passes them to the window. If a swipe still fails during a sync, it is
  something else -- note what was on screen.
- [x] Page mode: a text block is as tall as its lines, no three-line floor
  (d55a746).
- [x] Page mode on a computer: in edit mode a block is moved by holding it
  anywhere; the dots always show there (ae07879).
- [x] The "Syncing with the cloud" pop-up, and the hold on editing, come
  off after 5 s whatever the sync is doing (ce5ee48). The "could not sync"
  notice with its Dismiss button is left as it was -- not asked.
- [x] Page mode: the clock's ⋯ sits left of its alarm corner (ba76721).
- [x] Export: this folder with its nests' folders -- none, 1 level, up to a
  chosen level, all (b0865a9). Seen in the dialog; the file itself not
  downloaded in testing.
- [x] An export carries each folder's id whatever is ticked, and an import
  gives the folders it brings ids of their own, with the nests among them
  pointed at those -- so nested folders are found after an import (to
  confirm: export a folder with its nests, import it, open a nest tile).

### Asked later the same day, in this order

- [x] Page mode: no more room under the title than over it (af6d7b1).
- [x] Page mode, edit mode: a picture's tools show only once it was
  touched or moved (e872364).
- [x] Page mode: less room around text blocks and the title -- blocks of
  writing 5px apart (were 9), as lines are; the title 2px tighter.
- [x] A text block holding only line breaks counts as a block -- it is not
  taken for empty and dropped (holdsNothing, pageLayout.js).
- [x] The scrollbar fades after 0.2 s, everywhere (it was 0.8 s in Page
  mode, 5 s elsewhere), over 0.7 s. Then: no wait at all, and a 0.35 s fade. One mechanism for every scroller
  (utils/idleScrollbar.js, app.css --sb-alpha). The fade itself could not
  be watched in the test browser (it draws no frames while hidden): check
  it on the PC and the phone.
- [ ] The screenshot button works in Page mode.
- [ ] On a phone, putting the keyboard away takes the caret away, in every
  part of the app; the block stays focused (utils/keyboardCaret.js). Seen
  only in tests: confirm on the phone -- write, press back, no caret.
- [ ] The newcomer folder (Saved Files > Newcomer folder; also on a
  fresh device): seen in a browser in Page, Canvas, Task, Calendar and
  Habit Tracker. Read it on the phone.
- [x] Screenshots at twice the screen's resolution (screenScale): a
  phone's ~2.8 is now ~5.6; a long list keeps its length and is drawn as
  much sharper as the phone's limit allows.
- [x] Linux: choosing a picture (background or anything else) opens the
  system's file picker, not WebKitGTK's own -- GTK_USE_PORTAL=1 at start
  (lib.rs). WebKitGTK 2.52 uses GtkFileChooserNative, which honours it.
  To confirm on the PC: the picker is KDE's.

### Reported later still, 2026-11-21

- [x] Phone: after putting the keyboard away, the coloured caret (Austavia's
  own, utils/smoothCaret.js) stays; the browser's goes. Now told by
  KEYBOARD_CLOSED_EVENT (904483a). To confirm.
- [x] Android: the round handle under the caret -- cannot follow the
  writing (Android's theme draws it); made white, as Sora chose (c656895).
- [ ] Page mode: the write line showed after a picture and above an empty
  text block. Not reproduced in a browser: a picture then an empty text
  block shows only the block's own placeholder. Needs Sora's screenshot.
- [x] The music player: pressing play/pause sometimes acts as a press
  outside it and opens Playlist mode; and the timeline's hit area is too
  tall. Cause, found by reading: the button swaps its icon, and the icon
  pressed left the page before the click reached the player, so no button
  was found above it. Judged by the click's path now (playerClicks.js);
  the timeline's room 5px each side (was 12, into the buttons). To confirm.

## The line model, decided 2026-11-28

Sora: the editor "seems to not have rules or hierarchy" -- a numbered title's
number is the list's size, not the title's; `1. ` under a list continues at
4. Both come from nesting like HTML. Decided: every line has a few settings
that never change each other (kind, list, level, checked, start, arrow),
with eight rules, in `src/utils/lineRules.js`. Stage A: stored as today's
HTML, converted on open and save, so older versions are untouched; the
reader for a later stored form ships now. Stage C (writing that form, with a
minimum version and an "update to edit" notice) only when something wanted
does not fit today's HTML. Design, Sora's answers and the builder check:
`docs/superpowers/specs/2026-11-28-line-model-design.md`. Arial Staging first.

**Sora's export round-tripped, 2026-11-28** (`npm run lines:corpus --
<export.json>`, counts only): 5 of 5 notes open as lines, 0 decline. Three
structures decline by design, tested in test/noteLines.test.js: a heading
inside a quote, a quote inside a quote, a list item that starts with a list.

**Built in Arial Staging, 2026-11-28** (plan
`docs/superpowers/plans/2026-11-28-line-model.md`): staging and dev builds
edit notes as lines (src/editor/line*.js, lineStorage.js), saved as today's
HTML; production builds drop it. The lab has a second grid for lines (306
squares) and checks for opening, saving, declining, pasting, undo and keys:
Chromium 663 of 663. **Owed:** the WebKitGTK run of it (`npm run
lab:markdown:webkit`) -- it could not run while the screen was asleep (one
animation frame in five seconds) -- and Sora's run in the staging app.
Known and left (small, from the build and its final review): inside a
numbered arrow the inside lines start a little left of the title's writing;
lineView.css ships in production unused and repeats today's heading and
quote styles; markdown arriving at a note open as lines is not sent to
today's editor; Backspace straight after a marker takes the setting off
rather than giving the marker back (Ctrl+Z does); an unknown title kind from
a newer version is lost if its arrow is taken off; no keyboard way out of
code at the end of a note; the separator refit does not see lines; dev
builds on production Firebase get the line editor too; a picture or paste
refused in an arrow's title is refused without a word.

**Owed, found while building it (2026-11-28): today's editor has two undo
stacks.** It passes StarterKit `history: false`, but StarterKit 3 calls that
option `undoRedo`, so TipTap's own undo is still on beside the text history
(utils/textHistory.js). Ctrl+Z never reaches it -- handleHistoryKeys takes the
key first -- but a browser's own undo (the Edit menu, a phone keyboard's undo,
`historyUndo` input events) would step TipTap's stack instead. The line editor
sets `undoRedo: false`. For today's editor the fix is one word; it was left
for its own commit because it changes what such an undo does, and that wants
checking on the phone.

## The markdown lab, decided 2026-11-27

Markdown in the editor fails in some combinations and pushes writing to the
right in others. Decided: stay on TipTap, use its official parts where they
exist, and build a lab in Arial Staging that types every marker into every
place and checks seven rules, then fix until every square is green. Design,
stages and open questions: `docs/superpowers/specs/2026-11-27-markdown-lab-design.md`.
The fold-away arrow is its last stage.

**First grid, 2026-11-27: 49 of 256 green; the same day, 256 of 256**
(`npm run lab:markdown -- --keys 24`, 340 squares after the final review; real key presses agree with the lab's
typing, every "after a picture" square included). What was wrong: undo took
a shortcut's result and its typing in one step, and lost the space after
it; TipTap's own line rules fired before ours and toggled -- a list's own
marker took the line out of it, a checkbox list went inside a bullet list
(the "moves right": 72.8px instead of 47.2px), `## ` on a heading in a list
took it out of the list. The fold-away arrow (stage 5) is in: 289 of 289,
with a check that an arrow closed with its button reads back closed.

**Stage 4 done the same day**: every TipTap part on 3.35.1 (3.29.2's
markdown package called each part's reader without its settings, which
crashed reading a heading; 3.35.1 fixes it), and TipTap's own markdown
package in place of tiptap-markdown, now removed. utils/noteFormat.js says
whether a note is stored as HTML or old markdown, and puts a picture read
out of its line back into one; a list item keeps a heading it starts with;
opening an old note is not an edit (checked). Differences accepted, and
re-recorded in test/fixtures/legacyMarkdown.json: no class="tight" on
lists, the editor's own empty last line after a final list, quote or code
in an old note, a typed empty line kept between blank lines, tight lists
when copying. Pasting markdown applies marks only, as before.

**In WebKitGTK the lab was red** (Sora, 2026-11-27, the .deb): 187 of 340
squares crashed, "Applying a mismatched transaction". TipTap's focus
command focuses at once in WebKit (Linux, macOS) and on Android, a frame
later in Chromium; focusing made the editor add its empty last line after a
list, quote or code, under the focus command's own change. The editor now
settles its document once, quietly, when it is made. `npm run
lab:markdown:webkit` runs the lab in WebKitGTK (340 of 340): run it as well
as the Chromium one, which never saw this.

**Owed: `# ` in Single Note did not work** in one of Sora's folders (the
.deb, 2026-11-27) while it worked on a new block in Page mode. Not
reproduced: an existing note in Single Note in WebKitGTK turns `# ` into a
heading, with and without the fix above. Needs Sora's steps -- which note,
where on the line, what was on the line.

Small, left by the final review (2026-11-27):
- Undo and redo read a note's HTML keeping its spaces; opening and sync do
  not. Double spaces in stored writing show collapsed when it opens and
  uncollapsed after undoing back to it. Either keep spaces on every path or
  on none.
- scripts/checkNoLab.mjs: `new URL().pathname` breaks on a path with spaces
  or a Windows drive (use fileURLToPath), and it throws without a clear
  message when dist/ is missing.
- The arrow's button has no visible keyboard focus (`all: unset`): a
  `:focus-visible` outline in currentColor.
- `![alt](url)` typed in an arrow's title is not refused (TipTap's picture
  rule; a title holds text only). Not in the lab yet.
- `editorForLab` is exported in production builds too (harmless).

## Confirmed by Sora, 2026-11-22

- Signing in and out on a device holding an untouched starter folder: no
  question, works (f03852a).
- Everything owed a try on the PC: tested and confirmed.
- Left for after marketing starts (decided the same day): the
  delete-account test on a throwaway account, the budget alert, the
  security audit, the Polar payout proof, the cleaner checkout, the bloat
  rewrite.

## Pages on the Canvas, decided 2026-11-22

Asked: "the block in page should by default stay as just a page block that
shows all the blocks inside in canvas mode ... a way to easily make it so
that in canvas it shows certains by the one you choose ... and if you want
to show something that by default doesn't show on canvas then you can
easily add a block that just doesn't show yet on canvas". Decided, with the
live preview:

1. **Default**: a block inside a page block's page is not loose on the
   Canvas; everything else is, as before.
2. **The page block on the Canvas** shows its page live -- its blocks in
   their page layout, scrollable, writable once focused.
3. **Show on Canvas / Hide from Canvas** in every block's menu (right-click,
   long press). Hiding never deletes. The choice is a field on the block,
   so it syncs; older versions show everything.
4. **From this folder** in the Canvas's Add block: the blocks not shown
   there; one picked is placed clear of the rest (canvasPlacement.js).

All four built (utils/canvasShown.js, PageBlock.svelte's preview), and
seen working in a browser on the planner: nine loose blocks and five page
previews; Show on Canvas too from a preview's block, Hide from Canvas, From
this folder, writing in a preview saved. To confirm on the phone: a narrow
page block previews its page as a phone would; the long press menu offers
the same choice.

## Starter folders, decided 2026-11-22

Asked: "one block that explains everything ... with screens inside showing
how everything works. from teaching what the app does. to even how to
change themes or custom them ... and another example folder for beginners
that is basically a whole made folder using pages and everything for
almost ready use with the utmost best style using bgs that look a bit
professional and maybe another that has more of a home/anime style".
Decided with Sora the same day, in this order:

1. **The guide block** -- built (utils/newcomerFolder.js GUIDE_HTML, 14
   screens in public/guide/ from `npm run guide:shots`, taken from the
   planner (2)). Retake them whenever the app's look changes. Was: one text block, with screenshots of the real app
   taken by Claude, bundled with the app (public/guide/), not stored per
   account -- so it costs nobody storage and works offline. It covers what
   Austavia is, folders and blocks, every mode, Menu and adding blocks,
   themes and making one's own, signing in and sync, the screenshot button.
   It replaces the newcomer folder's per-mode notes; the task list,
   calendar, clock and habits stay there to try things on.
2. **A study / work planner** -- built (utils/plannerFolder.js; Saved Files
   > Study & work planner; wallpaper from scripts/starterBackgrounds.sh).
   Seen in a browser on a computer and a phone. Was: a folder ready to use, built on pages --
   subjects or projects as pages, a weekly plan, deadlines in a calendar,
   time objectives, a notes page -- with abstract backgrounds generated by
   Claude (no one else's art), bundled the same way.
3. **A home / anime folder**: cosy layout and colours around Sora's own
   drawings. Waits on the drawings; nobody else's art ships.

All three from Saved Files, as the newcomer folder is.

## Sora's list, 2026-11-17 (kept here after the in-app list lost tasks)

All four built in Arial Staging 0.8.702; to confirm on the devices:
- [x] Renaming from the page title is instant now (774e14c); the pictures
  follow in the background.
- [x] Text fields' focus outline in the writing's colour (ba9c25d).
- [x] Page mode no longer shifts when the phone's keyboard comes up (36da0de).
- [x] Linux speaker icon: the alarm's Web Audio context rests when nothing
  rings (9263e15). Confirm with `pactl list sink-inputs`: no uncorked
  "Playback Stream" from arial-staging while nothing plays.

## Where we left off (2026-11-13) -- read this first

Live: 0.8.703 everywhere since 2026-12-13 (apps, austavia.app; 0.8.701 before it), the delete-account functions on
production, austavia.com with Pro at EUR 7, Polar approved. In order:

1. **Try 0.8.701's merge on the real phone and PC** (section 0): a task on the
   phone, a note on the PC, no copy. Each folder syncs once first.
2. **Delete my account, once, on a throwaway account.** Live on production and
   never pressed. Every path in functions/accountDeletion.js accountPaths gone,
   and still gone the next day; a different Google account at the prompt
   deletes nothing.
3. **Budget alert** (Sora, in the console, if not done): Billing, Budgets &
   alerts, about $5, emails at 50/90/100 %. It warns; it stops nothing.
4. **The proof purchase**: Pro at EUR 7 from the app on the legacy account,
   kept until the payout reaches the bank.
5. **A cleaner checkout** (proposed 2026-11-12, waiting for Sora's yes):
   the server opens the checkout with the account's email filled in and
   locked (external_customer_id), and Manage subscription opens Polar's
   portal already signed in (customer session), no email code. Needs the
   product id and a token with checkouts:write and customer_sessions:write.
6. **Security audit**: rules tested account A against B; cost abuse (Storage
   uploads and downloads capped?); pasted HTML/SVG never runs a script,
   above all in the desktop app; Tauri permissions and CSP; functions;
   npm/cargo audit, App Check. Later, with paying users, an outside review.
7. **Merging finer than a block**: two tasks in one task block, or two
   habits, changed on two devices still make a copy. Merge task by task and
   habit by habit, with a test:sync scenario each.
8. **B**: in an empty mode, a button that adds the right block.
9. **C**: help for beginners (hover / long-press explanations, a first-launch
   "how Austavia works", an example folder), and the two that would lose a
   newcomer: slow typing in long notes on a phone, pictures by reference.
**Calendar, owed** (2026-11-16):
   - Reminders on the computer and the web. The phone's come from Android's
     alarm service with the app closed; a computer has nothing running once
     Austavia is closed. Options: keep Austavia running in the tray when its
     window is closed (Linux, Windows) and remind from there; on the web,
     push from a scheduled function (costs a little per user).
   - First press on a calendar that is not focused should only focus it: in
     testing, the click meant to focus made an hour-long "Untitled" task.
   - Repeat until a date or a number of times; repeat on several days of
     the week (Mon, Wed, Fri). Reminders some minutes before, and for
     whole-day blocks at a morning time.
10. **Marketing has started** (decided 2026-11-13: posting now, beside the
   rest). Owed from the code side: a script that cuts a weekly screen
   recording into vertical clips with music and a caption; **"share this
   board as an image"** in the app, with a small "made with Austavia" mark,
   so every share is an advert (memory: launch marketing).

## Now, asked 2026-10-26: one of everything, then the habit tracker

Set 2026-10-26. Two halves, in this order, because the second is built on the
first: the habit work is the first thing that has to *use* shared parts
rather than add its own, so the shared parts come first.

The rule behind it, in the user's words: "use the least amount of different
code when two things use the same thing ... like how Linux installs apps
using packages", so that modes can be added, improved or removed without
dragging copies with them. Now in CLAUDE.md as "One of everything".

### First: writing (asked 2026-10-26, after the plan below was set)

"Next thing I'll do is the improvement on writing" -- so this goes ahead of
A and B. Two asks:

**1. A long note lags on the phone.** Reported: "after 3000 words and a couple
of images in Single Note mode it starts lagging on phone". Not measured on a
phone yet -- measure first, on a copy of such a note, before choosing.
What is already known points at two sections below, in this order:

- **Section 2, pictures stored by reference**, is the likely main cause with
  pictures in the note: each picture is megabytes of base64 inside the
  writing, so every save and every undo step copies all of it. Staged in
  four steps there, and it has failed before -- keep to the stages.
- **Section 1a, letting the editor be laid out on its own**: 7ms a keystroke
  at 16k characters on a desktop, several times that on a phone. The obvious
  fix (`contain: layout`) breaks scrolling; the restructure it needs is
  written there.

**2. Everything that is not text behaves like one character** -- done
2026-10-29 (utils/atomCaret.js and TipTapEditor's AtomCaret): one arrow press
steps over a picture, a click on its left or right half puts the cursor on
that side, and beside one the editor draws the cursor itself, since the
browser draws none next to a picture at the edge of a line. Backspace and
Delete already took one in a single press. Not done: dragging a picture to
move it within the text -- cut and paste moves it meanwhile.

### A. Shared parts first

Measured on 2026-10-26, before any of it:

- **The same colour under four names.** The text colour of a mode is
  `--mode-text-color` (Habit, Simple Note, Single Note, Task, Playlist),
  `--text-color` (Simple Note, 26 uses), `--text` (Task, 37 uses) and
  `--active-note-text` (Single Note). The background is `--bg-color`, `--bg`,
  `--active-note-bg`, `--pl-surface`, `--task-surface`.
- **The same line copied four times.** `modeTextColor = canvasTheme.textColor
  || getReadableTextColor(canvasTheme.innerBg)` is written out in Habit, Single
  Note, Simple Note and Task, each building its own `canvasCssVars`.
- **Hardcoded colours** (hex/rgba, fallbacks included): Task 39, Playlist 34,
  Habit 28, Simple Note 24, Single Note 13, Canvas 8.
- **Inputs and buttons styled per file**: 12 components style their own
  `input`/`button`; LeftControls 10 rules, AdvancedCssPage 7, Habit 6.
- **Undo does not reach mode settings.** The history (`pushHistory` /
  `cloneState` in App.svelte) holds blocks and modeOrders only. Habits live in
  `modeSettings.habit.habits`, so the Undo button that exists cannot bring a
  deleted habit back -- and nor can it undo a wallpaper, a Task-mode add
  direction or anything else in modeSettings.

Steps, each landing on its own:

1. ~~One set of mode colour names~~ -- done 2026-10-29: the names in
   CLAUDE.md ("A colour has one name"), the four copies of modeTextColor made
   one, Simple Note's private copy of the readable-colour rule and the unused
   SimpleNoteModeLegacy.svelte removed. Checked by every element's computed
   colours in all six modes, before and after: none changed.
2. **One dialog** -- done for Bin, Export, Import and the habit page
   (`components/AppDialog.svelte`, 2026-10-26). Left: the app's own alert and
   confirm dialog in App.svelte (`.app-dialog*`), which has its own buttons and
   keyboard handling; move it onto AppDialog.
2a. **One picker.** `components/PickerSheet.svelte` (2026-10-28) is the sheet
   Playlist mode chooses a playlist from. Single Note's NotePicker is the same
   shape with more in it -- search, layouts, folders -- and has its own copy of
   the sheet, the head and the rows; move it onto PickerSheet, adding a
   search and a slot for its grid there rather than keeping a second sheet.
2b. **One input, one button, one field.** Base styles in app.css for text
   inputs, buttons (plain, primary, small/icon) and pill toggles, in the
   theme's colours; a component only adds what is truly its own. Converted
   mode by mode, Habit first because it is rebuilt next. A test lists any
   component restyling `input`/`button` from scratch.
3. ~~Undo covers mode settings~~ -- done for habits 2026-10-26
   (`utils/undoableSettings.js`). The wallpaper and the other display
   preferences stay out on purpose; see that file.
4. **Hardcoded colours out of the modes**, as each one is touched, rather
   than as a sweep: a sweep across six modes at once is how a theme breaks
   unnoticed.

### B. The habit tracker (agreed 2026-10-26, numbers from the proposal)

Each built from the parts above, and any new part added as a shared one --
e.g. the Task-mode drop line, the objective editor, the alarm banner.

5. **Colour or emoji per habit**, from the theme's colours or tints of them.
8. **Reminders**, through AlarmRinger -- after background ringing (section 4).
10, 12, 13, 14 (a note on a day, the weekly review, the finished-the-day
moment, archive instead of delete) after these, in an order to be agreed.

## Making money, in order (decided 2026-11-11)

Agreed with Sora after 0.8.67 shipped. Each step before the next:

1. **Polar live, and the money proven to arrive.** The live product, checkout
   link, portal link, webhook and its two secrets (`POLAR.md` step 9, with the
   real dashboard); the two public links go in `src/utils/checkout.js`. Then
   one month bought with a real card and kept until it is in the bank -- the
   only proof Polar can pay out to a 971 account (Stripe's identity check is
   the unknown: do it first). Not code, still open: the INPI filing, and the
   accountant's question in `POLAR.md`. Code worth adding: a daily pass that
   lists subscriptions from Polar and recomputes, so the two sides cannot
   disagree in silence (section 6 below, item 2).
   **Deleting an account**: built 2026-11-11 -- "Delete my account" in the
   Cloud section, the deleteAccount function, finishAccountDeletions daily
   (functions/accountDeletion.js). Owed: deploy the functions to staging and
   delete a throwaway account there (check every path in accountPaths is
   gone, and that nothing reappears the next day); then production. Anyone
   who subscribed before 2026-11-11 has no subscription id on record, so a
   deletion lands in diagnostics/polar/deletedWhilePaying to cancel by hand.
2. **Help for beginners**: an explanation on hover (long press on a phone)
   for each control; a short "how Austavia works" at first launch; an example
   folder instead of an empty canvas, which is also what gets screenshotted.
3. **Quality of life for new people**: in a mode with nothing to show, a
   button that adds the right block there (Task mode without a task block,
   Calendar without a calendar). With it, the two that would lose a newcomer:
   slow typing in long notes on a phone (section 1), pictures by reference
   (section 2).
4. **Marketing, mostly by Sora, semi-automated** -- organic posting first,
   no paid ads until the funnel is measured (memory: launch marketing), built
   around "aruku", a project of Sora's, with tweaks. What aruku does is still
   to be said.

## The bill is the thirty-second check (measured 2026-11-11)

Realtime Database, Oct 12 to Nov 11: **366 MB downloaded**, against about
38 MB written (`usage/`), 6 to 19 MB every day whatever was edited. What
downloads steadily is the download backstop in App.svelte
(startAutoSyncDownloadBackstop): every open device reads the whole index
every 30 s -- a few KB, 2,880 times a day -- about nine tenths of the bill.
Far under the free 10 GB a month today; per paying user it is what decides
the break-even, about $0.10 to $0.35 a month per active device past the free
amount.

To make it cheap without giving up what it is for (CLAUDE.md: something must
recompute): read one small number -- a stamp written with every upload,
`sync/{ns}/users/{uid}/indexStamp` -- and the whole index only when it moved;
or keep 30 s while the live connection is known down (`.info/connected`) and
go to a few minutes while it is up. Measure the Usage tab again after.

## Releasing 0.8.67 (decided 2026-11-10)

The first full release since 0.8.66. **Older devices are refused, on
purpose**: builds before 0.8.662 rebuild what they save from the fields they
know and would throw away pages, calendar settings and anything newer.
SYNC_SCHEMA_VERSION is 2, every folder and index entry carries it, and
database.rules.json refuses one without it (test-rules: "a version too old to
keep newer data cannot overwrite it"); the minimum published to clients is
2 (functions/migrations), so an old app says it is too old and asks for an
update. Deleting still works from an old app.

**The order matters**:
1. Build and publish everything first -- the web app (hosting), the .deb,
   Windows and the APK, and the GitHub release.
2. Then deploy the rules and functions (`npm run deploy:rules`, then the
   functions). From that moment a device not yet updated cannot save, and
   shows "too old ... please update" -- the release notes must say to
   update every device.
   **Then write the minimum at once**, or old devices are refused in silence
   until midnight: what they read to say "too old" is
   `sync/default/meta/schemaVersion`, written by publishSchemaVersionMeta,
   which only runs once a day (found 2026-11-11). Either run that job now
   (Cloud Scheduler, "Force run"), or:
   `firebase database:set /sync/default/meta/schemaVersion --data '{"latest":2,"minSupported":2}' --project default`
   **What an old device says** (rehearsed on staging 2026-11-11 with b11):
   "too old ... please update" at launch, then, when it tries to save,
   "You have reached today's sync limit" -- its own wording for any refusal,
   which cannot be changed in a version already installed. The release
   notes should say: if an old device says the sync limit is reached, it is
   too old; update it. From 0.8.67 on a version that is too old says so and
   stops sending (syncTooOld). Downloading still works on an old device.
3. Staging the same way, `--project staging` -- and rehearsed there first: the staging builds from before this commit write
   schema 1 and are refused once staging's rules are deployed.

**Rehearsed on staging, 2026-11-11** (phone b11 → b31..b36, computer on
staging): an old version is refused and says "too old" at launch (and "sync
limit" when it saves -- its own wording, see above); downloading still works
on it. Four faults found and fixed on the way: unsent work waited for the
next edit after a restart (aheadOfCloud, owedSinceLaunch); opened offline,
"Syncing with the cloud" never went away (workspaceHeldBySync); a folder
changed on two devices was overwritten whole by the later stamp -- now both
are kept, "Notes (from phone, 11 Nov)" (utils/syncConflict.js), confirmed on
two devices; and a device with nothing recorded yet missed the conflict
(seenFor). Merging block by block instead of a conflict copy needs each
block stored on its own: after this release, with pictures by reference.

Still to do before it (2026-11-11): the Linux pop-ups and the device checks
are done. Left: one look on the phone at a fresh staging APK (it has had none
of the changes since b12 -- headers, crop, the page dot), and the Windows
installer, which is built on Windows (`npx tauri build --bundles msi,nsis`):
the sound and the habit pop-ups changed there too and have not been seen on it.

## Now, asked 2026-11-10 (fourth list)

1. *Done 2026-11-10.* **Calendar: a thicker line under the days and whole-day row, and a
   thicker now line** -- it is the colour of the blocks' outlines.
2. *Done 2026-11-10.* **Habit tracker: more days as the width allows** (from a phone's 7 up),
   **today no bigger -- a wider outline instead** ("it's ugly"), and the
   writing in habits bigger.
3. *Done 2026-11-10.* **Checkboxes** (the ones in notes, habits, Single Note, the Canvas...):
   outlined in the writing's colour, a little thicker.
4. *Done 2026-11-10.* **Cobalt Wire: the blue a little more cyan.**
5. *Done 2026-11-10.* **Page edit mode: the size of a nest's tiles**, per layout like a
   picture's size.
6. *Done 2026-11-10.* **Page mode: a crop per layout** -- a phone and a computer crop a picture
   on a page apart, as they lay it out apart. On the cell.
7. *Done 2026-11-10.* **The picture viewer crops too**: the picture itself (as the Canvas shows
   it), or a cropped copy to download, or a new picture block from it.
8. *Done 2026-11-10.* **Page mode: the title moves like a block.**
9. *Done 2026-11-10.* **Page mode: a handle that does not look like Notion's.**
10. *Done 2026-11-10.* **Page mode on a phone: blocks move only in edit mode.**
11. *Done 2026-11-10.* **Music dropped on the app goes into the library**, and opens Playlist
    mode if another mode is open.
15. **Asked 2026-11-10, after trying the new controls:**
    a. *Done 2026-11-10.* **Phone: the content starts under the phone's own status bar** (time,
       battery) now the bar is at the bottom -- room for it above the mode,
       or the status bar hidden, chosen in Controls layout.
    b. *Done 2026-11-10.* **Phone: a slow slide along the bar goes through several modes**,
       showing the mode it will open, icon and name, while sliding.
    c. *Done 2026-11-10.* **Phone: the Menu panel wider**; the folder's name field was wider
       than the buttons.
    d. *Done 2026-11-10.* **Advanced settings: a better page**, and **Controls layout a page of
       its own taking the whole mode area** -- it will hold many settings.
13. *Done in the app's player 2026-11-10* (the whole timeline row, with room
    above and below, seeks; utils/playerClicks.js). **The phone's music
    notification cannot be done from the app**: it is Android's MediaStyle
    control, built by the system from the media session (Android 13+), and
    its seek bar and what a press beside it does are the system's. The
    nearest thing is making a press on it open the app as it was rather than
    anything that loses the player -- to look at on the phone.
    **The player's timeline is hard to grab**: only the thin line takes the
    finger, and a press just off it lands on the strip, which opens Playlist
    mode and closes the player.
14. **Pop-ups: none on the Linux app** (the timer's and timed objectives'
    pop-ups are the Windows app's only), and **the phone's timer
    notification is not styled like the pop-up** nor in the theme.
12. **How modes are changed** -- decided 2026-11-10: "I think all your
    ideas are great if executed well. For the phone especially I was hoping
    a way that also doesn't take too much more space on the screen,
    especially height." In stages, each landing on its own:
    a. *Done 2026-11-10* (the --bar-* / --popup-* variables on .app). **Phone: the bar moves to the bottom, at the height it has** -- nothing
       added, the top given back to the content, everything in thumb's
       reach. What opened under the bar (Mode, Menu, Settings, the timer's
       pop-up) opens above it.
    b. *Done 2026-11-10.* **Phone: the mode button opens a sheet of every mode** (an icon and a
       name each) rising from the bar, and a swipe along the bar goes to the
       next or previous mode.
    c. *Done 2026-11-10.* **Phone: the bar makes room** -- a mode's own buttons (Page's back,
       forward, edit) sit in it, and the mini player shrinks to its cover and
       play button when the bar is short of width.
    d. *Done 2026-11-10.* **Computer: a column of mode icons down the left edge**, the name on
       hover, every mode one click away; Ctrl+1 to Ctrl+9.
    e. *Done 2026-11-10.* **Both: modes can be put in order or hidden**, per device.
    f. *Done 2026-11-10.* **Advanced settings, "Controls layout"** (asked 2026-11-10): for a
       phone and for a computer, choose the new layout or the way it was
       before (bar at the top, no mode column), "saved per device for now.
       Later we will save it per account per default. but not until maybe
       1 year" -- so: per device now, and a note here that it becomes the
       account's default later, not before about 2027-11.

## Now, asked 2026-11-10 (third list): look and feel

1. *Done 2026-11-10.* **Calendar, 7 days: the days' row has a background of its own** -- "it
   destroys the styling". No background; it stays put above the hours
   instead of scrolling over them.
2. *Done 2026-11-10.* **Calendar: the arrows inline with the date**, at its height -- they sat
   apart from it and slightly lower.
3. *Done 2026-11-10.* **Calendar: in the app's style rather than Outlook's**; the now line not
   red -- "maybe the opposite of the text's colour".
4. *Done 2026-11-10.* **Page mode: the ⋮⋮ handle a little further right, and better drawn** --
   easier to take a block that sits to the right of another.
5. *Done 2026-11-10.* **Page mode: three ways to drop next to a block that is beside a longer
   one** -- beside it, below the whole row, or "just after the end of
   another block when they are both on the right side of another longer
   block": stacked in that column. A cell can hold blocks one under
   another (`under`), kept by older builds as an unknown field.
6. *Done 2026-11-10.* **Page mode: the arrows and the edit button no longer push the page
   down** -- into the control bar, before the music and the timer.
7. *Done 2026-11-10.* **Habit tracker, below computer width: the day buttons square**, not
   stretched as the screen widens.
8. *Done 2026-11-10.* **Habit tracker on a computer: no dot on a day not pressed**; and
   bigger buttons, and the space used better.

## Now, asked 2026-11-10 (second list), in this order

1. *Done 2026-11-10.* **Task mode: margins halved again, text 5-10% bigger again.**
2. *Done 2026-11-10.* **Page mode: writing beside a picture starts a little lower** -- "the
   uppercase letters are still a bit higher than where the image starts".
3. *Done 2026-11-10.* **Page mode: no big gap between a picture and the writing beside it**
   -- the picture's cell kept half the row while the picture was narrower.
4. *Done 2026-11-10.* **Page mode: close to the full width on a computer**, not 72rem.
5. *Done 2026-11-10.* **Calendar: Ctrl + wheel changes the height of an hour**, kept per
   device.
6. *Done 2026-11-10.* **Calendar: a 7-day view**, beside the day one.
7. *Done 2026-11-10.* **Calendar: a colour per block**, the last one chosen used for the next
   block made.
8. *Done 2026-11-10.* **Calendar: blocks outlined all round in the writing colour.**
9. *Done 2026-11-10.* **Calendar: the block editor and whole-day pop-up as opaque as the right
   controls' panel.**
10. *Done 2026-11-10.* **Nests: a page shows its first picture** as its tile's cover.
11. *Done 2026-11-10.* **The Linux app's copies of songs in /tmp** (the entry below): stop
    leaving them.
12. *First version done 2026-11-10* (CropEditor.svelte, utils/crop.js). Still owed: the "other things we'll be able to do" -- the user's to name. **Page mode: an edit mode** -- "activate an edit mode for that mode
    where you can change the images size even crop it and other things we'll
    be able to do". A toggle; in it a picture on a page can be resized (its
    share of the row, kept per layout on the cell) and cropped (kept on the
    picture block, so the Canvas shows the crop too).

## Now, asked 2026-11-10, in this order

Asked in one message; small ones first, the calendar last because it is the
biggest, the Linux pop-ups after everything.

1. *Done 2026-11-10.* **Task mode: smaller margins, text about 5% bigger** -- "make margins and
   the other style of margin smaller to have more space for text".
2. *Done 2026-11-10.* **Page mode: nests bigger on a computer** -- "the default size of each nest
   block is a bit bigger than that for pcs. right now it's a bit small".
3. *Done 2026-11-10.* **Page mode: a picture and writing on one row start at the same height**
   -- "make the upper part of the first line of text start at the same place
   as the start of the image. right now the text starts slightly higher".
4. *Done 2026-11-10.* **Nests: New folder and New page** -- "you should be able to choose new
   folder or new page too. so that pages can be nested in pages instead of
   always being a different folder." A page that is not a folder is a
   **page block** (`type: 'page'`, its own `title` and `rows`), so it works
   on its own (CLAUDE.md); Page mode opens it in place of the folder's own
   page. A nest links it as `{ pageId, name }` beside folder links.
5. *Done 2026-11-10* (utils/pagePlaces.js). **Page mode: back and forward arrows**, top left, in the mode's colours
   -- "so that if you click and enter a nest you can easily go back or the
   other way around". A history of places (a folder's page, or a page
   block in a folder) kept for the session on this device.
6. *Done 2026-11-10* (pageLayout.js editPage). **Page mode: wider on a computer, and its own layout on a phone** -- "on
   pc use more of the width than on phone ... if i change for the blocks to
   be a certain way in phone, it won't change it for pc too." Two layouts per
   page, `rows` (wide) and `narrowRows` (phone), the narrow one following the
   wide one, stacked, until something is moved on a phone. Putting a block on
   or taking it off a page changes both; moving it, only the one in use.
7. *First version done 2026-11-10* (utils/calendar.js, CalendarBlock.svelte, CalendarMode.svelte). Still owed: 4 days, week, month, year; repeating blocks; a block's colour; dragging a block to another day; reminders. **Calendar: a block, then a mode** -- "put time blocks easily of what you
   will do at a certain hour ... maybe 12min till the next hour, maybe a
   clean 1h block, or 30. be able to have the day blocked. focus on the day
   by day way of showing the calendar for now. and you will be able to see
   the calendar on other modes, the ones that share all the other blocks".
   A `calendar` block holds `events: [{ id, date, start, end, title,
   allDay }]` (minutes from midnight), day view: hours down the side, drag
   on the empty day to make one (snapped to 5 minutes), drag its edges or
   type the times to make it exactly 12 minutes or an hour, "Whole day" for
   a day blocked. On the Canvas, Simple Note and pages like any block;
   Calendar mode shows the folder's calendar full size. 4 days, week, month
   and year come later.
8. *Cleared away since 2026-11-10* (src-tauri/src/temp_blobs.rs): at start for
   what earlier runs left, and every half hour for copies left alone for 30
   minutes -- only `Blob-XXXXXX` files of this user that no process has open.
   The engine still makes them; if they turn out to matter while the app runs
   (6 GB in a day of tagging is 30 minutes' worth at most now), the next step
   is writing the library's tracks without a Blob each time.
   **The Linux app leaks a copy of every song into /tmp.** Found 2026-11-10:
   3005 files `/tmp/Blob-*`, 6.2 GB, MP3s, made in one day, held open by no
   process -- /tmp (a 7.7 GB tmpfs) filled up and nothing could write, the
   dev server included. They look like WebKitGTK spilling large Blobs to
   disk (the Playlist library hands the player a Blob per track) and never
   removing them. Not yet traced to the line: check whether object URLs
   made for tracks are revoked, and whether the player's source can be the
   stored file rather than a fresh Blob each time. Cleared by hand that day.
8. **Later: the pop-ups of the timer and timed objectives in Task mode do not
   show on Linux** (the desktop pop-ups are the Windows app's only, PENDING
   3b).

## Blocks and their modes (rule in CLAUDE.md, asked 2026-10-27)

Checked against "a block works on its own; a mode only shows blocks" on
2026-10-27:

- **The task block could not use objectives** -- fixed the same day: the goal
  line, the goal menu (right-click, or hold and let go) and the shared
  reordering with the drop line, all from the same pieces Task mode uses.
- **Habits and the music library have no block, and that is decided**
  (2026-10-27): they stay in their modes' settings as the two accepted
  exceptions. So "a page holds every kind of block" means every block; the
  Habit Tracker and the Playlist are not blocks.

## Planned 2026-10-27: Page mode, and nests

Asked: "a mode that is like Notion -- a page mode, where you'll be able to add
folders like the databases in Notion. You'll be able to add the blocks using
'/' and the name of the block or command." And: folders are found inside other
folders "using a link to folders instead of actually being inside, so that in
another folder you can also have that link". Notion's databases are called
**nests** here, "because you'll be able to nest a bunch of things, not just
other folders".

Comes **after the writing work** at the top of this file: a page is mostly
writing, and is no faster than the text blocks it is made of.

### What it is (settled 2026-10-27)

- **A page is a column of blocks, not one document.** Page mode is a seventh
  mode that shows blocks one under another, full width, in the folder's
  wallpaper and theme. It is exactly the rule in CLAUDE.md -- a mode only
  mounts blocks -- so a page has no data of its own beyond which blocks it
  shows, in what order. (Chosen over one long document with blocks embedded
  in it: that is one huge editor, the thing that lags on a phone, and putting
  blocks inside a text document is the hardest kind of editor work.)
- **A page shows only what was put on it.** Asked: "it doesn't show all
  blocks from the get go, but you can add blocks that already exist in the
  folder -- or later even in other folders -- using '/' then choosing the
  type of block, and then you should be able to see if you create a new one or
  show one that exists already." So `/` → a type (Image, Clock, Task, Nest...)
  → **New**, or one of the existing blocks of that type, listed by name or
  first line: in this folder first, other folders later (step 6).
- **Writing is ordinary text blocks.** A new page starts with one. Typing `/`
  on an empty line inside a text block splits it there and puts the chosen
  block between the two halves, so writing reads as one page with blocks
  between paragraphs.
- **A page keeps a list of entries**, `{ blockId }` -- and later
  `{ folderId, blockId }` for a block in another folder -- in the folder's
  mode settings under `page`. Not the per-mode orders (`modeOrders`): those
  always hold every block in the folder and drop any id they cannot find, so a
  block from another folder would be deleted from them. Kept by older builds
  from 0.8.662 on (keepUnknown).
- **The same block, anywhere.** A clock on the page is the folder's clock, the
  same one the Canvas shows. Taking it off the page leaves the block in the
  folder; deleting it is a separate, asked-for choice.
- **A nest is a block that holds links**, drawn as tiles first. It holds, in
  the decided order, folders, then page blocks, then pictures; web links and
  blocks from other folders later. A link is never containment: one folder
  can be in any number of nests, and deleting a nest deletes nothing in it.
- **`/page` makes a folder and links it where you typed** -- Notion's
  sub-page, as a new folder plus a link.

### Redirected 2026-11-04, after the first version

Asked, on seeing the first version: "text blocks and other blocks and all
won't have the colors on the borders. second. the page wherever you click,
it's basically a line and you can directly write something and it will be
considered a block of text. though paragraphs and other things you write
without putting a block in between it's only one block of text. another thing
is that on one line or multiple lines we can have multiple blocks sharing the
width etc. I'm aiming for a ui and ux like that." So, Notion's page:

- **No frames.** On a page a block has no border, no glow, no header and no
  background of its own: it sits on the page, in the page's writing colour.
  Its own colours stay in the block (the Canvas still draws them). A handle
  (⋮⋮) shows beside a block under the pointer, for moving it and its menu.
- **Writing anywhere.** Clicking the page's empty space puts the caret in
  writing: the text block there, or a new one at the end. Writing with no
  block between is one text block; blocks split it (later, "/").
- **Rows.** The page is rows, a row is one block or several side by side
  sharing the width: `page.rows: [{ cells: [{ blockId }] }]` (replaces
  `entries`, which never shipped). Dragging a block by its handle onto
  another's left or right edge puts it beside it; onto a gap between rows
  puts it on a row of its own. On a phone, a row of several stacks.
- **One frame for every block.** Page placement is a mode of `BlockShell`
  (`placement="page"`: in the flow, full width of its cell, its own height,
  nothing drawn round it), so a block is the same component on the Canvas
  and on a page -- which first means moving ImgBlock, TaskBlock and
  EmbedBlock onto BlockShell (owed anyway, "Blocks and their modes").

Steps: (a) Img, Task, Embed onto BlockShell, nothing visible changes on the
Canvas -- *done 2026-11-04*; (b) `placement="page"`, rows, writing anywhere;
(c) side by side by dragging the handle -- *(b) and (c) done 2026-11-04*:
Block.svelte draws any block for the Canvas and the page alike, PageMode
draws rows of them, utils/pageLayout.js decides. Still owed after them:
Enter / arrows / Backspace moving between a text block and its neighbours,
a row's widths dragged (each cell even for now, a `width` on the cell
would be kept by older builds already). (d) "/" -- *done 2026-11-04* for
blocks: "/" in the writing on a page opens one menu (SlashMenu,
utils/slashMenu.js) of a new block of each kind and the folder's blocks not
on the page yet, filtered by what is typed after it; the one chosen goes
under, over or between the two halves of the writing (App insertOnPage, one
Undo). "＋ Block…" opens the same menu with a search field. Still owed from
step 1: the text kinds (headings, lists, checkbox, quote, divider) in the
same menu, the "/" menu in Single Note and on the Canvas, and a `+` at the
start of an empty line on a phone.

### In order, each landing on its own

0. **A folder that keeps its identity when renamed** -- *landed 2026-11-04*
   (utils/folderIdentity.js). A folder's id is `modeSettings.folder.id`, or
   `legacy:<name>` when it has none, so nothing is written for a folder never
   renamed and every device works out the same id. A rename writes the id
   into the folder under its new name; a duplicate, an import into a new
   folder and a local folder adopted beside a cloud one of the same name drop
   it and take their own. Kept by every build from 0.8.662 (mode settings
   keep unknown fields). **Still owed:** the cloud index carrying the id, so
   a link can be followed to a folder not downloaded yet -- check the index
   rule in `database.rules.json` accepts the field and deploy it first.
1. **The `/` menu, in every editor**: one shared command list and menu, in
   Single Note, text blocks and pages. First the text kinds that exist
   already -- headings, lists, checkbox, quote, divider, separator, picture.
   Useful the day it lands. Keys (arrows, Enter, Escape) and touch; on a phone
   a `+` at the start of an empty line opens the same menu.
2. **Page mode** -- landed 2026-11-04, then redirected the same day; see
   "Redirected 2026-11-04" above for what it is now.
3. **`/` places blocks** -- *landed 2026-11-04*, see step (d) above. Still
   owed: moving between blocks with the keys: up at the top of
   a text block goes to the one above, Backspace at the start of one after a
   removed block joins the two halves again.
4. **Nests, first version: folders as tiles** -- *landed 2026-11-04*
   (NestBlock.svelte, utils/folderDirectory.js). A `nest` block, on the
   Canvas ("+ Nest") and on a page ("/nest"), holds `links: [{ folderId,
   name }]`. "＋ Folder" searches this device's folders (the same menu as
   "/"); a tile shows the folder's current name over its cover (wallpaper,
   else first picture) and opens it; × takes the link out, deleting nothing.
   App works the directory out whole from the folders whenever the folder
   list or the open folder changes ('folders' context). **Still owed:** cloud
   folders not downloaded (step 0's index); a deleted folder shows "Not
   found" rather than Restore from the bin; covers stored in the cloud
   (`{ type: 'storage' }`) are not shown yet; the directory loads every
   folder to build itself, which wants measuring with many big folders.
5. **`/page`**: a new folder, opened in Page mode, linked where it was typed.
6. **Further**: nests gain page blocks, then pictures, then web links and
   blocks from other folders; the `/` menu offers blocks from other folders,
   placed as `{ folderId, blockId }` -- the other folder loaded to show and edit
   it, and saved back to that folder.
7. **Getting around**: a back button and breadcrumbs after following links;
   "Linked from" on a folder, recomputed from every folder's nests, never kept
   as a list (CLAUDE.md, recomputing).
8. **Nests' views**: 8a, how a nest shows what it holds -- tiles with a
   picture and a name (Notion's gallery), list, table, board -- with sort and
   filter. 8b, later and only if wanted: properties on each entry (a tag, a
   status, a date), Notion's columns.

### Decided 2026-10-27

- **A page holds every kind of block.** Habits and the music library are not
  blocks (the accepted exception, "Blocks and their modes"), so not these.
- **A page is a column of blocks it lists**, not one page block, and shows
  only what was put on it -- new or existing, from this folder, later others.
- **Nests hold folders, then page blocks, then pictures**, then the rest.
- **Views first, properties later** (step 8).
- **The folder list stays as it is**, with other ways to show it later -- as
  the note picker got its layouts -- not tied to nests.

### What could go wrong

- **Every device must be on 0.8.662 or later before step 0 ships**: earlier
  builds drop fields they do not know.
- **Text across two blocks** cannot be selected in one go, and the keys have to
  be taught to move between blocks (step 3) -- the cost of not being one
  document.
- **A block shown in a page from another folder** has to be saved back to
  that folder, which this device may not have downloaded, and which may be
  renamed or deleted elsewhere. Step 0 and the tombstones from 0b are what
  make that answerable; until step 6 a page only holds its own folder's
  blocks.
- **Cycles**: A nests B, B nests A. Harmless as links; anything that previews
  a nest's contents inside another nest stops at one level.

## Next, in order (set 2026-10-12)

The order agreed for the run-up to launch. Each line points at the section
that holds the detail; cross a line off in the same commit that finishes it.

1. **Start the slow, outside things now**, because they run on the calendar
   rather than on code: Polar live and the payout proven with a real month
   (section 6 items 3-5, `POLAR.md` step 9) -- with the Stripe/payout
   verification first; the INPI filing (classes 9, 42); the accountant
   question in `POLAR.md`.
5. **Linux**: the first sign-in press failing, then the frame rate -- measured
   before changed (3b).
6. **A starter folder for newcomers, made from Sora's own drawings.** The
   folder itself is built (2026-11-21, utils/newcomerFolder.js: a note per
   mode, a task list, a calendar, a clock, habits, a page; made on a device
   with no folders, and from Saved Files > Newcomer folder). Still owed:
   Sora's drawings in it. Note: a fresh install that then signs in uploads
   it to the account like any folder. Artists'
   work cannot be shipped; Sora's own art can, and is the brand anyway. Opens
   on first launch instead of an empty canvas; the pictures are bundled with
   the app and covered in `ASSETS-LICENSE.md`.
7. **A landing page**: moving visuals of real boards, downloads per platform,
   an email waitlist.
8. **Clear section 0 on Windows and Android**, then a release.

After launch: music playing with the app closed (0a), pictures by reference
(2), the editor's layout (1a), asking Polar what it thinks (6, item 2), real
alarms (4). Marketing runs alongside all of it from now:
`Austavia-chat-handoff.md`.

---

## 0. To check on a device after the next release

Things that are built and shipped but that nobody has confirmed. Cross one off
when it is seen working; if one turns out to be wrong, it goes back into the
list below with what was observed.

| Shipped | What to look for |
| --- | --- |
| 0.8.704 | **The release of 2026-12-27**: staging b13 (ea3ffb6) plus the fixes made after it that add no function (Sora: "just publish the pinned thing or the fixes if they don't have function added"). Every row marked "next" below, up to b13, shipped in it. **First real Linux app on Electron**: sign in with Google on it, see the folders arrive, and see Settings offer the update on a device still on 0.8.703. Simple Note: a card dragged by a finger is put down on lift. Playlist on Linux: Add music shows and takes every file. The line editor is staging's only, so its Enter and closed-arrow fixes are not in what people see. |
| next | **Settings, later the same day** (staging b13): a page's Back and name stay at the top while the page scrolls under them (Themes, Account, Advanced, Help), and the panel stops 64px short of the screen's top; picking a folder keeps Settings open; the Theme button's sample is always the same width; "Blocks match theme" chips say Folder / All, so the first page is 280px. Menu: the folder's name on its own line, wrapping. |
| next | **Settings, redesigned** (2026-12-23, staging b6): one short page -- a status line (version, sync; tapping it opens Account), Folders with a ⋯ menu each (Duplicate, Move to the Bin), + New folder, Bin, a Theme row opening a Themes page (every theme, two a row on a phone, + to make one), Blocks match theme, then Account · Advanced settings · Help. Check on the phone: nothing to scroll on the main page, every folder action still reachable from ⋯, sign in/out and sync under Account, Advanced settings as plain rows. |
| next | **A tap outside a pop-up only closes it** (2026-12-23, staging b12): with the Menu, Settings, Mode list, a block's or folder's ⋯ menu, a colour picker, the calendar's editor or an objective open, a quick tap outside closes it and does nothing else -- no keyboard, no task ticked. A swipe still scrolls, a long press still does what it did, and a tap on the bar still reaches its button. Check: Menu open, tap a note -- closes, no keyboard. |
| next | **The Menu on a phone** (2026-12-23, staging b6): undo and redo at the top beside the folder's name; Add as tiles, four a row, in a menu 288px wide rather than the whole screen; Background; Move the block (greyed until a block is focused); More opens Export, Import, Clear. A tile adds the block and closes the menu. A computer keeps its long buttons. |
| next | **Text size** (Settings > Advanced, 2026-12-23): dragging a slider moves only the number beside it; the size changes when it is let go, with no jump. The number is a field: type 120 (or 120%) and Enter -- applied, the slider follows; past 70-160 it is brought within. |
| next | **Sliding between modes on the phone** (2026-12-23): a slide that starts on the music player in the bar now changes modes; the room above the bar to start a slide is back to half the bar (three quarters was too high, 2026-12-24), and works over a task row too (the bar now hears touches before the page). Check that a tap on the music player still opens it, and that scrolling a list near the bottom still scrolls. |
| staging 0.8.703-b7 (APK on Sora's phone, and .deb, 2026-12-19) | b6 plus: songs with damaged frames go on to the next, shuffle once through the pool, Copy To Do / Done as Markdown. The day of ordinary use before the full release runs on this one. |
| next | **A song with damaged frames goes on to the next** (2026-12-19): on the phone, play NF's FEAR and Sewerperson's Treehouse to their ends -- at 4:27 and 3:11, where they used to stop, the next song starts. Cause, reproduced in the browser with Sora's file: Chrome's decoder (Android's webview too) stops on damaged frames near the end ("mpa: huffman decode overrun" at 4:27.5) with a decode error; only "ended" moved on. Sync log: "a song stopped on an error". Three songs failing in a row stop the music. **Seen on the phone, 2026-12-19: "it works, the next song plays now".** |
| next | **Shuffle, once through the pool** (2026-12-19): with shuffle on in a playlist, skip forward through it -- no song comes back until every one has played; then a new round, never starting on the song just heard. Back still goes back through what was heard. Survives a restart. |
| next | **Copy To Do / Done as Markdown** (2026-12-19): in Task mode, right-click (hold) the list's empty space: Copy as Markdown (everything, not-done first), Copy To Do as Markdown, Copy Done as Markdown. Not seen in a browser -- the signed-in test folder had no task list, and none was made in Sora's account. |
| staging 0.8.703-b6 (APK and .deb, 2026-12-19) | A day of ordinary use on the phone and the PC before the full release. Carries the lost-picture fixes (the merge keeps missing pictures and writing, saving is one step, a missing stored file is marked and filled from the cloud on upload), the retry back-off, a day of sync log, and Playlist's list. If anything goes missing: Settings > Sync log on both devices, before anything else. |
| staging 0.8.703-b5 (APK on Sora's phone, 2026-12-19) | **Playlist's long list, fast**: covers wait until the list stops, rows are reused, rows measured only when something can change, scroll anchoring off. Sora: "it's a lot better". b4 without the anchoring ran on by itself to the top or bottom and jumped lines -- if that ever comes back, anchoring is the first suspect. The calendar sheet has more room to press (2f8f0fe). |
| staging 0.8.703-b3 (APK on Sora's phone, and .deb, 2026-12-19) | b2 plus: pasting a picture copied on a website, Save image, the scrollbar once a frame, a closed arrow skipped by the keys, the calendar's sheet. The .deb carries the Rust fetch for pictures from the web. |
| next | **The calendar's sheet on the phone** (2026-12-19): press an empty hour (or a time block) -- a sheet with its name comes up above the keyboard, the calendar still in view and slid so the block is in the middle of the room left. Type the name; Enter or a press on the empty calendar puts it away (and makes no second block). Slide the sheet up, or press it anywhere but the name: the block's page with every setting, over the folder's background as Calendar mode shows it. Watch: the sheet sits right on the keyboard, not under it. |
| next | **A closed arrow is one line for the keys** (staging's line editor, 2026-12-19, "keys skip it"): it opens or closes only when pressed. Down from its title goes below what it hides, Up from below lands on its title; Backspace at the start of the line under it goes to the end of its title, deleting nothing; Delete at the end of its title does nothing. On the phone: the same with the keyboard's arrows if any, and Backspace. |
| next | **Scrollbar drag on a long list** (2026-12-19, "it stutters and takes a long time going where your thumb went"): on the phone, in a 4000-line note or list, hold the bar and throw it to the bottom in one go -- the list keeps up with the thumb and lands where it is let go. The list now moves once a frame, to where the finger is then, and the handle no longer reads the page's layout on every scroll. Not seen on a phone yet: the browser pane draws no frames while hidden. |
| next | **Save image** (2026-12-19): right-click a picture block (hold on a phone) > Save image, on the Canvas and in Simple Note, and Save image / Save cropped in the picture viewer: the picture lands in Downloads on the phone, as a download on the PC apps -- as a screenshot does. A picture from a website saves our copy. Then a short note says so: "Saved to Downloads" on the phone, "Picture downloaded" on a computer (asked 2026-12-23). On the site, Linux and Windows: the picture itself, never the cloud link (0.8.703 and before still opened the link). |
| next | **Pasting a picture copied on a website** (2026-12-19): on the Android and Linux apps, copy a picture on Pinterest and paste it into Single Note (or any note): it goes in, and gets its copy beside the link. On the Canvas, away from a block, it becomes a picture block. A copied picture address (ending .jpg/.png/.webp...) pastes as the picture too. |
| staging 0.8.703-b2 (APK, 2026-12-19) | b1 plus: kept pictures switch at once (0c8e5fc), pictures from the web keep a copy (117c2b1). Built; not yet installed (the phone was unplugged). |
| next | **Pictures from the web, link and copy** (2026-12-19, docs/superpowers/specs/2026-12-19-web-pictures-design.md): open the folder with the six Pinterest pictures on the phone (or the PC app) with wifi: each gets our copy beside its link -- Settings > Advanced > Pictures from the web > Keep a copy, on by default, shows the copy; off shows the site's link, and the copy when the link fails. Then offline after a restart: all six show. Paste a picture from Pinterest into a note, and make a picture block from a web picture: the same. The website copies nothing itself (the page may not fetch from Pinterest); a device with the app does, and the copy syncs. |
| staging 0.8.703-b1 (APK, 2026-12-19) | Installed on Sora's phone (Arial Staging). Carries every "next" row below: scrollbars, task selection, rename keyboard, Enter in tasks, Canvas room, calendar, update line (staging shows none), background crop, newcomer pages, pictures kept on the device. |
| next | **Pictures kept on the device, offline** (2026-12-19): on the phone, with wifi, open the app and wait a minute (the pass runs after the first sync check once the app opens, then after a sync check that brought a folder in or had a picture fail); then close it, turn wifi off and open it: every picture block, picture in a note and background shows. A picture added on the other device shows offline too once this device has been online for a moment. Sync log: "pictures from the cloud kept on this device". |
| next | **Newcomer pages** (2026-12-19, design in docs/superpowers/specs/2026-12-19-newcomer-pages-design.md): on a fresh device (no folders) the starting folder opens with the pages over it -- check they stay open on the phone and the PC (they close if the mode changes during the start). **Seen 2026-12-21 on a fresh browser start: they opened by themselves and stayed.** Next / Skip / Done bottom right; changing mode closes them, Settings opens over them; Settings > Newcomer pages reopens from page 1. The starting folder now has a short note instead of the long guide. The calendar stays in the starting folder (Sora, 2026-12-19: "your move was the right one"). |
| next | **Cropping a background** (2026-12-17): Bg panel > Crop opens the same crop editor as pictures; Crop keeps that part, filling the screen (or whole, with Contain); Reset then Crop is the whole picture again. The wide and the tall picture keep a crop each, and it syncs: crop on the PC, open the folder on another device held the same way. A new picture starts uncropped. Single Note's search page still shows folders' backgrounds uncropped. |
| next full release | **Update in Settings** (2026-12-19): the first line of Settings says "Austavia 0.8.70x" and "Up to date". Once the release after the one that brings this is live (GitHub release first, then the site), an older install says "0.8.70y is out" with Download (the APK on the phone, the .deb on Linux, the setup .exe on Windows, in the system browser) or Load (the site). Staging never offers one. The site's new headers (firebase.json: version.json and index.html not cached) go out with that deploy. |
| next | **Calendar** (2026-12-17): Ctrl+wheel or a pinch makes an hour up to 360px tall (was 200), kept on the device, and it still opens around now. A block's top and bottom edges are 10px to take hold of (were 6px). Press under a block that ends within 15 minutes above: the new block starts where it ends; further down, it starts a little above the finger (10 minutes up, to the quarter hour). |
| next | **Room past the last block on the Canvas** (2026-12-17): Shift + wheel (or the right button) takes the right-most block to the middle of the screen and past; the wheel takes the lowest one to the middle. Every wheel scroll on the Canvas glides now, both ways, on every device: check it does not feel slow on a touchpad, and that a block that is not focused still never scrolls itself. |
| next | **Enter in tasks** (2026-12-17), in Task mode, a task block on the Canvas and Simple Note: on a computer, Enter keeps a task being rewritten and adds a new one, Shift+Enter is a new line, Escape puts a rewrite back. On the phone, Enter is a new line; Done under a task being rewritten keeps it, the + / Add button adds a new one. The new task field grows a line per line written. |
| next | **Renaming a folder on the phone** (2026-12-17): Menu, tap the folder's name: the keyboard comes up and stays, the bar stays above it, type a name and press Enter. Writing in a mode still moves the bar out of the keyboard's way. |
| next | **Selecting words in a task on the phone** (2026-12-17): double-click a task to write in it, then double tap a word: the word is selected with copy/paste, the task's settings do not open. The same in "Add a task…". A hold on a task that is not being written still opens its settings. |
| next | **A scrollbar that can be held on the phone** (2026-12-17): in Playlist mode with a long library, and in any other list, scroll a little, then hold the bar at the right edge (it stays 1.2s) and drag: half way down is half way through, the bottom is the end; never shorter than a fingertip; the system's own thin bar no longer shows. On a computer the thumb is never shorter than 48px. |
| 0.8.703 | **Full release** (2026-12-13), everything in the staging rows below (b7 to b24, 0.8.702). On the real phone and PC, production Austavia: type in a long note with dividers and pictures on the phone (no pauses); open a folder with old picture blocks on both (they show); scroll a picture folder on Linux (no flashing, glides); a `>> ` arrow made on one device shows open/closed the same on the other. austavia.app's diagnostics say 0.8.703. |
| staging b24 | **The Canvas scroll glides** (2026-12-12, on b23: "the scrolling is jumpy"). Where the Canvas takes the wheel itself -- only one way to scroll, as a column of picture rows, or over a block that is not focused -- each notch glided over a few frames instead of jumping; quick notches add up. Everywhere, not only Linux. If Linux is still jumpy, it is the picture layers costing frames, and Sora's call stands: keep it as b23 on Linux. **Seen on Linux 2026-12-12: "a lot better".** Goes to everyone with the next full release (not yet). |
| staging b23 | **Linux: picture blocks on a layer of their own, for now** (2026-12-12, "make the linux version go to that slow but no flash thing", as the installed Austavia of 2026-11-17). Linux app only: scroll the folder that flashes -- no flashes, maybe slower. Zoom in: writing stays sharp; a picture may be a little soft when zoomed far in. Windows and the phone unchanged. The lasting fix is Electron (PENDING 3b). If pictures still flash, it is the layers of the other blocks too: give them back to every block on Linux. |
| staging b22 | **Flashing: pictures decoded before they are drawn** (2026-12-12). Every run so far: fast = flashes, slow = none, whatever the memory limit -- so the flash is WebKitGTK drawing a frame before a big picture is decoded. The picture block now asks for `decoding="sync"`. Scroll the folder that flashes: no flashes, and scrolling still fast (a small hitch the first time a picture comes into view is expected). |
| staging b21 | **The memory test again, without the picture copies** (2026-12-12). b19's copies are gone, so scrolling should be as fast as b18. Then the same two runs as b20: `arial-staging`, close it, `AUSTAVIA_MEMORY_LIMIT=1 arial-staging`. Only the first flashes: the memory limit is the fix. Both flash: ruled out. |
| staging b20 | **A test for the flashing, not a fix** (2026-12-12). wry is vendored (src-tauri/vendor/wry) so WebKit's memory pressure limit can be raised. Off unless launched with it: `arial-staging` as usual, then close it and `AUSTAVIA_MEMORY_LIMIT=1 arial-staging` (the terminal says `austavia: WebKit memory limit set to 8192 MB`). Scroll the folder that flashes in each. If only the second stops flashing, make it the default on Linux; if both flash, the memory handler is ruled out (PENDING 3b). |
| staging b19 | **Pictures that do not flash out while scrolling** (2026-12-10). The Linux app, a Canvas with as many pictures as made them flash before: scroll -- they stay. Zoom in on a picture: after a moment it is as sharp as before (the copy grows with the zoom, up to the original). Double-click opens the picture full size, sharp. A cropped picture looks as before. |
| staging b18 | **Storage warning once, size bar stays** (2026-12-10). On an account nearly full: the warning shows once; Dismiss, quit and reopen: it stays away. Free some space, fill it again: it comes back. Drop several pictures, then open and close panels in the controls while the size bar is up: the bar stays; pressing the Canvas still puts it away. |
| staging b17 | **Gallery rows** (2026-12-09; b16: "it should still put the other line after the one before ... try for different heights on blocks to try and get the most in the view"). Drop pictures of mixed shapes on an empty Canvas: each row fills the width, rows have their own heights, and the next row always starts right under the one before, past the bottom if it must. The slider sets the height rows aim for. A wide picture may now be short as long as it is big enough overall. |
| staging b16 | **Smooth zoom and the picture size slider** (2026-12-09). Ctrl + wheel on the Canvas glides to the new zoom and keeps the point under the pointer still (it jumped). Drop or paste pictures on the Canvas: a bar shows at the bottom; sliding it re-places them live, from small (many in view) to as tall as the screen (one per row, the rest below). Done, Escape or pressing elsewhere closes it and scrolls to what landed past the view; the next drop starts from that size; one Undo still takes the whole drop back. |
| staging b14 | **Roaming and middle-click on Linux** (2026-12-09). Hold the right button on the Canvas and drag: it roams (it stopped at once on Linux, where the menu event comes at the press). A right-click without moving still opens a block's menu, once let go. Ctrl + middle-click goes home and no longer makes a text block from the last selected text; a middle-click in a note still pastes. Undo after a drop works again on Sora's machine (confirmed 2026-12-10). |
| staging b13 | **Pictures dropped together sit in tidy rows** (2026-12-09; b12 was "less tidy ... the second line of blocks a start a lot farther than the others"). Drop several pictures of different shapes on an empty Canvas: one height for all (a very wide one may be shorter), left to right, each new row starting at the left just under the row above. Then the b12 checks below. |
| staging b12 | **Where new blocks land on the Canvas** (2026-12-09; design docs/superpowers/specs/2026-12-09-canvas-placement-design.md). On an empty view: drop several pictures at once -- they start at the upper left, ordered and sized to fill the screen, 4px apart, never tiny. With blocks in view: a drop or a menu add lands right next to them. More than fits: what fits stays in view, the rest goes just below and the Canvas scrolls there smoothly. Make pictures and a task list in Task mode, then open the Canvas: they land by the same rule. One Undo takes back a whole drop (it took two when the pictures were swapped for references after the drop; fixed in the same build). |
| staging b11 | **Pictures slid in from the file manager** (2026-12-08, Linux; b10 still showed the no-entry cursor, fixed in b11 and seen working with a real GTK drag in a test display). Drag pictures from Dolphin onto the Canvas: each becomes a block where it was dropped. Onto a note: it goes into the writing. Music: it goes to the Playlist library. Also check the app still opens with its window as before (the window is made in Rust now, src-tauri/src/lib.rs), that moving a picture inside a note still works, and, on the next Windows build, that dragging inside the app still works there. |
| next phone build | **A time block opens as a page on a phone** (2026-12-02). In the calendar, touch a time block: a page slides in from the right, its name at the top and everything else below; the back arrow at the top left closes it. With the keyboard up, the name stays in sight and the rest scrolls. The keyboard comes up by itself only for a block with no name yet. A computer keeps the small editor beside the block. Also, on any device: typing a new start time keeps the end time where it was. The phone's own back button does not close the page yet (the app does not handle it anywhere). |
| staging b9 | **Arrows, tidied** (2026-11-28). An arrow's title is no longer bold by itself: plain unless you make it bold or a heading. `>> Title` then Enter goes into the empty line inside -- one empty line, not two. Settings > Advanced > Markdown lab has "‹ Back to Austavia". |
| staging b8 | **An arrow just made closes and opens** (2026-11-28). `>> Title`, Enter, write inside, then press the arrow straight away: it closes, and the caret goes to the end of the title. Press it again: it opens. Before, it would not close until the mode was changed. |
| staging b7 | **The line model** (2026-11-28, Arial Staging only). Every line has its own settings: `# ` then `1. ` on a title gives a numbered title whose number is the title's size; `. ` on a numbered line, then `1. ` on the next, starts at 1 (not 4). Enter on an empty indented list line moves it out one level, at the edge it becomes plain; Tab and Shift+Tab move a list line in and out; Backspace at a list line's start takes its mark off, keeping it under the item above. `>> ` on a title makes an arrow whose title stays a heading or numbered. Opening an old note shows it as before and does not save it; edit one, then open it in production Austavia or on the phone (0.8.702): the same writing, a numbered title's number small there, a heading arrow's title plain there. Settings > Advanced > Markdown lab: Run all, and Copy the red squares if any (663 squares, two grids). |
| next | **Markdown that holds in every combination** (2026-11-27, the markdown lab: 289 of 289). Undo after a shortcut gives back what was typed, then removes it; `[ ] ` in a bullet list switches it to a checkbox list instead of nesting (the writing no longer moves right); a list's own marker in it stays as typed. **The fold-away arrow**: `>> ` on a line makes it an arrow's title; open or closed is saved in the note, so the other device shows it the same. Check on the phone and the PC, and open a note with an arrow on a device still on 0.8.702: the arrow is kept whole (a marker), not lost. |
| 0.8.702 staging | **Typing on the phone** (2026-11-25): a long note with dividers and pictures keeps up, no pauses; the caret does not glide on the phone. Measured on the A15 in the recording: keys waiting 92ms -> 2ms. |
| 0.8.702 staging | **Picture blocks by reference** (2026-11-25): an old folder's picture blocks switch over as it opens and still show; on another device they arrive as links and show there too. |
| 0.8.702 staging | **Screenshot of a long note** (2026-11-25): the whole note, to the end (off-screen paragraphs are laid out for it). |
| 0.8.702 staging | **Pages on the Canvas** (2026-11-22): page previews, Show on Canvas too / Hide from Canvas, From this folder; blocks made elsewhere placed clear of the rest. |
| next | **Calendar reminders on the phone** (2026-11-16). Make a task 2 minutes ahead, close Austavia (swipe it away): the notification comes at its start. Restart the phone with a task later today: it still comes. If it comes minutes late, Settings > Apps > Austavia > Alarms & reminders allows exact ones. |
| next | **Repeating tasks** (2026-11-16): Repeat every [n] [day/week/month] in a task's editor; "Delete this day" / "Delete all"; dragging one day moves them all. |
| next | **A block scrolls inside only once focused, in Page mode and Simple Note** (2026-11-16); a click beside the blocks on a page unfocuses. |
| next | **Habit squares on a computer** (2026-11-14): weekday, a big mark, the date's number; nothing cut off. |
| 0.8.701 | **Merging instead of copying** (2026-11-12). A folder changed on both devices is merged block by block; "Name (from computer, ...)" only when both changed the same block (utils/folderMerge.js; npm run test:sync passes the four cases). Check on the real phone and PC: add a task on the phone, edit a note on the PC, open the other: both changes, no copy. Each folder needs one sync on 0.8.701 before it can be merged (until then the old copy rule, once). Not yet finer than a block: two different tasks in the same task block changed on both still make a copy. |
| 0.8.70 | **Pictures in writing can be copied** (2026-11-12). Rename, Duplicate, Export and conflict copies refused a folder with a picture inside a note ("could not be fetched"): the link was fetched with `&amp;` and lost its token. Check: rename Arial on the PC; it goes through, and its notes' pictures show in the renamed folder. |
| 0.8.69 | **A conflict copy that cannot fetch a picture** (2026-11-12). Arial on the PC was stuck: a conflict with the phone, and the copy refused because one picture could not be fetched, retried every 10 s. Now the copy is made with that picture kept as a link, and the sync log says why (HTTP 404 = gone from the cloud). Check: on the new PC build Arial uploads again, the "(from computer...)" folder appears, and the log line says what the picture's failure was. Also: no more "could not delete the old name" errors for the nest renamed from a sentence. |
| 0.8.69 | **Delete my account** (2026-11-11). Only once the functions are on production: on a throwaway account, press it, sign in again, and check every path in functions/accountDeletion.js accountPaths is gone and stays gone the next day. Signing in with a different Google account at the prompt must delete nothing. |
| 0.8.67 | **Sync with a wrong clock** (2026-11-11). Windows stopped taking the phone's changes while the phone took Windows's: the PC clock had been ~4 hours fast (Windows read the hardware clock as local time; fixed at its next time sync), and a folder saved then carried a stamp in the future that outranked every later edit. An edit is now always stamped after the copy it was made from (utils/stamps.js), so a future stamp is carried forward instead of winning. Check: edit on the phone, it reaches Windows; edit on Windows, it reaches the phone -- both on the new build. Also: a background pull that stops answering is now let go of after two minutes, and the sync log names the step it was stuck on. |
| 0.8.67 | **Timer pop-ups: size, sound, habits** (2026-11-10). On Linux no window can be smaller than 200 by 200 (measured), so the pop-up's window is that, see-through, with the one-row card in its bottom-right corner; clicks on the see-through part go to what is behind. At Time's up there is a sound, from the main window through an <audio> as the music is (Web Audio was silent on Linux), until the pop-up's × or Stop, or for two minutes; Copy diagnostics says which way it rang. A habit or objective with a running timer gets the same pop-up when Austavia is behind: its name, the time left, pause and resume; paused from the pop-up it stays; at its end it says Time's up with a Stop. Check on Linux and Windows. |
| 0.8.67 | **One Austavia at a time (Linux .deb, Windows).** Reported 2026-10-26: after each restart KDE reopened Austavia once per window it had saved, so the windows multiplied. With the single-instance plugin a second launch brings the open window forward and exits. Log out with Austavia open, log back in: one window. Click the launcher while it is open: the same window comes forward. |
| 0.8.67 | **Changing mode, third round** (2026-11-10). The strip: every mode always at the same place in its order across the width, a space in the middle ("Stay: ...") that keeps the open mode. The slide up: never from inside Settings, Menu or anything else opened from the bar; it can start in a band half the bar's height above it, clear of the phone's own swipe between apps. Computer: Controls layout offers the column hidden until the pointer reaches the left edge; the layout page starts after a column that stays, its back button at its left edge, and closes on a press on the bar or the column. |
| 0.8.67 | **Changing mode with a finger, two ways to compare** (2026-11-10). Controls layout, "Changing mode with a finger on the bar": *Slide along the bar* -- a strip of every mode appears above the bar, each mode always at the same place, the open one where the finger started (back there keeps it), the one under the finger raised with its name; or *Slide up from the bar* -- every mode rises from the bar, let go on one to open it. Try both on the phone and say which stays. On a computer the mode column is in the theme's bar colours, see-through themes included. |
| 0.8.67 | **Controls, second round** (2026-11-10). Phone: the mode reaches up under the phone's status bar (wallpaper behind the time and battery) with its writing kept clear of them; or, in Controls layout, the status bar hidden (a swipe down from the top shows it for a moment) -- check both on the Samsung. A slow slide along the bar goes through several modes, a pill above the bar showing the one it will open. The Menu panel is wider and the folder's name fits it. Advanced settings is in cards, and Controls layout opens as a page over the whole mode area. Computer: the mode column floats over the mode, see-through, its buttons the bar's own. |
| 0.8.67 | **Changing modes** (2026-11-10). Phone: Mode opens a sheet of every mode, three to a row with icons; a swipe left or right along the bar goes to the next or previous mode; in Page mode or with music playing, Mode and Menu show as icons only, and Page's forward shows only when there is somewhere to go. Computer: a column of mode icons down the left, names on hover, Ctrl+1 to Ctrl+9. Advanced settings, Controls layout: the bar at the top on a phone, or no column on a computer, as before; modes in order and hidden; kept on that device. The player's shuffle is filled when on, and a tap no longer leaves a tint that looks on. |
| 0.8.67 | **The bar at the bottom on a phone** (2026-11-10). Up to 700px wide the bar is at the bottom, the same height; Mode, Menu, Settings and the timer's and player's pop-ups open upwards from it; the Canvas fills from the top. While typing (keyboard up) the bar steps aside. Check on the phone: the bar clears the gesture line at the bottom, nothing is hidden behind it, and typing in a note gives the full height. |
| 0.8.67 | **The phone's timer notification, restyled** (2026-11-10). A rounded panel in the theme's pop-up colour, the time big in the theme's writing, the three buttons round on faint backs as in the pop-up, the stop in the accent -- instead of a flat dark box inside the phone's card. Check on the Samsung with a timer running, in a dark and a light theme. Before Android 12 the panel keeps its drawn colour. |
| 0.8.67 | **Look and feel, third round** (2026-11-10). Calendar: the 7-day row has no background of its own and stays above the hours; the arrows sit either side of the date; now is a line and a time pill in the writing's colour; Ctrl + wheel down makes hours taller, and blocks stay on their hours. Page mode: back, forward and edit are in the control bar; the six-dot handle sits closer; beside a longer block, a drop goes beside (edges), under it in its column (lower half, or the empty space under a column), or below the whole row (the row's last few pixels). Habit tracker: days are squares at every width (today the biggest), no dot on a day not pressed, bigger names, Rename and Delete only on the habit the pointer is on. |
| 0.8.67 | **Page mode, second round** (2026-11-10). Writing beside a picture starts just below its top edge; the picture's cell is as wide as the picture (at most half the row), so no gap; the page takes the whole width of a computer. The pencil beside the arrows turns on edit mode: each picture outlined, a grip on its right edge to size it (a share of the row, kept separately on a phone and a computer), "Crop" to keep part of it (the Canvas shows the crop too), "Natural size" to undo the size. A page in a nest shows its first picture. On Linux, /tmp no longer fills with copies of music (check `du -sh /tmp` after a day of tagging). |
| 0.8.67 | **Task mode, again** (2026-11-10). Margins halved a second time, a task's writing at 1.03rem. |
| 0.8.67 | **Calendar, second round** (2026-11-10). "Day" and "7 days" at the top right (Monday first; a day's name opens it as a day; "+" under a day blocks it whole). Ctrl and the mouse wheel make the hours taller or shorter, and the height is still there after a restart on that computer (Calendar mode and blocks each keep their own). In the 7-day view a block can be dragged to another day. A block's pop-up has colours (and a field for any colour); the next block made takes the last colour chosen. Blocks are outlined all round in the writing's colour. The pop-up is as solid as the right panel. |
| 0.8.67 | **Calendar** (2026-11-10). Mode, Calendar ("＋ Make a calendar" when the folder has none), or "+ Calendar" on the Canvas, in Simple Note and on a page ("/cal"). A day at a time, ‹ › to change day, the date to come back to today. Click an empty hour: an hour from the quarter clicked. Drag down the day: any length, to 5 minutes. Then type what it is. Drag a block's middle to move it, its top or bottom edge to stretch it; press it to type the times to the minute (10:48 to 11:00 shows "12 min"), pick 15 min to 2 h, make it Whole day, or Delete. "＋ Whole day" blocks the day. The red line is now. Seen in a browser; on the phone check a tap makes an hour while a finger drag scrolls the day, and that moving a block with a finger works. |
| 0.8.67 | **Pages in pages, back and forward, a phone's own layout** (2026-11-10). In a nest, "＋ Add" offers New page and New folder (each asks a name), this folder's pages and the other folders. A page opens in Page mode in place of the folder's page, with its own title (press to rename) and its own blocks; "/page" puts one straight on a page as a line that opens it; on the Canvas "+ Page" is a card with Open page. The arrows top left go back and forward through what was opened. On a phone, moving a block changes only the phone's layout and not the computer's; putting a block on or taking it off changes both. A page uses most of a computer's width. Seen in a browser at 1200 and 390 px wide; check on the phone itself. |
| 0.8.67 | **Nests** (2026-11-04). "+ Nest" on the Canvas, or "/nest" on a page: "＋ Folder" lists this device's other folders; a tile shows the folder's name over its wallpaper (or first picture) and opens it; × takes it out of the nest without touching the folder. Rename a linked folder: the tile follows the new name (seen in a browser). Duplicate it: the copy is a separate folder, not the linked one. On a second device after a sync the same tiles. Check on the phone, and that an older build keeps both the nest and the folder ids. |
| 0.8.67 | **"/" on a page** (2026-11-04). In the writing on a page, type / (at the start of a line or after a space): a menu opens under the cursor with a new block of each kind, then the folder's blocks not on the page yet; typing after the / filters it ("/cour" finds a list called Courses), arrows and Enter pick, Escape closes. Picked at the end of the writing, the block goes under it; at the start, over it; in the middle, the writing is cut in two around it. One Undo takes it all back. "＋ Block…" opens the same menu with a search field. On the phone, check the menu opens above the keyboard and a tap picks. |
| 0.8.67 | **Page mode** (2026-11-04). Mode, Page: the folder's name as a big title (press it to rename the folder), and only the blocks put on the page, with no frames or colours of their own. Click anywhere on the empty page and write: paragraphs typed together are one text block. "＋ Block…" offers a type, then New or one of the folder's blocks not on the page yet. The ⋮⋮ beside a block (top right on a phone): drag it onto another block's left or right edge to put them side by side, above or below for a row of its own; press it for "Take off page" (the block stays in the folder) and "Delete block". Undo takes any of it back; another device after a sync shows the same page. A row of several stacks on a phone. Seen in a browser; on the phone check dragging the handle with a finger, and that the task list, picture, clock and music look right on a page.
| 0.8.67 | **Every block in one frame** (2026-11-04). The image, task and embed blocks now use the same frame as text, clock and music (BlockShell). On the Canvas: drag each by its header, resize from the corner (an image keeps its shape), change both colours, delete, change a picture (⏏), add and tick tasks. All should feel as before; the embed lost its empty ⚙ settings panel. |
| 0.8.67 | **A task list renamed from its tab** (2026-11-04). In Task mode the name field is gone; pressing the tab of the list already open turns it into its name to type into. Enter or tapping elsewhere keeps it, Escape keeps the old one. On the phone, check the keyboard does not hide it. |
| 0.8.67 | **New File makes the folder at once** (2026-11-04). Settings, New File, a name, OK: the folder appears in the list straight away, empty, and syncs. It used to appear only once something was put in it. |
| 0.8.67 | **A picture in a note is one character** (2026-10-29). In a note with a picture -- alone on its line, and between words: one arrow press steps over it either way; tapping its left or right half puts the cursor on that side; a cursor shows beside it at the start or end of a line (it was invisible there); Backspace after it removes it. On the phone, with the touch cursor too. |
| 0.8.67 | **Phone screenshots go to Downloads, and the clipboard** (2026-10-29). Seen on the phone: the button says "Saved to Downloads and copied" and the PNG is in Download at full size (5495 x 2160 for a Canvas board). Still to see: pasting it (it should paste as a picture in a chat), and that it shows in the gallery's Download album. Android before 10 still gets the share sheet. |
| 0.8.67 | **A screenshot of a long list** (2026-10-28). Seen on the phone: Playlist mode with 537 tracks gives a 1080 x 8190 picture -- the phone's full width, about 54 songs from the top, every cover in, the wallpaper behind -- in about 10 seconds. Still to see: other long lists (Task mode with many tasks) and the desktop app. |
| 0.8.67 | **The music in order, newest file first** (2026-10-28). Playlist mode lists the music by each file's own date, newest first, and the order can be changed at the end of the title row (Newest first, Oldest first, Title, Artist, Album, Length); the choice stays on that device and pressing play follows it. Music imported before this gets its date from the stored file on a device that has the audio, and the dates sync. Music restored from an Export zip may have no date and is listed after the dated tracks. Check it on the phone with a real library. |
| 0.8.67 | **Objectives: seconds, and a ring when one finishes.** A goal can be typed as 45s, 1m30, 1:05:10 or 1h 5m 10s, and the bar counts the seconds. A **time** objective reaching its goal rings like a timer -- the same banner ("Time's up") and sound, in whichever mode is open -- until Stop; a **count** one reaching its goal by +1 chimes once and its banner goes by itself after 6s. Seen in a browser 2026-10-26; still to see on the phone (sound and buzz) and on the Windows app. Older builds still read a seconds goal, rounded up to whole minutes. |
| 0.8.67 | **Objective tasks in Task mode.** Right-click a task (hold and let go on the phone): Time or Count, the goal (2h, 90m, 1h30 / 20), Resets every day. Time: ▶/⏸ fills the bar, sessions add up, and it keeps running across a restart; ✎ logs by hand (15m, -10m). Count: +1, ✎ to log several. Reaching the goal moves it to Done. Seen in a browser on 2026-10-25; still to see: a **daily** one coming back to To Do at 0 the next morning, and a timer started on the phone showing the same time on the computer. |
| 0.8.67 | **Typing during a slow download is kept** (staging, two tabs). In tab A put a large picture into a folder; in tab B, signed in to the same account with that folder open, switch away and back so the resume check runs, and start typing straight away while it downloads. The typing must survive; the sync log should say "edited here while the cloud copy was downloading; the edit stays", and the next sync then sends it. The error "started editing without checking the cloud first" may still appear -- it now means only that the check was slow. |
| 0.8.67 | **Deleting the open folder** opens another folder in its place, and no other folder is touched. On 2026-10-06 in staging, deleting an imported folder while it was open wrote nothing over "default" (4 blocks -> 0), because the save that followed had no folder name and took "default". And **a save that empties a folder keeps a copy first**: clear a folder, then Settings, Advanced -- its copy should be listed and restore. The deleted folder still comes back from the cloud on the next pull; that is 0b. |
| 0.8.67 | **A copy of an official theme is the same theme.** Duplicate a see-through theme (Lime Wire, say) in the theme editor: the list that opens from Modes, dialogs and the mini player's veil should look exactly as they did, and new blocks start in the same colours. The editor now has the pop-up background, player veil, new block colours, the theme's wallpaper and Mr.Lee's toolbar characters, and every colour has an opacity slider -- a see-through panel no longer turns opaque when touched. The input background is its own colour now rather than following the left panel's. These travel through sync and exports too. |
| 0.8.67 | **Export: the theme you use and your custom themes are two choices**, the first ticked and the second not. On import, "Switch to the theme it was using" makes that theme if this device does not have it, and a custom theme you already have is not added a second time. Both dialogs restyled: every choice is a themed row with its explanation underneath. |
| 0.8.67 | **Music in Export and Import.** Export has "Your music from Playlist mode" (off by default); with it the file is a .zip holding the folders and the audio. Import takes .json or .zip -- including a music file from Playlist mode's own export -- and adds the tracks and playlists to yours. Playlist mode's export now opens the share sheet on the phone. Import also shows, under "Into a new folder" and "In place of", the name each will give. |
| 0.8.67 | **Screenshots on the phone** open the share sheet -- Photos, Files, a messaging app -- instead of a download that saved nothing and a copy that reached nothing. On a computer they still download and copy. |
| 0.8.661 | **The timer in the notification shade, counting down.** Start a timer on the phone and leave the app: a notification sits with the others (not under "Silent") with the time counting down, in the theme's colours, and the pop-up's buttons -- pause/resume, +1, loop-arrow stop -- each changing the timer in the app. Paused, it shows what is left; at the end, "Time's up" with sound if the app is in the background. Change theme and the notification follows. |
| 0.8.661 | **Single Note's one-line header.** The note's name, its count, Words, Characters and the picture button on one line, on a computer and on a phone (the picture button an icon only on a phone). Pressing the name opens the search page in the mode's colours: this folder's notes, a line, then other folders'. Typing finds notes by any word in them; picking one in another folder opens that folder on that note, still in Single Note. |
| 0.8.661 | **Old habit history coming back.** On each device, the first time a folder sharing its habits opens, the habits kept on that device before syncing are merged in: missing days filled, ✕ days back where the move turned them into ticks, habits only that device had added. The sync log says "brought in the habits this device kept before they synced"; Copy diagnostics now lists each habit's ✓ and ✕ counts. |
| 0.8.661 | **No empty folder written while one opens.** Switch folders quickly, and launch the app, a few times: the sync log should never show `blocks.length: N -> 0` for a folder nobody emptied. If a save is asked for mid-open it now says "not saved: the folder is still opening". Uploads now log "sent to the cloud" or "upload failed" after "queued for upload". |
| 0.8.66 | **Blocks that do not jump.** On the canvas, with a text block holding pictures scrolled half way: tick a task, change a clock setting, change theme (with "blocks follow the theme" on) -- the note should not move at all, and nothing else on the canvas should flicker or reload (an embedded video keeps playing). Undo and a mode switch still rebuild the block: it may show lower lines for a moment while pictures load, then must settle exactly where it was, not further down. |
| 0.8.66 | **Clicking into a scrolled note.** Scroll a note with pictures down, click another block, then click once low in the note: the caret goes where you clicked and the note stays put. Click in the space between two paragraphs or beside a picture: the same, never a jump to the top. Worth trying in Single Note too, where a short note should still be clickable all the way down the page. |
| 0.8.66 | **Single Note's "+ Text".** With notes already there, it adds a note and opens it on its own tab; choosing another tab afterwards stays chosen. |
| 0.8.66 | **The timer panel's pop-up switch**, on the Windows app: in the toolbar timer's panel, a small window icon with On or Off, the same height as the other buttons, on one line. The panel opens under the hourglass even on a narrow window. |
| 0.8.66 | **The timer on the toolbar**, on a computer: start a timer on a clock block and an hourglass button, drawn like Bg, appears just before the mini player (or where it would be), in every mode. Pressing it opens a panel under it with pause/resume, +1 and the loop-arrow Stop (and on Windows the pop-up On/Off switch); Stop leaves it in the panel with a Start button until the panel closes; a click anywhere else closes it. Two timers: the one ending soonest shows. A ringing one blinks "Time's up". It should vanish once no timer is in use, and never show on a phone-sized window. |
| 0.8.66 | **The timer in the Android notification shade**, instead of the toolbar. Start a timer: a quiet notification says "Timer", "Ends at 14:32", with Android's own countdown, and Pause/Resume, +1 min and Stop. Each button should change the timer in the app, and the other way round. Lock the phone past the end with the app in the background: "Time's up" should arrive with sound and vibration -- possibly a little late on an idle phone, because the alarm is inexact (an exact one needs a permission). With the app in front it rings in the app and the notification changes silently. **Known gap:** with the app swiped away and its process gone, Pause and +1 on the notification do nothing and Stop only removes the notification -- the timer itself lives in the app's storage, so it is still running when the app is next opened. The first time, Android should ask for the notification permission. |
| 0.8.66 | **Timer pop-up, back to one row.** 195×48: the time (a touch bigger than 0.8.656's) and the icon buttons on one row, about 20px apart at "59:59" and more below ten minutes; an hour or more reads "1h 05", without seconds, the label line with × above; "Timer · 5:00" only while it is not running. The two-column 200px layout of 0.8.657 is gone. **And it stays out of the way while Austavia is in front**: with the main window focused, no pop-up; click another app (or minimise) and it comes back where it was dragged to, within a second. A hidden or kept pop-up should still be hidden or kept after going in and out. Also the **Bg** button: no colour change while its panel is open, and a click outside closes it; in Single Note, "pictures follow these" is unchecked on a folder that never ticked it. |
| 0.8.655 | **Timer pop-up, smaller, with a switch.** The pop-up should be 195×48 from 0.8.66 (200×48 in 0.8.657, 228×48 in 0.8.656, 228×76 in 0.8.655, 260×112 in 0.8.654), progress as a hairline along the bottom. On the Windows app each clock block has an On/Off switch beside its bottom-left timer corner: Off means no pop-up for that block's timer at all, not even when it rings; On is the default. |
| 0.8.654 | **Block scroll and themes.** In Canvas with blocks following the theme: scroll a block, change theme, change back -- the block should stay where you left it each time, never jump to an older place. Scrolling to the very top and then changing theme should leave it at the top. |
| 0.8.654 | **Timer pop-up.** Rounded corners with nothing square behind them. Stop in the pop-up should keep it open at the timer's full length with a Start button; × closes it. Start a timer on a clock block: a small card should appear bottom-right above the taskbar, on top of every other window, without taking the keyboard. Pause, +1 min and Stop there should show on the block and the other way round; × hides it for that run but it comes back when time is up, beeping (the main window stays quiet then). Drag it somewhere, then start another timer: it opens there, a second one stacks above. Double-click brings Austavia forward; Esc hides; Space does nothing (0.8.656). A ringing alarm gets one too. Worth checking with Austavia minimised, and on a second monitor. |
| 0.8.654 | **Copy and paste.** Copy a note with a list, a heading and a picture; paste it into another note, onto the canvas, and into Simple Note: it should arrive whole -- one block, lists still lists, picture included. Paste a list from Word or Google Docs into a note: the list, not a picture of it. Copy just a picture in a browser: still a picture. On Android, long-press paste goes the same way. Also, Single Note's picture dials: in a folder with no wallpaper, Bg should show Picture opacity and Picture luminosity straight away and they should dim the pictures in the note; with a wallpaper, the "follow these" box appears. |
| 0.8.653 | **The clock & alarm block**, in Canvas and Simple Note: the corner flips between the clock and the alarm page, the page it was left on is still open after a reload (on that device only), and an alarm set a minute ahead rings — banner, beeps, and a buzz on a phone — in whatever mode is open. Snooze gives it five minutes; Stop keeps it quiet until tomorrow. Expect it *not* to ring with the app closed or a phone asleep: see 4. |
| 0.8.653 | **The stopwatch**, from the clock block's top-left corner: Start, Lap, Pause, Resume, Reset; the corner shows the running figure from the other two pages. Start it on a phone, lock the screen for a minute, and it should read the right time on return -- it is worked out from when it started, not counted. It is per device, like the page. |
| 0.8.653 | **A background too big to sync**, signed in with auto sync on: choosing one over 10 MB once stored (a 4K PNG does it) should be refused with a dialog saying why, and the folder should keep syncing. With auto sync off it is kept, with a banner saying the folder will not sync while it holds it. If one got through anyway, the banner should now say so in words rather than print the database's error. |
| 0.8.653 | **Outline**, the see-through theme, over a Canvas wallpaper: blocks, headers, both panels and their buttons should show the wallpaper through them, with only the writing (shadowed), outlines and shadows drawn. Pop-ups -- Settings, Bg, More, the add-block and mode menus, dialogs -- sit on black at 72% under it, and Single Note's page is black rather than whatever colour its block last had. |
| 0.8.653 | **Twenty-eight themes, in two groups of fourteen** -- ordinary, then See-through. New to look at and keep or drop: Flatline (no shadows), Neon Grid (glowing writing and edges), Harbor Signal (three colours, three jobs), Brutal Mono (square, thick, hard offset shadows); Indigo Gilt Glass; and the see-through experiments Smoke Headers, Veil, Faint Ink, Silver Pane, Cyan Glow and Bare. Most want "blocks follow the theme" on to be seen as meant. Chalk, Coral Wire and Rose Wire are gone. |
| 0.8.653 | **One wallpaper per folder, in every mode but Birthday**: the picture set in Canvas (Bg) should show in Simple Note, Single Note, Habit Tracker, Task and Playlist too, with the same opacity, blur and luminosity, and changing it from any of them changes it everywhere. A Single Note wallpaper set before this is now deleted: gone from the folder at its next save, and its uploaded picture removed from storage by the wallpaper sweep on that folder's first save of the session. The wallpaper itself now uploads as a file, like a picture block, instead of going into the folder -- so a big one counts against storage rather than stopping the folder syncing. |
| 0.8.653 | **Wallpapers behind the toolbar**, in Canvas, Single Note and Playlist: with a see-through toolbar (Outline, or any theme's translucent bar) the wallpaper should show behind the controls, and the picture should fill the whole window from the top. On a phone, check that typing still leaves the wallpaper where it was -- it keeps the held window height it already had. |
| 0.8.653 | **Screenshots with a wallpaper**: in Canvas, the wallpaper now fills the whole screenshot under the blocks, with its opacity, blur and luminosity. Single Note and Playlist already had theirs. |
| 0.8.653 | **The timer**, from the bottom-left corner: type `5` or `1:30` into the reading, Start, and it rings — banner, beeps, buzz — in whatever mode is open when it runs out, with +1 min and Stop. Start one on a phone and lock the screen past its end: it should be found run out and ring on return (within ten minutes), since it is kept as the moment it ends. Per device. The same limit as the alarm applies: nothing rings with the app closed. |
| 0.8.653 | **The clock face**, in Canvas and Simple Note: the right local time, the day beneath it, and its three settings (12-hour, seconds, date) surviving a reload. Worth leaving one open on a phone for a few minutes with the screen off and back on — it wakes once a minute, not once a second, and each tick reads the time afresh, so it should be right the moment the screen comes back rather than catching up. |
| 0.8.65 | **The plan panel, doing nothing.** The subscription groundwork ships with this release and is deliberately inert: no checkout link is committed, so no Upgrade button should appear anywhere, on any platform, signed in or out. If one does, something shipped that should not have. |
| 0.8.65 | **The word count row** in Single Note, a third shorter, and the **mini player** opening Playlist when pressed anywhere that is not a button. |
| 0.8.652 | **Holding a habit to delete it** — and scrolling a list of habits without the menu appearing, which is the case it is most likely to get wrong. Also **the note's footer** going while the keyboard is up and coming back after, with the picture behind holding still. |
| 0.8.651 | **Habit Tracker on a phone**: a habit two lines tall, the last seven days on one row. Also worth checking **after 8pm** that the last square is really today — the date used to be worked out in UTC, so from early evening the tracker thought it was tomorrow and ticks landed a day late. Old evening ticks will be sitting one square too far right. |
| 0.8.650 | Pasting a picture from the **Android keyboard's** own picker. Broken since a Capacitor upgrade renamed the layout our WebView override was aimed at, so the app was not using its own WebView at all and nothing was ever declared. Fixed and now guarded by `test/capacitorLayout.test.js`. |
| 0.8.59 | The **drag pointer** on the desktop: the no-drop cursor should no longer flash at the start of a drag. A browser ignores `dropEffect` outside a real drag. |
| 0.8.60 | A **real track ending** and autoplay stepping on, in a full library. Seeded audio covered everything up to that. |
| 0.8.62 | **Adding a picture while signed in.** This is the file-dialog fix; it is the one most likely to have been the whole complaint. |
| 0.8.65 | **The notification on the track that froze it** — heylog, "snake's in the wall". Its cover is a 197KB PNG where most are 30KB JPEGs, and it used to ride on the same intent as the title, the play state and the position. The progress bar should now move, the button should show pause while it plays, and the cover should be that track's own. Worth skipping *between* a big-cover track and a small one a few times, since the fault only showed on the second update of a track. |
| 0.8.65 | **The screenshot button on a phone.** It now saves a PNG *and* copies it, on every platform, where before a phone got the system share sheet instead of a download. Two things to look at: that the file actually arrives (it lands in Downloads now, not the gallery — that was the share sheet's whole reason for existing, and it was replaced on purpose), and that pasting it into another app gives the picture. Worth trying in the app *and* on austavia.com, since the clipboard half is the browser's to allow. |
| 0.8.65 | The **wallpaper** holding still in Single Note and Playlist while the phone keyboard opens *and closes* — the closing is the half a browser cannot show. |
| 0.8.65 | **Moving a block on the canvas** no longer making the text inside jump. |
| 0.8.65 | **One click** on an unfocused text block leaving the caret where you clicked. |
| 0.8.63 | **Shuffle's back button** retracing what you heard. |
| 0.8.64 | **Shuffle's path surviving a restart** — close the app mid-listen, reopen, and back should still walk what you heard before. |
| 0.8.641 | **Typing on the phone**, which is where the complaint came from. Also worth a look: undo straight after a word, clicking away mid-word, and switching modes mid-word — those are the three moments the last characters typed could go missing, and each is now flushed on purpose. |
| 0.8.648 | **The Picture button in Single Note** — clipboard first, file picker when the clipboard has nothing. Worth trying in the app *and* on austavia.com in Chrome, since those failed for different reasons and only one of them was ours. |
| 0.8.647 | **Covers on .m4a files** that had none before, and **changing tracks without the player going blank** — including skipping quickly, where the artwork must never land on the wrong track. |
| 0.8.646 | **The cover at full quality.** Confirmed working in 0.8.645 — the cause was that the cover was only ever produced behind a check for the browser Media Session API, which the phone's webview does not provide, so the native notification never got one. Now it is also sent untouched unless too big to cross, so what is left to look at is whether it is sharp rather than whether it is there. |
| 0.8.643 | **Swiping the notification away** — the track should still be loaded and paused in the app, not gone. Pressing play, or changing track, should bring the notification back. Worth trying a stop from a headset or car too, which now behaves the same. |
| 0.8.642 | **The notification on the phone**: the transport buttons should be the app's own shapes rather than Android's, and the system player should now draw a **progress bar that can be dragged**. Worth checking on the lock screen as well as in the shade, and that the bar stops moving when the music is paused. None of it can be exercised from a browser. |
| 0.8.641 | **The test-release path itself**, the first time it has been run: the live site should still report 0.8.64, the GitHub release should be badged *Pre-release* and not *Latest*, and the preview channel should report 0.8.641. All three were checked from here; what is unconfirmed is installing the APK over a full release and finding it behaves. |

Two standing checks worth doing at the same time:

- **`fetching: N` on the second launch.** The bootstrap line should read
  `fetching: 0` on a device that is up to date. `fetching: 17` on a first launch
  after a fresh install is right; on every launch it would mean the stamps never
  match and the whole account is re-downloaded each time.
- **The text size rebase.** Both numbers are settled — 109 on a computer, 97 on
  a phone — and they are the base now rather than the slider's starting point,
  so both sliders read 100. The one to check is that a slider you had *already
  moved* still gives the size it did: the stored number changed meaning and is
  converted on read, not reset.

## Parked: Birthday mode

Taken out of the app and out of the public repo's current code on 2026-10-06
("something I might work on later, but I don't want people on GitHub to fall
on it"). The code as it was -- the mode, its 24-hour password lock in the mode
list, its win background -- is on the branch `birthday-mode` of the **private**
repo `Sora-ciel/austavia-birthday-mode` (local remote name `birthday`).

To bring it back: `git fetch birthday` and take
`src/Modes/BirthdayMode.svelte`, `src/assets/birthdayWinBgDataUri.js` and the
removal commit's other hunks back (reverting that commit is the shortest way).
Folders kept their `modeOrders.birthday` -- `ensureModeOrders` keeps keys it
does not know -- so nothing needs migrating.

---

## 0b. A bin for deleted folders, and deletes that sync

Asked for on 2026-10-05: "we should have a bin, cloud and local, and from the
client we should be able to retrieve folders we deleted in the last 15 days,
or delete them from the cloud for ever". Agreed to build **after** the
export/import, rename and duplicate work, and to give the folder menu its
**Delete** only once the bin exists -- a cloud delete without one is final.

**Found while looking: deleting a folder did not sync at all.** (Still true
for other devices; this one now keeps it in the bin -- see part 1.) The 🗑
in the folder list (`deleteSave`) removes the local copy only; nothing calls
`deleteRemoteFile`. The cloud copy stays, and the next pull downloads it again
(it is in the remote index and not local, which `shouldTakeCloudCopy` reads as
a folder to receive). Other devices never learn of the delete.

The plan, in three parts, easiest first:

1. **Local bin -- done 2026-10-06** (`utils/folderBin.js`, store
   `folder-bin`, DB v9). A delete moves the folder there; Settings, Saved
   Files, Bin restores it or deletes it for ever; anything past 15 days is
   emptied whenever the bin is read (launch, every pull, opening it). A
   folder in the bin is skipped by the pull, so it no longer comes straight
   back; emptying it owes a cloud delete through the rename's owed-deletes
   list. The folder menu has Delete now.
2. **Cloud bin.** The folder moves to `sync/{ns}/users/{uid}/trash/{fileId}`
   with `deletedAt` instead of being erased, its attachments left in place so
   Restore brings the pictures back. Delete for ever is `deleteRemoteFile`. A
   daily scheduled function empties anything past 15 days, absolute from
   `deletedAt` (the recompute rule), so it happens with no device open. Needs
   rules for `trash` (owner-only) with emulator tests, and a functions deploy.
3. **Telling other devices -- the hard part.** The index keeps a tombstone
   (`index/{fileId}: { deletedAt }`); a pull that meets one moves the local
   copy to the bin instead of uploading it back. This is the sync core
   (`runPull`, `shouldTakeCloudCopy`), so it wants tests for two devices
   deleting, one offline, and a delete followed by a restore. A rename is the
   same mechanism: a new folder plus a tombstone on the old name.

**Parts 2 and 3, as settled on 2026-10-06** (one design, built together):

- The index entry of a folder says one of three things: **live**; **in the
  bin** (`binnedAt`, the folder and its pictures stay in `files/` and Storage);
  **deleted for ever** (`deletedAt`, a tombstone -- `files/` and the pictures
  removed, the index entry kept).
- Every device compares each entry with what it holds, absolutely, on every
  pull and at launch (`utils/cloudBin.js`): a bin mark moves its copy into its
  bin (or fetches it into the bin, so the bin is shared); a tombstone deletes
  a copy older than it (a kept copy goes to Advanced first); a live entry newer
  than a local bin entry means it was restored elsewhere, so it leaves the bin;
  a live entry older than a local bin entry is marked binned (a delete made
  offline).
- Moving to the bin writes `binnedAt`; Restore is an ordinary upload, which
  rewrites the entry without it; Delete for ever, 15 days, and a rename's old
  name write the tombstone.
- **The rules refuse a folder written over a tombstone unless it is newer than
  the delete.** That is what stops an old build -- which knows none of this --
  from uploading a deleted folder back.
- A scheduled function empties bin marks past 15 days with no device open, and
  forgets tombstones after 180 days. `enforceSyncQuota` records 0 bytes for a
  tombstone and does not charge a bin mark as a write.
- Rollout: rules and functions to staging, two signed-in tabs, then production.

---

## 0a. Music that keeps playing with the app closed (Android)

Asked for on 2026-09-28: "when removing the app from the opened apps on
Android the music stops -- it would be great that even with all the app's
windows closed you can still listen to your music and playlist."

**Why it stops.** The sound is played by the web view (an `<audio>` element in
`App.svelte`). `MediaNotificationService` only shows the notification and
answers its buttons; it plays nothing. Swiping the app away destroys the
activity and its web view, and the sound goes with them. The service surviving
would not help: there is nothing in it to keep playing.

**What it takes** is playback moved into the service -- Media3 ExoPlayer inside
a media session service -- with the web view becoming a remote control while it
exists. Staged so each step lands on its own:

1. **Files the service can open.** The audio lives in IndexedDB, inside the web
   view, where native code cannot read it. Copy the playing track (then the
   queue) to the app's files directory, keyed by track id, and hand the service
   a path. Nothing else changes yet.
2. **The service plays one track** from that path; the web view stops using its
   own `<audio>` on Android and sends play/pause/seek over the plugin instead.
   Position and state come back as events, so the player and lyrics keep
   working. Swiping the app away now keeps the current track going.
3. **The queue moves too**, so next, previous, shuffle and the end of a track
   are decided in the service without the web view. This is the step that
   makes "all windows closed" actually true for a playlist.
4. **Coming back.** When the app opens again it asks the service what is
   playing and where, rather than starting over -- the reconcile rule: the
   service is the truth, the page reads it.

Desktop and web keep the `<audio>` element; only Android changes. Not started.

## Where Austavia is going (set with Sora, 2026-11-25)

In Sora's words: "an app where you can add modes and blocks to
personalize it ... with three base structures: the app itself (controls
etc.), then the modes and the blocks. They should be able to have a
folder of 1gb or even more and not lag on pc and phone. that's the most
important part ... and the syncs made so that it uses the least amount of
storage and bandwidth. so it syncs per block. and even the snapshot."
Confirmed as played back:

- **Smooth first, equally on phone and PC**, even with folders of 1 GB+
  and very big files in them. Personalising never costs speed.
- **No platform first** (Sora, 2026-11-26, answering advice to go
  desktop-first): Windows, Linux, Android and the web are built for at
  the same time, from the one codebase; iOS comes later (its own build, a
  Mac, Apple's store; iPhones use austavia.app meanwhile). Proposed with
  it: what is shared (data, sync, blocks, modes) is built once for all; a
  cost only one platform needs (as the native writing layer was) waits
  until it can be paid without a lasting cost to the others; speed checks
  and section 0 run on every platform, not the one at hand.
- **Smoothness is a rule, checked automatically**: every new mode or block
  meets the same speed bar (the benchmarks, run as checks, not on request).
- **Typing on the PC gets the phone's treatment**: measured against a
  native field there, fixed the same way if it falls short (not yet
  measured).
- **A folder is never loaded or saved whole**: blocks read when shown, and
  saved, synced and snapshotted one by one -- bandwidth and storage for
  what changed only.
- **Start-up does not grow with the number of modes**: a mode's code loads
  when it is opened (today all of it is one 1.2 MB file, 420 KB gzipped).

Doable -- Notion and Obsidian work this way, and merging is already block
by block -- but the biggest change since the start: block-by-block storage
touches sync (the most fragile part), export, import, deleting, the bin,
renames, the storage limit and snapshots, and for a while both shapes must
be understood at once (a phone is always a version behind). Only in small
steps, each released and confirmed before the next; months, not days.
Modes that show everything (Canvas, Simple Note, Page) must draw only
what is on screen; a single huge note needs storing in parts, last.
**Next: lay out the ways to order this, for Sora to pick.**

## Native writing layer on Android, decided 2026-11-25

Sora: native feel is the target ("2ms more [than a native field] and it
would be something I could complain about"); measured, the web view costs
two frames for any text box (see "The gap to native"). Expected with the
layer: ~40ms, steady, like the native field. In stages, each measured on
the phone with scripts/phone/touchToScreen before going on:

1. **Plain paragraphs in Single Note, Android app.** While the caret is in
   a paragraph of plain text, a native EditText sits exactly over it (same
   font, size, colour, line height); Samsung's keyboard types into it. The
   text goes into the note on a pause, on leaving the line, on Enter (the
   paragraph split) and on Backspace at its start (merged). The web
   paragraph's own text is hidden meanwhile; its height follows the
   field's lines. Scrolling hands the text back and hides the field.
   Must measure ~40ms, steady.
2. Bold, italic, headings in the line; selection and caret matching.
3. Lists, boxes to tick, dividers; text blocks in Page mode.
4. Everything else (pictures, embeds) stays in the web view.

**Set aside (Sora, 2026-11-25): no version uses it.** Stage 1 was built
(fe9f9ef) and measured at the native field's speed (39.8ms against
39.6ms; "not clunky anymore"), but still misbehaved on screen too often
-- invisible text, two carets, drawn over the controls, fixed one by one,
and more after. Reverted whole (321ae28) so a pre-release is usable; the
code stays in git history for when this is taken up again, after the
storage work in "Where Austavia is going". What was learned stays true:
the web view costs two frames on the phone, and only a native field gets
under them.

Small debts of the day: the native test screen in the staging app
(NativeTypingTestActivity, remove once the layer is settled); rare ~0.9s
freezes seen in round 4 of the recording, not yet traced (ours).

Cons of the writing-speed changes of 2026-11-25, to keep in mind: a
divider can be a frame late or stale until its line is edited if its room
changes without an edit there (a picture loading beside it); a long note's
remembered paragraph heights go stale after a width change until they are
on screen. A screenshot of a long note lost its last fifth with
skipping on -- checked and fixed: the editor lays the note out whole while
a screenshot is taken (SCREENSHOT_EVENT) and skips again after.

## Typing on the phone, measured on the phone (2026-11-25)

Sora: typing still lags on the phone; folders could one day be 1 GB, on
PC and phone, without lag -- improved app-wide, slowly. Measured on the
Samsung A15 (Chrome 157 WebView) over USB: the staging app is inspectable
(MainActivity), ?bench=typing and ?bench=hold&pictures=N run in it
(utils/benchmark.js), driven by scripts in the session -- to be kept as
scripts/phoneBench.mjs. Letter typed to letter drawn, two frames:

| | median |
| --- | --- |
| a bare textarea or contenteditable (the floor) | 26ms |
| Single Note, 20K chars, 30 photos, plain letters | 27ms |
| the same, 100 photos (opening 0.85s) | 31ms |
| the same, composing words as Samsung's keyboard does | 38ms |
| text-only note of 256K chars (app inserting) | 38ms, saving 47ms |

So our share is about one frame, and mostly in composition; the rest is
the keyboard and the phone. Picture blocks by reference (801fc9b) took
away the freezes. What scales with size, for the 1 GB goal, in order:
1. Draw only what is on screen (content-visibility on a note's
   paragraphs first; sections mounted as scrolled for very long notes).
2. Undo by the editor's steps, not copies of the text (textHistory.js).
3. Save only what changed: a note in chunks, saved on a pause, not every
   50ms; getHTML only of the changed chunk.
4. Sync by chunk, merged chunk by chunk.
Next on composition's extra frame: a CPU profile of composing on the
phone, to see which of our transaction listeners (smooth caret, text
history, input rules, slash menu) costs it.

### The gap to native, measured exactly (2026-11-25)

Sora's line: a native Android text field is "the max ms that I wouldn't
complain on. 2ms more and it would be something I could complain about".
Measured from Android's own clocks, the finger lifting from a key
(getevent on the touchscreen) to the app's frame reaching the screen
(SurfaceFlinger --latency), Sora typing, Samsung A15, 90Hz:

| | where most keys land | median |
| --- | --- | --- |
| native EditText (staging's NativeTypingTestActivity) | 33-44ms, 240 of 258 | 40ms |
| a bare <textarea> in the web view | 55-66ms, 93 of 130 | 62ms |
| Austavia's editor (animations off) | 55-77ms, spread | ~62ms |

So the web view itself costs two frames (~22ms), steadily, for any text
box at all; our editor matches it on the typical key and adds a frame on
some (jitter). No web-side change gets below 62ms. Native feel needs a
native writing layer: Samsung's keyboard types into a native field laid
over the line being written, the text flowing into the note behind it.
Its scope and stages are to be decided with Sora. Web-side, still worth
it: the editor's extra frame on some keys (steadiness), and the rare
~0.9s freezes seen in round 4 of the recording.

Tools: scripts/phoneBench.mjs, and scripts/phone/touchToScreen.sh (records
touches and frames until `<dir>/stop` exists; run with the activity name,
e.g. MainActivity) with scripts/phone/touchToScreen.py <dir>... (the spread).

## 1. Typing in a long note

Two separate causes, measured on a note of 15,930 characters — the size of a
real one. A keystroke costs about **7ms**, and it scales with the note: 0.4ms at
655 characters, 8ms at 23,000, 13ms at 51,000.

**Almost none of it is ours.** With the editor at `display: none` — same code,
no layout — a keystroke costs **0.3ms**. The rest is the browser recalculating
style and laying out the page, because every character typed at the end of a
note re-lays the whole of it.

The second cause — our own ~3.4ms of serialising and dispatching, which used to
run inside the key event — is **done**, in `utils/editorUpdates.js`. What is
left here is the layout.

### 1a. Let the editor be laid out on its own

`contain: layout` on `.tiptap-inner` takes a keystroke from 7.0ms to 3.0ms.
**It also breaks scrolling**, and this was tried and reverted, so do not simply
add it:

| | per keystroke | scrolls |
| --- | --- | --- |
| no containment | 7.0ms | yes |
| on `.tiptap-inner` | 3.0ms | **no** |
| on `.tiptap-wrap` | 7.6ms | yes |

`.tiptap-inner` is stretched to the visible height (`flex: 1 1 auto`) and its
content *overflows* it; that overflow is what gives `.tiptap-wrap` something to
scroll. Containment hides the overflow from the scroller, which is both the
speed-up and the breakage — the same effect seen from two sides.

The real fix is to restructure so the editable sizes to its content and the wrap
scrolls it, which is the ordinary arrangement; containment is then safe and
free. That is a layout change to the most-used component in the app, so check
empty notes, the click-anywhere-to-focus area, and Simple Note's grid.

## 2. Pictures stored by reference, not inside the text

**The largest item, and the one that has failed before.** See
`project-content-architecture` in memory: this was attempted in versions 4 and 5
of the app and broke, which is why it is staged rather than done in one go.

A pasted picture is a base64 data URL inside the note's writing, so a note with
one photograph is 3.6 million characters. That one fact causes four costs:

- every local save rewrites the whole picture (~33ms on a desktop)
- **every undo step keeps another full copy in memory** — `textHistory.js` holds
  up to 200 steps, so fifty edits is ~180MB of strings held live
- a replaced-copy snapshot costs 3.6MB, so that history collapses from ten
  copies to about two
- storage pressure, alongside a music library of ~1900 tracks on the same origin

**Measured 2026-11-17** with the built-in benchmark (utils/benchmark.js: run
the staging app with `AUSTAVIA_BENCH_OUT=/tmp/b.json`, or any build with
`?bench=1`), ten notes each holding a 1600x1200 photograph:

| | Chromium (web) | Linux app |
| --- | --- | --- |
| a frame, scrolling or idle | 6.9ms | 32ms (capped, see below) |
| a keystroke, Simple Note | 14ms | 115ms (35ms of it our code) |
| a keystroke, Page mode | 11ms | 21-27ms |
| opening the folder | ~2s | 3-4s |

A CPU profile of typing in Simple Note: TipTap's getHTML of a note with a
picture in it, the undo history's plainText regex over it, and (fixed the
same day) every block stringified per change and every save reading the
folder back from disk. What is left scales with the pictures in the
writing, which is what this item removes.

**The Linux 32ms cap is not ours**: a bare WebKitGTK 2.52 window (a Python
probe) is capped the same, under X11 and Wayland, on the Intel or NVIDIA
render node, with DMA-BUF or compositing off, CPU or no acceleration. The
system was on the power-saver profile, WebKit's low-power cue to halve
animation frames; GIO_USE_POWER_PROFILE_MONITOR did not change it. Owed:
Sora to try Balanced and the benchmark run again.

**Done 2026-11-17 (staging, 0.8.702):** steps 1 and 2 -- pictures pasted or
dropped into notes are kept on the device by reference
(utils/pictureRefs.js, utils/pictureStore.js), existing notes convert as
their folder opens, uploads send links, export embeds. Measured on Sora's PC,
Linux app, Wayland: opening a heavy folder in Page mode ~4s -> 0.6s; a
keystroke in Page mode 17ms; in Simple Note 115-136ms -> 32ms (with its card
glow moved to its own layer, which was most of it). Owed from here:
- **Tasks** still keep pictures inline (shown as plain HTML when not edited).
- **Image blocks** (step 3) -- **done 2026-11-25.** Reported: typing near
  pictures still slow on Android. Measured at a phone's speed (Chromium,
  CPU x4) typing 60 letters beside six photo blocks: 28 freezes, 4.7s in
  all, longest 350ms, photos inside the folder; after the change, an old
  folder converts as it opens (6 of 6, all still shown) and typing beside
  it freezes 0 times. One keeping pass in App.svelte for every way a
  picture enters a block; videos stay inside. test:sync has a scenario.
  To confirm on the phone. Left: step 4, the screenshot/download paths
  (they work, through the same lookup, but read the picture each time).
- **Linux stays on XWayland** (Sora, 2026-11-17), so KDE draws the title
  bar. What that costs, measured: scrolling a heavy folder 20-26ms a frame
  against Wayland's 17; dragging a Canvas block 20-22ms against 17. If it is
  ever reconsidered, the title bar would have to be drawn by the app.
- **Unused pictures** are cleaned up (86fffa8).

In order, each landing and released on its own:

1. **A resolver** — one function that turns a picture reference into something
   displayable. Nothing else changes.
2. **Pasted pictures move onto it** — paste writes a blob and inserts a
   reference. This is where most of the win is.
3. **Image blocks move onto it**, so both kinds are stored alike.
4. **Then** the screenshot feature, export and download, which by then all go
   through the same resolver.

## 2a. Music lost from a packaged desktop build

Reported 2026-09-26 on 0.8.641: every imported track gone, while the notes and
the sign-in were still there. Not reproduced, and not explained — what follows
is what is *known*, so the next report is not started from nothing.

**The notes surviving proves less than it looks.** Music and notes live in the
same IndexedDB database, `codex-db` — the music in its own store beside the
blocks. The sign-in does not: Firebase keeps that in a database of its own. So
a wipe of `codex-db` takes the notes too, and they come straight back from the
cloud on the next launch, while music is **never uploaded** and cannot. Losing
everything local therefore looks exactly like losing only the music.

**And there is a fourth, which is ours and is confirmed to exist.** The Tauri
identifier changed from `com.sora.codex` to `com.sora.austavia` on 2026-09-03
(`88a2a4d`). WebView2 keys its data folder on that identifier, so builds from
either side of that commit do not share storage at all — different folder,
different IndexedDB, different everything. Both folders are on this machine
right now:

```
56 MB  %LOCALAPPDATA%\com.sora.codex
88 MB  %LOCALAPPDATA%\com.sora.austavia
```

Running an exe from the wrong side of that rename shows an empty library, notes
that come straight back from the cloud, and — once signed in again — a session
that looks entirely normal. Which is the reported symptom exactly.

It was known that changing the identifier makes the next build install as a
separate app; what was not written down is that it also leaves the old app's
data behind in a folder nothing will ever look in again.

(On this machine neither folder holds a library worth recovering: about 5MB of
IndexedDB blobs each. If the affected machine is a different one, look there
before concluding anything.)

That leaves three more candidates, which nothing in the report could tell
apart:

1. The database would not open — most plausibly a `VersionError`, since the
   version has been raised twice and an older build cannot open a database a
   newer one has already upgraded. He runs several packaged builds.
2. The library index went and the audio did not, which is recoverable.
3. The store really is empty.

There is now a **launch journal** as well — `utils/storageJournal.js`. Every
launch writes down the version and how much was in each store, and the
diagnostics lead with anything that dropped, naming the window and the builds
either side of it. It lives in `localStorage`, not in the database it watches,
because a journal kept there would be wiped by the event it exists to record.
A journal that comes back *empty* is therefore a finding of its own: not
"nothing recorded yet" but "this profile has never run the app before", which
is the swapped-data-folder case above.

`describeLocalStorage` in `storage.js` and `describeLocalStore` in
`diagnostics.js` answer the rest, in the same report: the version on
disk against the one this build wants, a count per store, and audio keys
counted separately from the index. A database that was not there at all reads
as "was not there before this launch" rather than as version zero, because for
this question that is the answer and not a detail.

**If it turns out to be the VersionError**, the fix is not to bump anything: it
is that `getDB()` should open with no version at all when the one on disk is
higher, since every store it needs already exists there. Do not do that
speculatively — wait for a report that says so.

## 3. Waiting on a device, not on code

- **Image paste from the Android keyboard.** The cause is known now and fixed
  in 0.8.650: Capacitor renamed the layout `BridgeActivity` inflates, from
  `bridge_layout_main` to `capacitor_bridge_layout_main`, while still shipping
  the old name — so the override kept merging cleanly against a file nothing
  reads and the app silently went back to Capacitor's plain WebView.

  **The lesson is the silence, not the rename.** There was no symptom except the
  feature being gone: the build passed, the resource merge passed, and checking
  the old file by hand looked like a pass because our class was in it. It took a
  diagnostic to say "our WebView: NOT IN USE". `test/capacitorLayout.test.js`
  now reads Capacitor's source for the name it really inflates and fails if we
  are not overriding it, so the next upgrade is loud.

  Two things checked along the way and found sound, so they are not re-checked:
  the editor lookup in `receivePictureFromKeyboard` works (TipTap does set
  `.editor` on the ProseMirror node), and on the website none of this can ever
  work, because there the declaration is Chrome's to make and Chrome refuses.
  The Picture button from 0.8.648 covers both.
- **The desktop drag cursor.** `dragDropEnabled: false` fixed the drag in
  0.8.58; `dropEffect` in 0.8.59 was meant to remove the remaining flash of the
  no-drop pointer. A browser ignores `dropEffect` outside a real drag, so this
  needs a hand on a mouse.
- **Autoplay across a track ending, with real music.** The search pool, the
  remembered playlist and the resumed track were all exercised in a browser with
  seeded five-minute audio, including playing from one playlist and then another
  and restarting. What a seeded library still cannot show is a real file
  finishing and autoplay stepping on in a long library.
- **The phone's media notification.** Icons, progress bar, cover and swipe are
  all confirmed working on a device as of 0.8.645. What is left is a matter of
  taste rather than function: whether the cover looks sharp now that it is sent
  untouched, and whether the swipe behaviour feels right in daily use.

  Worth keeping: the fault was not any of the three things guessed at — the
  Binder size limit, the metadata keys, or the intent's shape. It was that the
  cover was only ever produced *inside* the browser Media Session code, behind
  its check for an API the webview does not provide, while the notification
  itself is native and has nothing to do with that API. The diagnostic found it
  in one round after three wrong guesses; `describeNotification` in
  `diagnostics.js` is what to reach for next time rather than a fourth guess.

## 3b. The Linux app, owed

**Decided 2026-12-27: the Linux app is Electron's**, from the next full
release on ("when we build the deb it is from the electron version every time
now it will be from that too that we full release"). RELEASE.md, step 5. The
first release with it must tell Linux users to sync or Export before updating:
Electron's storage is in another folder. What follows about WebKitGTK's
flashing is kept for the record; it no longer blocks anything.

- **Pictures flash out while scrolling a Canvas full of them** (reported
  2026-12-09 on staging b17, Linux app only; the browser is smooth). The
  machine is Intel + NVIDIA on KDE, the app through XWayland. Where it stood
  on 2026-12-10, when Sora went to Windows:
  - **One picture more or fewer turns it on or off** (Sora, removing and
    adding pictures one at a time).
  - **Ruled out, each launched by Sora, all still flash:**
    `WEBKIT_DISABLE_DMABUF_RENDERER=1`, `WEBKIT_DISABLE_COMPOSITING_MODE=1`,
    `AUSTAVIA_WAYLAND=1`, `WEBKIT_SKIA_ENABLE_CPU_RENDERING=1`. So not the
    drawing path, and not tiles falling behind (with compositing off there
    are no tiles, and it still flashed).
  - **Ruled out: the size of each picture.** Staging b19 showed every
    picture from a copy the size it is drawn; Sora saw the copies in the app
    and it flashed "as much". Worse, the copies made scrolling slow in the
    Linux app (b20 slow both ways; back on b18, "FAST AND flashes again",
    2026-12-12): each copy decodes the full photo on the main thread, which
    is slow in WebKitGTK, at every opening of the folder. A count in
    WebKitGTK showed no loop (12 photos, 24 copies, none while idle or
    scrolling). Taken out again in staging b21 (reverting 1cf2a3f); do not
    try it again on the main thread -- if ever, in a worker, and only with
    proof it changes the flashing.
  - **Not off-screen unloading**: the Canvas never unmounts blocks (no
    virtualising, no content-visibility on blocks; only TipTap uses it).
  - **Cache model** is WEB_BROWSER (WebKitGTK 2.52's default; wry 0.52.1
    sets none), so not the tiny DOCUMENT_VIEWER cache.
  - **Memory, measured** (WebKitWebProcess RSS every 0.2s while Sora
    scrolled): 212MB at launch, ~770MB with the folder open, then a cycle --
    up ~250-300MB within half a second while scrolling, down ~170-190MB
    about 2.5s later, peaking near 900MB. Something is decoded again and
    released, over and over. Note: Sora found the app much slower while the
    recorder ran (pgrep + /proc every 0.2s), and it flashed less then.
  - `WEBKIT_DEBUG=MemoryPressure` printed nothing (the run closed before a
    flash; worth one more try with the app left open while scrolling).
  - **Next suspect: WebKit's memory pressure handler** releasing decoded
    images when the web process passes its threshold (believed ~1/3 of a
    3GB base by default). Raising it needs `MemoryPressureSettings` on the
    WebContext at construction -- wry builds the context itself
    (wry/src/webkitgtk/web_context.rs), so it means patching wry
    (webkit2gtk-rs 2.0.1 has the binding behind feature `v2_34`).
    Confirm before patching.
  - **Staging b21, 2026-12-12** (no copies, a switch raising WebKit's memory
    limit, AUSTAVIA_MEMORY_LIMIT): after the first mixed run, 2048, 3072,
    4096 and 8192 MB were all fast, and Sora: "honestly i don't think it's
    the problem firefox and brave works very well on the app". The switch
    and the vendored wry were taken out again (one run of 4096 also ended
    in `free(): corrupted unsorted chunks` on closing).
  - **Decided, 2026-12-12: the Linux app moves to Electron.** Sora: "we'll
    go for chromium", then, against a Linux-only Tauri 3 alpha (Windows must
    not move to an alpha: it has no problem): "let's just go to electron why
    all this work?". Windows stays on Tauri 2 and WebView2, the phone on
    Capacitor. The Linux .deb becomes an Electron shell round the same web
    app. Owed in it -- what src-tauri does today, ~1,000 lines of Rust,
    8 commands: the audio server (audio_server.rs, serve_audio), dropped
    files (file_drops.rs, read_dropped_file), the sign-in window
    (sign_in_window.rs, open_sign_in_window), links in the browser
    (external_links.rs, open_in_browser), the pop-up input area
    (popup_input.rs, set_popup_input_area), the speed bench (bench.rs),
    temp blobs, local http, one app open at a time, the KDE title bar,
    staging and production builds. The second desktop shell is a copy kept
    on purpose; say so where the web app chooses between them. Next: a
    design (docs/superpowers/specs), then build.
  - **Ruled out, 2026-12-12: decoding.** `decoding="sync"` on the picture
    block (staging b22) still flashed, in the app and in GNOME Web; taken
    out. GNOME Web (Epiphany, the same WebKitGTK) shows it too, and Windows
    (WebView2) and the phone (Android WebView) never do -- Sora: "it's only
    linux". It is WebKitGTK's own; Chromium is the likely way out (above).
    Fast runs flashed and slow ones did not in every build, whatever the
    memory limit.
  - **A reproduction, not yet working**: tools/flash-repro/ (flash.py drives
    WebKitGTK on Xephyr :9 against `npm run dev`, drops N 4000x3000 photos,
    scrolls, grabs the screen each frame and counts frames where the
    coloured picture area dips). The 40-photo run timed out at 400s before
    scrolling; an 8-photo run was stopped unfinished. Find where it stalls
    (the drop into a persistent data dir, or making the photos) first.

- **Scrolling a Canvas text block is not smooth** (reported 2026-11-27,
  the guide block in the newcomer folder; parked by Sora the same day).
  Measured: in a bare WebKitGTK 2.52 window, the newcomer folder's guide
  block scrolled from code runs 60 fps (median 17ms, 5 of 149 frames over
  20ms), so painting the block is not it. The power profile is
  `performance`, so not the power-saver cap. Suspects left: XWayland
  (20-26ms a frame against Wayland's 17, measured 2026-11-17), and the
  Canvas's non-passive wheel listener (CanvasMode onWheel), which makes the
  engine wait for the page on every wheel notch instead of scrolling by
  itself. Built to measure it on the device: every scroll is timed
  (utils/scrollFrames.js) and listed in "Copy diagnostics". Next: Sora
  scrolls the guide block in `release/Arial-Staging_0.8.702-b2_amd64.deb`,
  once as is and once with `AUSTAVIA_WAYLAND=1 arial-staging`, and pastes
  the diagnostics. The Python WebKitGTK harness needs a real data folder,
  not an ephemeral one (IndexedDB there cannot store pictures).
- **Lower frame rate and late scrolling than on Windows**, with folders open
  (reported 2026-10-09 on the .deb, KDE Wayland, an Acer Nitro AN515-57 with
  Intel + NVIDIA graphics). Nothing measured yet. Suspects, in the order worth
  trying: the app runs through XWayland on KDE for the native title bar
  (compare with `AUSTAVIA_WAYLAND=1`); WebKitGTK compositing on the NVIDIA /
  hybrid setup (`WEBKIT_DISABLE_DMABUF_RENDERER=1`,
  `WEBKIT_DISABLE_COMPOSITING_MODE=1` to compare, and which GPU it renders on);
  and WebKitGTK simply being slower than WebView2 at the canvas's blur,
  transparency and large pictures. Measure before changing anything: frames
  per second while scrolling a heavy folder, under each setting.
- **The first sign-in press failed at once; the second worked** (2026-10-09,
  first sign-in after the fix that made Firebase start without its popup
  helper). The message was not recorded. Signing out and in again afterwards
  worked every time. Suspect the first press racing Firebase's start-up or the
  event listener; get the message next time it happens.
- **The sync-log error after the first sign-in -- explained, fixed 2026-10-12,
  not yet seen.** "Started editing without checking the cloud first" came from
  the resume check: coming back to the app, a pull took longer than the 8s the
  workspace is held read-only, so editing was let go while it still ran. The
  pull decided "nothing unsent here" *before* downloading, so anything typed in
  that window was overwritten when the copy landed. The pull now asks again
  just before writing (`editedDuringDownload` in `utils/syncOwing.js`): edited
  meanwhile, or a save waiting for that folder, and the edit stays. See
  section 0 for how to see it working.

## 3c. The phone notification's cover, zoomed in

Reported 2026-10-12 on "akkiro - let go": with the shade partly pulled down the
cover looks zoomed in; pulled fully down it shows whole. Sora wants the least
zoom possible with **no bands and no stretching** -- not the whole picture
fitted inside a square.

Known: 1,948 of 1,949 covers in the library are not square (1,523 are 1280x720
video thumbnails, 425 are 640x720). Android fills its media card with the
artwork and crops what does not fit; the card is short and wide when the shade
is partly down and taller when fully down, so a 16:9 cover loses its top and
bottom in the first and fits in the second. That alone is the least zoom
possible without bands, and the app cannot change the card's shape.

Tried and reverted the same day: sending a square made of the whole picture
with blurred bands (`squareLayout`). It removed the crop by adding exactly the
bands that were not wanted.

Next: two screenshots, shade partly and fully down, to measure whether Android
crops *more* than the short card needs (say to a square first, then to the
card). Only that would be the app's to fix.

## 4. Loose ends

- **Objectives outside the app: Android done, the desktop pop-ups owed.**
  Reported again 2026-10-28 ("I asked for that, not just an in-app timer").
  Android since 2026-10-28: running and ringing time objectives join the
  timer's own notification (utils/goalNotices.js), ranked with the clock
  timers, its buttons routed back by a `goal:<owner>:<taskId>` key
  (App.svelte, handleGoalAction), and its alarm playing "Time's up" with the
  app shut. **Owed: the Windows always-on-top pop-ups** (utils/clockPopups.js,
  ClockPopupWindows.svelte, popup/ClockPopup.svelte) are keyed to clock
  blocks and read the clock's device memory; an objective needs a pop-up kind
  of its own, fed from the folder rather than that memory. And **Linux has no
  pop-ups at all**, for timers either -- they are opened on the Windows app
  only; whether Tauri's always-on-top windows behave under KDE/XWayland has to
  be tried before they are switched on there.

- **Apply `storage.cors.json` to the production bucket.** Done for staging
  2026-10-28 (Cloud Shell, `gcloud storage buckets update
  gs://arial-staging.firebasestorage.app --cors-file=cors.json`), which with
  freshCopyUrl put the wallpaper into the phone's screenshots -- seen on the
  phone. Production needs the same for `gs://arial-473c1.firebasestorage.app`,
  before or with the next full release; until then the real app's
  screenshots lack a synced wallpaper and Export cannot put synced pictures
  inside the file (both fetch the picture, and the bucket refused).

- **Ctrl+Z after typing and then recolouring a block** undoes the typing
  first, not the colour (2026-10-12). Ctrl+Z now goes to the workspace when the
  caret is in a note with nothing of its own to undo, or left behind in a block
  that is no longer focused (`utils/undoShortcut.js`) -- which is what was
  reported. But with typing in the note's history, the note's undo still wins,
  whichever change was newer. Doing it properly means timestamping both
  histories and undoing the newer one; the Undo button has the opposite
  version of the same question.

- **The mouse pointer reappears while typing, in the desktop app.** It should
  hide on the first keystroke and stay hidden until the mouse moves. The likely
  cause is item 1: every keystroke in a note re-lays the whole document out, and
  a layout under the pointer is enough for the browser to decide the pointer is
  worth showing again. Untested, and worth re-checking after the editor's height
  is restructured rather than chased on its own. Coalescing the update handler
  did not touch the layout, so it will not have fixed this.

- **A rebuilt note still shows the wrong lines for a moment while its pictures
  load.** Since 2026-10-05 a block is only rebuilt when something changed it
  behind its back (`utils/blockVersions.js`), and a theme change or a ticked task
  rebuilds nothing -- so this is now an undo, a mode switch, a sync bringing
  the note in. On those, the editor puts the scroll back before the pictures
  have a height, so until they load the reader sees lines further down; the
  hold (`utils/scrollHold.js`) then puts them back exactly once the pictures
  arrive -- measured: 1200 -> "Line 23" for 600ms with deliberately slowed
  pictures, then back to "Line 16". Before the hold it ended at 1837, the wrong
  place, for good. The real fix is giving pictures their size before they
  load: store `width`/`height` on the image node when a picture is put in (the
  Image extension can carry attributes), and old notes fill theirs in on first
  load. That changes stored content and so syncs -- do it with item 2, pictures
  by reference, rather than on its own. Hiding the writing until the pictures
  load was considered and rejected: a blank flash on every rebuild is worse
  than a short wrong one on some.

- **Canvas pan and the column-list scroll are not remembered.** `scrollMemory.js`
  already has `modeSurfaceKey` for exactly this; only notes and text blocks are
  wired. ~30 minutes.
- **Snapshot limits** (10 copies or 8MB per folder) want revisiting once
  pictures are references — at that point ten copies costs less than one does
  now.
- **EB Garamond and Cormorant themes fall back to system serif** — the fonts
  were never bundled, unlike Inter.
- **The alarm and the timer only ring while the app is open on their folder.** It is a
  timer in the page (`AlarmRinger.svelte`), so it cannot ring with the app
  closed, with a phone that has put the WebView to sleep, or for a clock in a
  folder that is not open. Answering is per device (`utils/alarm.js` says why),
  so two open devices both ring and each needs stopping. A real alarm on Android
  is `AlarmManager.setAlarmClock` from a Capacitor plugin, handed the block's
  time whenever it is saved — and, per the reconcile rule, re-handed on every
  launch from the folders themselves rather than trusted from the last save.
  The desktop builds would want the same from Tauri. Not started.

## 4a. The notification, as far as it can go

The transport icons and the progress bar are done. What is **not** possible, so
nobody spends an afternoon on it:

- **The notification cannot be given a layout of ours.** A `MediaStyle`
  notification is drawn by the system, and from Android 13 the media control in
  the shade is built from the MediaSession rather than from anything the app
  posts. `setCustomContentView` is ignored there.
- **`setColor` does not stick either.** From Android 12 the colours are derived
  from the album art, which means the artwork *is* the theming.
- Dropping `MediaStyle` for custom `RemoteViews` would buy a layout and cost
  the lock-screen player, the Quick Settings media card, and Bluetooth, car and
  watch controls. Not worth it for a music app.

Still open, and cheap if ever wanted: **shuffle and repeat buttons**. The
wrinkle is that from Android 13 the system builds the buttons from the
session's `PlaybackState` custom actions rather than from the notification's
own actions, so it has to be done in both places to appear across versions.

## 4b. The test-release path, now that it exists

Shipped and working, but two things are worth deciding once rather than each
time:

- **The preview channel expires after 30 days** — the CLI's maximum. Deploying
  to the same channel again resets it. Nothing warns when it lapses; the URL
  simply stops working, which will look like a bug the first time.
- **Test builds accumulate on the releases page.** They are badged and never
  *Latest*, so they cost nothing but clutter. Worth deleting the ones between
  two full releases when the later full release goes out, or leaving them as a
  record — but pick one, rather than letting it be whatever happened.

## 4c. Turning the storage ceiling on

**Switched on in production on 2026-10-05.** The ceiling works through three
pieces and the middle one is a function: `storage/{uid}` counts the bytes,
`syncStorageFullClaim` puts `storageFull` on the token, and `storage.rules`
refuses an upload when it is true.

How it was done, in this order, and the order mattered:

1. **Every existing account put on a plan first**, by hand with
   `firebase database:set /sync/default/users/<uid>/plan`: the owner's on
   `owner`, the other five on `legacy` (5 GB, decided 2026-09-27). Doing this
   before the deploy is what kept anyone from being cut off -- two accounts
   already held more than `free`'s 100 MB (665 MB and 110 MB) and would have
   been refused uploads the moment counting started.
2. **The functions deployed** (Node 22), with `ARIAL_SMTP_PASS` set and the two
   Polar secrets set to placeholders until Polar goes live -- see section 6.
3. **`reconcileStorageUsage` force-run** from Cloud Scheduler straight after.
   It scanned 2,337 objects and corrected 4 accounts, 1.37 GB in all; every
   account came out `full: false`. The two accounts that have never synced
   have no record yet and are on `legacy` already.

New accounts start on `free` at 100 MB, which is the thing a price attaches
to.

The warning is already built and needs none of this: `storageAlerts.js` speaks
when the account's own record crosses into nearly-full and full, in the same
words the refusal will use. And `uploadAllowance.js` does the arithmetic on the
way *in*, so a picture that will not fit is refused at the moment it is chosen
rather than half a minute later — measured on staging at **thirty seconds**
from adding a picture to the app knowing it was over, which is the floor for a
ceiling enforced by counting what landed.

**The balance counts everything the account keeps now**, not just its
attachments. Asked for on 2026-09-27 — "I wanted the storage to count
everything that is synced in an account folder" — and it was a fair complaint:
the number was Cloud Storage objects alone, so an account could hold a hundred
megabytes of notes, every picture pasted into writing included, and read as
empty. "5 GB" meant 5 GB of attachments and an unspecified amount of
everything else.

`storage/{uid}` carries two components and their sum: `bytes` for Storage
objects, `noteBytes` for the folders, `total` for the ceiling to compare
against. They stay apart because different triggers maintain them and a single
number could not say which half had drifted. Per-folder sizes live in
`noteSizes/{uid}/{fileId}`, written on every sync write and removed with the
folder.

The weekly reconcile corrects both halves properly, and without downloading
every note in every account. Each recorded folder size carries that folder's
own `updatedAt` beside it, and the index — tiny and fixed-shape — carries the
same stamp. So the pass opens only folders never measured or measured before
their last change, and removes sizes for folders that no longer exist. A
folder nobody has touched since it was measured cannot have changed size, so
skipping it is free rather than optimistic. `foldersNeedingMeasure` and
`orphanSizes` decide that, and they are tested.

The client refuses a picture that will not fit **both** as an image block and
as one going into writing. The second measures the data URL rather than the
file, because that is what a picture in writing actually costs — about a third
more, which is what base64 does.

**A full account can get out of being full.** Reported 2026-09-27: deleting a
picture freed nothing and the account stayed stuck. Two reasonable halves made
a trap — a save uploads its attachments before it writes the folder, so a full
account fails the whole save on the first refused upload; and the sweep that
removes deleted blocks' uploads runs *after* a successful save. So the save
that would record a deletion was the save that could not succeed. When the
account is full and something has been deleted, the sweep now goes first.
Only when full: sweeping before a save that then fails would leave the cloud
copy pointing at uploads that are gone, which is the worse trade everywhere it
is not necessary.

**The figure on screen is instant, and the cloud's is still the truth.** Asked
for 2026-09-27. What is shown is the server's last word plus what this device
has done since, so it moves the moment a picture is added rather than half a
minute later — and every refusal is judged against that same figure, so a
second picture is measured against the room the first one took.

When the server's record arrives the estimate is thrown away and the new
number adopted whole. Before that, the two are compared: a disagreement beyond
a few kilobytes of JSON overhead goes into the **sync log** and the
**diagnostics**, with what was predicted, what was counted and the difference.
Disagreeing is not a fault — another device uploading, a sweep, the
punctuation around a picture all move the real number without this one
knowing. It is recorded because a guess nobody checks is a lie with a refresh
rate, and because a large one is the first sign the two halves have stopped
counting the same thing.

All of it can be exercised on staging without filling anything: put the
staging account's `plan` on `tiny` (1 MB, which exists for this) and one
photograph is enough.

## 7. Readable for a programmer

Asked 2026-10-13: "I can't read the code anymore 'cause it isn't mine
anymore" -- `App.svelte` alone is about 7,700 lines and the modes 1,400 to
2,000 each. Nobody reads a codebase that size top to bottom; a newcomer to a
team gets a map, people to ask, small changes to review and one area at a
time. These are that, for one person working with an assistant:

1. **A map** -- one page, "how Austavia works": the big pieces, where notes
   and music live (device, cloud), how sync decides, what happens when
   somebody pays, each part linking to the files it lives in. The biggest
   single help; to be written as a page Sora opens in a browser.
2. **One fix, one commit.** A commit that mixes four changes cannot be read;
   one that does one thing, with a body that says why, can. In force from
   2026-10-25.
3. **Reading sessions on request** -- "walk me through the Ctrl+Z fix": the
   real code, one feature, in plain words.
4. **The tests as the way in.** 98 test files, most written as sentences of
   what the app does; reading them says what the app does without reading
   how. The `src/utils/` modules are where the decisions live, short and
   commented. The map should point at both.
5. **`App.svelte` split, slowly.** Hard for anyone at this size. Not one big
   refactor -- that is how working code breaks -- but each time a feature in
   it is touched, its deciding part moves to a module (the rule above) and
   its markup to a component, so the file shrinks as work happens.

## 5. Not code

- **Cloud Functions are deployed** to production since 2026-10-05 (Node 22).
  `POLAR_WEBHOOK_SECRET` and `POLAR_ACCESS_TOKEN` there hold placeholders, so
  the webhook refuses every delivery until Polar goes live -- section 6, step 3.
- **Server-side version history** — the next rung of the sync ladder, and a
  plausible paid feature: it turns every future bug of the "my folder reverted"
  class from lost into restore.
- **Conflict copies** via version vectors, instead of silently picking a winner.
- **Monetisation**: the paywall's remaining half, then INPI classes 9 and 42.
  See section 6.

## 6. The paywall, and what is left of it

Agreed build order was: storage accounting, analytics, theme sync, **the
paywall**, Birthday Mode's unlock, then the theme gallery. The first four are
now written and tested. **Everything that is left is outside this repo**, in a
dashboard or behind a deploy — see [`POLAR.md`](POLAR.md), which is the running
order for it.

**The provider is Polar** (merchant of record, so EU digital VAT is theirs and
not ours). The account is connected; no product exists in it yet.

| | |
| --- | --- |
| Decide what a subscription means | `functions/entitlements.js` |
| Decide what Polar's words mean | `functions/polarAdapter.js` |
| Decide what a delivery changes | `functions/subscriptionRecord.js` |
| Receive a webhook | `polarWebhook` in `index.js` |
| Write the plan, the ceiling and the token claim | `functions/subscriptions.js` |
| Sweep for plans that should have lapsed | `sweepExpiredPlans`, daily |
| Send someone to a checkout carrying their uid | `src/utils/checkout.js` |
| An upgrade button | `RightControls.svelte`, under the usage bar |

**The uid survives the round trip — confirmed 2026-09-21.** This was the one
part with a real unknown in it: a checkout link cannot carry arbitrary metadata
in its URL, only `reference_id`, and Polar does not document which key that
lands under. It works, and `diagnostics/polar/unmatched` was never written at
all, so every event in a real checkout carries it.

**The whole path has now run against live Polar deliveries**, in the sandbox,
against `arial-staging`:

| Tried | Result |
| --- | --- |
| Buying it | `plan: "pro"` on the buyer's real uid, 5.3s after checkout, 10 GB ceiling applied with it |
| Cancelling | `status: "canceled"`, `plan` still `"pro"`, the October period intact |
| Refunding | `plan: "free"` and the 100 MB ceiling back, 0.5s after the refund |

**The refund now revokes at Polar — confirmed 2026-09-26.**
`refund-revoked`, `alreadyDone: false`, under two seconds after the refund.
The whole chain works: money back, plan to free, ceiling to 100 MB, and the
subscription ended at Polar so the customer can subscribe again.

It took six attempts, and none of them were the code. The value in
`POLAR_ACCESS_TOKEN` was the *webhook signing secret* — a `whsec_` where a
`polar_oat_` belonged, which a Bearer header rejects as malformed with the
same 401 as a wrong token. What found it was taking our function out of the
picture: curl with the real token returned 200 from the sandbox while the
stored secret returned 401 from the same endpoint, which is not a fact any
amount of reading the log could have produced.

Two things worth keeping from it. Setting the secret interactively mangled the
value four times on that machine — the first attempt stored it *twice* — so it
is set from a file now. And Polar's own 200 proved the scopes and the
environment were fine, which had been the leading theory twice.

**And the bounce is gone — confirmed 2026-09-26, 22:37.** The first working
revoke exposed a second fault: one second later a `subscription.updated`
carrying `status: canceled` and a period end a month away put the account back
on `pro`, and only a later `subscription.revoked` corrected it. Reading
`ends_at` first fixed it, and the deployed run proves it: after the refund,
`subscription.updated`, `subscription.canceled` and `subscription.revoked` all
arrived and every one of them read as no change. Nothing now depends on that
last delivery arriving.

Still owed, in order:

1. **The lapse, and a failed payment.** What is left of the unhappy half is the
   `past_due` grace window, which needs a card that fails, and
   `sweepExpiredPlans` itself — the net under a `subscription.revoked` that
   never arrives. Force-run the sweep from Cloud Scheduler rather than waiting
   for a period to end.

   Revoke was deliberately not tried by hand: it maps by event *name* rather
   than by reading a payload, the emulator suite covers it end to end, and it
   goes through the same `applyPlan` the refund just proved against live
   deliveries.
2. **Nothing ever asks Polar what it thinks.** `sweepExpiredPlans` recomputes
   absolutely, but it recomputes from *our own record* — so when the two sides
   disagree, nothing notices. That is not hypothetical: refunding an order on
   2026-09-21 left Polar saying the subscription was active and us saying the
   account was free, and the only reason it surfaced is that Polar refused a
   second checkout.

   The *cause* of that particular disagreement is fixed — a full refund now
   revokes the subscription at Polar, see `revokeAfterRefund` — but the fix is
   another event path, and an event path is only ever as right as the last
   event it heard. A real reconcile would list subscriptions from Polar's API
   and recompute from that, the way `reconcileStorageUsage` lists the bucket
   rather than trusting the running balance. The token for it already exists
   now (`POLAR_ACCESS_TOKEN`), so what is left is the listing, the paging and
   deciding what to do with a subscription Polar knows about and we do not.
3. **Going live**: the same steps against the real dashboard — product,
   checkout link (the committed one in `checkout.js`, not `.env.staging`), a
   **new** signing secret, a new endpoint — plus deploying the functions to
   production, which is still blocked by `ARIAL_SMTP_PASS`. See section 5 and
   `POLAR.md`.
4. **Prove the money arrives -- before telling anyone they can pay.** Raised
   2026-10-05: Polar could not say for certain that payouts will work for this
   account, and nothing so far has tested it. The sandbox runs prove only our
   side -- that a purchase, a cancellation and a refund change the plan
   correctly. Sandbox money is not real and never reaches a bank, so they
   cannot show the other half: Polar, as the seller, collecting the money and
   paying it out. That half can fail on its own -- identity or bank checks on
   the payout account, a review of the account after its first sales, a
   minimum or waiting period before a payout, a country or bank it does not
   pay out to -- and none of it involves the app, so it would only surface at
   the first real sale.

   So, straight after going live: **buy one month with your own card, keep it
   (a refund pays nothing out, so it proves nothing), and wait until the money
   is in the bank.** Note how long it took and what Polar asked for on the
   way. It costs one month's price less fees, which come back. Check the
   payout account is connected and verified in Polar's dashboard before that,
   so the test is of the payout itself and not of a setup step left undone.
5. **The portal's org slug.** `.env.staging` carries a *guessed*
   `VITE_POLAR_PORTAL_LINK` — `sandbox.polar.sh/austavia/portal`. It will 404
   until it is replaced with the real sandbox organisation slug, and the live
   one still has to be written into `checkout.js` before any real sale.
6. **Delete the sandbox access token when the sandbox run is finished.** It
   was pasted into a chat on 2026-09-26, which is fine for a token scoped to a
   sandbox organisation holding nothing but test data — and is exactly why it
   should not outlive the testing. The production one never gets handled that
   way: set with `functions:secrets:set`, read by nothing but the function.
7. **Birthday Mode's unlock** rewired onto `plan`.

What the subscriber sees is now built and unverified rather than missing: a
plan panel above the storage bar showing what they are on, when it renews, that
a payment failed and by when, and a Manage subscription link into Polar's
portal. Only the words and the states are tested — the panel itself needs a
signed-in staging session to look at, because it lives behind `authUser`.

Done: the product and the checkout link, the first functions deploy this repo
has ever had (to `arial-staging`), and a paid-for plan landing on a real
account and being taken off it again.

Three things noticed while building it, none blocking:

- **The upgrade button on the desktop app -- fixed 2026-10-12.** It was an
  ordinary `target="_blank"` link: on Linux it did nothing at all, on Windows
  it opened the checkout in a bare popup with no address bar. Both desktop
  builds now hand Polar's checkout and portal to the system browser
  (`utils/externalLinks.js`, `open_in_browser` in src-tauri, which only opens
  https pages on polar.sh). Checked in the Linux app: polar.sh opened in the
  browser, another site was refused. Not yet seen on Windows.
- **An event with no uid is recorded as unmatched even when we would have
  ignored it anyway.** `applyPolarEvent` looks for the account before it asks
  whether the event means anything, so a stray `order.created` that carries no
  metadata lands in `diagnostics/polar/unmatched` beside the ones that matter.
  Harmless, but it would make a diagnostic noisier than it should be. Checked
  after the first sandbox purchase on 2026-09-21: the node does not exist at
  all, so every delivery in a real checkout carried the metadata and there is
  nothing to tighten yet.
- **The webhook's end-to-end test found the one bug unit tests could not**: the
  delivery id becomes a database key, and a Realtime Database key cannot hold a
  dot. It threw, so the endpoint answered 500 and the provider would have
  retried for ever while nobody's plan changed. `eventKey` escapes it now.
