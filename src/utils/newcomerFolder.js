/**
 * The newcomer folder: one folder that shows how Austavia works in every
 * mode it has.
 *
 * Asked 2026-11-21: "take your time to also create a beginner, or newcomer
 * folder that shows how the app works in all the modes we have rn." PENDING
 * had owed it since 2026-10-12 ("an example folder instead of an empty
 * canvas"), with Sora's own drawings to come later.
 *
 * It is an ordinary folder, built from the same blocks anybody makes, which
 * is the lesson itself: one folder, the same blocks, a different way of
 * showing them in each mode (CLAUDE.md, "a mode only shows blocks"). So:
 *   - Canvas lays every block out on the board, where each one was put;
 *   - Simple Note shows them in columns, Single Note the writing;
 *   - Page shows the ones put on its page, one under another, two side by side;
 *   - Task shows the task list, Calendar the calendar;
 *   - Habit Tracker shows the habits in the folder's settings;
 *   - Playlist is music on this device, so the guide says how to add some.
 *
 * Made on a fresh device with no folders (App.svelte), where the newcomer
 * pages open over it (utils/newcomerPages.js). It is theirs once made: they
 * can change it, rename it or throw it away, and it syncs like any folder.
 *
 * `newcomerFolder` is pure: today's date and the ids come in, so it can be
 * tested and every device makes the same shape.
 */

export const NEWCOMER_FOLDER_NAME = 'Welcome to Austavia';

/** The day `days` after a 'YYYY-MM-DD' key, as a key. */
function dayAfter(key, days) {
  const [y, m, d] = key.split('-').map(Number);
  const date = new Date(Date.UTC(y, m - 1, d + days));
  return date.toISOString().slice(0, 10);
}

const p = text => `<p>${text}</p>`;
const h = text => `<h2>${text}</h2>`;

/**
 * The folder's writing: where the guide is, and what to try here. The guide
 * itself was one long block in this folder (asked 2026-11-22) and is now the
 * newcomer pages, over the mode (utils/newcomerPages.js, asked 2026-12-17),
 * so this folder is what is left to try -- option (a), agreed 2026-12-19.
 */
export const START_NOTE_HTML =
  h('Welcome to Austavia')
  + p('This folder is yours to try things in: tick the tasks, move the blocks, switch modes and see the same blocks shown another way.')
  + p('The guide to everything is in <strong>Settings &gt; Newcomer pages</strong>.');

/** The writing in the folder. */
export const NEWCOMER_NOTES = [{ key: 'guide', content: START_NOTE_HTML }];

/**
 * The folder, as stored. `today` is the device's day ('YYYY-MM-DD'); `newId`
 * makes ids (crypto.randomUUID in the app).
 */
export function newcomerFolder({ today, newId = () => crypto.randomUUID() } = {}) {
  const ids = {};
  const id = key => (ids[key] ||= newId());

  // The Canvas as Sora laid it out (2026-11-22, "I think it's a bit better
  // turned like that"): the writing on the left, with the clock, the
  // calendar and the task list beside it.
  const CANVAS = {
    // The note where the guide was; the guide is the newcomer pages now.
    guide: { position: { x: 20, y: 3 }, size: { width: 520, height: 220 } },
    clock: { position: { x: 20, y: 239 }, size: { width: 260, height: 150 } },
    calendar: { position: { x: 556, y: 12 }, size: { width: 488, height: 886 } },
    tasks: { position: { x: 1060, y: 10 }, size: { width: 305, height: 883 } }
  };
  const notes = NEWCOMER_NOTES.map(note => ({
    id: id(note.key),
    type: 'text',
    content: note.content,
    src: '',
    ...CANVAS[note.key]
  }));

  const tasks = {
    id: id('tasks'),
    type: 'task',
    title: 'Try these',
    content: '',
    src: '',
    tasks: [
      { id: newId(), text: 'Tick me when done', done: false },
      { id: newId(), text: 'Double-click me to change what I say', done: false },
      { id: newId(), text: 'Right-click me (hold on a phone) to give me an objective', done: false },
      {
        id: newId(),
        text: 'Drink three glasses of water',
        done: false,
        goal: { kind: 'count', target: 3, progress: 1, daily: true, day: today, runningSince: null, finishedAt: null }
      },
      { id: newId(), text: 'Open the newcomer folder', done: true }
    ],
    ...CANVAS.tasks
  };

  const clock = {
    id: id('clock'),
    type: 'clock',
    content: '',
    src: '',
    hour12: false,
    showSeconds: false,
    showDate: true,
    alarmTime: '07:00',
    alarmEnabled: false,
    ...CANVAS.clock
  };

  const calendar = {
    id: id('calendar'),
    type: 'calendar',
    title: 'Calendar',
    content: '',
    src: '',
    events: [
      { id: newId(), date: today, start: 9 * 60, end: 10 * 60, title: 'Look around Austavia', allDay: false, color: '' },
      { id: newId(), date: today, start: 12 * 60 + 30, end: 13 * 60 + 30, title: 'Lunch', allDay: false, color: '' },
      { id: newId(), date: dayAfter(today, 1), start: 18 * 60, end: 19 * 60, title: 'Draw something', allDay: false, color: '' },
      {
        id: newId(),
        date: today,
        start: 20 * 60,
        end: 20 * 60 + 30,
        title: 'Plan the week (repeats every week)',
        allDay: false,
        color: '',
        repeat: { every: 1, unit: 'week' },
        skip: []
      }
    ],
    ...CANVAS.calendar
  };

  // A week of marks, so the tracker has something to show on its first day.
  const log = marks => Object.fromEntries(marks.map(([back, mark]) => [dayAfter(today, -back), mark]));
  const habits = [
    { id: newId(), name: 'Read', log: log([[6, 'done'], [5, 'done'], [4, 'missed'], [3, 'done'], [2, 'skipped'], [1, 'done']]) },
    { id: newId(), name: 'Walk', log: log([[5, 'done'], [3, 'done'], [1, 'done']]) },
    { id: newId(), name: 'Stretch', log: {} }
  ];

  // The page: the note first, then the things to try -- two side by side,
  // then the calendar.
  const page = {
    rows: [
      { cells: [{ blockId: id('guide') }] },
      { cells: [{ blockId: id('tasks') }, { blockId: id('clock') }] },
      { cells: [{ blockId: id('calendar') }] }
    ]
  };

  return {
    blocks: [...notes, tasks, clock, calendar],
    modeSettings: { page, habit: { habits }, simple: { columnCount: 2 } }
  };
}
