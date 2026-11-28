/**
 * How many of a folder export's notes the line editor could open
 * (the line model, Task 3; docs/superpowers/plans/2026-11-28-line-model.md).
 *
 *   npm run lines:corpus -- <export.json> [--url http://localhost:5173]
 *
 * Each note is read by the real editor in the markdown lab (a dev or staging
 * server must be running), then round-tripped into lines and back in Node
 * (utils/noteLines.js). Prints counts and the reasons notes decline -- never
 * any of a note's writing, and writes nothing: an export is somebody's notes.
 */
import { chromium } from 'playwright-core';
import { readFileSync } from 'node:fs';
import { roundTrip } from '../src/utils/noteLines.js';

const args = process.argv.slice(2);
const file = args.find(a => !a.startsWith('--') && args[args.indexOf(a) - 1] !== '--url');
const urlAt = args.indexOf('--url');
const url = `${urlAt >= 0 ? args[urlAt + 1] : 'http://localhost:5173'}/?lab=markdown`;
if (!file) {
  console.error('usage: npm run lines:corpus -- <export.json>');
  process.exit(2);
}

const NOTE_TYPES = new Set(['text', 'cleantext', 'page', 'nest']);
const notes = [];
for (const folder of JSON.parse(readFileSync(file, 'utf8')).folders || []) {
  for (const block of folder.blocks || []) {
    if (NOTE_TYPES.has(block.type) && typeof block.content === 'string' && block.content) notes.push({ type: block.type, content: block.content });
  }
}

const browser = await chromium.launch({ executablePath: process.env.CHROMIUM || '/snap/bin/chromium', headless: true });
const page = await (await browser.newContext()).newPage();
await page.goto(url);
await page.waitForFunction(() => window.__markdownLab?.parse, null, { timeout: 120000 });

const declined = new Map();
let converted = 0;
const started = Date.now();
for (const note of notes) {
  const nested = await page.evaluate(content => window.__markdownLab.parse(content), note.content);
  const r = roundTrip(nested);
  if (r.ok) converted += 1;
  else declined.set(r.why, (declined.get(r.why) || 0) + 1);
}
await browser.close();

console.log(`${notes.length} notes: ${converted} open as lines, ${notes.length - converted} decline (${Date.now() - started} ms)`);
for (const [why, count] of [...declined].sort((a, b) => b[1] - a[1])) console.log(`  ${count} × ${why}`);
process.exit(converted === notes.length ? 0 : 1);
