/**
 * How smoothly scrolling actually ran, for the diagnostics report.
 *
 * Asked 2026-11-27: scrolling in a text block on the Canvas is not smooth in
 * the Linux app ("low fps"), and the engine there (WebKitGTK) cannot be
 * measured from outside. So the app times its own frames while something
 * scrolls: from the first scroll event until nothing has scrolled for a
 * moment, every frame's length is kept, and each scroll is summarised as one
 * line in "Copy diagnostics". Only on the device, never saved.
 *
 * summariseFrames is the deciding part, pure so it can be tested; the
 * listening is installScrollFrames.
 */

/** A frame longer than this is one a person sees as a stutter at 60 Hz. */
export const LONG_FRAME_MS = 25;
/** Nothing scrolled for this long: the scroll is over. */
export const SCROLL_END_MS = 250;
const KEPT = 12;

export function summariseFrames(intervals) {
  const list = (intervals || []).filter(n => Number.isFinite(n) && n > 0);
  if (!list.length) return null;
  const sorted = [...list].sort((a, b) => a - b);
  const at = q => sorted[Math.min(sorted.length - 1, Math.floor(sorted.length * q))];
  const total = list.reduce((a, b) => a + b, 0);
  return {
    frames: list.length,
    fps: Math.round((list.length * 1000) / total),
    median: +at(0.5).toFixed(1),
    p90: +at(0.9).toFixed(1),
    worst: +sorted[sorted.length - 1].toFixed(1),
    long: list.filter(n => n > LONG_FRAME_MS).length
  };
}

export function formatScrollFrames(records) {
  if (!records?.length) return ['scrolling: nothing recorded yet -- scroll something, then copy again'];
  return [
    'scrolling (latest last): where · fps · median/p90/worst ms · long frames/frames',
    ...records.map(r =>
      `  ${r.where} · zoom ${r.zoom} · ${r.fps} fps · ${r.median}/${r.p90}/${r.worst} ms · ${r.long}/${r.frames} long`)
  ];
}

const records = [];
export function scrollFrameRecords() {
  return records.slice();
}

function describe(el) {
  if (!el || el.nodeType !== 1) return 'page';
  const block = el.closest?.('[data-block-id]');
  const type = block ? ([...block.classList].find(c => !['note', 'focused', 'moving', 'on-page'].includes(c)) || 'block') : '';
  const own = (el.className && typeof el.className === 'string') ? el.className.split(' ')[0] : el.tagName.toLowerCase();
  return block ? `${type} ${own}` : own;
}

export function installScrollFrames(doc = document) {
  const view = doc.defaultView;
  if (!view?.requestAnimationFrame) return () => {};
  let current = null; // { el, ends: [], lengths: [], last, lastScroll }

  const finish = () => {
    // The frames spent waiting to see whether the scroll was over are not
    // part of it: only frames that ended by the last scroll's next frame.
    const cut = current.lastScroll + 34;
    const lengths = current.lengths.filter((_, i) => current.ends[i] <= cut);
    const summary = summariseFrames(lengths);
    if (summary && summary.frames >= 5) {
      const zoom = doc.querySelector('.canvas-inner')?.style.transform?.match(/scale\(([\d.]+)\)/)?.[1] || '-';
      records.push({ where: describe(current.el), zoom, ...summary });
      if (records.length > KEPT) records.shift();
    }
    current = null;
  };
  const tick = t => {
    if (!current) return;
    if (current.last !== null) {
      current.lengths.push(t - current.last);
      current.ends.push(t);
    }
    current.last = t;
    if (t - current.lastScroll > SCROLL_END_MS) finish();
    else view.requestAnimationFrame(tick);
  };
  const onScroll = event => {
    const now = view.performance.now();
    const el = event.target === doc ? doc.scrollingElement : event.target;
    if (current && current.el !== el) finish();
    if (!current) {
      current = { el, ends: [], lengths: [], last: null, lastScroll: now };
      view.requestAnimationFrame(tick);
    }
    current.lastScroll = now;
  };

  doc.addEventListener('scroll', onScroll, { capture: true, passive: true });
  return () => doc.removeEventListener('scroll', onScroll, { capture: true });
}
