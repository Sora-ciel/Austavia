import { test } from 'node:test';
import assert from 'node:assert/strict';

import { isWebPicture, webPicturesNeedingCopy, withCopies, shownPicture, blockNeedsCopy, KEEP_COPY_DEFAULT } from '../src/utils/webPictures.js';

// Asked 2026-12-19, and wanted -- not an accident. Sora: "a toggle in
// settings where you untoggle for images added from links to follow the
// link, but on default it creates the downloaded image ... we keep both the
// link and the copy, so that later on we'll be able to do all options we
// want" -- "and we would do it for even picture blocks". Six pictures pasted
// from Pinterest had been links only: gone offline, and gone for good if
// Pinterest drops them.

const pin = 'https://i.pinimg.com/736x/aa/bb/cc/test.jpg';

test('a picture from a website is told apart from our own', () => {
  assert.equal(isWebPicture(pin), true);
  assert.equal(isWebPicture('https://firebasestorage.googleapis.com/v0/b/x/o/y'), false, 'our cloud');
  assert.equal(isWebPicture('austavia-picture:abc'), false, 'kept on the device');
  assert.equal(isWebPicture('data:image/png;base64,AAAA'), false);
  assert.equal(isWebPicture('/guide/pc-default.webp'), false, 'bundled with the app');
  assert.equal(isWebPicture('blob:https://localhost/1'), false);
});

test('a picture pasted from a website, in writing, is found to be copied', () => {
  const html = `<p>x</p><img src="${pin}"><img src="austavia-picture:abc">`;
  assert.deepEqual(webPicturesNeedingCopy(html), [pin]);
});

test('one that has its copy already is not copied again', () => {
  const html = `<img src="${pin}" data-austavia-copy="austavia-picture:abc">`;
  assert.deepEqual(webPicturesNeedingCopy(html), []);
});

test('the copy is kept beside the link -- both are kept', () => {
  const html = `<p><img src="${pin}" width="200"></p>`;
  const done = withCopies(html, new Map([[pin, 'austavia-picture:abc']]));
  assert.match(done, new RegExp(`src="${pin.replace(/[.*+?^${}()|[\]\\/]/g, '\\$&')}"`));
  assert.match(done, /data-austavia-copy="austavia-picture:abc"/);
  assert.match(done, /width="200"/);
});

test('by default the copy is shown; with the setting off, the link -- the copy when the link fails', () => {
  assert.equal(KEEP_COPY_DEFAULT, true);
  assert.equal(shownPicture({ src: pin, copy: 'austavia-picture:abc' }, { keepCopy: true }), 'austavia-picture:abc');
  assert.equal(shownPicture({ src: pin, copy: 'austavia-picture:abc' }, { keepCopy: false }), pin);
  assert.equal(shownPicture({ src: pin, copy: 'austavia-picture:abc' }, { keepCopy: false, linkFailed: true }), 'austavia-picture:abc');
  assert.equal(shownPicture({ src: pin, copy: '' }, { keepCopy: true }), pin, 'no copy yet: the link');
});

test('a picture block made from a website link gets its copy too', () => {
  assert.equal(blockNeedsCopy({ type: 'image', src: pin }), true);
  assert.equal(blockNeedsCopy({ type: 'image', src: pin, copy: 'austavia-picture:abc' }), false);
  assert.equal(blockNeedsCopy({ type: 'image', src: 'austavia-picture:abc' }), false);
  assert.equal(blockNeedsCopy({ type: 'text', src: pin }), false);
});
