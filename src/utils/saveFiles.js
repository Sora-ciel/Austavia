/**
 * Which of a folder's stored files a save removes: the ones its new record no
 * longer points to -- and only in the same step as the record is written
 * (storage.js saveBlocks). Found 2026-12-19: saving deleted every file first
 * and wrote the new ones in a second step; an app closed between the two left
 * the record pointing at nothing, and a picture block lost its picture.
 */
export function staleFileKeys(existingKeys, keptKeys) {
  const kept = new Set(keptKeys.map(String));
  return existingKeys.map(String).filter(key => !kept.has(key));
}
