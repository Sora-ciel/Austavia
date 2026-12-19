/**
 * A time block on the phone: a sheet with its name first, its page after.
 *
 * Asked 2026-12-19 (Sora): "instead of showing the whole page like that, when
 * you click it opens the keyboard and shows above [it] the change of name ...
 * at first when clicking it still shows the calendar and slides the calendar
 * to show in the middle of the space above the new thing that pops up ...
 * then from that thing where there's the name you can slide it up or click
 * somewhere in it other than the name to open the page of the block. And that
 * page will show the background like the calendar mode."
 *
 * So: 'closed' -> 'sheet' (the name, above the keyboard, the calendar still in
 * view) -> 'page' (every setting, over the folder's background). This
 * decides; CalendarBlock.svelte and CalendarSheet.svelte carry it out.
 * Tests: test/calendarSheet.test.js.
 */

/** How far up the sheet is slid before it opens the page. */
export const SWIPE_UP_PX = 40;

/**
 * The next state after something happened: 'open', 'pressName',
 * 'pressOutsideName', 'pressCalendar', 'back', 'done', or { swipeUp: px }.
 */
export function sheetAfter(state, event) {
  if (event === 'open') return 'sheet';
  if (event === 'back' || event === 'done') return 'closed';
  if (state === 'sheet') {
    if (event === 'pressOutsideName') return 'page';
    if (event === 'pressCalendar') return 'closed';
    if (event && typeof event === 'object' && Number(event.swipeUp) > SWIPE_UP_PX) return 'page';
  }
  return state;
}

/**
 * The calendar's scroll that puts a block in the middle of the room left
 * above the sheet. `blockTop`/`blockHeight` in the day's own pixels;
 * `roomTop`/`roomBottom` the part of the scroller that shows, in the same
 * units from the scroller's top.
 */
export function centredScrollTop({ blockTop, blockHeight, roomTop = 0, roomBottom }) {
  const middle = roomTop + (roomBottom - roomTop) / 2;
  return Math.max(0, Math.round(blockTop + blockHeight / 2 - middle));
}
