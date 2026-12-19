// Merging a folder changed on two devices (src/utils/folderMerge.js).
//
// Asked 2026-11-12: "what we need instead is for the app to actually see if
// each block or type of content has been changed. and it merges the change if
// the change was made at different blocks or content. and it does the name
// thing only when the change was at the same content." The name thing is the
// conflict copy, "Arial (from computer, 12 Nov)". These say what was asked.

import { describe, it } from 'node:test';
import assert from 'node:assert/strict';

import { baseOf, mergeFolder, readBases, writeBases } from '../src/utils/folderMerge.js';

const task = (id, tasks) => ({ id, type: 'task', tasks, bgColor: '#000', textColor: '#eee' });
const note = (id, content) => ({ id, type: 'text', content });

const START = {
  blocks: [task('t', ['a']), note('n', '<p>hello</p>')],
  modeSettings: { page: { rows: 1 }, habits: { list: ['Draw'] } },
  modeOrders: { task: ['t'] },
  modifiedAt: 100
};

const merge = (local, remote, start = START) => mergeFolder({ base: baseOf(start), local, remote });
const ids = payload => payload.blocks.map(b => b.id);

describe('changes in different blocks are merged, with no copy', () => {
  it('a task added on the phone and a note written on the computer both stay', () => {
    const phone = { ...START, blocks: [task('t', ['a', 'b']), note('n', '<p>hello</p>')], modifiedAt: 300 };
    const computer = { ...START, blocks: [task('t', ['a']), note('n', '<p>hello world</p>')], modifiedAt: 200 };
    const out = merge(computer, phone);
    assert.deepEqual(out.conflicts, []);
    assert.deepEqual(out.payload.blocks, [task('t', ['a', 'b']), note('n', '<p>hello world</p>')]);
    assert.equal(out.fromLocal, true);
  });

  it('a block added on each side: both are in the folder', () => {
    const phone = { ...START, blocks: [...START.blocks, note('p', 'from phone')] };
    const computer = { ...START, blocks: [...START.blocks, note('c', 'from computer')] };
    const out = merge(computer, phone);
    assert.deepEqual(out.conflicts, []);
    assert.deepEqual(ids(out.payload), ['t', 'n', 'p', 'c']);
  });

  it('a block deleted on one side and untouched on the other is deleted', () => {
    const phone = { ...START, blocks: [task('t', ['a'])] };
    const out = merge(START, phone);
    assert.deepEqual(out.conflicts, []);
    assert.deepEqual(ids(out.payload), ['t']);
  });

  it('different parts of the mode settings merge too', () => {
    const phone = { ...START, modeSettings: { ...START.modeSettings, habits: { list: ['Draw', 'Sport'] } } };
    const computer = { ...START, modeSettings: { ...START.modeSettings, page: { rows: 2 } } };
    const out = merge(computer, phone);
    assert.deepEqual(out.conflicts, []);
    assert.deepEqual(out.payload.modeSettings, { page: { rows: 2 }, habits: { list: ['Draw', 'Sport'] } });
  });
});

describe('a change that is not one is no change at all', () => {
  it('a rename and back -- hidden id given, pictures stored inside -- leaves nothing to keep', () => {
    const withPicture = {
      ...START,
      blocks: [...START.blocks, { id: 'i', type: 'image', src: 'https://firebasestorage.googleapis.com/v0/b/x/o/a.png?alt=media&token=1' }]
    };
    const renamedBack = {
      ...withPicture,
      blocks: [...START.blocks, { id: 'i', type: 'image', src: 'data:image/png;base64,iVBORw0KGgo=' }],
      modeSettings: { ...START.modeSettings, folder: { id: 'f-123' } },
      modifiedAt: 999
    };
    const phone = { ...withPicture, blocks: [task('t', ['a', 'b']), ...withPicture.blocks.slice(1)] };
    const out = merge(renamedBack, phone, withPicture);
    assert.deepEqual(out.conflicts, []);
    assert.deepEqual(out.payload.blocks[0], task('t', ['a', 'b']));
  });
});

describe('a block as the cloud returns it is the same block', () => {
  it('empty parts the cloud drops (position: {}, an empty list) are no change', () => {
    const stored = { ...START, blocks: [{ ...task('t', ['a']), position: {}, size: {}, extra: [] }, START.blocks[1]] };
    const phone = { ...START, blocks: [START.blocks[0], note('n', '<p>from phone</p>')] };
    const out = mergeFolder({ base: baseOf(START), local: stored, remote: phone });
    assert.deepEqual(out.conflicts, []);
    assert.equal(out.fromLocal, false);
  });
});

describe('the name thing, only when both changed the same content', () => {
  it('the same block changed differently on both is a conflict, and the folder takes the other device\'s', () => {
    const phone = { ...START, blocks: [task('t', ['a', 'phone']), START.blocks[1]] };
    const computer = { ...START, blocks: [task('t', ['a', 'computer']), START.blocks[1]] };
    const out = merge(computer, phone);
    assert.deepEqual(out.conflicts, ['block t']);
    assert.deepEqual(out.payload.blocks[0], task('t', ['a', 'phone']));
  });

  it('the same change made on both is not a conflict', () => {
    const both = { ...START, blocks: [task('t', ['a', 'b']), START.blocks[1]] };
    assert.deepEqual(merge(both, both).conflicts, []);
  });

  it('deleted on one side and changed on the other: kept, and a conflict', () => {
    const phone = { ...START, blocks: [task('t', ['a'])] };
    const computer = { ...START, blocks: [task('t', ['a']), note('n', '<p>changed</p>')] };
    const out = merge(computer, phone);
    assert.deepEqual(out.conflicts, ['block n']);
    assert.deepEqual(ids(out.payload), ['t', 'n']);
  });
});

describe('when there is nothing to merge from', () => {
  it('no fingerprint written down yet: not merged, so both are kept whole as before', () => {
    assert.equal(mergeFolder({ base: null, local: START, remote: START }), null);
  });

  it('blocks without ids cannot be told apart: not merged', () => {
    const odd = { blocks: [{ type: 'text' }] };
    assert.equal(baseOf(odd), null);
    assert.equal(mergeFolder({ base: baseOf(START), local: odd, remote: START }), null);
  });

  it('fields this version does not know are kept from the other device', () => {
    const phone = { ...START, futureField: { x: 1 } };
    assert.deepEqual(merge(START, phone).payload.futureField, { x: 1 });
  });

  it('the merge carries no stamp, so saving it stamps it as a change made here', () => {
    const out = merge(START, { ...START, modifiedAt: 500 });
    assert.equal(out.payload.modifiedAt, undefined);
  });
});

describe('fingerprints are kept per account', () => {
  it('read back as written, and nothing breaks on junk', () => {
    const store = new Map();
    const storage = { getItem: k => store.get(k) ?? null, setItem: (k, v) => store.set(k, v) };
    writeBases(storage, 'u1', { Arial: baseOf(START) });
    assert.deepEqual(readBases(storage, 'u1'), { Arial: baseOf(START) });
    store.set('austavia.cloudBase.u2', '{not json');
    assert.deepEqual(readBases(storage, 'u2'), {});
  });
});

describe('what opening a folder adds to a block is no change', () => {
  it('bookkeeping, a scroll position and the theme\'s paint on one device do not make a copy', () => {
    const opened = {
      ...START,
      blocks: [
        // Painted as utils/themePainting.js paints: the original kept in _base*.
        { ...task('t', ['a']), _version: 3, historyTriggers: ['tasks'], scrollTop: 120.5,
          bgColor: '#123', textColor: '#fff', _baseBgColor: '#000', _baseTextColor: '#eee',
          _themedBgColor: '#123', _themedTextColor: '#fff' },
        START.blocks[1]
      ]
    };
    const phone = { ...START, blocks: [task('t', ['a', 'b']), START.blocks[1]] };
    const out = mergeFolder({ base: baseOf(START), local: opened, remote: phone });
    assert.deepEqual(out.conflicts, []);
    assert.deepEqual(out.payload.blocks[0].tasks, ['a', 'b']);
  });

  it('a colour somebody picked is still a change -- kept beside the other device\'s task, field by field', () => {
    const picked = { ...START, blocks: [{ ...task('t', ['a']), bgColor: '#f00' }, START.blocks[1]] };
    const phone = { ...START, blocks: [task('t', ['a', 'b']), START.blocks[1]] };
    const out = mergeFolder({ base: baseOf(START), local: picked, remote: phone });
    assert.deepEqual(out.conflicts, []);
    assert.equal(out.payload.blocks[0].bgColor, '#f00');
    assert.deepEqual(out.payload.blocks[0].tasks, ['a', 'b']);
  });
});

// Asked 2026-11-17, after a text block was moved on the PC while its text was
// pasted on the phone, and the text went to a "(from phone ...)" copy.
describe('one block changed on both, in different fields, is merged field by field', () => {
  const block = (extra = {}) => ({ id: 'b', type: 'text', content: '', position: { x: 100, y: 100 }, ...extra });
  const start = { blocks: [block()], modeSettings: {}, modeOrders: {} };

  it('moved on one device, written in on the other: both kept, no copy', () => {
    const pc = { ...start, blocks: [block({ position: { x: 1030, y: 440 } })] };
    const phone = { ...start, blocks: [block({ content: '<p>pasted text</p>' })] };
    const out = mergeFolder({ base: baseOf(start), local: phone, remote: pc });
    assert.deepEqual(out.conflicts, []);
    assert.deepEqual(out.payload.blocks[0].position, { x: 1030, y: 440 });
    assert.equal(out.payload.blocks[0].content, '<p>pasted text</p>');
    assert.equal(out.fromLocal, true);
  });

  it('the same field changed on both is still the name thing', () => {
    const pc = { ...start, blocks: [block({ content: '<p>pc</p>' })] };
    const phone = { ...start, blocks: [block({ content: '<p>phone</p>' })] };
    assert.deepEqual(mergeFolder({ base: baseOf(start), local: phone, remote: pc }).conflicts, ['block b']);
  });

  it('a fingerprint from before fields were kept: the block as a whole, as before', () => {
    const old = baseOf(start);
    delete old.fields;
    const pc = { ...start, blocks: [block({ position: { x: 1, y: 1 } })] };
    const phone = { ...start, blocks: [block({ content: '<p>x</p>' })] };
    assert.deepEqual(mergeFolder({ base: old, local: phone, remote: pc }).conflicts, ['block b']);
  });
});

// Found 2026-12-19: a picture block in Sora's "A Home" lost its picture. The
// picture was in the cloud the whole time; the folder's link to it was gone.
// A device that reads a picture block without its picture (its stored file
// not found) has no `src`, and the merge took "no src here, the cloud's
// unchanged" as "removed here" -- and deleted it. Missing is not removed: a
// picture, a note's writing, a song, are only taken out by a change that
// says so, never by their absence on one side.
describe('a picture or writing missing on this device is not taken for removed', () => {
  const picture = (id, extra = {}) => ({ id, type: 'image', src: 'https://firebasestorage.googleapis.com/v0/b/x/o/p.png?alt=media', position: { x: 0, y: 0 }, ...extra });
  const start = { ...START, blocks: [picture('i'), note('n', '<p>hello</p>')] };

  it('a picture block read here without its picture keeps the picture the cloud has', () => {
    const { src, ...withoutPicture } = picture('i', { position: { x: 50, y: 0 } });
    const here = { ...start, blocks: [withoutPicture, note('n', '<p>hello</p>')] };
    const cloud = { ...start, blocks: [picture('i', { bgColor: '#333' }), note('n', '<p>hello</p>')] };
    const out = mergeFolder({ base: baseOf(start), local: here, remote: cloud });
    const block = out.payload.blocks.find(b => b.id === 'i');
    assert.equal(block.src, picture('i').src, 'the picture is still there');
    assert.deepEqual(block.position, { x: 50, y: 0 }, 'and the move made here is kept');
  });

  it('a note read here without its writing keeps the writing the cloud has', () => {
    const here = { ...start, blocks: [picture('i', { position: { x: 5, y: 5 } }), { id: 'n', type: 'text', bgColor: '#111' }] };
    const cloud = { ...start, blocks: [picture('i'), note('n', '<p>hello</p>')] };
    const out = mergeFolder({ base: baseOf(start), local: here, remote: cloud });
    assert.equal(out.payload.blocks.find(b => b.id === 'n').content, '<p>hello</p>');
  });

  it('a block changed only here, read here without its picture, keeps the picture the cloud has', () => {
    const { src, ...withoutPicture } = picture('i', { bgColor: '#444' });
    const here = { ...start, blocks: [withoutPicture, note('n', '<p>hello</p>')] };
    const out = mergeFolder({ base: baseOf(start), local: here, remote: start });
    const block = out.payload.blocks.find(b => b.id === 'i');
    assert.equal(block.src, picture('i').src);
    assert.equal(block.bgColor, '#444', 'the change made here is kept');
  });

  it('a field that is not a picture or writing can still be taken off here', () => {
    const before = { ...start, blocks: [picture('i', { crop: { x: 0, y: 0, w: 0.5, h: 0.5 } }), note('n', '<p>hello</p>')] };
    const { crop, ...uncropped } = picture('i', { crop: { x: 0, y: 0, w: 0.5, h: 0.5 }, position: { x: 9, y: 9 } });
    const here = { ...before, blocks: [uncropped, note('n', '<p>hello</p>')] };
    const cloud = { ...before, blocks: [picture('i', { crop: { x: 0, y: 0, w: 0.5, h: 0.5 }, bgColor: '#222' }), note('n', '<p>hello</p>')] };
    const out = mergeFolder({ base: baseOf(before), local: here, remote: cloud });
    assert.equal(out.payload.blocks.find(b => b.id === 'i').crop, undefined);
  });
});
