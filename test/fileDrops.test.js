import { test } from 'node:test';
import assert from 'node:assert/strict';

import { droppedFileName, typeForDroppedFile, dropPoint, dropEffectFor } from '../src/utils/fileDrops.js';
import { splitDrop } from '../src/utils/dropKinds.js';

// Reported 2026-12-08: pictures could not be slid from the file manager into
// a folder on the Linux app. WebKitGTK hands the page a drop with no files in
// it (WebKit bug 323277), so the desktop app takes the drop itself, by path,
// and the page makes files of them. What is decided here is what a path is
// called, what kind of file it is, and where on the page it landed; a drop
// made of them must sort exactly as a browser's drop of the same files does.

test('a dropped path is named by its last part, spaces and all', () => {
  assert.equal(droppedFileName('/home/sora/Pictures/Le Mans 2024.jpg'), 'Le Mans 2024.jpg');
  assert.equal(droppedFileName('C:\\Users\\sora\\cat.PNG'), 'cat.PNG');
});

test('a dropped picture, video and song are typed as a browser types them', () => {
  assert.equal(typeForDroppedFile('a.jpg'), 'image/jpeg');
  assert.equal(typeForDroppedFile('a.JPEG'), 'image/jpeg');
  assert.equal(typeForDroppedFile('a.png'), 'image/png');
  assert.equal(typeForDroppedFile('a.webp'), 'image/webp');
  assert.equal(typeForDroppedFile('a.gif'), 'image/gif');
  assert.equal(typeForDroppedFile('a.mp4'), 'video/mp4');
  assert.equal(typeForDroppedFile('a.mp3'), 'audio/mpeg');
  assert.equal(typeForDroppedFile('notes.txt'), '');
});

test('pictures slid in from the file manager go where a browser drop sends them', () => {
  const files = ['a.jpg', 'b.png', 'c.mp4', 'd.mp3', 'e.txt'].map(name => ({ name, type: typeForDroppedFile(name) }));
  const { media, music } = splitDrop(files);
  assert.deepEqual(media.map(f => f.name), ['a.jpg', 'b.png', 'c.mp4']);
  assert.deepEqual(music.map(f => f.name), ['d.mp3']);
});

test('where it landed is read in the page\'s own pixels', () => {
  assert.deepEqual(dropPoint({ x: 300, y: 150 }, 1.5), { x: 200, y: 100 });
  assert.deepEqual(dropPoint({ x: 300, y: 150 }, 0), { x: 300, y: 150 });
});

// Seen 2026-12-09 on b10: still the no-entry cursor over the Canvas. The page
// asked for a *move* because the drag's types had no "Files" -- WebKitGTK
// reports a file manager's drag as text/uri-list and text/html -- and a file
// manager's drag offers only a copy, so nothing could be dropped at all
// (reproduced with a real GTK drag on WebKitGTK 2.52.6). A drag is a move
// only when it started in the page; anything else came from outside.
test('a file dragged in from the file manager is a copy, whatever its types say', () => {
  assert.equal(dropEffectFor({ startedHere: false, types: ['text/uri-list', 'text/html'] }), 'copy');
  assert.equal(dropEffectFor({ startedHere: false, types: ['Files'] }), 'copy');
});

test('something dragged inside the app is moved', () => {
  assert.equal(dropEffectFor({ startedHere: true, types: ['text/html', 'text/uri-list'] }), 'move');
});
