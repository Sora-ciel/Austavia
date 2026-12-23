/**
 * A tap outside an open pop-up only closes it.
 *
 * ## What was asked for
 *
 * 2026-12-23: "to get out of menu modes or settings pop up, we'll have the
 * touch outside of it to close them not focus or do the thing inside of the
 * modes. it will just serve at removing the mode ... because else the
 * keyboard will show instantly every time and it's annoying. but it doesn't
 * include long press and pc clicks." Then: "swipes stay the same, do all the
 * pop ups".
 *
 * ## How
 *
 * Every pop-up carries `data-popup` (POPUP_ATTRIBUTE) while it is open --
 * clickOutside.js sets it on whatever it guards, the rest have it in their
 * markup. When a finger goes down, this notes whether one is open and
 * whether the finger is inside one or on the bar. When it lifts, a short,
 * still touch outside them all is a dismissing tap: the lift is cancelled,
 * which is what stops the browser making it a click and a focus (and so the
 * keyboard). The press itself still went through, since a swipe or a long
 * press starts the same way and must stay as it was -- so pop-ups that close
 * on a press have closed already, and those that close on a click (the Menu,
 * Settings) are sent a click on the page itself, outside everything.
 *
 * A pop-up with a backdrop needs nothing: the tap lands on the backdrop.
 * The bar is let through, so Settings open and a tap on Mode opens Mode.
 *
 * Tests: test/popupTap.test.js.
 */
import { LONG_PRESS_MS, MOVE_TOLERANCE } from './longPress.js';

export const POPUP_ATTRIBUTE = 'data-popup';
const POPUP = `[${POPUP_ATTRIBUTE}]`;
const BAR = '.controls';

/** Whether a finger's touch should only close the open pop-ups. */
export function isDismissTap({ pointerType, popupOpen, inPopup, onBar, duration, moved }) {
  return pointerType === 'touch'
    && Boolean(popupOpen)
    && !inPopup
    && !onBar
    && !moved
    && duration < LONG_PRESS_MS;
}

// Some pop-ups stay in the page while closed, hidden; any one shown counts.
function popupIsOpen(doc) {
  return [...(doc.querySelectorAll?.(POPUP) || [])].some(el => el.getClientRects?.().length);
}

/** Installs the guard on the page; returns a function that takes it out. */
export function installPopupTapGuard(doc = document, {
  now = () => performance.now(),
  MouseEvent: MakeEvent = globalThis.MouseEvent
} = {}) {
  const view = doc.defaultView;
  if (!view) return () => {};
  let press = null;
  let swallow = false;

  const onDown = event => {
    swallow = false;
    if (event.pointerType !== 'touch') { press = null; return; }
    const target = event.target;
    press = {
      at: now(),
      x: event.clientX,
      y: event.clientY,
      moved: false,
      popupOpen: popupIsOpen(doc),
      inPopup: Boolean(target?.closest?.(POPUP)),
      onBar: Boolean(target?.closest?.(BAR))
    };
  };
  const onMove = event => {
    if (!press || event.pointerType !== 'touch') return;
    if (Math.abs(event.clientX - press.x) > MOVE_TOLERANCE || Math.abs(event.clientY - press.y) > MOVE_TOLERANCE) press.moved = true;
  };
  const onUp = event => {
    if (!press || event.pointerType !== 'touch') return;
    swallow = isDismissTap({ pointerType: 'touch', ...press, duration: now() - press.at });
    press = null;
  };
  const onTouchEnd = event => {
    if (!swallow) return;
    swallow = false;
    if (event.cancelable !== false) event.preventDefault();
    event.stopPropagation();
    if (MakeEvent) doc.documentElement.dispatchEvent(new MakeEvent('click', { bubbles: true, cancelable: true }));
  };

  view.addEventListener('pointerdown', onDown, true);
  view.addEventListener('pointermove', onMove, true);
  view.addEventListener('pointerup', onUp, true);
  view.addEventListener('touchend', onTouchEnd, { capture: true, passive: false });
  return () => {
    view.removeEventListener('pointerdown', onDown, true);
    view.removeEventListener('pointermove', onMove, true);
    view.removeEventListener('pointerup', onUp, true);
    view.removeEventListener('touchend', onTouchEnd, { capture: true });
  };
}
