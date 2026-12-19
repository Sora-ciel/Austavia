import { test } from 'node:test';
import assert from 'node:assert/strict';

import { cloudPictureKey, cloudPicturesIn, cloudPicturesToFetch, keysInUse } from '../src/utils/pictureRefs.js';

// Reported 2026-12-19, and wanted -- the app is offline first: "we literally
// made that app offline first in that way ... it was always supposed to
// always have the images on the device. Right now just closing the app and
// opening without wifi, even though you already had downloaded an image,
// makes it disappear and show like it doesn't find it." A picture that came
// from the cloud was only a link; the device kept nothing of it but whatever
// the webview's cache happened to keep. Now the device keeps a copy of each.

const link = (object, token = 't1') =>
  `https://firebasestorage.googleapis.com/v0/b/arial-473c1.appspot.com/o/${encodeURIComponent(object)}?alt=media&token=${token}`;

test('a picture from the cloud has one key on the device, whatever its token', () => {
  const a = cloudPictureKey(link('users/u/attachments/Home/b1/src/abc.png', 't1'));
  const b = cloudPictureKey(link('users/u/attachments/Home/b1/src/abc.png', 't2'));
  assert.ok(a);
  assert.equal(a, b);
  assert.notEqual(a, cloudPictureKey(link('users/u/attachments/Home/b1/src/other.png')));
  assert.equal(cloudPictureKey('https://example.com/a.png'), null);
  assert.equal(cloudPictureKey('austavia-picture:abc'), null);
});

test('every cloud picture in a folder is found -- blocks, writing (with &amp;) and the background', () => {
  const folder = JSON.stringify({
    blocks: [
      { type: 'image', src: link('p/one.png') },
      { type: 'text', content: `<p><img src="${link('p/two.png').replace(/&/g, '&amp;')}"></p>` }
    ],
    modeSettings: { default: { backgroundImage: link('p/wall.jpg') } }
  });
  const found = cloudPicturesIn(folder).map(cloudPictureKey);
  assert.equal(new Set(found).size, 3);
});

test('a picture already kept on the device is not fetched again', () => {
  const texts = [JSON.stringify({ blocks: [{ src: link('p/one.png') }, { src: link('p/two.png') }] })];
  const stored = new Set([cloudPictureKey(link('p/one.png'))]);
  const todo = cloudPicturesToFetch(texts, stored);
  assert.equal(todo.length, 1);
  assert.equal(todo[0].key, cloudPictureKey(link('p/two.png')));
  assert.ok(!todo[0].url.includes('&amp;'), 'fetched from an address that still has its token');
});

test('a picture kept for a folder is in use, so the clean-up never deletes it', () => {
  const text = JSON.stringify({ blocks: [{ src: link('p/one.png') }, { content: '<img src="austavia-picture:abc">' }] });
  const used = keysInUse(text);
  assert.ok(used.has(cloudPictureKey(link('p/one.png'))));
  assert.ok(used.has('abc'));
});
