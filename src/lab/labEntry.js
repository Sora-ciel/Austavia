/**
 * What the markdown lab's row in Advanced settings says, and where it goes.
 *
 * The words live here, with the lab, and AdvancedSettingsPage loads this only
 * in staging and dev builds. Written in the page itself they stayed in
 * production builds even behind the build-time condition -- Svelte keeps a
 * block's HTML -- which scripts/checkNoLab.mjs caught (2026-11-27).
 */
export const LAB_ENTRY = {
  section: 'Staging',
  title: 'Markdown lab',
  note: 'Every markdown marker typed into every place, checked',
  search: '?lab=markdown'
};
