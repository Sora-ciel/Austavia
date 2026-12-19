import { test } from 'node:test';
import assert from 'node:assert/strict';

import { MISSING_KEY, filledFromCloud, markMissing, hasMissing } from '../src/utils/missingFields.js';
import { comparableBlock } from '../src/utils/syncRules.js';

// Found 2026-12-19 (a picture lost from "A Home"): a block whose stored file
// could not be found came back without that field, silently, and a save or
// upload then sent it without it -- the cloud's picture link was overwritten
// by nothing. Missing on this device is marked now, and an upload fills it
// from the cloud's own copy instead of removing it there.

const link = 'https://firebasestorage.googleapis.com/v0/b/x/o/p.png?alt=media';

test('a block read without its stored picture is marked, not left looking empty', () => {
  const block = markMissing({ id: 'i', type: 'image' }, ['src']);
  assert.deepEqual(block[MISSING_KEY], ['src']);
  assert.equal(hasMissing({ blocks: [block] }), true);
  assert.equal(hasMissing({ blocks: [{ id: 'i', type: 'image', src: link }] }), false);
});

test('an upload fills a missing picture from the cloud\'s copy rather than removing it there', () => {
  const here = { blocks: [markMissing({ id: 'i', type: 'image', bgColor: '#123' }, ['src'])] };
  const cloud = { blocks: [{ id: 'i', type: 'image', src: link, bgColor: '#000' }] };
  const { payload, filled } = filledFromCloud(here, cloud);
  assert.equal(payload.blocks[0].src, link);
  assert.equal(payload.blocks[0].bgColor, '#123', 'what changed here still goes up');
  assert.equal(MISSING_KEY in payload.blocks[0], false, 'the mark never leaves the device');
  assert.equal(filled, 1);
});

test('nothing in the cloud to fill from: the field stays out, the mark comes off', () => {
  const here = { blocks: [markMissing({ id: 'i', type: 'image' }, ['src'])] };
  const { payload, filled } = filledFromCloud(here, null);
  assert.equal('src' in payload.blocks[0], false);
  assert.equal(MISSING_KEY in payload.blocks[0], false);
  assert.equal(filled, 0);
});

test('the mark is this device\'s bookkeeping, not a change anybody made', () => {
  const block = markMissing({ id: 'i', type: 'image', bgColor: '#000' }, ['src']);
  assert.equal(MISSING_KEY in comparableBlock(block), false);
});
