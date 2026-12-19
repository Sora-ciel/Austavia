/**
 * What the player does when a song stops on an error.
 *
 * Reported 2026-12-19: "Fear from NF ... always stop[s] before the actual
 * shown end of the timeline, like 3:11 instead of 3:12 for Treehouse and 4:27
 * instead of 4:30 in Fear", and the next song never came. Reproduced in the
 * browser with Sora's file: Chrome's decoder (Android's webview is the same
 * engine) meets damaged frames near the end -- "malformed stream: mpa: huffman
 * decode overrun" at 4:27.5 -- and stops with a decode error. ffmpeg plays
 * through them, which is why the file seemed fine. Only "ended" moved on, so
 * the music simply stopped.
 *
 * Now a song that cannot play further goes on to the next, as if it had
 * ended; a run of songs that will not play stops after MAX_FAILURES_IN_A_ROW
 * rather than skipping for ever. App.svelte carries it out.
 * Tests: test/playbackErrors.test.js.
 */

export const MAX_FAILURES_IN_A_ROW = 3;

const MEDIA_ERR_ABORTED = 1;
const MEDIA_ERR_DECODE = 3;
const MEDIA_ERR_SRC_NOT_SUPPORTED = 4;

/** 'next', 'stop', or 'ignore' (the song was changed, not broken). */
export function afterPlaybackError({ code, failuresInARow = 0 } = {}) {
  if (code === MEDIA_ERR_ABORTED) return 'ignore';
  if (code === MEDIA_ERR_DECODE || code === MEDIA_ERR_SRC_NOT_SUPPORTED) {
    return failuresInARow >= MAX_FAILURES_IN_A_ROW ? 'stop' : 'next';
  }
  return 'stop';
}
