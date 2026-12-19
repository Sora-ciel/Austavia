/**
 * "Pictures from the web: keep a copy" -- shown from our copy (the default)
 * or from the site's link (asked 2026-12-19; utils/webPictures.js). How this
 * device shows them: both the link and the copy are kept and synced either
 * way, so this stays on the device (test/deviceOnlyState.test.js).
 */
import { writable } from 'svelte/store';
import { KEEP_COPY_DEFAULT } from './webPictures.js';

const KEY = 'austavia.webPictures.keepCopy';

function read() {
  try {
    const value = localStorage.getItem(KEY);
    return value === null ? KEEP_COPY_DEFAULT : value === 'true';
  } catch {
    return KEEP_COPY_DEFAULT;
  }
}

export const keepWebCopy = writable(read());
keepWebCopy.subscribe(value => {
  try { localStorage.setItem(KEY, String(value)); } catch { /* not remembered here */ }
});

let current = read();
keepWebCopy.subscribe(value => { current = value; });
/** The setting now, for what is not a component (the editor's pictures). */
export const keepingWebCopy = () => current;
