import { test } from 'node:test';
import assert from 'node:assert/strict';

import {
  AUDIO_ACCEPT_ATTRIBUTE,
  audioAcceptFor,
  isSupportedAudioFile
} from '../src/utils/audioTags.js';

// Changed 2026-12-23, asked: "not forcing the amount or kind of files that we
// can add before it goes in the app". On the Linux app KDE's picker, filtering
// ~/Music (2,129 tracks among .lrc files) while it listed it, let only about
// 606 be selected and then stuck. The picker shows everything; the app sorts
// out the music after (isSupportedAudioFile), as on the phone.
test('a computer\'s picker is not told which files to show either -- the app sorts them after', () => {
  assert.equal(audioAcceptFor({ native: false }), undefined);
});

// Android hands `accept` to the file provider as a MIME filter, and anything it
// reports a different type for cannot be selected at all.
test('a phone is asked for everything, so nothing is greyed out', () => {
  assert.equal(audioAcceptFor({ native: true }), undefined);
});

test('called with nothing, it does not filter', () => {
  assert.equal(audioAcceptFor(), undefined);
});

// Asking for everything is only safe because the filter after selection is the
// one that actually decides — which is the same reasoning that put it there.
test('what comes back is still filtered, whatever the picker allowed', () => {
  assert.equal(isSupportedAudioFile({ name: 'song.mp3', type: 'audio/mpeg' }), true);
  assert.equal(isSupportedAudioFile({ name: 'notes.pdf', type: 'application/pdf' }), false);
  assert.equal(isSupportedAudioFile({ name: 'holiday.jpg', type: 'image/jpeg' }), false);
});

// The reason the attribute was hurting: these are real files a provider
// mislabels, and the picker would have refused them.
test('audio a provider labels wrongly is still accepted once chosen', () => {
  assert.equal(isSupportedAudioFile({ name: 'track.m4a', type: 'video/mp4' }), true);
  assert.equal(isSupportedAudioFile({ name: 'track.flac', type: '' }), true);
  assert.equal(isSupportedAudioFile({ name: 'track.opus', type: 'application/octet-stream' }), true);
});
