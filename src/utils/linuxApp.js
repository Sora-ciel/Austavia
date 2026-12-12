/**
 * Whether this is the Linux desktop app: Tauri on WebKitGTK.
 *
 * The one place it is decided. The music player serves audio from a local
 * server there (utils/audioAddress.js), and picture blocks keep a layer of
 * their own there, so pictures do not flash out while scrolling a Canvas full
 * of them -- a WebKitGTK fault Windows and the phone never had (asked
 * 2026-12-12; PENDING 3b; main.js marks the page, BlockShell acts on it).
 */
export function isLinuxApp({ isTauri = false, userAgent = '' } = {}) {
  return Boolean(isTauri) && /Linux/i.test(userAgent) && !/Android/i.test(userAgent);
}

/** The same, for this page. */
export function runningAsLinuxApp() {
  return isLinuxApp({
    isTauri: typeof window !== 'undefined' && !!(window.__TAURI_INTERNALS__ || window.__TAURI__),
    userAgent: typeof navigator !== 'undefined' ? navigator.userAgent : ''
  });
}
