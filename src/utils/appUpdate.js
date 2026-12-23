/**
 * A newer Austavia, shown in Settings, with the right file for this device.
 *
 * ## What was asked for
 *
 * 2026-12-17: "Add in app a space where you can click to update for the
 * device's version of the app: apk for android, for packages on pc the right
 * one that was used for the install, or just a good refresh for the site if
 * there's an update. Have it work automatically and have the right link every
 * update, so that it's a work I only do once."
 *
 * 2026-12-19: no notice -- "I want people to know that they can just not
 * update. But if they come to settings I want it to show at the place that
 * there's new versions, and the number of the version."
 *
 * ## How it stays right with no work at a release
 *
 * Every build writes `version.json` beside the app (vite.config.js), so the
 * live site always says which version it is -- deploying the site at a full
 * release is what announces it. The apps read it from austavia.app when
 * Settings opens. The button opens the newest file of this device's kind,
 * under the fixed names every full release already uploads for austavia.com's
 * download buttons (RELEASE.md, step 6); the site is simply loaded again.
 *
 * Only the real app is offered anything: a staging, preview or local build
 * is not the version anybody should be told to move to.
 *
 * This decides; Settings (RightControls.svelte) shows it and acts.
 * Tests: test/appUpdate.test.js.
 */

export const VERSION_URL = 'https://austavia.app/version.json';
const DOWNLOADS = 'https://github.com/Sora-ciel/Austavia/releases/latest/download/';
const FILES = {
  android: 'Austavia.apk',
  linux: 'Austavia_amd64.deb',
  windows: 'Austavia_x64-setup.exe'
};

function parts(version) {
  const match = /^(\d+)\.(\d+)\.(\d+)$/.exec(String(version || '').trim());
  return match ? match.slice(1).map(Number) : null;
}

/** Whether `latest` is a later version than `current`. False for anything unreadable. */
export function isNewer(current, latest) {
  const a = parts(current);
  const b = parts(latest);
  if (!a || !b) return false;
  for (let i = 0; i < 3; i++) {
    if (b[i] !== a[i]) return b[i] > a[i];
  }
  return false;
}

/** What this is installed as: 'android', 'linux', 'windows' or 'web'. */
export function updatePlatform({ capacitor = '', isDesktop = false, userAgent = '' } = {}) {
  if (capacitor === 'android') return 'android';
  if (isDesktop && /Windows/i.test(userAgent)) return 'windows';
  if (isDesktop && /Linux/i.test(userAgent) && !/Android/i.test(userAgent)) return 'linux';
  return 'web';
}

/** What the button does: open a file to download, or load the site again. */
export function updateAction(platform) {
  if (FILES[platform]) return { kind: 'download', url: DOWNLOADS + FILES[platform] };
  return { kind: 'reload' };
}

/** The newer version the file names, for the real app only, or null. */
export function latestFrom(file, { current = '', channel = 'production' } = {}) {
  if (channel !== 'production') return null;
  const latest = typeof file?.version === 'string' ? file.version.trim() : '';
  return isNewer(current, latest) ? latest : null;
}

/** Austavia's own release files on GitHub, which the desktop app may open in the browser. */
export function isUpdateDownloadUrl(url) {
  let parsed;
  try {
    parsed = new URL(url);
  } catch {
    return false;
  }
  return parsed.protocol === 'https:'
    && !parsed.username && !parsed.password
    && parsed.hostname.toLowerCase() === 'github.com'
    && parsed.pathname.startsWith('/Sora-ciel/Austavia/releases/');
}

/** Reads the live site's version file; null when it cannot be had (offline, say). */
export async function fetchLatest({ fetch: get = globalThis.fetch, current, channel } = {}) {
  if (channel !== 'production' || typeof get !== 'function') return null;
  try {
    const response = await get(VERSION_URL, { cache: 'no-store' });
    if (!response?.ok) return null;
    return latestFrom(await response.json(), { current, channel });
  } catch {
    return null;
  }
}
