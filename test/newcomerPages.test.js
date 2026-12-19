import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';

import { NEWCOMER_PAGES, pagesAfter } from '../src/utils/newcomerPages.js';
import { MODE_DEFINITIONS } from '../src/Modes/modeRegistry.js';

// Asked 2026-12-17, and wanted -- not an accident: "Newcomer folder should
// instead be a pop up page for newcomers. It should be a page that spans the
// width of mode. On the right bottom corner, users will be able to skip or
// next to go to the next information page. It will have multiple
// categories: modes, layout settings, themes etc. The page won't make it
// impossible to change to a mode or open settings. In the mode case it would
// show the default folder. And in the settings case the page won't change.
// Newcomers will be able to access the newcomer page in the same place it is
// in settings and it will be one of the first things said in the
// introduction. And the text and screens of explanation that we use already
// will be used for the newcomer page." Then 2026-12-19: "if you change mode
// it would basically remove the pop up and show you to your folders".

const open = { open: true, index: 0 };
const last = NEWCOMER_PAGES.length - 1;

test('Next goes to the next information page', () => {
  assert.deepEqual(pagesAfter(open, 'next'), { open: true, index: 1 });
});

test('on the last page, Next is Done and closes the pages', () => {
  assert.equal(pagesAfter({ open: true, index: last }, 'next').open, false);
});

test('Skip closes the pages', () => {
  assert.equal(pagesAfter({ open: true, index: 3 }, 'skip').open, false);
});

test('changing mode takes the pages away and shows the folder', () => {
  assert.equal(pagesAfter({ open: true, index: 3 }, 'mode').open, false);
});

test('opening Settings leaves the pages as they are', () => {
  assert.deepEqual(pagesAfter({ open: true, index: 3 }, 'settings'), { open: true, index: 3 });
});

test('opened again from Settings, they start from the first page', () => {
  assert.deepEqual(pagesAfter({ open: false, index: 5 }, 'open'), { open: true, index: 0 });
});

test('the first page says where to find the pages again', () => {
  assert.match(NEWCOMER_PAGES[0].html, /Settings/);
  assert.match(NEWCOMER_PAGES[0].html, /Newcomer pages/);
});

test('there is a page about every mode there is, so a new mode is not forgotten', () => {
  const titles = NEWCOMER_PAGES.map(page => page.title);
  for (const mode of Object.values(MODE_DEFINITIONS)) {
    assert.ok(titles.includes(mode.label), `a page for ${mode.label}`);
  }
});

test('the pages cover modes, layout settings and themes, with the screens already made', () => {
  const titles = NEWCOMER_PAGES.map(page => page.title).join(' | ');
  assert.match(titles, /Modes/);
  assert.match(titles, /On a phone/);
  assert.match(titles, /Themes/);
  const all = NEWCOMER_PAGES.map(page => page.html).join('');
  const screens = [...all.matchAll(/src="\/guide\/([^"]+)"/g)].map(m => m[1]);
  assert.ok(screens.length >= 10, 'a screen for each mode and panel');
  for (const name of screens) assert.ok(existsSync(new URL(`../public/guide/${name}`, import.meta.url)), `public/guide/${name}`);
  assert.match(all, /custom theme/i, 'it shows how to make a theme of your own');
});
