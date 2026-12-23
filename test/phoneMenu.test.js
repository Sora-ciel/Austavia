import { test } from 'node:test';
import assert from 'node:assert/strict';

import { phoneMenuTiles, phoneMenuSections, MORE_ACTIONS } from '../src/utils/phoneMenu.js';

// Asked 2026-12-23, and wanted -- not an accident: "let's redesign the menu
// for phones too. i guess for pc it's alright for the buttons to be like that
// longer but on phone it's honestly long and hard to use well." Agreed the
// same day (docs/superpowers/specs/2026-12-23-settings-and-phone-menu-design.md):
// undo and redo at the top, adding a block as a grid of tiles, the rare
// things one tap away.

const ALL = ['text', 'image', 'music', 'embed', 'task', 'clock', 'nest', 'page', 'calendar'];

test('every block the mode can add is a tile, in the order they are reached for', () => {
  const tiles = phoneMenuTiles(ALL);
  assert.deepEqual(tiles.map(t => t.type), ['text', 'image', 'task', 'calendar', 'clock', 'music', 'page', 'nest', 'embed']);
});

test('a tile has a short name that fits under its icon', () => {
  for (const tile of phoneMenuTiles(ALL)) assert.ok(tile.label.length <= 8, tile.label);
  assert.equal(phoneMenuTiles(['image'])[0].label, 'Picture');
  assert.equal(phoneMenuTiles(['task'])[0].label, 'Tasks');
});

test('a mode only offers the tiles of the blocks it can add', () => {
  assert.deepEqual(phoneMenuTiles(['task']).map(t => t.type), ['task']);
});

test('a block this build has no short name for still gets a tile', () => {
  const tiles = phoneMenuTiles(['text', 'sketch'], type => `The ${type}`);
  assert.deepEqual(tiles.map(t => t.label), ['Text', 'The sketch']);
});

test('Clear sits behind More, away from the taps made every day', () => {
  assert.deepEqual(MORE_ACTIONS, ['export', 'import', 'clear']);
  const sections = phoneMenuSections(['mode', 'addBlock', 'moveBlock', 'clear', 'export', 'import', 'undo', 'redo', 'fileName', 'bg']);
  assert.deepEqual(sections, ['history', 'add', 'background', 'move', 'more']);
});

test('the background and moving a block show only where the mode has them', () => {
  assert.deepEqual(phoneMenuSections(['mode', 'addBlock', 'clear', 'export', 'import', 'undo', 'redo', 'fileName']), ['history', 'add', 'more']);
});
