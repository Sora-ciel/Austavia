/**
 * Making and sharing the display copies utils/displayCopy.js asks for.
 *
 * One copy per picture and width, shared by every block showing it, and
 * dropped a little after the last one lets go (a block remounted by a sync or
 * an undo picks the same copy back up). At most two are made at once: making
 * one decodes the original, and forty at the same moment would be the very
 * memory spike the copies are there to avoid.
 *
 * A picture that cannot be copied (a video, one from another site that a
 * canvas may not read) gives null, and is shown as it is.
 */

const KEEP_AFTER_LAST_MS = 10000;
const AT_ONCE = 2;

const copies = new Map();
let running = 0;
const waiting = [];

function pump() {
  while (running < AT_ONCE && waiting.length) {
    running += 1;
    waiting.shift()().finally(() => {
      running -= 1;
      pump();
    });
  }
}

function inTurn(job) {
  return new Promise(resolve => {
    waiting.push(() => job().then(resolve, () => resolve(null)));
    pump();
  });
}

function canvasOf(w, h) {
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, Math.round(w));
  canvas.height = Math.max(1, Math.round(h));
  return canvas;
}

async function makeCopy(src, width) {
  const img = new Image();
  img.decoding = 'async';
  img.src = src;
  await img.decode();
  let w = img.naturalWidth;
  let h = img.naturalHeight;
  if (!(w > width)) return null;

  // Halving first: one big step down skips most of the pixels and shimmers.
  let source = img;
  while (w / 2 >= width) {
    const half = canvasOf(w / 2, h / 2);
    const ctx = half.getContext('2d');
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(source, 0, 0, half.width, half.height);
    source = half;
    w = half.width;
    h = half.height;
  }
  const out = canvasOf(width, (h * width) / w);
  const ctx = out.getContext('2d');
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(source, 0, 0, out.width, out.height);
  const blob = await new Promise(resolve => out.toBlob(resolve, 'image/png'));
  return blob ? URL.createObjectURL(blob) : null;
}

/**
 * A copy of `src` `width` pixels wide: `{ ready, release }`, where `ready`
 * gives its URL or null. Call `release` once the copy is no longer shown.
 */
export function acquireCopy(src, width) {
  const key = `${width}|${src}`;
  let entry = copies.get(key);
  if (!entry) {
    entry = { users: 0, timer: null, url: null };
    entry.ready = inTurn(() => makeCopy(src, width)).then(url => (entry.url = url));
    copies.set(key, entry);
  }
  clearTimeout(entry.timer);
  entry.users += 1;

  let released = false;
  return {
    ready: entry.ready,
    release() {
      if (released) return;
      released = true;
      entry.users -= 1;
      if (entry.users > 0) return;
      entry.timer = setTimeout(() => {
        if (entry.users > 0) return;
        copies.delete(key);
        if (entry.url) URL.revokeObjectURL(entry.url);
      }, KEEP_AFTER_LAST_MS);
    }
  };
}
