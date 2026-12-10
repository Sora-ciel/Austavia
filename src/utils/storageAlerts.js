/**
 * Telling somebody their cloud storage is filling up, before it stops them.
 *
 * ## What was asked for
 *
 * "I think there needs to be a pop up that says if your storage is full, so
 * that people actually know." — 2026-09-27.
 *
 * ## What was already there, and why it was not enough
 *
 * `syncErrors.js` produces a good sentence for somebody whose upload has just
 * been refused, and the app shows it in a banner. But it is only ever reached
 * from the `catch` around an upload — so the first anybody hears about a
 * ceiling is a picture that did not save. The figure in the right-hand panel
 * is the other half, and it is behind a panel nobody opens unless they already
 * suspect something.
 *
 * So the account's own record is watched instead, and the person is told when
 * it *changes*: once when it is nearly full, once when it is full. The words
 * are the same words the failure uses, because a warning that reads
 * differently from the eventual error is two problems to understand rather
 * than one.
 *
 * ## Announcing a change, not a state
 *
 * The record is written on every upload and every delete, so a state alone
 * would put the same banner back on screen every few seconds for as long as
 * somebody stayed over the line. What is announced is the *crossing*, and only
 * ever upwards: filling up is news, and emptying is the thing they were asked
 * to do.
 *
 * Dropping back to comfortable forgets what was said, so the next time it
 * fills up it says so again. Anything else means a person who cleared some
 * space in March is never warned again.
 */

/** How bad it has to get before anything is said, worst first. */
const ANNOUNCED_STATES = ['full', 'nearly'];

/** Whether one state is worse than another. */
function severity(state) {
  const rank = ANNOUNCED_STATES.indexOf(state);
  return rank === -1 ? -1 : ANNOUNCED_STATES.length - rank;
}

const MESSAGES = {
  // Deliberately the same sentence `syncErrors.js` gives when an upload is
  // actually refused. Hearing it first as a warning and then again as the
  // reason is one idea, not two.
  full:
    'Your cloud storage is full, so images and audio are not being uploaded. '
    + 'Delete some to free space — your notes themselves keep syncing.',
  nearly:
    'Your cloud storage is nearly full. Images and audio will stop uploading '
    + 'when it runs out; your notes themselves will keep syncing.'
};

/**
 * The same warning, kept on screen until somebody dismisses it.
 *
 * Asked 2026-12-10: "the message for storage nearly full shouldn't appear
 * multiple times. only once and i think have it device saved that you clicked
 * dismiss ... if you remove then put enough for it to talk about the storage
 * again yeah it should come back. but without a change of that state it should
 * only show as much till you dismiss then stop."
 *
 * `storageAnnouncement` remembered what had been said in memory only, so every
 * launch and every sign-in said it again. Here:
 *
 * - `dismissed` is the state somebody pressed Dismiss on, kept on this device
 *   (App.svelte stores it per account). Nothing at or under it is said again.
 * - `shown` is what this run of the app has already put up, so a record
 *   rewritten on every upload does not put it back each time.
 * - Room again forgets the dismissal; going down to a milder state lowers it
 *   to that state. Either way, filling up again is a change, and is said.
 *
 * `message` is the warning still owed (even when `show` is false because it is
 * already up), so the caller can tell its Dismiss apart from other notices.
 */
export function storageNotice({ state = 'ok', dismissed = '', shown = '' } = {}) {
  const now = severity(state);
  if (now === -1) return { show: false, message: '', dismissed: '' };

  const settled = severity(dismissed) > now ? state : dismissed;
  if (now <= severity(settled)) return { show: false, message: '', dismissed: settled };

  return { show: shown !== state, message: MESSAGES[state] || '', dismissed: settled };
}
