/**
 * Saving a picture to the device -- one way, for the right-click menu on the
 * Canvas and in Simple Note, and the picture viewer's Save image.
 *
 * Reported 2026-12-19: "the save image right click and from the pop-up, for
 * phone and apps ... doesn't work at all. I think we should use the same
 * thing the screenshot button uses." The menu made a browser download link,
 * which the apps' web engines ignore and which a browser refuses for a picture
 * on another site; the viewer fetched the picture again, which a website's
 * picture refuses, then offered the share sheet. Now all three take the
 * picture's bytes from wherever this device has them and hand them to the
 * screenshot's own delivery (fileDelivery.js deliverFile, into Downloads).
 */
import { deliverFile } from './fileDelivery.js';
import { fileNameForMedia } from './downloadNaming.js';
import { isPictureRef, cloudPictureKey } from './pictureRefs.js';
import { pictureBlob } from './pictureStore.js';
import { getPictureBlob } from '../storage.js';
import { isWebPicture } from './webPictures.js';

/**
 * What the short note says once a picture is saved -- asked 2026-12-23: "have
 * it say it saved and downloaded on Downloads for Androids as a pop-up to
 * inform, cause else you don't know it did." '' when the system already
 * shows something (the share sheet). The note is the screenshot's own
 * (App.svelte noteScreenshot), told through NOTICE_EVENT.
 */
export function savedMessage(how) {
  if (how === 'saved') return 'Saved to Downloads';
  if (how === 'downloaded') return 'Picture downloaded';
  if (how === 'failed') return 'Could not save the picture';
  return '';
}

/** Said on the window for App.svelte to show as its short note. */
export const NOTICE_EVENT = 'austavia:notice';

/** Says how a save went, in the short note (for a save that is not savePicture's). */
export function announceSaved(how) {
  announce(savedMessage(how));
}

function announce(message) {
  if (message && typeof window !== 'undefined') window.dispatchEvent(new CustomEvent(NOTICE_EVENT, { detail: message }));
}

/** Which to save: a website's picture from our copy when it has one; anything else as itself. */
export function sourceToSave({ src = '', copy = '' } = {}) {
  return copy || src || '';
}

/** The picture's bytes, from this device where they are kept, else fetched. */
async function bytesOf(source) {
  if (isPictureRef(source)) return pictureBlob(source);
  const key = cloudPictureKey(source);
  if (key) {
    const kept = await getPictureBlob(key);
    if (kept) return kept;
  }
  if (isWebPicture(source)) {
    const { fetchWebPictureBlob } = await import('./webPictureCopy.js');
    return fetchWebPictureBlob(source);
  }
  const response = await fetch(source);
  return response.ok ? response.blob() : null;
}

/** Saves the picture (or video) to the device. Returns how: 'downloaded', 'saved' or 'shared'. */
export async function savePicture({ src = '', copy = '', isVideo = false } = {}) {
  try {
    const source = sourceToSave({ src, copy });
    if (!source) throw new Error('There is no picture to save.');
    const blob = await bytesOf(source);
    if (!blob) throw new Error('The picture could not be read.');
    const name = fileNameForMedia({ url: src, contentType: blob.type, fallbackBase: isVideo ? 'austavia-video' : 'austavia-image', isVideo });
    const how = await deliverFile(blob, name, { title: name, toDownloads: true });
    announce(savedMessage(how));
    return how;
  } catch (error) {
    announce(savedMessage('failed'));
    throw error;
  }
}
