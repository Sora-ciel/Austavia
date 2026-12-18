import { test, describe, it } from 'node:test';
import assert from 'node:assert/strict';

import {
  snap, normalizeEvents, parseTime, formatTime, formatLength, addDays, eventsOn, layoutDay,
  clickedSlot, draggedSlot, movedBy, resizedTo, withTypedTime, eventEditorAsPage
} from '../src/utils/calendar.js';

// Asked 2026-11-10: "put time blocks easily of what you will do at a certain
// hour ... maybe you want to do something for 12min till the next hour.
// maybe it's a clean 1h block. or maybe 30. be able to have the day blocked."

test('a block from 12 minutes before the hour to the hour can be made by typing the times', () => {
  const event = { id: 'e', date: '2026-11-10', start: 600, end: 660, title: 'Run' };
  const fromTyping = withTypedTime(withTypedTime(event, 'start', '10:48'), 'end', '11:00');
  assert.deepEqual([fromTyping.start, fromTyping.end], [648, 660]);
  assert.equal(formatLength(fromTyping.end - fromTyping.start), '12 min');
});

test('a click on an empty hour makes a clean one-hour block from the quarter hour clicked', () => {
  assert.deepEqual(clickedSlot(9 * 60 + 7), { start: 540, end: 600 });
  assert.deepEqual(clickedSlot(9 * 60 + 40), { start: 570, end: 630 });
  assert.deepEqual(clickedSlot(23 * 60 + 50), { start: 1380, end: 1440 });
});

test('dragging across the day makes a block of what was dragged, to 5 minutes, either way round', () => {
  assert.deepEqual(draggedSlot(600, 631), { start: 600, end: 630 });
  assert.deepEqual(draggedSlot(631, 600), { start: 600, end: 630 });
  assert.equal(draggedSlot(600, 601), null);
});

test('moving and stretching a block go by 5 minutes and stay within the day', () => {
  const e = { start: 600, end: 630 };
  assert.deepEqual(movedBy(e, 13), { start: 615, end: 645 });
  assert.deepEqual(movedBy(e, -2000), { start: 0, end: 30 });
  assert.deepEqual(resizedTo(e, 'end', 692), { start: 600, end: 690 });
  assert.deepEqual(resizedTo(e, 'start', 700), { start: 625, end: 630 });
  assert.equal(snap(648), 650);
});

test('a time can be typed the ways people write it', () => {
  assert.equal(parseTime('9'), 540);
  assert.equal(parseTime('9:12'), 552);
  assert.equal(parseTime('9h12'), 552);
  assert.equal(parseTime('0912'), 552);
  assert.equal(parseTime('9pm'), 1260);
  assert.equal(parseTime('12am'), 0);
  assert.equal(parseTime('25:00'), null);
  assert.equal(parseTime('soon'), null);
  assert.equal(formatTime(552), '9:12');
  assert.equal(formatTime(1260, true), '9:00 pm');
});

test('a day blocked is kept apart from the timed blocks of that day', () => {
  const events = [
    { id: 'a', date: '2026-11-10', start: 0, end: 1440, title: 'Off', allDay: true },
    { id: 'b', date: '2026-11-10', start: 600, end: 660, title: 'Gym' },
    { id: 'c', date: '2026-11-11', start: 600, end: 660, title: 'Other day' }
  ];
  const day = eventsOn(events, '2026-11-10');
  assert.deepEqual(day.allDay.map(e => e.id), ['a']);
  assert.deepEqual(day.timed.map(e => e.id), ['b']);
});

test('blocks at the same time sit side by side', () => {
  const laid = layoutDay([
    { id: 'a', start: 600, end: 660 },
    { id: 'b', start: 630, end: 690 },
    { id: 'c', start: 700, end: 720 }
  ]);
  const by = Object.fromEntries(laid.map(l => [l.event.id, [l.column, l.columns]]));
  assert.deepEqual(by, { a: [0, 2], b: [1, 2], c: [0, 1] });
});

test('the events sync as the block\'s, and keep what a newer build adds', () => {
  const [e] = normalizeEvents([{ id: 'a', date: '2026-11-10', start: 600, end: 602, title: 'x', colour: 'red' }, { id: 'b', date: 'tomorrow' }]);
  assert.deepEqual([e.start, e.end, e.colour], [600, 605, 'red']);
});

test('days follow on across a month', () => {
  assert.equal(addDays('2026-11-30', 1), '2026-12-01');
  assert.equal(addDays('2026-01-01', -1), '2025-12-31');
});

// Asked 2026-11-10: "For the calendar add a 7 day layout", and Ctrl to change
// the height of an hour, "saved per device".
import { weekOf } from '../src/utils/calendar.js';
import { readHourHeight, writeHourHeight, zoomedHour, readView, writeView, MIN_HOUR, MAX_HOUR } from '../src/utils/calendarView.js';

function memoryStorage() {
  const map = new Map();
  return { getItem: k => (map.has(k) ? map.get(k) : null), setItem: (k, v) => map.set(k, String(v)) };
}

test('the 7-day view is the week holding the day, Monday first', () => {
  assert.deepEqual(weekOf('2026-11-10'), ['2026-11-09', '2026-11-10', '2026-11-11', '2026-11-12', '2026-11-13', '2026-11-14', '2026-11-15']);
  assert.equal(weekOf('2026-11-15')[0], '2026-11-09');
  assert.equal(weekOf('2026-11-16')[0], '2026-11-16');
});

test('Ctrl and the wheel change the height of an hour, and this device keeps it', () => {
  const storage = memoryStorage();
  assert.equal(readHourHeight(storage, true), 64);
  // Up makes the hours taller: turned round on 2026-11-10, then turned back on
  // 2026-11-11 -- "i guess i was wrong the first time".
  const taller = zoomedHour(64, -100);
  assert.ok(taller > 64);
  writeHourHeight(storage, true, taller);
  assert.equal(readHourHeight(storage, true), taller);
  assert.equal(readHourHeight(storage, false), 44, 'a block keeps its own');
  assert.ok(zoomedHour(64, 100) < 64);
  assert.equal(zoomedHour(MAX_HOUR, -100), MAX_HOUR);
  assert.equal(zoomedHour(MIN_HOUR, 100), MIN_HOUR);
});

test('day or 7 days is kept per calendar on this device', () => {
  const storage = memoryStorage();
  assert.equal(readView(storage, 'c1'), 'day');
  writeView(storage, 'c1', 'week');
  assert.equal(readView(storage, 'c1'), 'week');
  assert.equal(readView(storage, 'c2'), 'day');
});

// Asked 2026-11-16: "make it so that we can make a task repeat. every day,
// every two days, every week at that day etc".
describe('a task can repeat', async () => {
  const cal = await import('../src/utils/calendar.js');
  const base = { id: 'r', date: '2026-11-16', start: 540, end: 600, title: 'Run' };
  const on = (event, key) => cal.eventsOn([event], key).timed.map(e => e.title);

  it('every day: on its day and every day after, never before', () => {
    const e = { ...base, repeat: { every: 1, unit: 'day' } };
    assert.deepEqual(on(e, '2026-11-15'), []);
    for (const key of ['2026-11-16', '2026-11-17', '2026-12-31']) assert.deepEqual(on(e, key), ['Run']);
  });

  it('every two days: one day on, one day off', () => {
    const e = { ...base, repeat: { every: 2, unit: 'day' } };
    assert.deepEqual(['2026-11-17', '2026-11-18', '2026-11-19', '2026-11-20'].map(k => on(e, k).length), [0, 1, 0, 1]);
  });

  it('every week, on that day of the week', () => {
    const e = { ...base, repeat: { every: 1, unit: 'week' } }; // a Monday
    assert.deepEqual(['2026-11-23', '2026-11-24', '2026-11-30'].map(k => on(e, k).length), [1, 0, 1]);
    assert.match(cal.describeRepeat(e.repeat, e.date, { locale: 'en-US' }), /Every week on Monday/);
  });

  it('every month on the same date, passing over a month without it', () => {
    const e = { ...base, date: '2026-01-31', repeat: { every: 1, unit: 'month' } };
    assert.deepEqual(['2026-02-28', '2026-03-31', '2026-04-30'].map(k => on(e, k).length), [0, 1, 0]);
  });

  it('one day can be deleted and the rest stay', () => {
    const e = cal.withDaySkipped({ ...base, repeat: { every: 1, unit: 'day' } }, '2026-11-18');
    assert.deepEqual(['2026-11-17', '2026-11-18', '2026-11-19'].map(k => on(e, k).length), [1, 0, 1]);
  });

  it('dragging one of its days to the next day moves every day of it', () => {
    const e = { ...base, repeat: { every: 1, unit: 'week' } };
    const moved = cal.shiftedBy(e, '2026-11-30', '2026-12-01'); // a Monday's to Tuesday
    assert.equal(moved.date, '2026-11-17');
    assert.deepEqual(['2026-11-23', '2026-11-24'].map(k => on(moved, k).length), [0, 1]);
  });

  it('a repeat this version cannot read is kept, and the task shows on its own day only', () => {
    const e = cal.normalizeEvent({ ...base, repeat: { unit: 'fortnightly-on-a-full-moon' } });
    assert.deepEqual(e.repeat, { unit: 'fortnightly-on-a-full-moon' });
    assert.deepEqual([on(e, '2026-11-16').length, on(e, '2026-11-17').length], [1, 0]);
  });
});

// Asked 2026-11-17: "it blocks also creating a block of time on the same
// click as the one to focus".
describe('the first press on a calendar that is not focused only focuses it', async () => {
  const { pressOnlyFocuses } = await import('../src/utils/calendar.js');
  it('in a mode with blocks, an unfocused calendar takes the press as focus only', () => {
    assert.equal(pressOnlyFocuses({ big: false, focused: false }), true);
  });
  it('once focused, a press makes or moves a task', () => {
    assert.equal(pressOnlyFocuses({ big: false, focused: true }), false);
  });
  it('Calendar mode\'s own calendar never waits to be focused', () => {
    assert.equal(pressOnlyFocuses({ big: true, focused: false }), false);
  });
});

// Asked 2026-11-17: "on phone we can widen the calendar with touch", like
// Ctrl+wheel on a computer.
describe('two fingers widen the hours on a phone', async () => {
  const { pinchedHour, MIN_HOUR, MAX_HOUR } = await import('../src/utils/calendarView.js');
  it('fingers moving apart make the hours taller, together shorter', () => {
    assert.equal(pinchedHour(60, 100, 150), 90);
    assert.equal(pinchedHour(60, 100, 50), 30);
  });
  it('never past the limits', () => {
    assert.equal(pinchedHour(60, 100, 10000), MAX_HOUR);
    assert.equal(pinchedHour(60, 100, 1), MIN_HOUR);
  });
});

// Asked 2026-12-02: "if i change the start hour. it should keep the same end
// hour instead of changing the end time too". Typing a start is not moving
// the block -- dragging it is (movedBy keeps its length). A typed start
// leaves the end where it was.
test('typing a new start hour keeps the same end hour', () => {
  const event = { id: 'e', date: '2026-12-02', start: 600, end: 660, title: 'Run' };
  assert.deepEqual(withTypedTime(event, 'start', '9:30'), { ...event, start: 570, end: 660 });
  assert.deepEqual(withTypedTime(event, 'start', '10:45'), { ...event, start: 645, end: 660 });
});

test('a typed start at or after the end is not taken, as a typed end before the start is not', () => {
  const event = { id: 'e', date: '2026-12-02', start: 600, end: 660, title: 'Run' };
  assert.equal(withTypedTime(event, 'start', '11:00'), null);
  assert.equal(withTypedTime(event, 'start', '12:00'), null);
});

test('dragging a block still moves it whole, keeping its length', () => {
  const event = { id: 'e', date: '2026-12-02', start: 600, end: 660, title: 'Run' };
  assert.deepEqual(movedBy(event, -30), { ...event, start: 570, end: 630 });
});

// Asked 2026-12-02: on a phone, touching a time block should "open a page
// from the block with animation ... and have the name of the block above so
// that when the keyboard opens it doesn't block". A computer keeps the small
// editor beside the block.
test('on a phone a time block opens as a page; on a computer as the small editor', () => {
  assert.equal(eventEditorAsPage({ width: 390, height: 844, coarse: true }), true);
  assert.equal(eventEditorAsPage({ width: 844, height: 390, coarse: true }), true);
  assert.equal(eventEditorAsPage({ width: 1440, height: 900, coarse: false }), false);
});

// Asked 2026-12-17, and wanted -- not an accident: "when adding blocks of
// time ... generally add a new block a bit higher than where you click, since
// if a block ends just where you want to get your next one you don't want to
// aim for exactly where the new block would start, or you might open the
// other block instead or change its time. And if there's already a block
// around the 15 minutes you're aiming, it creates the next block just after,
// upward to an extent of 15 min. After that the block just creates itself at
// a space." Also: "being able to zoom a bit more the hours".

test('a new block starts a little above where the finger presses', () => {
  // Pressed at 10:22: the block starts at 10:15, not 10:22 or 10:30.
  assert.equal(clickedSlot(10 * 60 + 22).start, 10 * 60 + 15);
  // Pressed a little past the hour: the hour -- even at 10:16, where the
  // quarter hour under the finger (10:15) would put its top right at the finger.
  assert.equal(clickedSlot(10 * 60 + 12).start, 10 * 60);
  assert.equal(clickedSlot(10 * 60 + 16).start, 10 * 60);
});

test('pressed just under a block, the new one starts where that block ends', () => {
  const before = [{ start: 9 * 60, end: 10 * 60 + 20 }];
  assert.deepEqual(clickedSlot(10 * 60 + 30, before), { start: 10 * 60 + 20, end: 11 * 60 + 20 });
  assert.equal(clickedSlot(10 * 60 + 35, before).start, 10 * 60 + 20);
});

test('more than 15 minutes under a block, the new one starts where it was pressed', () => {
  const before = [{ start: 9 * 60, end: 10 * 60 }];
  assert.equal(clickedSlot(10 * 60 + 40, before).start, 10 * 60 + 30);
});

test('a block lower down the day does not pull a new one down to it', () => {
  const later = [{ start: 11 * 60, end: 12 * 60 }];
  assert.equal(clickedSlot(10 * 60 + 22, later).start, 10 * 60 + 15);
});

test('the hours zoom further than before', async () => {
  const { MAX_HOUR } = await import('../src/utils/calendarView.js');
  assert.ok(MAX_HOUR >= 360, `an hour can be ${MAX_HOUR}px tall`);
});
