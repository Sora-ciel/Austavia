/**
 * Pictures in writing stored by reference (PENDING section 2, asked
 * 2026-11-17: "do the image change", to make writing in heavy folders not
 * lag).
 *
 * A picture pasted into a note used to be stored inside its writing as a
 * data: URL -- one photograph, 1.5 to 3.6 million characters -- so every
 * keystroke, save and undo step carried it. Now the picture is kept once on
 * the device (utils/pictureStore.js, by the hash of its bytes) and the
 * writing holds `austavia-picture:<hash>`, a few dozen characters. The editor
 * shows it by looking it up (TipTapEditor's image view); an upload sends the
 * picture and the cloud copy carries its link, as before, so other devices
 * and older versions see what they always saw.
 *
 * This file is the plain part: the reference's shape and finding pictures in
 * HTML. Tested in Node.
 */

export const PICTURE_REF_PREFIX = 'austavia-picture:';
const REF_SOURCE = 'austavia-picture:[A-Za-z0-9_-]+';
const IMG_SRC = /(<img\b[^>]*?\bsrc\s*=\s*["'])([^"']+)(["'])/gi;

export function isPictureRef(value) {
  return typeof value === 'string' && new RegExp(`^${REF_SOURCE}$`).test(value);
}

export function refFor(hash) {
  return `${PICTURE_REF_PREFIX}${hash}`;
}

export function hashOfRef(ref) {
  return isPictureRef(ref) ? ref.slice(PICTURE_REF_PREFIX.length) : null;
}

/** Every picture reference in some HTML, once each. */
export function pictureRefsIn(html) {
  return [...new Set(String(html || '').match(new RegExp(REF_SOURCE, 'g')) || [])];
}

/** Every data: picture used as an <img>'s source, once each. */
export function dataPicturesIn(html) {
  const found = new Set();
  for (const match of String(html || '').matchAll(IMG_SRC)) {
    if (/^data:image\//i.test(match[2])) found.add(match[2]);
  }
  return [...found];
}

/** The HTML with each <img> source in `map` (old -> new) replaced. */
export function withPictureSources(html, map) {
  if (typeof html !== 'string' || !map?.size) return html;
  return html.replace(IMG_SRC, (whole, open, src, close) => (map.has(src) ? `${open}${map.get(src)}${close}` : whole));
}

/** Whether some writing still holds a picture inside it rather than by reference. */
export function holdsInlinePictures(html) {
  return typeof html === 'string' && html.includes('data:image/') && dataPicturesIn(html).length > 0;
}

// ── Pictures from the cloud, kept on the device too ──────────────────────
//
// Reported 2026-12-19: "it was always supposed to always have the images on
// the device. Right now just closing the app and opening without wifi, even
// though you already had downloaded an image, makes it disappear." A folder
// that comes from the cloud holds its pictures as links; nothing kept their
// bytes but the webview's own cache, which Android empties as it likes. So
// each device keeps a copy of every picture its folders show, filed under a
// key made from the link (pictureStore.js keepCloudPictures). The folders
// keep their links unchanged: sync, and older versions, see no difference.

const CLOUD_PICTURE = /https:\/\/firebasestorage\.googleapis\.com\/v0\/b\/[^"'\s<>)\\]+/g;

function fnv(text, seed) {
  let h = seed >>> 0;
  for (let i = 0; i < text.length; i += 1) h = Math.imul(h ^ text.charCodeAt(i), 0x01000193);
  return (h >>> 0).toString(36);
}

/**
 * The key a cloud picture is kept under on the device, or null for anything
 * else. Made from the bucket and the object only, so the same picture is the
 * same key whatever token its link carries.
 */
export function cloudPictureKey(url) {
  if (typeof url !== 'string') return null;
  const match = /^https:\/\/firebasestorage\.googleapis\.com\/v0\/b\/([^/?#]+)\/o\/([^?#]+)/.exec(url.replace(/&amp;/g, '&'));
  if (!match) return null;
  const path = `${match[1]}/${decodeURIComponent(match[2])}`;
  return `c${fnv(path, 0x811c9dc5)}${fnv(path, 0x01000193 ^ path.length)}`;
}

/** Every cloud picture link in some text (a folder as JSON, writing), as fetchable addresses, once each. */
export function cloudPicturesIn(text) {
  const found = new Map();
  for (const raw of String(text || '').match(CLOUD_PICTURE) || []) {
    const url = raw.replace(/&amp;/g, '&');
    const key = cloudPictureKey(url);
    if (key && !found.has(key)) found.set(key, url);
  }
  return [...found.values()];
}

/** The cloud pictures in `texts` not yet kept on the device: [{ url, key }]. */
export function cloudPicturesToFetch(texts, storedKeys = new Set()) {
  const todo = new Map();
  for (const text of texts) {
    for (const url of cloudPicturesIn(text)) {
      const key = cloudPictureKey(url);
      if (!storedKeys.has(key) && !todo.has(key)) todo.set(key, { url, key });
    }
  }
  return [...todo.values()];
}

/** Every picture kept on the device that some text uses: references and cloud pictures alike. */
export function keysInUse(text) {
  const used = new Set();
  for (const ref of pictureRefsIn(text)) used.add(hashOfRef(ref));
  for (const url of cloudPicturesIn(text)) used.add(cloudPictureKey(url));
  return used;
}

// ── A picture that will not download ────────────────────────────────────
//
// Seen on the phone and the PC, 2026-12-19: one link that kept failing kept
// the pass owed, and it ran again at every sync check -- every 30 seconds,
// reading every folder. A failing link is tried again after a minute, then
// 4, 16, 60, and after five failures not until the app starts again.

export const RETRY_STEPS_MS = [60 * 1000, 4 * 60 * 1000, 16 * 60 * 1000, 60 * 60 * 1000];
const GIVE_UP_AFTER = 5;

/** A link's record after one more failure at `now`: { fails, nextAt }. */
export function afterFailure(record, now) {
  const fails = (record?.fails || 0) + 1;
  if (fails >= GIVE_UP_AFTER) return { fails, nextAt: Infinity };
  return { fails, nextAt: now + RETRY_STEPS_MS[Math.min(fails - 1, RETRY_STEPS_MS.length - 1)] };
}

/** Whether a link with this record may be tried at `now`. */
export function mayTry(record, now) {
  return !record || now >= record.nextAt;
}
