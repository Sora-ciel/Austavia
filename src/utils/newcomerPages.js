/**
 * The newcomer pages: the guide to Austavia, one subject at a time, over the
 * mode.
 *
 * Asked 2026-12-17: "Newcomer folder should instead be a pop up page for
 * newcomers ... a page that spans the width of mode. On the right bottom
 * corner, users will be able to skip or next to go to the next information
 * page. It will have multiple categories: modes, layout settings, themes etc.
 * The page won't make it impossible to change to a mode or open settings ...
 * Newcomers will be able to access the newcomer page in the same place it is
 * in settings and it will be one of the first things said in the
 * introduction. And the text and screens of explanation that we use already
 * will be used." 2026-12-19: changing mode "would basically remove the pop up
 * and show you to your folders".
 *
 * The writing and screens are the guide's, which was one long block in the
 * newcomer folder (asked 2026-11-22) and is now these pages; the folder keeps
 * its things to try (utils/newcomerFolder.js). The design is
 * docs/superpowers/specs/2026-12-19-newcomer-pages-design.md.
 *
 * `pagesAfter` decides what each press does; NewcomerPages.svelte draws them
 * and App.svelte opens and closes them. Tests: test/newcomerPages.test.js.
 */

const p = text => `<p>${text}</p>`;
const list = items => `<ul>${items.map(item => `<li><p>${item}</p></li>`).join('')}</ul>`;
// A screen of the app, bundled with it (public/guide/, scripts/guideShots.mjs):
// the same on every device, offline, and no one's storage.
const screen = (name, alt) => `<p><img src="/guide/${name}.webp" alt="${alt}"></p>`;

export const NEWCOMER_PAGES = [
  {
    id: 'welcome',
    title: 'Welcome to Austavia',
    html: p('Austavia keeps your notes, tasks, plans, habits and music together, in <strong>folders</strong>. Everything in a folder is a <strong>block</strong>: writing, a task list, a calendar, a clock. A <strong>mode</strong> is a way of looking at the same blocks -- switch modes and nothing moves or disappears, it is only shown differently.')
      + p('These pages are always in <strong>Settings &gt; Newcomer pages</strong>. Press <strong>Skip</strong> to close them whenever you like, or change mode to go straight to your folder.')
      + screen('pc-default', 'Canvas')
  },
  {
    id: 'blocks',
    title: 'Adding blocks',
    html: p('Press <strong>Add block</strong> at the top (<strong>Menu</strong> at the bottom on a phone) and pick one: writing, a picture, music, a web page, a clock and alarm, a calendar, a task list, a nest of other folders, or a page.')
      + screen('pc-add-block', 'The Add block list')
  },
  {
    id: 'modes',
    title: 'Modes',
    html: p('The first button at the top shows the mode you are in; press it to change. On a phone it is <strong>Mode</strong>, at the bottom. The next pages show each one.')
      + screen('pc-mode-picker', 'The list of modes')
  },
  {
    id: 'canvas',
    title: 'Canvas',
    html: p('A board with room for everything. Drag a block by its top bar to move it and by its corner to size it; right-click it (hold it on a phone) for its menu. Ctrl + scroll zooms; right-click and drag the empty board to move around.')
      + screen('pc-default', 'Canvas')
  },
  {
    id: 'simple',
    title: 'Simple Note',
    html: p('The same blocks in tidy columns, to read and write without arranging anything.')
      + screen('pc-simple', 'Simple Note')
  },
  {
    id: 'single',
    title: 'Single Note',
    html: p('One piece of writing at a time, full screen. Every text block is a tab; press the note\'s name to find another.')
      + screen('pc-single', 'Single Note')
  },
  {
    id: 'page',
    title: 'Page',
    html: p('A document. Click below the last line to write, or type <strong>/</strong> for a block of any kind. The pencil turns on edit mode: move a block by its dot, put two side by side, size pictures.')
      + screen('pc-page', 'Page')
  },
  {
    id: 'task',
    title: 'Task',
    html: p('The folder\'s task lists, To Do and Done. Tick a task to finish it, double-click it to change it, and right-click it (hold on a phone) to give it an objective: a time to spend, or a number of times.')
      + screen('pc-task', 'Task')
  },
  {
    id: 'calendar',
    title: 'Calendar',
    html: p('Your plans a day at a time, or seven. Click an empty hour to plan something, drag it to move it, and set it to repeat. On a phone, pinch to make the hours taller.')
      + screen('pc-calendar', 'Calendar')
  },
  {
    id: 'habit',
    title: 'Habit Tracker',
    html: p('Tap a day to mark it done, again for missed, again for skipped. The flame counts the days in a row.')
      + screen('pc-habit', 'Habit Tracker')
  },
  {
    id: 'playlist',
    title: 'Playlist',
    html: p('Music kept on this device. Press <strong>Add music</strong> to bring in files; a music block plays them in any mode.')
      + screen('pc-playlist', 'Playlist')
  },
  {
    id: 'phone',
    title: 'On a phone',
    html: p('The bar at the bottom holds everything: <strong>Mode</strong>, <strong>Menu</strong>, the camera and the settings. In Page mode the pencil is there too.')
      + screen('phone-page', 'Austavia on a phone')
  },
  {
    id: 'folders',
    title: 'Folders, and your devices',
    html: p('<strong>Settings</strong> (the gear) holds your folders under <strong>Saved Files</strong>: make a new one, open one, or move one to the Bin, where it waits before it goes. <strong>Sign in with Google</strong> and every folder syncs between your computer and your phone by itself.')
      + screen('pc-settings', 'Settings, with Saved Files and Cloud')
  },
  {
    id: 'themes',
    title: 'Themes',
    html: p('Further down in Settings, <strong>Style presets</strong> changes how the whole app looks with one press. <strong>Blocks match theme</strong> paints the blocks in the theme\'s colours too, in this folder or in all of them.')
      + screen('pc-themes', 'Style presets')
      + p('<strong>Create custom theme</strong> makes your own: the colours of the bars, the panels and the blocks, their borders, corners and shadows. Save it, and it is in the list with the others -- and on your other devices.')
      + screen('pc-custom-theme', 'The theme builder')
  },
  {
    id: 'more',
    title: 'And',
    html: list([
      'The <strong>camera</strong> button saves a picture of the whole mode you are in, and copies it.',
      'Undo and Redo are at the top, or Ctrl + Z and Ctrl + Shift + Z.',
      'The folder <strong>Welcome to Austavia</strong> is yours to try things in: change it, rename it or throw it away.',
      'These pages are in <strong>Settings &gt; Newcomer pages</strong> whenever you want them again.'
    ])
  }
];

/**
 * The pages after something happened: `next`, `skip`, `mode` (the mode was
 * changed), `settings` (Settings was opened) or `open` (from Settings).
 * `state` is { open, index }.
 */
export function pagesAfter(state, event, count = NEWCOMER_PAGES.length) {
  const now = { open: Boolean(state?.open), index: Math.max(0, Number(state?.index) || 0) };
  switch (event) {
    case 'open': return { open: true, index: 0 };
    case 'next': return now.index + 1 >= count ? { open: false, index: 0 } : { open: true, index: now.index + 1 };
    case 'skip':
    case 'mode': return { open: false, index: 0 };
    default: return now;
  }
}
