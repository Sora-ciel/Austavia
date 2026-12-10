// Telling somebody their storage is filling up, before it stops them.
//
// Asked for on 2026-09-27: "there needs to be a pop up that says if your
// storage is full, so that people actually know."
//
// There was already a banner, but only in the `catch` around a failed upload —
// so the first anybody heard of a ceiling was a picture that did not save. The
// account's own record is watched now instead.
//
// The whole difficulty is that the record is rewritten on every upload and
// every delete. A rule that fires on a *state* would put the same banner back
// every few seconds and turn it into furniture, which is not read. So what is
// announced is the crossing, and only ever upwards.

import { describe, it } from 'node:test';
import assert from 'node:assert/strict';

import { storageNotice } from '../src/utils/storageAlerts.js';

describe('the words', () => {
  // The warning and the eventual refusal have to read as one idea. syncErrors
  // says "Your cloud storage is full, so images and audio are not being
  // uploaded"; hearing something different first is two things to understand.
  it('warns in the same words the failure will use', () => {
    const verdict = storageNotice({ state: 'full' });

    assert.match(verdict.message, /images and audio are not being uploaded/);
    assert.match(verdict.message, /Delete some to free space/);
  });

  it('says the notes keep syncing when it is nearly full', () => {
    assert.match(storageNotice({ state: 'nearly' }).message, /notes themselves will keep syncing/);
  });

});

// Asked 2026-12-10: "the message for storage nearly full shouldn't appear
// multiple times. only once and i think have it device saved that you clicked
// dismiss should be good. also if you remove then put enough for it to talk
// about the storage again yeah it should come back. but without a change of
// that state it should only show as much till you dismiss then stop."
//
// It came back on every launch and every sign-in, because what had been said
// was only remembered in memory. `dismissed` is what this device's person
// pressed Dismiss on, kept on the device; `shown` is what this run of the app
// has already put up.
describe('storageNotice: once, until dismissed', () => {
  it('the nearly-full message shows once, not on every upload', () => {
    const first = storageNotice({ state: 'nearly', dismissed: '', shown: '' });
    assert.equal(first.show, true);
    assert.match(first.message, /nearly full/);

    const again = storageNotice({ state: 'nearly', dismissed: '', shown: 'nearly' });
    assert.equal(again.show, false);
  });

  it('until it is dismissed it shows again the next time the app opens', () => {
    assert.equal(storageNotice({ state: 'nearly', dismissed: '', shown: '' }).show, true);
  });

  it('once dismissed it stops, the next time the app opens included', () => {
    const verdict = storageNotice({ state: 'nearly', dismissed: 'nearly', shown: '' });
    assert.equal(verdict.show, false);
    assert.equal(verdict.dismissed, 'nearly');
  });

  it('remove some, then fill it up again: it comes back', () => {
    const cleared = storageNotice({ state: 'ok', dismissed: 'nearly', shown: 'nearly' });
    assert.equal(cleared.show, false);
    assert.equal(cleared.dismissed, '', 'room again forgets the dismissal');

    const refilled = storageNotice({ state: 'nearly', dismissed: cleared.dismissed, shown: '' });
    assert.equal(refilled.show, true);
  });

  it('full after nearly full was dismissed is a change, so it shows', () => {
    assert.equal(storageNotice({ state: 'full', dismissed: 'nearly', shown: 'nearly' }).show, true);
  });

  it('full dismissed, a little removed, full again: it comes back', () => {
    const down = storageNotice({ state: 'nearly', dismissed: 'full', shown: '' });
    assert.equal(down.show, false, 'nothing to say on the way down');
    assert.equal(down.dismissed, 'nearly');

    assert.equal(storageNotice({ state: 'full', dismissed: down.dismissed, shown: '' }).show, true);
  });

  it('has nothing to say to an unlimited account, and forgets', () => {
    const verdict = storageNotice({ state: 'unlimited', dismissed: 'full', shown: '' });
    assert.equal(verdict.show, false);
    assert.equal(verdict.dismissed, '');
  });

  it('copes with being asked about nothing at all', () => {
    assert.equal(storageNotice().show, false);
  });
});
