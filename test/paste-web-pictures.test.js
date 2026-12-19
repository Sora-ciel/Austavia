import { test } from 'node:test';
import assert from 'node:assert/strict';

import { pasteKind, webPicturesPasted } from '../src/utils/pasteIntent.js';

// Reported 2026-12-19: "in Single Note mode for example I can't add a
// Pinterest image by pasting on the Android and Linux app ... like I used
// to." Copying a picture there gives only its <img> markup, no file; the
// note's editor took that as HTML, and the newer one dropped it. A picture
// from a website, pasted, is a picture -- which then keeps a copy of ours
// beside its link (utils/webPictures.js).


const pinterest = 'https://i.pinimg.com/736x/aa/bb/cc/x.jpg';

test('a picture copied on a website, with no file, is pasted as a picture', () => {
  assert.equal(pasteKind({ html: `<img src="${pinterest}" alt="">` }), 'webImage');
  assert.deepEqual(webPicturesPasted({ html: `<meta charset="utf-8"><img src="${pinterest}">` }), [pinterest]);
});

test('a copied picture address is pasted as the picture', () => {
  assert.equal(pasteKind({ text: pinterest }), 'webImage');
  assert.deepEqual(webPicturesPasted({ text: ` ${pinterest} ` }), [pinterest]);
});

test('a picture file still wins, and writing around a picture is still the writing', () => {
  assert.equal(pasteKind({ html: `<img src="${pinterest}">`, imageCount: 1 }), 'image');
  assert.equal(pasteKind({ html: `<p>Look</p><img src="${pinterest}">` }), 'html');
});

test('a picture copied out of one of our notes is still pasted as it was', () => {
  assert.equal(pasteKind({ html: '<img src="austavia-picture:abc">' }), 'html');
});

test('an address to a page, not a picture, is text', () => {
  assert.equal(pasteKind({ text: 'https://www.pinterest.com/pin/123/' }), 'text');
});
