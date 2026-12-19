import { test } from 'node:test';
import assert from 'node:assert/strict';

import { sourceToSave } from '../src/utils/savePicture.js';

// Reported 2026-12-19: "the save image right click and from the pop-up, for
// phone and apps ... doesn't work at all. I think we should use the same thing
// the screenshot button uses." One save for the three places, through the
// screenshot's own delivery (fileDelivery.js deliverFile, into Downloads).

const pin = 'https://i.pinimg.com/736x/aa/bb/cc/x.jpg';

test('a picture from a website is saved from our copy when there is one', () => {
  assert.equal(sourceToSave({ src: pin, copy: 'austavia-picture:abc' }), 'austavia-picture:abc');
  assert.equal(sourceToSave({ src: pin }), pin);
});

test('any other picture is saved as itself', () => {
  assert.equal(sourceToSave({ src: 'austavia-picture:abc' }), 'austavia-picture:abc');
  assert.equal(sourceToSave({ src: '' }), '');
});
