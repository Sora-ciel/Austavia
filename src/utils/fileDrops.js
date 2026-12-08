/**
 * Files slid into the desktop app, when the app hands them over by path
 * rather than the page getting them in its drop.
 *
 * Reported 2026-12-08: pictures could not be slid from the file manager into
 * a folder on the Linux app. WebKitGTK gives the page a drop with an empty
 * file list (WebKit bug 323277, since 2.52), so on Linux the window takes
 * file drops itself (src-tauri/src/file_drops.rs) and tells the page which
 * paths landed where. The page turns them into files and places them exactly
 * as a browser's drop (App.svelte, placeDroppedFiles).
 *
 * This decides what a path is called, what kind of file it is, and where on
 * the page it landed; App.svelte reads the bytes and places them.
 */

const TYPES = {
  jpg: 'image/jpeg',
  jpeg: 'image/jpeg',
  png: 'image/png',
  gif: 'image/gif',
  webp: 'image/webp',
  avif: 'image/avif',
  bmp: 'image/bmp',
  svg: 'image/svg+xml',
  heic: 'image/heic',
  mp4: 'video/mp4',
  m4v: 'video/mp4',
  webm: 'video/webm',
  mov: 'video/quicktime',
  mkv: 'video/x-matroska',
  avi: 'video/x-msvideo',
  ogv: 'video/ogg',
  '3gp': 'video/3gpp',
  mp3: 'audio/mpeg',
  m4a: 'audio/mp4',
  aac: 'audio/aac',
  flac: 'audio/flac',
  wav: 'audio/wav',
  ogg: 'audio/ogg',
  oga: 'audio/ogg',
  opus: 'audio/opus'
};

/** The file's own name: the last part of its path. */
export function droppedFileName(path) {
  return String(path || '').split(/[\\/]/).pop();
}

/** The type a browser gives a file of this name, or '' for one it does not know. */
export function typeForDroppedFile(name) {
  const ext = String(name || '').split('.').pop().toLowerCase();
  return TYPES[ext] || '';
}

/** Where the drop landed, in the page's pixels: the window reports screen pixels. */
export function dropPoint(position, scale) {
  const s = scale > 0 ? scale : 1;
  return { x: position.x / s, y: position.y / s };
}
