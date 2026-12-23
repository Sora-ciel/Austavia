/**
 * The Menu on a phone: what is in it, and in what order.
 *
 * Asked 2026-12-23: "on phone it's honestly long and hard to use well" -- a
 * computer keeps its long buttons. Agreed design:
 * docs/superpowers/specs/2026-12-23-settings-and-phone-menu-design.md.
 *
 *   [undo][redo]  folder name
 *   ADD  tiles, four a row
 *   Background          where the mode has one
 *   Move the block      where the mode has it
 *   More: Export, Import, Clear -- rare, and Clear away from daily taps
 *
 * This decides; LeftControls.svelte draws it. Tests: test/phoneMenu.test.js.
 */

/** The order blocks are reached for, and the short name that fits under a tile's icon. */
const TILES = [
  ['text', 'Text'],
  ['image', 'Picture'],
  ['task', 'Tasks'],
  ['calendar', 'Calendar'],
  ['clock', 'Clock'],
  ['music', 'Music'],
  ['page', 'Page'],
  ['nest', 'Nest'],
  ['embed', 'Embed']
];

export const MORE_ACTIONS = ['export', 'import', 'clear'];

/** The tiles for the block types a mode can add; a type with no short name keeps the name it is given. */
export function phoneMenuTiles(types = [], labelOf = type => type) {
  const offered = new Set(types);
  const known = TILES.filter(([type]) => offered.has(type)).map(([type, label]) => ({ type, label }));
  const others = types
    .filter(type => !TILES.some(([t]) => t === type))
    .map(type => ({ type, label: labelOf(type) }));
  return [...known, ...others];
}

/** Which parts of the menu show, from the controls the mode has. */
export function phoneMenuSections(present = []) {
  const has = id => present.includes(id);
  return [
    'history',
    ...(has('addBlock') ? ['add'] : []),
    ...(has('bg') ? ['background'] : []),
    ...(has('moveBlock') ? ['move'] : []),
    'more'
  ];
}
