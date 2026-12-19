import { openDB } from 'idb';
import { staleFileKeys } from './utils/saveFiles.js';
import { MISSING_KEY, markMissing } from './utils/missingFields.js';
import { nextStamp } from './utils/stamps.js';
import { readAsDataUrl } from './utils/dataUrl.js';

const DB_NAME = 'codex-db';
const STORE_NAME = 'blocks';
const FILE_STORE_NAME = 'block-files';
// Audio for Playlist mode. Deliberately its own store, and deliberately never
// uploaded: tracks are megabytes each, so they stay on the device and move
// between devices through export/import instead of the cloud.
const MUSIC_STORE_NAME = 'music-library';
// Key under which the device-local playlist library is kept.
const MUSIC_LIBRARY_KEY = 'library:index';
// The copy a folder had before something replaced it, so a sync that goes
// wrong has a way back. One record per folder holding a short list, newest
// first; see utils/folderSnapshots.js for what goes in it and what is dropped.
//
// Device-local and never uploaded, on purpose: a snapshot is what *this*
// device was holding, which is precisely what no other device has.
const SNAPSHOT_STORE_NAME = 'folder-snapshots';
// Deleted folders, kept 15 days so they can be restored -- see
// utils/folderBin.js. Keyed by entry id, since one name can be deleted twice.
const BIN_STORE_NAME = 'folder-bin';
// Bumped from 2: this DB name/origin was previously shared with an unrelated
// project that left an IndexedDB at version 5 on some machines, and IndexedDB
// refuses to open at a lower version than what already exists there
// (VersionError). The upgrade callback below is idempotent (only creates
// stores if missing), so raising this is safe and doesn't touch existing data.
// Bumped to 8 for the folder-snapshots store, and to 9 for the folder bin. The
// upgrade only creates stores that are missing, so raising it adds the store
// and touches nothing else.
const DB_VERSION = 9;
const FILE_FIELDS = ['content', 'src', 'trackUrl', 'title', 'tasks'];

function asPayloadWithTimestamp(payload, updatedAt = Date.now()) {
  if (Array.isArray(payload)) {
    return {
      blocks: payload,
      modeOrders: {},
      updatedAt,
      modifiedAt: updatedAt
    };
  }

  if (!payload || typeof payload !== 'object') {
    return {
      blocks: [],
      modeOrders: {},
      updatedAt,
      modifiedAt: updatedAt
    };
  }

  const modifiedAt = payload.modifiedAt || payload.updatedAt || updatedAt;
  return {
    ...payload,
    updatedAt: payload.updatedAt || updatedAt,
    modifiedAt
  };
}


export async function getDB() {
  return await openDB(DB_NAME, DB_VERSION, {
    upgrade(db) {
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        db.createObjectStore(STORE_NAME);
      }
      if (!db.objectStoreNames.contains(FILE_STORE_NAME)) {
        db.createObjectStore(FILE_STORE_NAME);
      }
      if (!db.objectStoreNames.contains(MUSIC_STORE_NAME)) {
        db.createObjectStore(MUSIC_STORE_NAME);
      }
      if (!db.objectStoreNames.contains(SNAPSHOT_STORE_NAME)) {
        db.createObjectStore(SNAPSHOT_STORE_NAME);
      }
      if (!db.objectStoreNames.contains(BIN_STORE_NAME)) {
        db.createObjectStore(BIN_STORE_NAME);
      }
    }
  });
}

/**
 * What the local database actually holds, for the diagnostics report.
 *
 * Written after a packaged desktop build came back with every imported track
 * gone while the notes and the sign-in were still there — and there was no way
 * to tell, from outside, which of three very different things had happened:
 *
 *  - the database would not open at all (an older build meeting a database a
 *    newer one had already raised the version of), in which case *everything*
 *    local was missing and the notes only looked fine because they had come
 *    back down from the cloud;
 *  - the library index was lost but the audio is still sitting in the store,
 *    which is recoverable;
 *  - the store really is empty, which is not.
 *
 * Each of those wants a different answer and from the outside they are
 * identical. So this counts, and says which.
 *
 * Never throws: a diagnostic that fails to gather is a diagnostic nobody has.
 */
export async function describeLocalStorage() {
  const report = {
    name: DB_NAME,
    expectedVersion: DB_VERSION,
    versionOnDisk: null,
    stores: [],
    counts: {},
    audioKeys: 0,
    coverKeys: 0,
    hasLibraryIndex: false,
    error: null
  };

  // Read before opening. Opening would *create* the database, so a version
  // read afterwards can never tell "there was nothing here" from "we just made
  // it", and those are opposite answers.
  try {
    if (typeof indexedDB !== 'undefined' && typeof indexedDB.databases === 'function') {
      const found = (await indexedDB.databases()).find(entry => entry.name === DB_NAME);
      report.versionOnDisk = found ? found.version : 0;
    }
  } catch {
    // Firefox has no databases(); not knowing is not a failure.
  }

  try {
    const db = await getDB();
    report.stores = Array.from(db.objectStoreNames);

    for (const store of report.stores) {
      report.counts[store] = await db.count(store);
    }

    if (report.stores.includes(MUSIC_STORE_NAME)) {
      const keys = await db.getAllKeys(MUSIC_STORE_NAME);
      for (const key of keys) {
        const name = String(key);
        if (name === MUSIC_LIBRARY_KEY) report.hasLibraryIndex = true;
        else if (name.startsWith('cover:')) report.coverKeys += 1;
        else report.audioKeys += 1;
      }
    }
  } catch (error) {
    // The whole point of the report. A VersionError here means the app is
    // running with no local database at all.
    report.error = `${error?.name || 'Error'}: ${error?.message || error}`;
  }

  return report;
}

function decodeBase64(base64) {
  if (typeof atob === 'function') {
    return atob(base64);
  }
  return '';
}

function dataUrlToBlob(dataUrl) {
  const [meta, encoded] = String(dataUrl || '').split(',', 2);
  const mimeMatch = meta?.match(/data:(.*?)(;base64)?$/);
  const mime = mimeMatch?.[1] || 'application/octet-stream';
  const isBase64 = /;base64/i.test(meta || '');
  const binaryString = isBase64 ? decodeBase64(encoded || '') : decodeURIComponent(encoded || '');
  const bytes = new Uint8Array(binaryString.length);
  for (let i = 0; i < binaryString.length; i += 1) {
    bytes[i] = binaryString.charCodeAt(i);
  }
  return new Blob([bytes], { type: mime });
}

function extensionFromMime(mime = '') {
  const normalized = mime.toLowerCase();
  if (normalized.includes('jpeg')) return 'jpg';
  if (normalized.includes('png')) return 'png';
  if (normalized.includes('gif')) return 'gif';
  if (normalized.includes('webp')) return 'webp';
  if (normalized.includes('svg')) return 'svg';
  if (normalized.includes('mp4')) return 'mp4';
  if (normalized.includes('webm')) return 'webm';
  if (normalized.includes('ogg')) return 'ogg';
  if (normalized.includes('plain')) return 'txt';
  if (normalized.includes('json')) return 'json';
  return 'bin';
}

function makeFileKey(saveName, blockId, field, ext) {
  return `${saveName}/${blockId}/${field}.${ext}`;
}

function cloneBlock(block) {
  return {
    ...block,
    position: { ...(block?.position || {}) },
    size: { ...(block?.size || {}) }
  };
}

function shouldPersistAsFile(value) {
  if (value === undefined || value === null) return false;
  if (typeof value === 'string') return value.length > 0;
  if (Array.isArray(value)) return value.length > 0;
  if (typeof value === 'object') return Object.keys(value).length > 0;
  return true;
}

function valueToBlobDescriptor(value, field) {
  if (field === 'src' && typeof value === 'string' && value.startsWith('data:')) {
    const blob = dataUrlToBlob(value);
    const mime = blob.type || 'application/octet-stream';
    return { blob, ext: extensionFromMime(mime), encoding: 'binary', mime };
  }

  if (typeof value === 'object') {
    const blob = new Blob([JSON.stringify(value)], { type: 'application/json' });
    return { blob, ext: 'json', encoding: 'json', mime: 'application/json' };
  }

  const text = String(value);
  const ext = field === 'src' && /^https?:\/\//i.test(text) ? 'url' : 'txt';
  const mime = ext === 'url' ? 'text/uri-list' : 'text/plain';
  const blob = new Blob([text], { type: mime });
  return { blob, ext, encoding: 'text', mime };
}

async function clearSaveFiles(db, saveName) {
  const tx = db.transaction(FILE_STORE_NAME, 'readwrite');
  const store = tx.objectStore(FILE_STORE_NAME);
  const lower = `${saveName}/`;
  const upper = `${saveName}/\uffff`;
  const keys = await store.getAllKeys(IDBKeyRange.bound(lower, upper));
  for (const key of keys) {
    await store.delete(key);
  }
  await tx.done;
}

async function preparePersistedPayload(saveName, payload, now = Date.now()) {
  const normalized = asPayloadWithTimestamp(payload, now);
  const blocks = (normalized.blocks || []).map(cloneBlock);
  const fileWrites = [];
  const persistedBlocks = blocks.map(block => {
    const next = { ...block };
    const fileRefs = {};
    // A field marked missing on this device that has a value again (filled
    // from the cloud) is no longer missing.
    if (Array.isArray(next[MISSING_KEY])) {
      const still = next[MISSING_KEY].filter(field => next[field] === undefined);
      if (still.length) next[MISSING_KEY] = still;
      else delete next[MISSING_KEY];
    }

    for (const field of FILE_FIELDS) {
      const value = next[field];
      if (!shouldPersistAsFile(value)) continue;

      const descriptor = valueToBlobDescriptor(value, field);
      const key = makeFileKey(saveName, block.id, field, descriptor.ext);
      fileWrites.push({ key, blob: descriptor.blob });
      fileRefs[field] = {
        key,
        ext: descriptor.ext,
        encoding: descriptor.encoding,
        mime: descriptor.mime
      };
      delete next[field];
    }

    if (Object.keys(fileRefs).length) {
      next.__fileRefs = fileRefs;
    }

    return next;
  });

  return {
    payload: {
      ...normalized,
      blocks: persistedBlocks
    },
    files: fileWrites
  };
}

async function hydratePayload(db, payload) {
  const normalized = asPayloadWithTimestamp(payload || []);
  const hydratedBlocks = [];

  for (const originalBlock of normalized.blocks || []) {
    const block = cloneBlock(originalBlock);
    const refs = block.__fileRefs || {};
    delete block.__fileRefs;

    const missing = [];
    for (const [field, ref] of Object.entries(refs)) {
      if (!ref?.key) continue;
      const blob = await db.get(FILE_STORE_NAME, ref.key);
      // Not found: marked, not silently dropped -- a save or upload must not
      // take it for "no picture" (utils/missingFields.js, 2026-12-19).
      if (!blob) { missing.push(field); continue; }

      if (ref.encoding === 'binary') {
        block[field] = await readAsDataUrl(blob);
      } else if (ref.encoding === 'json') {
        const text = await blob.text();
        try {
          block[field] = JSON.parse(text);
        } catch {
          block[field] = text;
        }
      } else {
        block[field] = await blob.text();
      }
    }

    hydratedBlocks.push(missing.length ? markMissing(block, missing) : block);
  }

  return {
    ...normalized,
    blocks: hydratedBlocks
  };
}

// Told of every folder written or removed on this device, whoever wrote it --
// an edit, a download, a merge, a rename. For things that keep a note of what
// folders hold without opening them all (utils/calendarReminders.js). A
// listener that throws is logged and never stops a save.
const folderListeners = new Set();
export function onFolderSaved(listener) {
  folderListeners.add(listener);
  return () => folderListeners.delete(listener);
}
function tellFolderSaved(name, payload) {
  for (const listener of folderListeners) {
    try { listener(name, payload); } catch (error) { console.warn('A folder listener failed:', error); }
  }
}

export async function saveBlocks(name, blocks) {
  const db = await getDB();
  // A payload with no stamp of its own is a change made on this device, and it
  // is stamped later than the copy it was made from -- never earlier because
  // this device's clock is behind the one that wrote that copy. A copy that
  // arrives with its own stamp (a download) keeps it. See utils/stamps.js.
  let stampAt = Date.now();
  const carriesStamp = blocks && !Array.isArray(blocks) && (blocks.modifiedAt || blocks.updatedAt);
  if (!carriesStamp) {
    const previous = await db.get(STORE_NAME, name);
    stampAt = nextStamp(previous?.modifiedAt || previous?.updatedAt, stampAt);
  }
  const prepared = await preparePersistedPayload(name, blocks, stampAt);

  // One step, all or nothing: the record, its files, and the removal of only
  // the files it no longer points to. It used to delete every file first and
  // write in a second step -- an app closed in between left the record
  // pointing at files that were gone, and a picture block lost its picture
  // (found 2026-12-19; utils/saveFiles.js).
  const tx = db.transaction([STORE_NAME, FILE_STORE_NAME], 'readwrite');
  const files = tx.objectStore(FILE_STORE_NAME);
  const existing = await files.getAllKeys(IDBKeyRange.bound(`${name}/`, `${name}/\uffff`));
  for (const file of prepared.files) {
    await files.put(file.blob, file.key);
  }
  await tx.objectStore(STORE_NAME).put(prepared.payload, name);
  for (const key of staleFileKeys(existing, prepared.files.map(file => file.key))) {
    await files.delete(key);
  }
  await tx.done;
  tellFolderSaved(name, Array.isArray(blocks) ? { blocks } : blocks);
}

// ── Pictures kept by reference ───────────────────────────────────────
// A picture in a note's writing, stored once by the hash of its bytes
// (utils/pictureStore.js). Kept in the file store beside the folders' own
// files, under a key no folder's can have (folders' keys start with their
// name and a slash), so no new store and no database version change.
const PICTURE_KEY = hash => `\u0001picture/${hash}`;

const PICTURE_PREFIX = '\u0001picture/';
const blobOfPicture = value => (value instanceof Blob ? value : value?.blob instanceof Blob ? value.blob : null);

// Kept with the time it was stored, so a clean-up never takes one that is
// being pasted or uploaded right now (utils/pictureCleanup.js).
export async function putPictureBlob(hash, blob) {
  const db = await getDB();
  await db.put(FILE_STORE_NAME, { blob, at: Date.now() }, PICTURE_KEY(hash));
}

export async function getPictureBlob(hash) {
  const db = await getDB();
  return blobOfPicture(await db.get(FILE_STORE_NAME, PICTURE_KEY(hash)));
}

export async function deletePictureBlob(hash) {
  const db = await getDB();
  await db.delete(FILE_STORE_NAME, PICTURE_KEY(hash));
}

/** Every picture kept: [{ hash, at, size }]. */
export async function listStoredPictures() {
  const db = await getDB();
  const range = IDBKeyRange.bound(PICTURE_PREFIX, `${PICTURE_PREFIX}\uffff`);
  const out = [];
  let cursor = await db.transaction(FILE_STORE_NAME).store.openCursor(range);
  while (cursor) {
    const value = cursor.value;
    out.push({ hash: String(cursor.key).slice(PICTURE_PREFIX.length), at: Number(value?.at) || 0, size: blobOfPicture(value)?.size || 0 });
    cursor = await cursor.continue();
  }
  return out;
}

/**
 * Every picture reference anything on the device holds: the folders (their
 * records and their files), the bin, the kept copies. Read as text, without
 * opening any folder the way the app does. `refsIn` finds them in a string.
 */
export async function textsOnDevice(visit) {
  const db = await getDB();
  for (const store of [STORE_NAME, BIN_STORE_NAME, SNAPSHOT_STORE_NAME]) {
    for (const value of await db.getAll(store)) {
      try { visit(JSON.stringify(value)); } catch { /* not text */ }
    }
  }
  // The folders' own files: writing too long to sit in the record.
  let cursor = await db.transaction(FILE_STORE_NAME).store.openCursor();
  const texts = [];
  while (cursor) {
    const key = String(cursor.key);
    const value = cursor.value;
    if (!key.startsWith('\u0001') && value instanceof Blob && value.size < 50 * 1024 * 1024 && !/^(image|audio|video)\//.test(value.type)) texts.push(value);
    cursor = await cursor.continue();
  }
  for (const blob of texts) {
    try { visit(await blob.text()); } catch { /* unreadable */ }
  }
}

export async function loadBlocks(name) {
  const db = await getDB();
  const localPayload = await db.get(STORE_NAME, name);
  return await hydratePayload(db, localPayload || []);
}

/**
 * A folder's notes -- text blocks: id, writing and colours -- and its
 * wallpaper settings, for Single Note's search page, which lists every
 * folder's and draws each card over its own folder's wallpaper.
 * `{ notes, wallpaper }`.
 *
 * Not loadBlocks: that puts every stored piece back, pictures included, and
 * doing it for every folder to show a list of names would turn opening the
 * search into reading the whole account. Only a note's own writing is read
 * here; a picture stored beside it is never touched.
 */
export async function loadFolderNotes(name) {
  const db = await getDB();
  const payload = asPayloadWithTimestamp((await db.get(STORE_NAME, name)) || []);
  const notes = [];
  for (const block of payload.blocks || []) {
    if (block?.type !== 'text' && block?.type !== 'cleantext') continue;
    let content = typeof block.content === 'string' ? block.content : '';
    const ref = block.__fileRefs?.content;
    if (ref?.key && ref.encoding !== 'binary') {
      const blob = await db.get(FILE_STORE_NAME, ref.key);
      if (blob) content = await blob.text();
    }
    notes.push({ id: block.id, content, bgColor: block.bgColor, textColor: block.textColor });
  }
  // The folder's wallpaper lives in its settings under Canvas mode's id --
  // the one wallpaper every mode shows.
  const wallpaper = payload.modeSettings?.default;
  return { notes, wallpaper: wallpaper && typeof wallpaper === 'object' ? wallpaper : null };
}

export async function deleteBlocks(name) {
  const db = await getDB();
  await db.delete(STORE_NAME, name);
  await clearSaveFiles(db, name);
  await db.delete(SNAPSHOT_STORE_NAME, name);
  tellFolderSaved(name, null);
}

// ── Replaced copies ──────────────────────────────────────────────────
// Stored whole rather than split into the file store the way a live folder is.
// A snapshot is written once and read only if somebody asks for it back, so
// the splitting buys nothing and costs a second thing to keep in step.

/** The replaced copies kept for a folder, newest first. */
export async function listFolderSnapshots(name) {
  const db = await getDB();
  const stored = await db.get(SNAPSHOT_STORE_NAME, name);
  return Array.isArray(stored) ? stored : [];
}

// ── The bin (device-local) ────────────────────────────────────────
// What goes in and when it is emptied is utils/folderBin.js.

export async function listBinEntries() {
  const db = await getDB();
  return (await db.getAll(BIN_STORE_NAME)).filter(entry => entry && entry.id);
}

export async function putBinEntry(entry) {
  const db = await getDB();
  await db.put(BIN_STORE_NAME, entry, entry.id);
}

export async function deleteBinEntry(id) {
  const db = await getDB();
  await db.delete(BIN_STORE_NAME, id);
}

/** Writes the whole list back, which is what the trimming rules produce. */
export async function putFolderSnapshots(name, snapshots) {
  const db = await getDB();
  await db.put(SNAPSHOT_STORE_NAME, Array.isArray(snapshots) ? snapshots : [], name);
}

/** Forgets one, by the moment it was taken. */
export async function deleteFolderSnapshot(name, takenAt) {
  const kept = (await listFolderSnapshots(name)).filter(
    (snapshot) => Number(snapshot?.takenAt) !== Number(takenAt)
  );
  await putFolderSnapshots(name, kept);
  return kept;
}

/**
 * A folder's timestamps, without reading the folder.
 *
 * `loadBlocks` hydrates: it walks every block, pulls each attachment out of the
 * file store and turns it back into a data URL. That is right when the folder
 * is about to be shown and badly wrong when all anybody wanted was a number.
 *
 * Both sync paths wanted only the number -- "is the cloud copy newer than
 * mine", "has this folder changed since I last sent it" -- and both were
 * hydrating every folder in the account to find out, on every tick. On an
 * account with pictures that is megabytes of base64 built and thrown away
 * before the app can decide it has nothing to do.
 */
export async function loadSaveMeta(name) {
  const db = await getDB();
  const stored = await db.get(STORE_NAME, name);
  if (!stored) return null;
  const updatedAt = Number(stored.updatedAt || 0);
  return {
    updatedAt,
    modifiedAt: Number(stored.modifiedAt || updatedAt || 0)
  };
}

/** The same for every folder, in one pass over the store. */
export async function loadAllSaveMeta() {
  const db = await getDB();
  const tx = db.transaction(STORE_NAME, 'readonly');
  const store = tx.objectStore(STORE_NAME);
  const [keys, values] = await Promise.all([store.getAllKeys(), store.getAll()]);
  await tx.done;

  const meta = {};
  keys.forEach((key, index) => {
    const stored = values[index];
    const updatedAt = Number(stored?.updatedAt || 0);
    meta[String(key)] = {
      updatedAt,
      modifiedAt: Number(stored?.modifiedAt || updatedAt || 0)
    };
  });
  return meta;
}

export async function listSavedBlocks() {
  const db = await getDB();
  const keys = await db.getAllKeys(STORE_NAME);
  return keys.map(String);
}

// ── Music library (device-local) ─────────────────────────────────────
// Playlists and track metadata travel with the file through sync; the audio
// itself never leaves the device, which keeps a 100-track library from turning
// into ~500MB of cloud storage and egress. Moving music between devices is
// done with exportMusicLibrary/importMusicTrack instead.

export async function saveMusicTrack(trackId, blob) {
  const db = await getDB();
  await db.put(MUSIC_STORE_NAME, blob, trackId);
}

export async function loadMusicTrack(trackId) {
  const db = await getDB();
  return (await db.get(MUSIC_STORE_NAME, trackId)) || null;
}

export async function deleteMusicTrack(trackId) {
  const db = await getDB();
  await db.delete(MUSIC_STORE_NAME, trackId);
}

/**
 * Remove several tracks, and their cover art, in one go.
 *
 * Deleting one at a time is what made clearing a library slow — and it was
 * never the bytes. `deleteMusicTrack` opens a transaction, commits it and waits;
 * so does `deleteMusicCover`. A loop over a few hundred tracks is therefore a
 * few hundred round trips of fixed cost each, and removing two gigabytes took
 * longer than copying it in. The blobs themselves are freed by a key removal
 * that costs almost nothing.
 *
 * One transaction, every key issued into it without waiting, and a single
 * commit at the end. That also makes it all-or-nothing, which is what you want
 * here: a half-deleted selection leaves audio on the device that the library no
 * longer lists, and nothing would ever look for it again.
 */
export async function deleteMusicTracks(trackIds = []) {
  const ids = [...new Set((trackIds || []).filter(Boolean))];
  if (!ids.length) return 0;

  const db = await getDB();
  const tx = db.transaction(MUSIC_STORE_NAME, 'readwrite');
  for (const id of ids) {
    tx.store.delete(id);
    tx.store.delete(`cover:${id}`);
  }
  await tx.done;
  return ids.length;
}

/**
 * Store several tracks in one transaction.
 *
 * Same reasoning as the delete, with one difference that decides the shape:
 * importing actually moves bytes, so a failure part-way is worth keeping the
 * successful part of. The caller passes a chunk at a time rather than a whole
 * library, so a commit covers a few dozen files and an interrupted import keeps
 * everything up to the last chunk.
 */
export async function saveMusicTracks(entries = []) {
  const list = (entries || []).filter(entry => entry && entry.id && entry.blob);
  if (!list.length) return 0;

  const db = await getDB();
  const tx = db.transaction(MUSIC_STORE_NAME, 'readwrite');
  for (const { id, blob } of list) tx.store.put(blob, id);
  await tx.done;
  return list.length;
}

export async function listMusicTrackIds() {
  const db = await getDB();
  return await db.getAllKeys(MUSIC_STORE_NAME);
}

// Which tracks this device actually holds — used to grey out entries that
// synced in from another device but whose audio hasn't been imported here.
export async function getAvailableMusicIds() {
  const keys = await listMusicTrackIds();
  // The store also holds cover art and the library index; neither is a track.
  return new Set(
    keys.filter(key => {
      const name = String(key);
      return !name.startsWith('cover:') && name !== MUSIC_LIBRARY_KEY;
    })
  );
}

// Cover art lives beside the audio, device-local. It's often 100KB+ per track,
// so like the audio it must never end up in the synced payload.
export async function saveMusicCover(trackId, blob) {
  const db = await getDB();
  await db.put(MUSIC_STORE_NAME, blob, `cover:${trackId}`);
}

export async function loadMusicCover(trackId) {
  const db = await getDB();
  return (await db.get(MUSIC_STORE_NAME, `cover:${trackId}`)) || null;
}

export async function deleteMusicCover(trackId) {
  const db = await getDB();
  await db.delete(MUSIC_STORE_NAME, `cover:${trackId}`);
}

// ── The playlist library, device-local ────────────────────────────
// Titles, artists, playlists and the track list used to ride along in the
// folder's mode settings, which meant they synced to the cloud. Nothing about
// them is useful on another device — the audio itself never leaves this one —
// so they live here instead and stay out of the synced payload entirely.
export async function saveMusicLibrary(library) {
  const db = await getDB();
  await db.put(MUSIC_STORE_NAME, library || { tracks: [], playlists: [] }, MUSIC_LIBRARY_KEY);
}

export async function loadMusicLibrary() {
  const db = await getDB();
  const stored = await db.get(MUSIC_STORE_NAME, MUSIC_LIBRARY_KEY);
  if (!stored) return null;
  return {
    tracks: Array.isArray(stored.tracks) ? stored.tracks : [],
    playlists: Array.isArray(stored.playlists) ? stored.playlists : []
  };
}
