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
 *
 * Asked 2026-11-27 with the lab itself; design in
 * docs/superpowers/specs/2026-11-27-markdown-lab-design.md. Exits 1 if any
 * square is red. Not part of `npm test`, which stays fast and dependency-free.
 */
import { chromium } from 'playwright-core';

const args = process.argv.slice(2);
const opt = (name, fallback) => { const i = args.indexOf(name); return i >= 0 ? args[i + 1] : fallback; };
const url = `${opt('--url', 'http://localhost:5173')}/?lab=markdown`;
const keys = Number(opt('--keys', 0)) || 0;
const RULES = { 0: 'lab', 1: 'marker stayed', 2: 'wrong shape', 3: 'moved', 4: 'undo', 5: 'save', 6: 'caret', 7: 'refused changed' };

const browser = await chromium.launch({ executablePath: process.env.CHROMIUM || '/snap/bin/chromium', headless: true });
const page = await (await browser.newContext({ viewport: { width: 1400, height: 900 } })).newPage();
const errors = [];
page.on('pageerror', e => errors.push(e.message));
await page.goto(url);
await page.waitForFunction(() => window.__markdownLab, null, { timeout: 120000 });

const list = await page.evaluate(() => window.__markdownLab.run());
const reds = list.filter(r => !r.pass);
console.log(`${list.length - reds.length} of ${list.length} green`);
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

if (errors.length) console.log('\npage errors:', errors.slice(0, 5));
await browser.close();
process.exit(reds.length || differ || errors.length ? 1 : 0);
