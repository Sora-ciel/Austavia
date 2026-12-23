import { test } from 'node:test';
import assert from 'node:assert/strict';

import { settingsStatus } from '../src/utils/settingsStatus.js';

// Asked 2026-12-23 (the Settings redesign): one small line at the top says how
// things stand -- the version, and the sync -- and what needs a look comes
// first, so a full storage or a failed sync is seen without opening Account.

test('signed in and syncing on its own, it says synced', () => {
  assert.equal(settingsStatus({ syncReady: true, signedIn: true, autoSync: true }), 'Synced');
});

test('while a sync runs, it says so', () => {
  assert.equal(settingsStatus({ syncReady: true, signedIn: true, autoSync: true, syncing: true }), 'Syncing…');
});

test('signed out, or sync switched off, it says that', () => {
  assert.equal(settingsStatus({ syncReady: true, signedIn: false }), 'Not signed in');
  assert.equal(settingsStatus({ syncReady: true, signedIn: true, autoSync: false }), 'Sync off');
});

test('a storage warning comes before everything else', () => {
  assert.equal(settingsStatus({ syncReady: true, signedIn: true, autoSync: true, storageWarning: 'Storage nearly full' }), 'Storage nearly full');
});

test('a build with no sync says nothing about it', () => {
  assert.equal(settingsStatus({ syncReady: false }), '');
});
