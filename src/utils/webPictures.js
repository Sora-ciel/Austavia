/**
 * Pictures from the web: the link and our own copy, both kept.
 *
 * Asked 2026-12-19 (docs/superpowers/specs/2026-12-19-web-pictures-design.md).
 * Six pictures pasted from Pinterest were links only -- gone offline, and
 * gone for good if Pinterest drops them. Sora: "a toggle in settings where
 * you untoggle for images added from links to follow the link, but on
 * default it creates the downloaded image ... we keep both the link and the
 * copy, so that later on we'll be able to do all options we want" -- "and we
 * would do it for even picture blocks".
 *
 * So a picture from a website keeps its link as `src` and our copy beside
 * it: `data-austavia-copy` on a picture in writing, `copy` on a picture
 * block. The copy is a picture of ours like any other -- kept on the device,
 * uploaded, kept on the other devices. The setting only picks which is shown.
 *
 * This decides; nodes.js and ImgBlock.svelte show, utils/webPictureCopy.js
 * fetches. Tests: test/webPictures.test.js.
 */

export const KEEP_COPY_DEFAULT = true;
export const COPY_ATTRIBUTE = 'data-austavia-copy';

const IMG = /<img\b[^>]*>/gi;
const attrOf = (tag, name) => {
  const m = new RegExp(`\\s${name}\\s*=\\s*["']([^"']*)["']`, 'i').exec(tag);
  return m ? m[1].replace(/&amp;/g, '&') : null;
};

/** A picture on somebody else's website: http(s), not our cloud. */
export function isWebPicture(src) {
  if (typeof src !== 'string' || !/^https?:\/\//i.test(src)) return false;
  try {
    const host = new URL(src).hostname.toLowerCase();
    return !(host === 'firebasestorage.googleapis.com' || host === 'localhost' || host === '127.0.0.1');
  } catch {
    return false;
  }
}

/** The web pictures in some writing that have no copy yet, once each. */
export function webPicturesNeedingCopy(html) {
  const found = new Set();
  for (const tag of String(html || '').match(IMG) || []) {
    const src = attrOf(tag, 'src');
    if (isWebPicture(src) && !attrOf(tag, COPY_ATTRIBUTE)) found.add(src);
  }
  return [...found];
}

/** The writing with each web picture in `copies` (link -> copy) given its copy, beside its link. */
export function withCopies(html, copies) {
  return String(html || '').replace(IMG, tag => {
    const src = attrOf(tag, 'src');
    const copy = src && copies.get(src);
    if (!copy || attrOf(tag, COPY_ATTRIBUTE)) return tag;
    return tag.replace(/^<img\b/i, `<img ${COPY_ATTRIBUTE}="${copy}"`);
  });
}

/**
 * Which to show: the copy, by default; the link when the setting is off --
 * and the copy again when the link does not load (offline, or the site
 * dropped it). No copy yet: the link.
 */
export function shownPicture({ src = '', copy = '' } = {}, { keepCopy = KEEP_COPY_DEFAULT, linkFailed = false } = {}) {
  if (!copy) return src;
  if (keepCopy || linkFailed) return copy;
  return src;
}

/** A picture block made from a web link, with no copy yet. */
export function blockNeedsCopy(block) {
  return block?.type === 'image' && isWebPicture(block.src) && !block.copy;
}
