/**
 * A scrollbar that can be held on a touch screen -- every scroller in the app,
 * from one place.
 *
 * ## What was asked for
 *
 * 2026-12-17: "Playlist mode: make a minimum scrollbar length for you to be
 * able to scroll on phone and have it for all modes all scrollbar work."
 *
 * ## Why it is our own
 *
 * On Android the system's scrollbar is drawn over the page and cannot be
 * taken hold of; over a library of a few thousand tracks it is also a sliver
 * a few pixels long. Styling it does not help, since the system ignores the
 * styles there. So on a touch screen the system's bar is hidden (app.css,
 * `html.touch-scrollbars`) and this one handle stands in for it, over
 * whichever scroller was last scrolled: as long as the list is in proportion,
 * never shorter than MIN_THUMB_PX, wider to hold than it looks, and in the
 * scroller's own --sb-thumb colour.
 *
 * On a computer nothing here runs: the ordinary scrollbar can be held with a
 * mouse, and app.css gives its thumb the same minimum length.
 *
 * It shows while scrolling, as every scrollbar does (utils/idleScrollbar.js),
 * but stays HOLD_MS after the scrolling stops before it fades: a finger
 * needs that long to reach it, where a mouse is already at the edge.
 */
export const MIN_THUMB_PX = 48;
export const HOLD_MS = 1200;
const GRAB_WIDTH_PX = 28;

/** Where the handle sits and how long it is, or null when there is nothing to scroll. */
export function thumbBox({ scrollTop, scrollHeight, clientHeight, minLength = MIN_THUMB_PX }) {
  const range = scrollHeight - clientHeight;
  if (!(range > 1) || !(clientHeight > 0)) return null;
  const length = Math.min(clientHeight, Math.max(minLength, (clientHeight * clientHeight) / scrollHeight));
  const share = Math.max(0, Math.min(1, scrollTop / range));
  return { length, offset: (clientHeight - length) * share };
}

/** The scroll position for the handle moved `dy` pixels from where it was taken hold of. */
export function scrollTopForDrag({ startScrollTop, dy, scrollHeight, clientHeight, minLength = MIN_THUMB_PX }) {
  const range = scrollHeight - clientHeight;
  const box = thumbBox({ scrollTop: startScrollTop, scrollHeight, clientHeight, minLength });
  if (!box) return 0;
  const travel = clientHeight - box.length;
  const next = travel > 0 ? startScrollTop + (dy * range) / travel : startScrollTop;
  return Math.max(0, Math.min(range, next));
}

function scrollsDown(el, view) {
  if (el.scrollHeight <= el.clientHeight + 1) return false;
  return /(auto|scroll|overlay)/.test(view.getComputedStyle(el).overflowY);
}

/**
 * On a touch screen, hides the system's scrollbars and puts the handle in.
 * Returns a function that takes it out again.
 */
export function installTouchScrollbar(doc = document) {
  const view = doc.defaultView;
  if (!view?.matchMedia?.('(pointer: coarse)').matches) return () => {};
  doc.documentElement.classList.add('touch-scrollbars');

  const handle = doc.createElement('div');
  handle.className = 'touch-scrollbar';
  handle.setAttribute('aria-hidden', 'true');
  doc.body.appendChild(handle);

  let target = null;
  let drag = null;
  let hideTimer = 0;
  // Read once when a scroller is taken, not on every scroll: reading where it
  // is and what colour it is makes the page finish laying out first, inside
  // the very loop a long list is already behind in (reported 2026-12-19, "it
  // stutters and takes a long time going where your thumb went").
  let edges = null;
  let frame = 0;
  let wanted = null; // the scrollTop the finger asks for, applied once a frame

  const scrollerOf = el => (el === doc ? doc.scrollingElement || doc.documentElement : el);
  const viewBox = el => (el === doc.scrollingElement || el === doc.documentElement
    ? { top: 0, right: view.innerWidth }
    : el.getBoundingClientRect());

  const take = el => {
    target = el;
    const box = viewBox(el);
    edges = { top: box.top, right: box.right };
    const colour = view.getComputedStyle(el).getPropertyValue('--sb-thumb').trim();
    if (colour) handle.style.setProperty('--touch-thumb', colour);
    else handle.style.removeProperty('--touch-thumb');
    handle.style.left = `${edges.right - GRAB_WIDTH_PX}px`;
    handle.style.width = `${GRAB_WIDTH_PX}px`;
  };

  const hide = () => {
    if (drag) return;
    handle.classList.remove('shown');
  };
  const place = () => {
    if (!target?.isConnected) { handle.classList.remove('shown'); target = null; return; }
    const box = thumbBox({ scrollTop: target.scrollTop, scrollHeight: target.scrollHeight, clientHeight: target.clientHeight });
    if (!box) { handle.classList.remove('shown'); return; }
    handle.style.transform = `translateY(${edges.top + box.offset}px)`;
    handle.style.height = `${box.length}px`;
    handle.classList.add('shown');
    view.clearTimeout(hideTimer);
    hideTimer = view.setTimeout(hide, HOLD_MS);
  };

  const onScroll = event => {
    const el = scrollerOf(event.target);
    if (!el || el.nodeType !== 1) return;
    if (!drag && el !== target) {
      if (!scrollsDown(el, view)) return;
      take(el);
    }
    if (el === target) place();
  };
  const onResize = () => { if (target) take(target); };

  // At most once a frame, to where the finger is then: a phone reports moves
  // faster than it draws, and each one used to move a long list on its own.
  const applyDrag = () => {
    frame = 0;
    if (!target || wanted === null) return;
    target.scrollTop = wanted;
    wanted = null;
  };

  const onDown = event => {
    if (!target) return;
    event.preventDefault();
    event.stopPropagation();
    try { handle.setPointerCapture?.(event.pointerId); } catch { /* a pointer already gone */ }
    take(target);
    drag = { y: event.clientY, scrollTop: target.scrollTop };
    handle.classList.add('held');
  };
  const onMove = event => {
    if (!drag || !target) return;
    event.preventDefault();
    wanted = scrollTopForDrag({
      startScrollTop: drag.scrollTop,
      dy: event.clientY - drag.y,
      scrollHeight: target.scrollHeight,
      clientHeight: target.clientHeight
    });
    if (!frame) frame = view.requestAnimationFrame(applyDrag);
  };
  const onUp = () => {
    if (!drag) return;
    if (frame) { view.cancelAnimationFrame(frame); applyDrag(); }
    drag = null;
    handle.classList.remove('held');
    view.clearTimeout(hideTimer);
    hideTimer = view.setTimeout(hide, HOLD_MS);
  };

  doc.addEventListener('scroll', onScroll, { capture: true, passive: true });
  view.addEventListener('resize', onResize);
  handle.addEventListener('pointerdown', onDown);
  handle.addEventListener('pointermove', onMove);
  handle.addEventListener('pointerup', onUp);
  handle.addEventListener('pointercancel', onUp);

  return () => {
    doc.removeEventListener('scroll', onScroll, { capture: true });
    view.removeEventListener('resize', onResize);
    view.clearTimeout(hideTimer);
    handle.remove();
    doc.documentElement.classList.remove('touch-scrollbars');
  };
}
