/**
 * The markdown lab without a screen: drives ?lab=markdown in headless
 * Chromium against a running dev server and prints the red squares.
 *
 *   npm run lab:markdown                 every square, typed through the editor
 *   npm run lab:markdown -- --keys 20    and 20 sampled squares typed with real
 *                                        key presses (every "after a picture"
 *                                        square among them), reporting any that
 *                                        come out differently from the first way
 *   --url http://localhost:5174          another server (default :5173)
 *   --legacy                             also: old notes stored as markdown,
 *                                        pasted markdown and copying, against
 *                                        test/fixtures/legacyMarkdown.json
 *   --legacy --record                    write what they give now as expected
 *   --lines                              also: the line editor's checks (marks at
 *                                        their line's size, a 1000-line note's time)
 *   --lines-only                         only those
 *
 * Asked 2026-11-27 with the lab itself; design in
 * docs/superpowers/specs/2026-11-27-markdown-lab-design.md. Exits 1 if any
 * square is red. Not part of `npm test`, which stays fast and dependency-free.
 */
import { chromium } from 'playwright-core';
import { readFileSync, writeFileSync } from 'node:fs';

const args = process.argv.slice(2);
const opt = (name, fallback) => { const i = args.indexOf(name); return i >= 0 ? args[i + 1] : fallback; };
const url = `${opt('--url', 'http://localhost:5173')}/?lab=markdown`;
const keys = Number(opt('--keys', 0)) || 0;
const RULES = { 0: 'lab', 1: 'marker stayed', 2: 'wrong shape', 3: 'moved', 4: 'undo', 5: 'save', 6: 'caret', 7: 'refused changed', 8: 'mark size', 9: 'numbers' };

const browser = await chromium.launch({ executablePath: process.env.CHROMIUM || '/snap/bin/chromium', headless: true });
const page = await (await browser.newContext({ viewport: { width: 1400, height: 900 } })).newPage();
const errors = [];
page.on('pageerror', e => errors.push(e.message));
await page.goto(url);
await page.waitForFunction(() => window.__markdownLab, null, { timeout: 120000 });

const linesOnly = args.includes('--lines-only');
const list = linesOnly ? [] : await page.evaluate(() => window.__markdownLab.run());
const reds = list.filter(r => !r.pass);
if (!linesOnly) console.log(`${list.length - reds.length} of ${list.length} green`);
for (const r of reds) {
  for (const b of r.broken) console.log(`  ${r.place} · ${r.marker} · rule ${b.rule} (${RULES[b.rule]}): ${b.found}`);
}

let differ = 0;
if (keys) {
  const picture = list.filter(r => r.place === 'afterPicture');
  const rest = list.filter(r => r.place !== 'afterPicture').sort(() => Math.random() - 0.5);
  const sample = [...picture, ...rest].slice(0, Math.max(keys, picture.length));
  console.log(`\nreal key presses, ${sample.length} squares:`);
  for (const s of sample) {
    const pending = page.evaluate(([p, m]) => window.__markdownLab.runWithKeys(p, m), [s.place, s.marker]);
    await page.waitForFunction(() => window.__markdownLab.ready === true);
    await page.keyboard.type(s.typed);
    await page.evaluate(() => window.__markdownLab.typed());
    const r = await pending;
    const same = r.pass === s.pass && JSON.stringify(r.broken.map(b => b.rule)) === JSON.stringify(s.broken.map(b => b.rule));
    if (!same) {
      differ += 1;
      console.log(`  ${s.place} · ${s.marker}: keys ${r.pass ? 'hold' : 'break'} (${r.broken.map(b => `rule ${b.rule}: ${b.found}`).join('; ') || '-'}), text input ${s.pass ? 'holds' : 'breaks'}`);
    }
  }
  console.log(differ ? `${differ} differ` : 'all the same as the text-input path');
}

let legacyDiffers = 0;
if (args.includes('--legacy')) {
  const path = new URL('../test/fixtures/legacyMarkdown.json', import.meta.url);
  const fixtures = JSON.parse(readFileSync(path, 'utf8'));
  const got = await page.evaluate(f => window.__markdownLab.legacy(f), fixtures);
  if (args.includes('--record')) {
    for (const kind of ['notes', 'pastes', 'copies']) for (const item of fixtures[kind]) item.expected = got[kind][item.id];
    writeFileSync(path, JSON.stringify(fixtures, null, 2) + '\n');
    console.log('\nlegacy: recorded');
  } else {
    console.log('\nold notes, pastes and copies:');
    for (const kind of ['notes', 'pastes', 'copies']) {
      for (const item of fixtures[kind]) {
        if (got[kind][item.id] === item.expected) continue;
        legacyDiffers += 1;
        console.log(`  ${kind} · ${item.id}\n    was ${JSON.stringify(item.expected)}\n    now ${JSON.stringify(got[kind][item.id])}`);
      }
    }
    console.log(legacyDiffers ? `${legacyDiffers} differ` : 'all as recorded');
    console.log('\nan arrow remembers whether it is open, in the note:');
    for (const problem of got.arrow) console.log(`  ${problem}`);
    console.log(got.arrow.length ? `${got.arrow.length} problems` : 'holds');
    legacyDiffers += got.arrow.length;
    console.log('\nwriting on straight after a shortcut is its own undo step:');
    for (const problem of got.undoAfterWord) console.log(`  ${problem}`);
    console.log(got.undoAfterWord.length ? `${got.undoAfterWord.length} problems` : 'holds');
    legacyDiffers += got.undoAfterWord.length;
    console.log('\nopening an old markdown note is not an edit:');
    for (const problem of got.openQuietly) console.log(`  ${problem}`);
    console.log(got.openQuietly.length ? `${got.openQuietly.length} problems` : 'holds');
    legacyDiffers += got.openQuietly.length;
  }
}

let linesBroken = 0;
if (linesOnly || args.includes('--lines')) {
  const { sizes, time, editor } = await page.evaluate(() => window.__markdownLab.lines.check());
  console.log(`\nlines: ${sizes.marks - sizes.broken.length} of ${sizes.marks} marks at their line's size`);
  for (const b of sizes.broken) console.log(`  ${b}`);
  console.log(`  ${time.lines} lines: converted in ${time.convert} ms, opened in ${time.open} ms, drawn in ${time.firstFrame} ms`);
  const editorProblems = Object.entries(editor).flatMap(([check, list]) => list.map(p => `${check}: ${p}`));
  console.log(editorProblems.length ? `  in the editor: ${editorProblems.length} problems` : '  in the editor: opening, saving, declining, pasting and undo hold');
  for (const p of editorProblems) console.log(`    ${p}`);
  linesBroken = sizes.broken.length + editorProblems.length;
}

if (errors.length) console.log('\npage errors:', errors.slice(0, 5));
await browser.close();
process.exit(reds.length || differ || legacyDiffers || linesBroken || errors.length ? 1 : 0);
