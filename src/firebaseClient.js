import { pictureRefsIn, PICTURE_REF_PREFIX } from './utils/pictureRefs.js';
import { pictureDataUrl } from './utils/pictureStore.js';
import { Capacitor } from '@capacitor/core';
import { hasMissing, filledFromCloud } from './utils/missingFields.js';
import { firebaseConfig, firebaseSyncNamespace, googleWebClientId } from '../firebase.ts';
// The rules for what may be synced live apart from the code that does the
// syncing, so they can be tested without a browser. See utils/syncRules.js.
import {
  isSyncableFileId,
  findEmbeddedDataUrls,
  payloadCarriesDataUrl
} from './utils/syncRules.js';
import { attachmentKey } from './utils/attachmentIdentity.js';
// Which way Google sign-in goes; the Linux desktop app signs in in a window of
// its own. See utils/desktopSignIn.js.
import {
  signInMethod,
  signInRequest,
  readSignInAnswer,
  randomCode,
  authSetup,
  SIGN_IN_EVENT
} from './utils/desktopSignIn.js';
// What may be written to themes/, and which of two copies of one theme wins.
// See utils/themeSync.js.
import {
  isSyncableThemeId,
  themeForSync,
  themeFromSync
} from './utils/themeSync.js';
// Which stored attachments no longer belong to a block. See
// utils/attachmentCleanup.js.
import {
  orphanedAttachmentIds,
  staleWallpaperObjects,
  WALLPAPER_IMAGE_FIELDS,
  MODE_SETTINGS_BLOCK_ID
} from './utils/attachmentCleanup.js';


export { firebaseConfig, firebaseSyncNamespace };

// The local Firebase emulator, for the two-device sync tests (npm run
// test:sync, scripts/syncTest.mjs). Keyed on the project id rather than a
// flag: a `demo-` project exists only in the emulator, so no build pointed at
// a real project can ever turn this on.
export const usingEmulators = String(firebaseConfig.projectId || '').startsWith('demo-');
export { isSyncableFileId, payloadCarriesDataUrl };

let socialLoginPlugin = null;
let socialLoginInitPromise;

function loadSocialLogin() {
  return import('@capgo/capacitor-social-login');
}

async function ensureNativeGoogleAuthInitialized() {
  // Capacitor plugin proxies expose a callable property for any method name
  // accessed on them, including "then" - so a plugin object must never be
  // returned as a Promise resolution value. JS's Promise "thenable
  // assimilation" would call `plugin.then(...)` to try to unwrap it, which
  // hits the native bridge as a bogus "then" method call and throws
  // "X.then() is not implemented on android". Keep the plugin instance in a
  // plain module-level variable instead, and only ever resolve this promise
  // to a primitive.
  if (!socialLoginInitPromise) {
    socialLoginInitPromise = loadSocialLogin().then(async (mod) => {
      socialLoginPlugin = mod.SocialLogin;
      await socialLoginPlugin.initialize({ google: { webClientId: googleWebClientId } });
      return true;
    });
  }
  await socialLoginInitPromise;
}

/**
 * Get the native Google plugin ready before anybody asks for it.
 *
 * Everything sign-in needs used to happen after the tap: the plugin's own
 * bundle was fetched, `initialize` set up Credential Manager, and only then
 * could the account picker be asked for. Several seconds of a button that
 * looks broken — long enough to press again, or to decide it does not work.
 *
 * None of that depends on who is signing in, so none of it needs to wait for
 * the tap. Called once the app has settled, it moves the whole delay into time
 * nobody is watching, and the tap is left with the picker alone.
 *
 * Deliberately quiet: this is an optimisation, and a failure here must not
 * reach anyone. Sign-in still initialises on demand exactly as before — the
 * promise is shared, so a tap that arrives mid-warm-up waits for the same one
 * rather than starting a second.
 */
export function prewarmGoogleSignIn() {
  if (!Capacitor.isNativePlatform()) return;
  if (!googleWebClientId) return;
  ensureNativeGoogleAuthInitialized().catch(() => {});
}

// Signing in again to prove it is you (deleting the account) confirms the
// account already signed in rather than switching to whichever one is picked:
// Firebase refuses a different Google account with auth/user-mismatch, and
// nothing changes on the device.
function useCredential(ctx, credential, again) {
  return again
    ? ctx.authApi.reauthenticateWithCredential(ctx.auth.currentUser, credential)
    : ctx.authApi.signInWithCredential(ctx.auth, credential);
}

async function signInWithGoogleNative(ctx, again = false) {
  if (!googleWebClientId) {
    throw new Error('Google sign-in is not configured for this app (missing web client ID).');
  }

  await ensureNativeGoogleAuthInitialized();
  // Drop any cached Google session first, otherwise the plugin signs straight
  // back into the last account and the picker never appears — leaving people
  // stuck on whichever account they first used.
  await socialLoginPlugin.logout({ provider: 'google' }).catch(() => {});
  // The plugin already requests email/profile/openid scopes by default.
  // Passing custom `scopes` here triggers a native check that requires
  // modifying MainActivity to implement ModifiedMainActivityForSocialLoginPlugin,
  // which isn't needed since the defaults already cover what we use.
  const { result } = await socialLoginPlugin.login({
    provider: 'google'
  });

  const idToken = result?.idToken;
  if (!idToken) throw new Error('Google sign-in did not return an ID token.');

  const credential = ctx.authApi.GoogleAuthProvider.credential(idToken);
  const signInResult = await useCredential(ctx, credential, again);
  return signInResult.user;
}

const REQUIRED_FIREBASE_KEYS = [
  'apiKey',
  'authDomain',
  'projectId',
  'appId',
  'databaseURL'
];

const FIREBASE_SDK_VERSION = '11.7.0';
// `copy`: a picture block's copy of a picture from a website (2026-12-19).
const ATTACHMENT_FIELDS = ['src', 'content', 'trackUrl', 'copy'];

// Bump when the shape of a synced file payload changes in a way older
// instances can't read as-is. The backend migrates old payloads forward on
// write, so older/newer instances don't need to know about each other.
//
// 2 (0.8.67, 2026-11-10): builds before 0.8.662 rebuild what they save from
// the fields they know, so a phone still on 0.8.66 saving a folder would
// throw away its pages, calendar settings and anything else newer. The
// database rules refuse a folder or index entry without schemaVersion 2,
// which keeps such a device from overwriting anything; it says it is too old
// and asks to be updated instead. Kept in step with
// functions/migrations/index.js and database.rules.json.
export const SYNC_SCHEMA_VERSION = 2;

let firebaseModulesPromise;
let firebaseContextPromise;

function loadFirebaseModules() {
  if (!firebaseModulesPromise) {
    firebaseModulesPromise = Promise.all([
      import(/* @vite-ignore */ `https://www.gstatic.com/firebasejs/${FIREBASE_SDK_VERSION}/firebase-app.js`),
      import(/* @vite-ignore */ `https://www.gstatic.com/firebasejs/${FIREBASE_SDK_VERSION}/firebase-auth.js`),
      import(/* @vite-ignore */ `https://www.gstatic.com/firebasejs/${FIREBASE_SDK_VERSION}/firebase-database.js`),
      import(/* @vite-ignore */ `https://www.gstatic.com/firebasejs/${FIREBASE_SDK_VERSION}/firebase-storage.js`)
    ]).then(([app, auth, database, storage]) => ({ app, auth, database, storage }));
  }
  return firebaseModulesPromise;
}

// initializeAuth may only be called once per app; a second call (a hot reload
// in development) gets the instance that already exists.
function initializeAuthOnce(auth, firebaseApp) {
  try {
    return auth.initializeAuth(firebaseApp, { persistence: auth.browserLocalPersistence });
  } catch {
    return auth.getAuth(firebaseApp);
  }
}

async function getFirebaseContext() {
  if (!isFirebaseConfigured()) return null;
  if (!firebaseContextPromise) {
    firebaseContextPromise = loadFirebaseModules().then(({ app, auth, database, storage }) => {
      const firebaseApp = app.getApps().length
        ? app.getApp()
        : app.initializeApp(firebaseConfig);
      // On the Linux app, without Firebase's popup and redirect helper: it
      // waits at start-up for something a tauri:// page never gives it, and
      // every sign-in then waits behind it. See authSetup in
      // utils/desktopSignIn.js.
      const firebaseAuth = authSetup(currentSignInMethod()) === 'without-popup-helper'
        ? initializeAuthOnce(auth, firebaseApp)
        : auth.getAuth(firebaseApp);
      auth.setPersistence(firebaseAuth, auth.browserLocalPersistence).catch(() => {});
      const firebaseDb = database.getDatabase(firebaseApp);
      const firebaseStorage = storage.getStorage(firebaseApp);
      if (usingEmulators) {
        auth.connectAuthEmulator(firebaseAuth, 'http://127.0.0.1:9099', { disableWarnings: true });
        database.connectDatabaseEmulator(firebaseDb, '127.0.0.1', 9000);
        storage.connectStorageEmulator(firebaseStorage, '127.0.0.1', 9199);
      }
      return { app: firebaseApp, auth: firebaseAuth, db: firebaseDb, storage: firebaseStorage, authApi: auth, dbApi: database, storageApi: storage };
    });
  }
  return firebaseContextPromise;
}

// Where a picture already sent to Storage ended up, so the same one is not
// pushed twice in a session. Keyed by object path, which is derived from the
// bytes, so two blocks holding the same picture share the upload.
const uploadedAttachmentUrls = new Map();

// FNV-1a. Short, stable and good enough to name an object by its contents;
// nothing here depends on it being hard to forge.
function hashText(text) {
  let hash = 0x811c9dc5;
  for (let i = 0; i < text.length; i += 1) {
    hash ^= text.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193);
  }
  return (hash >>> 0).toString(36) + '-' + text.length.toString(36);
}

function inferExtensionFromMime(mime = '') {
  const normalized = String(mime).toLowerCase();
  if (normalized.includes('jpeg')) return 'jpg';
  if (normalized.includes('png')) return 'png';
  if (normalized.includes('gif')) return 'gif';
  if (normalized.includes('webp')) return 'webp';
  if (normalized.includes('svg')) return 'svg';
  if (normalized.includes('mp4')) return 'mp4';
  if (normalized.includes('webm')) return 'webm';
  if (normalized.includes('ogg')) return 'ogg';
  if (normalized.includes('mpeg')) return 'mp3';
  return 'bin';
}

// A picture is not always the whole of a value. An image block's src is
// nothing but the data: URL, which is all `startsWith('data:')` ever caught —
// but a picture pasted into written text arrives *inside* the value, as an
// <img src="data:…"> in a note's HTML or a ![](data:…) in a task. Those were
// never recognised, so the base64 went into the database inline: megabytes of
// it in a single field, and the write carrying it failed. One failed write
// stopped the whole upload loop, so the note stopped syncing and every note
// behind it in the queue stopped with it.
//
// Both shapes are matched here. A base64 payload contains no quote, bracket or
// space, which is what bounds each match.
/**
 * Replaces every data: URL embedded in a string with a Storage link. The same
 * picture used twice is uploaded once.
 */
async function uploadEmbeddedDataUrls(text, options) {
  const dataUrls = findEmbeddedDataUrls(text);
  const refs = pictureRefsIn(text);
  if (!dataUrls.length && !refs.length) return text;

  let replaced = text;
  for (const dataUrl of dataUrls) {
    const uploadedUrl = await uploadAttachmentFromDataUrl(dataUrl, options);
    if (uploadedUrl) replaced = replaced.split(dataUrl).join(uploadedUrl);
  }
  // A picture kept on this device by reference (utils/pictureStore.js): sent
  // as its bytes, and the cloud copy carries the link -- what every other
  // device and every older version already understands. This device's own
  // copy keeps the reference.
  for (const ref of refs) {
    // Already sent this session to the same place: its link, without reading
    // the picture back from the device on every save of the note.
    const sentKey = `${options.fileId}|${options.blockId}|${options.field}|${ref}`;
    const sent = uploadedPictureRefs.get(sentKey);
    if (sent) { replaced = replaced.split(ref).join(sent); continue; }
    const dataUrl = await pictureDataUrl(ref);
    if (!dataUrl) {
      console.warn('A picture in this note is not on this device; its reference is sent as it is:', ref);
      continue;
    }
    const uploadedUrl = await uploadAttachmentFromDataUrl(dataUrl, options);
    if (uploadedUrl) {
      uploadedPictureRefs.set(sentKey, uploadedUrl);
      replaced = replaced.split(ref).join(uploadedUrl);
    }
  }
  return replaced;
}
const uploadedPictureRefs = new Map();

async function uploadBlockAttachments(fileId, payload, ctx, uid) {
  if (!Array.isArray(payload?.blocks)) return payload;

  const blocks = await Promise.all(payload.blocks.map(async (block, index) => {
    const next = { ...block };
    const blockId = block?.id || `block-${index + 1}`;

    // Tasks used to be plain text holding markdown; they hold HTML now, so the
    // picture in one is written <img src="data:…"> and the old markdown-only
    // test stopped matching. Both shapes go through the same path now.
    if (Array.isArray(next.tasks)) {
      next.tasks = await Promise.all(next.tasks.map(async task => {
        const text = task?.text;
        if (typeof text !== 'string') return task;

        const replaced = await uploadEmbeddedDataUrls(text, {
          fileId,
          blockId,
          field: `task-${task?.id || 'item'}`,
          uid,
          ctx
        });
        return replaced === text ? task : { ...task, text: replaced };
      }));
    }

    for (const field of ATTACHMENT_FIELDS) {
      const value = next[field];
      if (typeof value !== 'string') continue;

      // The value *is* the picture — an image block's src.
      if (value.startsWith('data:')) {
        const uploadedUrl = await uploadAttachmentFromDataUrl(value, {
          fileId,
          blockId,
          field,
          uid,
          ctx
        });

        if (uploadedUrl) {
          next[field] = uploadedUrl;
        }
        continue;
      }

      // The picture is somewhere inside written text, inline or by reference.
      if (value.includes('data:') || value.includes(PICTURE_REF_PREFIX)) {
        next[field] = await uploadEmbeddedDataUrls(value, {
          fileId,
          blockId,
          field,
          uid,
          ctx
        });
      }
    }

    return next;
  }));

  return {
    ...payload,
    blocks
  };
}

// The folder's wallpaper lives in modeSettings, not on a block, so the loop
// above never saw it — it would go into the database inline as base64, which
// is far too large to sync. It is pushed to Storage like any other attachment.
// Desktop and phone keep their own slot, so each device still gets the image
// picked for it.
//
// This used to be Single Note's own wallpaper, and Canvas's was never
// uploaded: it went into the folder inline, which is how a 13 MB one stopped
// a folder syncing. Every mode now draws Canvas's (hasWallpaper in
// modeRegistry.js), so that is the one uploaded.
async function uploadModeSettingAttachments(fileId, payload, ctx, uid) {
  const wallpaper = payload?.modeSettings?.default;
  if (!wallpaper) return payload;

  let changed = false;
  const nextWallpaper = { ...wallpaper };

  for (const field of WALLPAPER_IMAGE_FIELDS) {
    const value = nextWallpaper[field];
    if (typeof value !== 'string' || !value.startsWith('data:')) continue;

    const uploadedUrl = await uploadAttachmentFromDataUrl(value, {
      fileId,
      blockId: 'mode-settings',
      field,
      uid,
      ctx
    });
    if (uploadedUrl) {
      nextWallpaper[field] = uploadedUrl;
      changed = true;
    }
  }

  if (!changed) return payload;
  return {
    ...payload,
    modeSettings: { ...payload.modeSettings, default: nextWallpaper }
  };
}

function normalizeNamespace() {
  return firebaseSyncNamespace || 'default';
}

function getUserPath(uid, suffix = '') {
  const ns = normalizeNamespace();
  return `sync/${ns}/users/${uid}/${suffix}`.replace(/\/$/, '');
}

function getStorageUserPath(uid, suffix = '') {
  return `users/${uid}/${suffix}`.replace(/\/$/, '');
}

function requireUser(user) {
  if (!user) throw new Error('Please sign in with Google first.');
  return user;
}

export function isFirebaseConfigured() {
  return REQUIRED_FIREBASE_KEYS.every(key => {
    const value = firebaseConfig?.[key];
    return typeof value === 'string' && value.trim().length > 0;
  });
}

export function getCurrentUser() {
  return null;
}

export function onAuthStateChange(callback) {
  let unsub = () => {};
  let cancelled = false;

  getFirebaseContext()
    .then(ctx => {
      if (cancelled || !ctx) {
        callback?.(null);
        return;
      }
      unsub = ctx.authApi.onAuthStateChanged(ctx.auth, callback);
    })
    .catch(() => {
      callback?.(null);
    });

  return () => {
    cancelled = true;
    unsub();
  };
}

function currentSignInMethod() {
  return signInMethod({
    isCapacitorNative: Capacitor.isNativePlatform(),
    isTauri: typeof window !== 'undefined' && !!(window.__TAURI_INTERNALS__ || window.__TAURI__),
    userAgent: typeof navigator !== 'undefined' ? navigator.userAgent : ''
  });
}

// The sign-in window currently open, if any. Pressing sign in again while it
// is open opens a fresh one (the old is replaced), and the wait follows it.
let pendingWindowSignIn = null;

async function signInWithGoogleInWindow(ctx, again = false) {
  const [{ invoke }, { listen }] = await Promise.all([
    import('@tauri-apps/api/core'),
    import('@tauri-apps/api/event')
  ]);
  const state = randomCode();
  const nonce = randomCode();
  const { url, redirect } = signInRequest({
    clientId: googleWebClientId,
    authDomain: firebaseConfig.authDomain,
    state,
    nonce
  });

  // A previous wait belongs to a window that is being replaced; let it go
  // quietly rather than report it as a failure.
  pendingWindowSignIn?.supersede();

  let settle;
  const answer = new Promise((resolve, reject) => { settle = { resolve, reject }; });
  let superseded = false;
  const unlisten = await listen(SIGN_IN_EVENT, (event) => {
    const payload = event.payload || {};
    if (payload.cancelled) settle.reject(new Error('The sign-in window was closed.'));
    else settle.resolve(payload.url);
  });
  const mine = { supersede: () => { superseded = true; unlisten(); } };
  pendingWindowSignIn = mine;

  try {
    await invoke('open_sign_in_window', { url, redirect });
    const address = await answer;
    const idToken = readSignInAnswer(address, { state, nonce });
    const credential = ctx.authApi.GoogleAuthProvider.credential(idToken);
    // A hang here once looked like nothing at all happening (see authSetup in
    // utils/desktopSignIn.js); a message is better than silence.
    const signInResult = await Promise.race([
      useCredential(ctx, credential, again),
      new Promise((_, reject) => setTimeout(
        () => reject(new Error('Firebase did not answer the sign-in within 30 seconds.')), 30000))
    ]);
    return signInResult.user;
  } catch (error) {
    if (superseded) return new Promise(() => {});
    throw error;
  } finally {
    if (!superseded) unlisten();
    if (pendingWindowSignIn === mine) pendingWindowSignIn = null;
  }
}

export async function signInWithGoogle({ again = false } = {}) {
  const ctx = await getFirebaseContext();
  if (!ctx) throw new Error('Firebase is not configured.');
  if (again && !ctx.auth.currentUser) throw new Error('Not signed in.');

  const method = currentSignInMethod();
  if (method === 'native') {
    return signInWithGoogleNative(ctx, again);
  }
  if (method === 'window') {
    return signInWithGoogleInWindow(ctx, again);
  }

  const provider = new ctx.authApi.GoogleAuthProvider();
  // Without this Google silently reuses whichever account is already signed in
  // to the browser, so anyone with a single session could never reach a second
  // one. Always offer the picker instead.
  provider.setCustomParameters({ prompt: 'select_account' });
  const result = again
    ? await ctx.authApi.reauthenticateWithPopup(ctx.auth.currentUser, provider)
    : await ctx.authApi.signInWithPopup(ctx.auth, provider);
  return result.user;
}

/**
 * Sign in as a test account that exists only in the emulator: no password, no
 * Google, nothing that reaches a real project. Refused anywhere else.
 */
export async function signInForTest(id = 'sync-test') {
  if (!usingEmulators) throw new Error('Test sign-in is for the emulator only.');
  const ctx = await getFirebaseContext();
  const token = JSON.stringify({ sub: id, email: `${id}@example.com`, email_verified: true });
  const credential = ctx.authApi.GoogleAuthProvider.credential(token);
  return (await ctx.authApi.signInWithCredential(ctx.auth, credential)).user;
}

/**
 * Delete the signed-in account and everything it holds, through the
 * deleteAccount function (functions/accountDeletion.js). The server asks for a
 * sign-in made in the last few minutes, so signInWithGoogle({ again: true })
 * comes first.
 *
 * Called over plain fetch in the callable protocol rather than through the
 * Functions SDK: it is one request, made once in an account's life, and not
 * worth another module loaded on every start.
 */
export async function deleteSignedInAccount() {
  const ctx = await getFirebaseContext();
  const user = ctx?.auth.currentUser;
  if (!user) throw new Error('Not signed in.');
  const idToken = await user.getIdToken(true);
  const response = await fetch(
    `https://us-central1-${firebaseConfig.projectId}.cloudfunctions.net/deleteAccount`,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${idToken}` },
      body: JSON.stringify({ data: {} })
    }
  );
  const answer = await response.json().catch(() => ({}));
  if (!response.ok || answer.error) {
    const error = new Error(answer.error?.message || `The server answered ${response.status}.`);
    error.code = answer.error?.status || String(response.status);
    throw error;
  }
  return answer.result;
}

export async function signOutUser() {
  const ctx = await getFirebaseContext();
  if (!ctx) return;

  if (Capacitor.isNativePlatform() && socialLoginInitPromise) {
    await socialLoginInitPromise;
    await socialLoginPlugin?.logout({ provider: 'google' }).catch(() => {});
  }

  await ctx.authApi.signOut(ctx.auth);
}

export async function loadRemoteFile(fileId) {
  if (!isFirebaseConfigured()) return null;
  const ctx = await getFirebaseContext();
  const user = requireUser(ctx.auth.currentUser);

  const snapshot = await ctx.dbApi.get(
    ctx.dbApi.ref(ctx.db, getUserPath(user.uid, `files/${fileId}`))
  );

  return snapshot.exists() ? snapshot.val() : null;
}

// Lets old and new instances share the same sync data without either one
// needing upgrade-aware code baked in: the backend migrates payloads to
// `latest` on write, and only refuses to sync if this client is older than
// `minSupported` (a breaking change the backend can't shim around).
export async function checkSyncCompatibility() {
  if (!isFirebaseConfigured()) return { compatible: true };
  const ctx = await getFirebaseContext();
  if (!ctx) return { compatible: true };

  const snapshot = await ctx.dbApi.get(
    ctx.dbApi.ref(ctx.db, `sync/${normalizeNamespace()}/meta/schemaVersion`)
  );
  const meta = snapshot.exists() ? snapshot.val() : null;
  const minSupported = Number(meta?.minSupported || 0);

  return {
    compatible: SYNC_SCHEMA_VERSION >= minSupported,
    latest: Number(meta?.latest || SYNC_SCHEMA_VERSION),
    minSupported
  };
}

export async function loadRemoteIndex() {
  if (!isFirebaseConfigured()) return {};
  const ctx = await getFirebaseContext();
  const user = requireUser(ctx.auth.currentUser);

  const snapshot = await ctx.dbApi.get(
    ctx.dbApi.ref(ctx.db, getUserPath(user.uid, 'index'))
  );

  return snapshot.exists() ? snapshot.val() : {};
}

/**
 * One small number that moves with every write to the index, so the
 * thirty-second backstop can see that nothing changed without reading the
 * whole index (utils/syncBackstop.js). Written after the index; never allowed
 * to fail what it follows -- a lost stamp is caught by the backstop's full
 * read every ten minutes.
 */
async function touchIndexStamp(ctx, uid) {
  try {
    await ctx.dbApi.set(ctx.dbApi.ref(ctx.db, getUserPath(uid, 'indexStamp')), Date.now());
  } catch (error) {
    console.warn('Could not mark the index as changed:', error);
  }
}

/** The index's stamp, or null when there is none yet. */
export async function loadIndexStamp() {
  if (!isFirebaseConfigured()) return null;
  const ctx = await getFirebaseContext();
  const user = requireUser(ctx.auth.currentUser);
  const snapshot = await ctx.dbApi.get(ctx.dbApi.ref(ctx.db, getUserPath(user.uid, 'indexStamp')));
  const value = snapshot.exists() ? Number(snapshot.val()) : null;
  return Number.isFinite(value) ? value : null;
}

/**
 * One folder's entry in the cloud's index -- its stamps -- or null. What an
 * upload checks first, so it does not overwrite a folder another device
 * changed meanwhile (utils/syncConflict.js).
 */
export async function loadRemoteIndexEntry(fileId) {
  if (!isFirebaseConfigured()) return null;
  const ctx = await getFirebaseContext();
  const user = requireUser(ctx.auth.currentUser);
  const snapshot = await ctx.dbApi.get(
    ctx.dbApi.ref(ctx.db, getUserPath(user.uid, `index/${fileId}`))
  );
  return snapshot.exists() ? snapshot.val() : null;
}

// Push-based replacement for polling loadRemoteIndex() on a timer: RTDB only
// sends bytes when the index actually changes, instead of a full get() every tick.
export function subscribeRemoteIndex(callback) {
  let detach = () => {};
  let cancelled = false;

  getFirebaseContext()
    .then(ctx => {
      if (cancelled || !ctx) return;
      const user = ctx.auth.currentUser;
      if (!user) return;

      const indexRef = ctx.dbApi.ref(ctx.db, getUserPath(user.uid, 'index'));
      const unsubscribe = ctx.dbApi.onValue(
        indexRef,
        snapshot => callback(snapshot.exists() ? snapshot.val() : {}),
        error => console.error('Remote index subscription failed:', error)
      );
      detach = unsubscribe;
    })
    .catch(error => console.error('Failed to start remote index subscription:', error));

  return () => {
    cancelled = true;
    detach();
  };
}

export async function saveRemoteFile(fileId, payload, options = {}) {
  if (!isFirebaseConfigured()) return null;
  // Refused rather than sent and rejected: see isSyncableFileId. A blank name
  // here would overwrite every folder in the account.
  if (!isSyncableFileId(fileId)) {
    throw new Error(
      `"${fileId}" cannot be stored in the cloud: a folder name must not be empty ` +
      'or contain . # $ [ ] or /'
    );
  }
  const ctx = await getFirebaseContext();
  const user = requireUser(ctx.auth.currentUser);
  // A field this device could not find (a stored file missing) is filled from
  // the cloud's own copy rather than sent as removed, and the device's marks
  // never go up (utils/missingFields.js, 2026-12-19 -- how a picture's link
  // was lost). The filled folder is handed back so the device can repair.
  let repaired = null;
  if (hasMissing(payload)) {
    const snapshot = await ctx.dbApi.get(ctx.dbApi.ref(ctx.db, getUserPath(user.uid, `files/${fileId}`))).catch(() => null);
    const cloud = snapshot?.exists?.() ? snapshot.val() : null;
    const result = filledFromCloud(payload, cloud);
    payload = result.payload;
    if (result.filled) repaired = payload;
  }
  // The caller skips the attachment pass when it believes nothing has changed.
  // That belief is only ever about *pictures*, and it was wrong often enough to
  // matter: the copy on this device keeps its base64 after an upload, so a note
  // whose picture had already been sent still carried the inline bytes, and the
  // next ordinary text edit wrote all of them to the database. Whatever the
  // caller thinks, a payload still holding a data: URL gets the pass.
  const shouldUploadAttachments =
    options.uploadAttachments !== false || payloadCarriesDataUrl(payload);
  let payloadWithRemoteAttachments = payload;
  if (shouldUploadAttachments) {
    payloadWithRemoteAttachments = await uploadBlockAttachments(fileId, payload, ctx, user.uid);
    payloadWithRemoteAttachments = await uploadModeSettingAttachments(
      fileId, payloadWithRemoteAttachments, ctx, user.uid
    );
  }
  const updatedAt = payload?.updatedAt || Date.now();
  const modifiedAt = payload?.modifiedAt || payload?.updatedAt || Date.now();
  const lastSyncedAt = Date.now();

  await ctx.dbApi.set(
    ctx.dbApi.ref(ctx.db, getUserPath(user.uid, `files/${fileId}`)),
    { ...payloadWithRemoteAttachments, updatedAt, modifiedAt, lastSyncedAt, schemaVersion: SYNC_SCHEMA_VERSION }
  );

  await ctx.dbApi.set(
    ctx.dbApi.ref(ctx.db, getUserPath(user.uid, `index/${fileId}`)),
    {
      fileId,
      updatedAt,
      modifiedAt,
      lastSyncedAt,
      blockCount: Array.isArray(payloadWithRemoteAttachments?.blocks) ? payloadWithRemoteAttachments.blocks.length : 0,
      schemaVersion: SYNC_SCHEMA_VERSION
    }
  );
  await touchIndexStamp(ctx, user.uid);

  return { fileId, updatedAt, repaired };
}

// Storage has no notion of deleting a folder, so a prefix has to be walked and
// each object removed. Attachments nest as
// attachments/{fileId}/{blockId}/{field}/{object}, hence the recursion.
async function deleteStorageFolder(ctx, path) {
  const folderRef = ctx.storageApi.ref(ctx.storage, path);
  const listing = await ctx.storageApi.listAll(folderRef);
  await Promise.all([
    ...listing.items.map(item => ctx.storageApi.deleteObject(item)),
    ...listing.prefixes.map(prefix => deleteStorageFolder(ctx, prefix.fullPath))
  ]);
}

/**
 * Marks a folder as in the bin, in the cloud: its index entry gains
 * `binnedAt`, and the folder and its pictures stay where they are so any
 * device can restore it. Restoring is an ordinary upload, which rewrites the
 * entry without the mark. See utils/cloudBin.js.
 *
 * Does nothing for a folder the cloud does not have, or has deleted for ever.
 */
export async function binRemoteFile(fileId, binnedAt = Date.now()) {
  if (!isFirebaseConfigured() || !isSyncableFileId(fileId)) return null;
  const ctx = await getFirebaseContext();
  const user = requireUser(ctx.auth.currentUser);
  const entryRef = ctx.dbApi.ref(ctx.db, getUserPath(user.uid, `index/${fileId}`));
  const snapshot = await ctx.dbApi.get(entryRef);
  if (!snapshot.exists() || Number(snapshot.val()?.deletedAt) > 0) return null;
  await ctx.dbApi.update(entryRef, { binnedAt: Number(binnedAt), schemaVersion: SYNC_SCHEMA_VERSION });
  await touchIndexStamp(ctx, user.uid);
  return { fileId, binnedAt };
}

/**
 * Deletes a folder from the cloud for ever. The folder and its pictures go;
 * its index entry is kept as a tombstone (`deletedAt`), so that a device still
 * holding an old copy learns it was deleted instead of uploading it back --
 * and the rules refuse that upload anyway unless the copy is newer than the
 * delete. See utils/cloudBin.js.
 */
export async function deleteRemoteFile(fileId) {
  if (!isFirebaseConfigured()) return null;
  const ctx = await getFirebaseContext();
  const user = requireUser(ctx.auth.currentUser);

  // The tombstone first: from that moment no device takes the folder for one
  // the cloud lacks, even if removing the rest is interrupted.
  const deletedAt = Date.now();
  await ctx.dbApi.set(
    ctx.dbApi.ref(ctx.db, getUserPath(user.uid, `index/${fileId}`)),
    { fileId, updatedAt: deletedAt, deletedAt, schemaVersion: SYNC_SCHEMA_VERSION }
  );
  await touchIndexStamp(ctx, user.uid);
  await ctx.dbApi.remove(ctx.dbApi.ref(ctx.db, getUserPath(user.uid, `files/${fileId}`)));

  // The note's images and other attachments used to be left behind here,
  // costing storage forever and keeping content that the user believes they
  // deleted. Done after the database records are gone, and never allowed to
  // fail the delete: a leftover object is a smaller problem than a folder that
  // won't go away.
  try {
    await deleteStorageFolder(ctx, getStorageUserPath(user.uid, `attachments/${fileId}`));
  } catch (error) {
    console.warn('Could not remove attachments for the deleted file:', error);
  }

  return { fileId };
}

// Watches this account's stored-byte record.
//
// Push rather than poll, like the remote index: the server rewrites the whole
// record on every upload and delete, so the app sees a new total the moment
// one lands instead of on a timer. The node is readable by its owner and by
// nobody else — database.rules.json grants storage/{uid} to that uid alone.
export function subscribeStorageUsage(callback) {
  let detach = () => {};
  let cancelled = false;

  getFirebaseContext()
    .then(ctx => {
      if (cancelled || !ctx) return;
      const user = ctx.auth.currentUser;
      if (!user) return;

      const usageRef = ctx.dbApi.ref(ctx.db, `storage/${user.uid}`);
      const unsubscribe = ctx.dbApi.onValue(
        usageRef,
        snapshot => callback(snapshot.exists() ? snapshot.val() : null),
        error => console.warn('Storage usage subscription failed:', error)
      );
      detach = unsubscribe;
    })
    .catch(error => console.warn('Storage usage subscription failed:', error));

  return () => {
    cancelled = true;
    detach();
  };
}

// Watches this account's subscription record.
//
// Separate from the storage record on purpose. `storage/{uid}` answers "how
// much room is left", which changes on every upload; this answers "what did
// they buy and what is happening to it", which changes a handful of times in
// a subscription's life. They are written by different code paths and read for
// different reasons, and joining them would mean a photo upload rewriting
// somebody's billing state.
//
// Owner-readable only, and never client-writable -- database.rules.json grants
// subscriptions/{uid} to that uid for reading and to nobody at all for writing,
// because a plan that the client could set is not a paywall.
export function subscribeSubscription(callback) {
  let detach = () => {};
  let cancelled = false;

  getFirebaseContext()
    .then(ctx => {
      if (cancelled || !ctx) return;
      const user = ctx.auth.currentUser;
      if (!user) return;

      const subscriptionRef = ctx.dbApi.ref(ctx.db, `subscriptions/${user.uid}`);
      const unsubscribe = ctx.dbApi.onValue(
        subscriptionRef,
        snapshot => callback(snapshot.exists() ? snapshot.val() : null),
        error => console.warn('Subscription subscription failed:', error)
      );
      detach = unsubscribe;
    })
    .catch(error => console.warn('Subscription subscription failed:', error));

  return () => {
    cancelled = true;
    detach();
  };
}

// The account's plan, straight from where the server keeps it. Owner-readable
// and never client-writable (database.rules.json). The app works its storage
// ceiling out from this rather than trusting the storage record's copy, which
// only moves when something is uploaded -- see utils/planLimits.js. Calls back
// with null when no plan is recorded, which reads as free.
export function subscribeAccountPlan(callback) {
  let detach = () => {};
  let cancelled = false;

  getFirebaseContext()
    .then(ctx => {
      if (cancelled || !ctx) return;
      const user = ctx.auth.currentUser;
      if (!user) return;

      const planRef = ctx.dbApi.ref(ctx.db, getUserPath(user.uid, 'plan'));
      detach = ctx.dbApi.onValue(
        planRef,
        snapshot => callback(snapshot.exists() ? String(snapshot.val()) : null),
        error => console.warn('Plan subscription failed:', error)
      );
    })
    .catch(error => console.warn('Plan subscription failed:', error));

  return () => {
    cancelled = true;
    detach();
  };
}

// Removes the uploads left behind by blocks that no longer exist.
//
// Deleting an image block never removed its upload: attachments were only
// cleaned up when a whole folder was deleted, so a picture taken out of a note
// stayed in the bucket for good, invisible and charged for. Harmless while
// storage was free; not harmless when storage is what is being sold, and
// actively broken once a ceiling exists — deleting is the only way out of a
// full account, and it did not give the space back.
//
// Compares against what storage actually holds rather than against deletions
// remembered as they happened, because remembering is wrong in both
// directions: an undo restores a block while the memory still says to delete
// it, and a redo removes one again without the memory noticing.
export async function sweepOrphanBlockAttachments(fileId, keepBlockIds = []) {
  if (!isFirebaseConfigured()) return null;

  // A blank fileId would make `attachments/`, whose trailing slash is
  // stripped, and this function deletes what it is pointed at.
  if (!isSyncableFileId(fileId)) return null;

  const ctx = await getFirebaseContext();
  const user = requireUser(ctx.auth.currentUser);

  const root = getStorageUserPath(user.uid, `attachments/${fileId}`);
  const listing = await ctx.storageApi.listAll(ctx.storageApi.ref(ctx.storage, root));

  const orphans = orphanedAttachmentIds(
    listing.prefixes.map(prefix => prefix.name),
    keepBlockIds
  );

  for (const blockId of orphans) {
    await deleteStorageFolder(ctx, `${root}/${blockId}`);
  }

  return { removed: orphans };
}

// Removes the uploaded wallpapers a folder no longer uses -- replaced ones,
// removed ones, and the old Single Note one. `wallpaper` is the folder's
// settings as just saved. See staleWallpaperObjects for how "in use" is told.
export async function sweepStaleWallpapers(fileId, wallpaper = {}) {
  if (!isFirebaseConfigured()) return null;
  if (!isSyncableFileId(fileId)) return null;

  const ctx = await getFirebaseContext();
  const user = requireUser(ctx.auth.currentUser);
  const root = getStorageUserPath(user.uid, `attachments/${fileId}/${MODE_SETTINGS_BLOCK_ID}`);

  const stored = [];
  for (const field of WALLPAPER_IMAGE_FIELDS) {
    const listing = await ctx.storageApi.listAll(ctx.storageApi.ref(ctx.storage, `${root}/${field}`));
    for (const item of listing.items) {
      stored.push({ field, name: item.name, fullPath: item.fullPath, item });
    }
  }

  const stale = staleWallpaperObjects(stored, wallpaper, hashText);
  await Promise.all(stale.map(object => ctx.storageApi.deleteObject(object.item)));
  return { removed: stale.map(object => object.fullPath) };
}

// ── Custom themes ───────────────────────────────────────────────────────────
//
// One node per theme under themes/{themeId}, synced whole. A theme is looked
// at as a whole or not at all, so there is nothing to gain from merging it a
// field at a time and a great deal to lose — two devices could each end up
// holding half of a theme nobody designed.
//
// Every id goes through isSyncableThemeId before it reaches a path. A blank
// one would make `themes/`, whose trailing slash is stripped, and the write
// would land on the node holding every theme and replace the lot — the same
// way a blank folder name once threatened every folder.

export async function loadRemoteThemes() {
  if (!isFirebaseConfigured()) return [];
  const ctx = await getFirebaseContext();
  const user = requireUser(ctx.auth.currentUser);

  const snapshot = await ctx.dbApi.get(
    ctx.dbApi.ref(ctx.db, getUserPath(user.uid, 'themes'))
  );
  if (!snapshot.exists()) return [];

  return Object.values(snapshot.val() || {})
    .map(themeFromSync)
    .filter(Boolean);
}

export async function saveRemoteTheme(theme) {
  if (!isFirebaseConfigured()) return null;

  const payload = themeForSync(theme);
  if (!payload) return null;

  const ctx = await getFirebaseContext();
  const user = requireUser(ctx.auth.currentUser);

  await ctx.dbApi.set(
    ctx.dbApi.ref(ctx.db, getUserPath(user.uid, `themes/${payload.id}`)),
    payload
  );

  return payload;
}

export async function deleteRemoteTheme(themeId) {
  if (!isFirebaseConfigured()) return null;
  if (!isSyncableThemeId(themeId)) return null;

  const ctx = await getFirebaseContext();
  const user = requireUser(ctx.auth.currentUser);

  await ctx.dbApi.remove(
    ctx.dbApi.ref(ctx.db, getUserPath(user.uid, `themes/${themeId}`))
  );

  return { themeId };
}

export async function uploadAttachmentFromDataUrl(dataUrl, options = {}) {
  if (typeof dataUrl !== 'string' || !dataUrl.startsWith('data:')) return null;

  const ctx = options.ctx || await getFirebaseContext();
  if (!ctx) return null;

  const uid = options.uid || requireUser(ctx.auth.currentUser).uid;
  const fileId = String(options.fileId || 'unknown-file');
  const blockId = String(options.blockId || 'unknown-block');
  const field = String(options.field || 'attachment');
  const scope = getStorageUserPath(uid, `attachments/${fileId}/${blockId}/${field}`);

  // Asked before anything is read.
  //
  // Everything below this line is expensive on a picture pasted into a note,
  // where the data URL is millions of characters: decoding the base64 back into
  // bytes, then hashing every one of those characters to name the object. That
  // work used to happen before the "already uploaded" check, so every save
  // while typing in such a note paid all of it in order to be told the picture
  // had not changed -- six times in seventy seconds, in one log.
  //
  // The fingerprint is length plus a slice from each end, which is constant
  // time; see utils/attachmentIdentity.js. It only answers "this exact string
  // again, in this session", and a miss falls through to the exact path below,
  // which is unchanged. Object names are untouched, so nothing already in
  // storage is orphaned or re-uploaded.
  const quickKey = attachmentKey(scope, dataUrl);
  if (quickKey) {
    const known = uploadedAttachmentUrls.get(quickKey);
    if (known) return known;
  }

  const response = await fetch(dataUrl);
  const blob = await response.blob();
  const mime = blob.type || 'application/octet-stream';
  const ext = inferExtensionFromMime(mime);
  // Named after the bytes rather than the clock. Uploading is not a one-time
  // event: the copy on this device keeps its base64, so the same picture comes
  // back round on every later edit of the note. With a random name each pass
  // left another copy in Storage; named this way a repeat simply overwrites the
  // one already there, and the link stays the same.
  const objectName = `${hashText(dataUrl)}.${ext}`;
  const objectPath = `${scope}/${objectName}`;

  const cached = uploadedAttachmentUrls.get(objectPath);
  if (cached) {
    if (quickKey) uploadedAttachmentUrls.set(quickKey, cached);
    return cached;
  }

  const storageRef = ctx.storageApi.ref(ctx.storage, objectPath);

  await ctx.storageApi.uploadBytes(storageRef, blob, {
    contentType: mime,
    cacheControl: 'public,max-age=31536000'
  });

  const downloadUrl = await ctx.storageApi.getDownloadURL(storageRef);
  uploadedAttachmentUrls.set(objectPath, downloadUrl);
  if (quickKey) uploadedAttachmentUrls.set(quickKey, downloadUrl);
  return downloadUrl;
}

export async function resolveAttachmentUrl(value) {
  return value || null;
}

export async function resolveAttachmentURL(value) {
  return resolveAttachmentUrl(value);
}
