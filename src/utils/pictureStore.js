/**
 * Pictures in writing, kept once on this device and found by reference
 * (utils/pictureRefs.js has the why). Browser-only.
 *
 * - storePicture: a pasted or dropped picture in, its reference out.
 * - showPicture: an <img> pointed at a reference shows the picture.
 * - pictureBlob / pictureDataUrl: the bytes back, for an upload or an export.
 * - referencesForInlinePictures: writing that still holds pictures inside it,
 *   rewritten to hold references (the existing heavy notes, as they open).
 * - keptPicture: the one way a picture goes into anything -- writing or a
 *   picture block -- kept by reference, or as itself if it cannot be.
 * - pictureUrl / pictureUrls: what to show for a picture block's src, for
 *   every place that shows one (the block, the viewer, cropping).
 *
 * Picture blocks joined on 2026-11-25 (PENDING 2, step 3): typing beside six
 * photo blocks, at a phone's speed, froze the page 28 times in 60 letters --
 * 4.7s in all, the longest 350ms -- because every save carried the photos.
 * By reference: once, 53ms.
 */
import { writable } from 'svelte/store';
import { putPictureBlob, getPictureBlob, listStoredPictures, deletePictureBlob, textsOnDevice } from '../storage.js';
import { picturesToDelete } from './pictureCleanup.js';
import { refFor, hashOfRef, isPictureRef, dataPicturesIn, withPictureSources, pictureRefsIn, cloudPictureKey, cloudPicturesToFetch, keysInUse, afterFailure, mayTry } from './pictureRefs.js';
import { readAsDataUrl } from './dataUrl.js';

const shown = new Map(); // ref -> object URL, for as long as the app runs

function base64url(bytes) {
  let binary = '';
  for (let i = 0; i < bytes.length; i += 1) binary += String.fromCharCode(bytes[i]);
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

async function hashOf(blob) {
  const buffer = await blob.arrayBuffer();
  if (globalThis.crypto?.subtle) {
    const digest = await crypto.subtle.digest('SHA-256', buffer);
    return base64url(new Uint8Array(digest)).slice(0, 32);
  }
  // No Web Crypto (an insecure context): FNV-1a twice, with the size.
  const bytes = new Uint8Array(buffer);
  let a = 0x811c9dc5; let b = 0x01000193 ^ bytes.length;
  for (let i = 0; i < bytes.length; i += 1) { a = Math.imul(a ^ bytes[i], 0x01000193); b = Math.imul(b ^ bytes[i], 0x5bd1e995); }
  return `f${(a >>> 0).toString(36)}${(b >>> 0).toString(36)}${bytes.length.toString(36)}`;
}

async function blobOf(source) {
  if (source instanceof Blob) return source;
  if (typeof source === 'string' && source.startsWith('data:')) return (await fetch(source)).blob();
  return null;
}

/** A picture kept on this device; its reference. The same picture twice is kept once. */
export async function storePicture(source) {
  const blob = await blobOf(source);
  if (!blob) return null;
  const hash = await hashOf(blob);
  if (!(await getPictureBlob(hash))) await putPictureBlob(hash, blob);
  return refFor(hash);
}

export async function pictureBlob(ref) {
  const hash = hashOfRef(ref);
  return hash ? getPictureBlob(hash) : null;
}

/**
 * Where a picture is kept on this device: a reference's hash, or a cloud
 * picture's key (pictureRefs.js cloudPictureKey); null for anything else.
 */
function deviceKeyOf(src) {
  return isPictureRef(src) ? hashOfRef(src) : cloudPictureKey(src);
}

/**
 * An address the page can show for a reference -- or for a cloud picture kept
 * on this device (asked 2026-12-19: pictures are on the device, not only in
 * the webview's cache) -- or null when the picture is not on this device.
 */
export async function resolvePicture(src) {
  const key = deviceKeyOf(src);
  if (!key) return null;
  if (shown.has(key)) return shown.get(key);
  const blob = await getPictureBlob(key);
  if (!blob) return null;
  const url = URL.createObjectURL(blob);
  shown.set(key, url);
  return url;
}

/** The addresses of the pictures looked up so far, so what shows one redraws when it arrives. */
export const pictureUrls = writable(new Map());
const looking = new Set();
const missing = new Set();

/**
 * What to show for a source, now: a reference's address once known (looked
 * up meanwhile, '' until then), anything else as it is. Pass $pictureUrls so
 * the caller reads it again when the picture arrives.
 */
export function pictureUrl(src, urls = null) {
  const key = deviceKeyOf(src);
  if (!key) return src || '';
  const known = urls?.get(key) || shown.get(key);
  if (known) return known;
  if (!looking.has(key) && !missing.has(key)) {
    looking.add(key);
    resolvePicture(src)
      .then(url => {
        if (url) pictureUrls.update(map => new Map(map).set(key, url));
        else missing.add(key);
      })
      .catch(() => missing.add(key))
      .finally(() => looking.delete(key));
  }
  // A reference has nothing else to show until it is found; a cloud picture
  // not kept here yet shows from the cloud meanwhile.
  return isPictureRef(src) ? '' : src;
}

/**
 * A picture going into anything, kept on this device: its reference. A
 * video, or a picture that cannot be kept, goes in as itself (a data URL),
 * as everything did before.
 */
export async function keptPicture(source) {
  const blob = await blobOf(source).catch(() => null);
  if (blob && /^image\//.test(blob.type || '')) {
    try {
      const ref = await storePicture(blob);
      if (ref) return ref;
    } catch (error) {
      console.warn('Could not keep the picture on the device; it goes in as itself:', error);
    }
  }
  if (typeof source === 'string') return source;
  return source instanceof Blob ? readAsDataUrl(source) : '';
}

/**
 * Picture blocks still holding their picture inside the folder, moved onto
 * references -- the existing ones, as their folder opens. `keep` is
 * keptPicture (passed in to be tested). Returns { blocks, changed }: the ids
 * whose src changed, and from what, so the caller replaces only those still
 * holding the same picture.
 */
export async function pictureBlocksKept(blocks, keep = keptPicture) {
  const changed = new Map(); // id -> { from, to }
  for (const block of Array.isArray(blocks) ? blocks : []) {
    const src = block?.src;
    if (block?.type !== 'image' || typeof src !== 'string' || !src.startsWith('data:image/')) continue;
    const to = await keep(src);
    if (to && to !== src) changed.set(block.id, { from: src, to });
  }
  return changed;
}

/** Points an <img> at a source: a reference is looked up, anything else used as it is. */
export function showPicture(img, src) {
  img.dataset.pictureSrc = src || '';
  const key = deviceKeyOf(src);
  if (!key) { img.src = src || ''; return; }
  const known = shown.get(key);
  if (known) { img.src = known; return; }
  // A cloud picture shows from the cloud until its copy here is found.
  if (isPictureRef(src)) img.removeAttribute('src');
  else img.src = src;
  resolvePicture(src).then(url => {
    if (img.dataset.pictureSrc !== src) return; // pointed elsewhere meanwhile
    if (url) img.src = url;
    else if (isPictureRef(src)) img.alt = 'This picture is not on this device yet';
  });
}

export async function pictureDataUrl(ref) {
  const blob = await pictureBlob(ref);
  if (!blob) return null;
  return readAsDataUrl(blob);
}

/** Writing with every picture held inside it kept on the device and replaced by its reference. */
export async function referencesForInlinePictures(html) {
  const inline = dataPicturesIn(html);
  if (!inline.length) return html;
  const map = new Map();
  for (const dataUrl of inline) {
    const ref = await storePicture(dataUrl);
    if (ref) map.set(dataUrl, ref);
  }
  return withPictureSources(html, map);
}

/**
 * Deletes the pictures nothing uses any more (utils/pictureCleanup.js).
 * `alsoInUse`: texts held only in memory -- the open folder as edited, the
 * undo histories -- which count as in use too.
 */
export async function cleanUpPictures({ alsoInUse = [], now = Date.now() } = {}) {
  // References, and the cloud pictures kept for folders (keysInUse).
  const inUse = new Set();
  const note = text => { for (const key of keysInUse(text)) inUse.add(key); };
  await textsOnDevice(note);
  for (const text of alsoInUse) note(text);
  const stored = await listStoredPictures();
  const gone = picturesToDelete({ stored, inUse, now });
  let freed = 0;
  for (const hash of gone) {
    freed += stored.find(p => p.hash === hash)?.size || 0;
    await deletePictureBlob(hash);
    const ref = refFor(hash);
    if (shown.has(ref)) { URL.revokeObjectURL(shown.get(ref)); shown.delete(ref); }
  }
  return { kept: stored.length - gone.length, deleted: gone.length, freedBytes: freed };
}

/**
 * Keeps on this device a copy of every cloud picture its folders show --
 * blocks, writing, backgrounds -- fetching those it does not have yet.
 * Reported 2026-12-19: "it was always supposed to always have the images on
 * the device." Absolute, not incremental (CLAUDE.md): each pass works out
 * from every folder on the device what is missing, so it is right whenever
 * it runs, and a fetch cut off by the connection is simply done next time.
 * App.svelte runs it after a sync check whenever something is owed (the
 * first check since the app opened included), or a failed link's retry is
 * due. Returns { fetched, failed, retryAt }.
 */
let keeping = null;
// Links that would not download, this run: tried again later and later
// (pictureRefs.js afterFailure), not at every sync check.
const failing = new Map(); // key -> { fails, nextAt }
export function keepCloudPictures({ get = globalThis.fetch, now = () => Date.now() } = {}) {
  if (keeping) return keeping;
  keeping = (async () => {
    const texts = [];
    await textsOnDevice(text => texts.push(text));
    const stored = new Set((await listStoredPictures()).map(p => p.hash));
    let fetched = 0;
    let failed = 0;
    const fail = key => { failing.set(key, afterFailure(failing.get(key), now())); failed += 1; };
    for (const { url, key } of cloudPicturesToFetch(texts, stored)) {
      if (!mayTry(failing.get(key), now())) continue;
      try {
        const response = await get(url);
        if (!response?.ok) { fail(key); continue; }
        const blob = await response.blob();
        // Pictures only: a video or a song is not kept here (yet).
        if (!/^image\//.test(blob.type || '')) continue;
        await putPictureBlob(key, blob);
        // Shown from the copy straight away, not only after a restart: a
        // picture looked for before it was kept had been noted as missing,
        // and kept showing its link -- broken, for one whose link no longer
        // answered (seen on the phone, 2026-12-19).
        missing.delete(key);
        if (!shown.has(key)) shown.set(key, URL.createObjectURL(blob));
        const copy = shown.get(key);
        pictureUrls.update(map => new Map(map).set(key, copy));
        failing.delete(key);
        fetched += 1;
      } catch {
        fail(key);
      }
    }
    // When a link that failed may be tried again (null: none waiting).
    const waits = [...failing.values()].map(r => r.nextAt).filter(Number.isFinite);
    return { fetched, failed, retryAt: waits.length ? Math.min(...waits) : null };
  })().finally(() => { keeping = null; });
  return keeping;
}
