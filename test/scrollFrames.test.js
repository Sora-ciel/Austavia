import { test } from 'node:test';
import assert from 'node:assert/strict';
import { summariseFrames, formatScrollFrames } from '../src/utils/scrollFrames.js';

// Asked 2026-11-27: scrolling a Canvas text block in the Linux app is not
// smooth, and that engine can only be measured from inside the app. Each
// scroll is timed and shown in "Copy diagnostics".

test('a smooth scroll reads as 60 fps with no long frames', () => {
  const s = summariseFrames(Array(60).fill(16.7));
  assert.equal(s.fps, 60);
  assert.equal(s.long, 0);
});

test('stutters are counted as long frames and show in the worst frame', () => {
  const s = summariseFrames([...Array(20).fill(16.7), 50, 80]);
  assert.equal(s.long, 2);
  assert.equal(s.worst, 80);
  assert.ok(s.fps < 60);
});

test('nothing recorded says how to record', () => {
  assert.equal(summariseFrames([]), null);
  assert.match(formatScrollFrames([])[0], /scroll something/);
});
