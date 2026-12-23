/**
 * The few words beside the version at the top of Settings (asked 2026-12-23,
 * docs/superpowers/specs/2026-12-23-settings-and-phone-menu-design.md): how
 * the sync stands, and first of all anything that needs a look -- a storage
 * nearly or wholly full -- so it is seen without opening Account. Pressing
 * the line opens Account. '' where this build has no sync.
 */
export function settingsStatus({ syncReady = false, signedIn = false, autoSync = false, syncing = false, storageWarning = '' } = {}) {
  if (!syncReady) return '';
  if (storageWarning) return storageWarning;
  if (!signedIn) return 'Not signed in';
  if (syncing) return 'Syncing…';
  return autoSync ? 'Synced' : 'Sync off';
}
