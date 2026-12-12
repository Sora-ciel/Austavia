// Asked 2026-12-12: "for now we'll make the linux version go to that slow but
// no flash thing. in the austavia version i have it's setup in that way".
// The installed Austavia (built 2026-11-17) had every Canvas block on a layer
// of its own, and its pictures do not flash out while scrolling; staging, with
// blocks off their layers since 2026-11-26 (2a6d79b, writing went blurry when
// zoomed in), does. So in the Linux app a picture block keeps its own layer
// -- pictures only, so writing stays sharp. Windows and the phone never
// flashed and are left as they are. The lasting fix is Electron (PENDING 3b).

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { isLinuxApp } from '../src/utils/linuxApp.js';

const LINUX = 'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/605.1.15';
const ANDROID = 'Mozilla/5.0 (Linux; Android 14) AppleWebKit/537.36 Chrome/131';
const WINDOWS = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Edg/131';

test('the Linux app is the one that gets picture layers, so pictures do not flash out', () => {
  assert.equal(isLinuxApp({ isTauri: true, userAgent: LINUX }), true);
});

test('the Windows app and the phone are left as they are: they never flashed', () => {
  assert.equal(isLinuxApp({ isTauri: true, userAgent: WINDOWS }), false);
  assert.equal(isLinuxApp({ isTauri: true, userAgent: ANDROID }), false);
});

test('a browser on Linux is not the Linux app', () => {
  assert.equal(isLinuxApp({ isTauri: false, userAgent: LINUX }), false);
});

test('asked about nothing, it is not the Linux app', () => {
  assert.equal(isLinuxApp(), false);
});
