/**
 * Fetching a picture from a website for the copy kept beside its link
 * (utils/webPictures.js decides; this fetches and keeps). Asked 2026-12-19.
 *
 * The page itself cannot read most sites' pictures (Pinterest sends no
 * Access-Control-Allow-Origin), so each app fetches outside the page:
 * Android through its own HTTP (CapacitorHttp), the desktop apps through Rust
 * (src-tauri/src/web_pictures.rs). The website tries the page's own fetch,
 * which works only for sites that allow it; otherwise the picture keeps its
 * link until a device with an app copies it, and the copy syncs from there.
 */
import { storePicture } from './pictureStore.js';

const inTauri = () => typeof window !== 'undefined' && Boolean(window.__TAURI_INTERNALS__ || window.__TAURI__);
const onAndroid = () => typeof window !== 'undefined' && window.Capacitor?.getPlatform?.() === 'android';

// What kind of picture, from its first bytes, for the ones that come back
// with no type (the desktop apps' fetch hands back the bytes alone).
function sniffed(bytes) {
  const b = new Uint8Array(bytes.slice(0, 12));
  if (b[0] === 0xff && b[1] === 0xd8) return 'image/jpeg';
  if (b[0] === 0x89 && b[1] === 0x50) return 'image/png';
  if (b[0] === 0x47 && b[1] === 0x49) return 'image/gif';
  if (b[8] === 0x57 && b[9] === 0x45 && b[10] === 0x42 && b[11] === 0x50) return 'image/webp';
  return 'image/jpeg';
}

/** A picture from a website, fetched by the app (past the site's refusal to the page): a Blob, or null. */
export async function fetchWebPictureBlob(url) {
  if (inTauri()) {
    const { invoke } = await import('@tauri-apps/api/core');
    const bytes = await invoke('fetch_web_picture', { url });
    const buffer = bytes instanceof ArrayBuffer ? bytes : new Uint8Array(bytes).buffer;
    return new Blob([buffer], { type: sniffed(buffer) });
  }
  if (onAndroid()) {
    const { CapacitorHttp } = await import('@capacitor/core');
    const response = await CapacitorHttp.get({ url, responseType: 'blob' });
    if (response.status < 200 || response.status >= 300 || typeof response.data !== 'string') return null;
    const type = String(response.headers?.['Content-Type'] || response.headers?.['content-type'] || '');
    if (type && !type.startsWith('image/')) return null;
    const binary = atob(response.data);
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i += 1) bytes[i] = binary.charCodeAt(i);
    return new Blob([bytes], { type: type || sniffed(bytes.buffer) });
  }
  const response = await fetch(url);
  if (!response.ok) return null;
  const blob = await response.blob();
  return /^image\//.test(blob.type) ? blob : null;
}

const asked = new Map(); // url -> promise of a reference, once per run

/** Our copy of a picture from a website, kept on this device: its reference, or null. */
export function copyWebPicture(url) {
  if (!asked.has(url)) {
    asked.set(url, fetchWebPictureBlob(url)
      .then(blob => (blob && blob.size ? storePicture(blob) : null))
      .catch(() => null)
      .then(ref => { if (!ref) asked.delete(url); return ref; }));
  }
  return asked.get(url);
}
