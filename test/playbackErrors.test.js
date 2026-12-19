import { test } from 'node:test';
import assert from 'node:assert/strict';

import { afterPlaybackError, MAX_FAILURES_IN_A_ROW } from '../src/utils/playbackErrors.js';

// Reported 2026-12-19, and wanted: "fix some music like Fear from NF
// breaking the change in music if played at the end of the music ... they
// seem to always stop before the actual shown end of the timeline, like 3:11
// instead of 3:12 for Treehouse and 4:27 instead of 4:30 in Fear."
// Reproduced: Chrome's decoder -- Android's webview too -- meets damaged
// frames near the end of the file, stops with a decode error at 4:27.26, and
// only "ended" moved on to the next song. A song that cannot play further
// goes on, as if it had ended.

const DECODE = 3;
const UNSUPPORTED = 4;
const ABORTED = 1;

test('a song that stops on damaged audio goes on to the next one', () => {
  assert.equal(afterPlaybackError({ code: DECODE, failuresInARow: 0 }), 'next');
});

test('a song this device cannot play at all goes on too', () => {
  assert.equal(afterPlaybackError({ code: UNSUPPORTED, failuresInARow: 0 }), 'next');
});

test('a whole run of songs that will not play stops rather than skipping for ever', () => {
  assert.equal(afterPlaybackError({ code: DECODE, failuresInARow: MAX_FAILURES_IN_A_ROW }), 'stop');
  assert.equal(MAX_FAILURES_IN_A_ROW, 3);
});

test('changing song (the old one aborted) is not a failure', () => {
  assert.equal(afterPlaybackError({ code: ABORTED, failuresInARow: 0 }), 'ignore');
});
