/**
 * Which desktop app this is, and the way into it.
 *
 * Two shells hold the same web app on a computer: Tauri on Windows, Electron
 * on Linux (moved 2026-12-23 because WebKitGTK flashed pictures -- PENDING
 * 3b; design: docs/superpowers/specs/2026-12-23-linux-electron-design.md).
 * This is the one place the page tells them apart. Anything that means "the
 * desktop app" asks `isDesktopApp()`; a call into the app goes through
 * `invokeDesktop`, and what the app says comes through `listenDesktop`, with
 * the same command and event names in both shells (src-tauri, electron/).
 *
 * What only Tauri has stays Tauri's and asks `desktopShell() === 'tauri'`:
 * the Windows pop-up windows, and WebKitGTK's own workarounds.
 *
 * Tests: test/desktopShell.test.js.
 */

/** 'tauri', 'electron', or null for a browser tab or the phone. */
export function desktopShellOf(win) {
  if (!win) return null;
  if (win.__TAURI_INTERNALS__ || win.__TAURI__) return 'tauri';
  if (win.austaviaDesktop?.shell === 'electron') return 'electron';
  return null;
}

const here = () => (typeof window !== 'undefined' ? window : null);

export function desktopShell() {
  return desktopShellOf(here());
}

export function isDesktopApp() {
  return desktopShell() !== null;
}

export async function invokeDesktopIn(win, command, args = {}, options) {
  const shell = desktopShellOf(win);
  if (shell === 'tauri') {
    const { invoke } = await import('@tauri-apps/api/core');
    return invoke(command, args, options);
  }
  if (shell === 'electron') return win.austaviaDesktop.invoke(command, args);
  throw new Error(`Not in the desktop app: ${command}`);
}

/** Calls the desktop app; refused outside it. */
export function invokeDesktop(command, args, options) {
  return invokeDesktopIn(here(), command, args, options);
}

/** Hears an event from the desktop app, as its payload. Resolves to a function that stops it. */
export async function listenDesktopIn(win, name, handler) {
  const shell = desktopShellOf(win);
  if (shell === 'tauri') {
    const { listen } = await import('@tauri-apps/api/event');
    return listen(name, event => handler(event.payload));
  }
  if (shell === 'electron') return win.austaviaDesktop.listen(name, handler);
  return () => {};
}

export function listenDesktop(name, handler) {
  return listenDesktopIn(here(), name, handler);
}
