import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const { opensInBrowser, mayFetchPicture, isSignInAnswer, pagePath } = require('../electron/rules.cjs');

// The Linux app on Electron (asked 2026-12-23, design:
// docs/superpowers/specs/2026-12-23-linux-electron-design.md) allows exactly
// what the Tauri app allows -- the cases are src-tauri's own tests.

test('only Polar\'s pages and Austavia\'s releases open in the browser', () => {
  assert.equal(opensInBrowser('https://buy.polar.sh/polar_cl_abc?reference_id=uid'), true);
  assert.equal(opensInBrowser('https://sandbox.polar.sh/austavia/portal'), true);
  assert.equal(opensInBrowser('https://github.com/Sora-ciel/Austavia/releases/latest/download/Austavia_amd64.deb'), true);
  assert.equal(opensInBrowser('https://github.com/Sora-ciel/other/releases/x'), false);
  assert.equal(opensInBrowser('http://polar.sh/x'), false);
  assert.equal(opensInBrowser('https://polar.sh.evil.example/x'), false);
  assert.equal(opensInBrowser('file:///etc/passwd'), false);
});

test('a picture is fetched from websites, never from this computer', () => {
  assert.equal(mayFetchPicture('https://i.pinimg.com/736x/aa/bb/cc/test.jpg'), true);
  assert.equal(mayFetchPicture('http://example.com/a.png'), true);
  assert.equal(mayFetchPicture('file:///etc/passwd'), false);
  assert.equal(mayFetchPicture('http://localhost:5174/x.png'), false);
  assert.equal(mayFetchPicture('http://127.0.0.1/x.png'), false);
  assert.equal(mayFetchPicture('https://user:pass@example.com/a.png'), false);
});

test('the sign-in ends at the handler it asked for, and at no look-alike', () => {
  const HANDLER = 'https://arial-473c1.firebaseapp.com/__/auth/handler';
  assert.equal(isSignInAnswer(`${HANDLER}#id_token=abc&state=s`, HANDLER), true);
  assert.equal(isSignInAnswer(`${HANDLER}?error=access_denied`, HANDLER), true);
  assert.equal(isSignInAnswer('https://accounts.google.com/v3/signin/identifier', HANDLER), false);
  assert.equal(isSignInAnswer(`${HANDLER}-not#id_token=abc`, HANDLER), false);
  assert.equal(isSignInAnswer('anything', ''), false);
});

test('the app serves its own files, and the index for anything else, never outside the build', () => {
  const files = new Set(['index.html', 'assets/app.js']);
  const exists = path => files.has(path);
  assert.equal(pagePath('/assets/app.js', exists), 'assets/app.js');
  assert.equal(pagePath('/', exists), 'index.html');
  assert.equal(pagePath('/some/route', exists), 'index.html');
  assert.equal(pagePath('/../../etc/passwd', exists), 'index.html');
});
