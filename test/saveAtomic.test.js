import { test } from 'node:test';
import assert from 'node:assert/strict';

import { staleFileKeys } from '../src/utils/saveFiles.js';

// Found 2026-12-19, looking for how a picture block in "A Home" lost its
// picture: saving a folder deleted all its stored files first and wrote the
// new record and files in a second step. An app closed between the two left
// the record pointing at files that were gone, and the next load dropped
// those fields without a word. Now one step: the new record, its files, and
// only the files nothing points to any more, removed in the same step.

test('a save removes only the files the folder no longer points to', () => {
  const before = ['Home/a/src.png', 'Home/b/content.txt', 'Home/c/src.png'];
  const after = ['Home/a/src.png', 'Home/c/src.jpg'];
  assert.deepEqual(staleFileKeys(before, after), ['Home/b/content.txt', 'Home/c/src.png']);
});

test('a file the new record still points to is never removed', () => {
  assert.deepEqual(staleFileKeys(['Home/a/src.png'], ['Home/a/src.png']), []);
});
