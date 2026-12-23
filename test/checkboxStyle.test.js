import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

// Reported 2026-10-28: "in Single Note mode the checkmark squares don't work."
// They worked; they could not be seen. Checkboxes were drawn in the scrollbar's
// colour (--sb-thumb), and Single Note fades its scrollbar out by setting that
// to transparent whenever nobody is scrolling. A checkbox is a mark beside
// writing, so it takes the writing's colour -- CLAUDE.md's pairing -- and never
// a variable something else is allowed to fade.

const css = readFileSync(new URL('../src/app.css', import.meta.url), 'utf8');
const checkboxRules = [...css.matchAll(/input\[type="checkbox"\][^{]*\{[^}]*\}/g)].map(m => m[0]);

test('a checkbox in a note can always be seen: it does not borrow the scrollbar\'s fading colour', () => {
  assert.ok(checkboxRules.length >= 3);
  for (const rule of checkboxRules) assert.doesNotMatch(rule, /--sb-thumb|--sb-track/, rule.split('{')[0]);
});

test('a checkbox is drawn in the colour of the writing beside it', () => {
  const box = checkboxRules.find(rule => /appearance:\s*none/.test(rule));
  assert.match(box, /border:[^;]*currentColor/);
});

// Asked 2026-12-23: "all checkboxes i want them to follow the theme text
// colors not be white." A browser gives a form field its own colour
// (fieldtext, white under a dark scheme) rather than the writing's, so
// currentColor above meant white beside brown writing until the box was told
// to take its colour from what it sits in.
test('a checkbox takes the colour of the writing around it, not the browser\'s field colour', () => {
  const box = checkboxRules.find(rule => /appearance:\s*none/.test(rule));
  assert.match(box, /(^|[;{\s])color:\s*inherit/);
});
