import { test } from 'node:test';
import assert from 'node:assert/strict';

import { sheetAfter, centredScrollTop, SWIPE_UP_PX } from '../src/utils/calendarSheet.js';

// Asked 2026-12-19, and wanted -- not an accident. Sora, of a time block on
// the phone: "instead of showing the whole page like that, when you click it
// opens the keyboard and shows above [it] the change of name ... at first when
// clicking it still shows the calendar and slides the calendar to show in the
// middle of the space above the new thing that pops up, where there's the name
// [of] the calendar block you added. And then from that thing where there's
// the name you can slide it up or click somewhere in it other than the name to
// open the page of the block. And that page will show the background like the
// calendar mode."

test('pressing a time block on the phone opens the sheet with its name, not the whole page', () => {
  assert.equal(sheetAfter('closed', 'open'), 'sheet');
});

test('pressing the sheet anywhere but the name opens the block\'s page', () => {
  assert.equal(sheetAfter('sheet', 'pressOutsideName'), 'page');
  assert.equal(sheetAfter('sheet', 'pressName'), 'sheet');
});

test('sliding the sheet up opens the block\'s page; a short slide does not', () => {
  assert.equal(sheetAfter('sheet', { swipeUp: SWIPE_UP_PX + 1 }), 'page');
  assert.equal(sheetAfter('sheet', { swipeUp: SWIPE_UP_PX - 10 }), 'sheet');
});

test('pressing the calendar above the sheet puts it away', () => {
  assert.equal(sheetAfter('sheet', 'pressCalendar'), 'closed');
});

test('Back on the page, or Done, closes it', () => {
  assert.equal(sheetAfter('page', 'back'), 'closed');
  assert.equal(sheetAfter('sheet', 'done'), 'closed');
});

test('the calendar slides so the block sits in the middle of the room above the sheet', () => {
  // The block is 600-660 in the day; the calendar shows 0-400 of the screen
  // above the sheet, its top at 0.
  const top = centredScrollTop({ blockTop: 600, blockHeight: 60, roomTop: 0, roomBottom: 400 });
  assert.equal(top, 600 + 30 - 200);
  assert.equal(centredScrollTop({ blockTop: 50, blockHeight: 60, roomTop: 0, roomBottom: 400 }), 0, 'never above the top');
});
