import { test } from 'node:test';
import assert from 'node:assert/strict';

import { desktopShellOf, invokeDesktopIn, listenDesktopIn } from '../src/utils/desktopShell.js';

// Asked 2026-12-23: the Linux app moves to Electron, "for it to not bug"
// (WebKitGTK flashing pictures, PENDING 3b), while Windows stays on Tauri.
// This is the one place the web app tells the two apart. Design:
// docs/superpowers/specs/2026-12-23-linux-electron-design.md.

test('the Windows app is Tauri', () => {
  assert.equal(desktopShellOf({ __TAURI_INTERNALS__: {} }), 'tauri');
});

test('the Linux app on Electron is the desktop app too', () => {
  assert.equal(desktopShellOf({ austaviaDesktop: { shell: 'electron' } }), 'electron');
});

test('a browser tab and the phone are not a desktop app', () => {
  assert.equal(desktopShellOf({}), null);
  assert.equal(desktopShellOf(null), null);
});

test('a call to the desktop app reaches Electron\'s shell, with its arguments', async () => {
  const calls = [];
  const win = { austaviaDesktop: { shell: 'electron', invoke: async (cmd, args) => { calls.push([cmd, args]); return 'ok'; } } };
  assert.equal(await invokeDesktopIn(win, 'open_in_browser', { url: 'https://x' }), 'ok');
  assert.deepEqual(calls, [['open_in_browser', { url: 'https://x' }]]);
});

test('outside a desktop app, a call is refused rather than lost', async () => {
  await assert.rejects(() => invokeDesktopIn({}, 'open_in_browser', {}));
});

test('what Electron\'s shell says reaches the page the way Tauri\'s does: the payload', async () => {
  let fire;
  const win = { austaviaDesktop: { shell: 'electron', listen: (name, fn) => { fire = fn; return () => {}; } } };
  const got = [];
  const unlisten = await listenDesktopIn(win, 'sign-in-window', payload => got.push(payload));
  fire({ url: 'https://done' });
  assert.deepEqual(got, [{ url: 'https://done' }]);
  assert.equal(typeof unlisten, 'function');
});
