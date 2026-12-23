import { test } from 'node:test';
import assert from 'node:assert/strict';

import { isNewer, updatePlatform, updateAction, latestFrom, isUpdateDownloadUrl } from '../src/utils/appUpdate.js';

// Asked 2026-12-17, and wanted -- not an accident: "Add in app a space where
// you can click to update for the device's version of the app: apk for
// android, for packages on pc the right one that was used for the install, or
// just a good refresh for the site if there's an update. Have it work
// automatically and have the right link every update, so that it's a work I
// only do once." Then 2026-12-19: no notice -- "I want people to know that
// they can just not update. But if they come to settings I want it to show at
// the place that there's new versions, and the number of the version."

test('a newer version is told apart from the same or an older one', () => {
  assert.equal(isNewer('0.8.703', '0.8.704'), true);
  assert.equal(isNewer('0.8.709', '0.8.710'), true);
  assert.equal(isNewer('0.8.703', '0.8.703'), false);
  assert.equal(isNewer('0.8.704', '0.8.703'), false);
  assert.equal(isNewer('0.8.703', '0.9.0'), true);
});

test('a version this build cannot read is not offered', () => {
  assert.equal(isNewer('0.8.703', ''), false);
  assert.equal(isNewer('0.8.703', 'soon'), false);
  assert.equal(isNewer('dev', '0.8.704'), false);
});

test('the phone gets the APK, the Linux app the .deb, the Windows app the setup', () => {
  assert.equal(updatePlatform({ capacitor: 'android' }), 'android');
  assert.equal(updatePlatform({ isDesktop: true, userAgent: 'Mozilla/5.0 (X11; Linux x86_64)' }), 'linux');
  assert.equal(updatePlatform({ isDesktop: true, userAgent: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64)' }), 'windows');
  assert.equal(updatePlatform({ userAgent: 'Mozilla/5.0 (X11; Linux x86_64)' }), 'web');

  const base = 'https://github.com/Sora-ciel/Austavia/releases/latest/download/';
  assert.deepEqual(updateAction('android'), { kind: 'download', url: base + 'Austavia.apk' });
  assert.deepEqual(updateAction('linux'), { kind: 'download', url: base + 'Austavia_amd64.deb' });
  assert.deepEqual(updateAction('windows'), { kind: 'download', url: base + 'Austavia_x64-setup.exe' });
});

test('the site is simply loaded again', () => {
  assert.deepEqual(updateAction('web'), { kind: 'reload' });
});

test('only the real app is offered updates, never a staging or test build', () => {
  const file = { version: '0.8.704' };
  assert.equal(latestFrom(file, { current: '0.8.703', channel: 'production' }), '0.8.704');
  assert.equal(latestFrom(file, { current: '0.8.703', channel: 'staging' }), null);
  assert.equal(latestFrom(file, { current: '0.8.703', channel: 'local' }), null);
  assert.equal(latestFrom(file, { current: '0.8.704', channel: 'production' }), null);
  assert.equal(latestFrom(null, { current: '0.8.703', channel: 'production' }), null);
});

test('the desktop app opens only Austavia\'s own release files in the browser', () => {
  assert.equal(isUpdateDownloadUrl('https://github.com/Sora-ciel/Austavia/releases/latest/download/Austavia_amd64.deb'), true);
  assert.equal(isUpdateDownloadUrl('https://github.com/Sora-ciel/Austavia/issues'), false);
  assert.equal(isUpdateDownloadUrl('https://github.com/someone/else/releases/latest/download/x.deb'), false);
  assert.equal(isUpdateDownloadUrl('http://github.com/Sora-ciel/Austavia/releases/latest/download/x.deb'), false);
  assert.equal(isUpdateDownloadUrl('https://github.com.evil.example/Sora-ciel/Austavia/releases/'), false);
});

// 2026-12-23: the Linux app on Electron is still installed from the .deb.
test('the Linux app on Electron is offered the .deb', () => {
  const ELECTRON_UA = 'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0.0.0 Electron/38.0.0 Safari/537.36';
  assert.equal(updatePlatform({ isDesktop: true, userAgent: ELECTRON_UA }), 'linux');
});
