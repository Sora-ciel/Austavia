/**
 * A block field whose stored file this device could not find -- marked, not
 * dropped.
 *
 * Found 2026-12-19, tracing a picture lost from "A Home": the loader skipped
 * a missing stored file without a word, so the block came back as if it had
 * never had a picture, and a save or upload sent it that way -- the cloud's
 * link to the picture was overwritten by nothing while the picture itself
 * stayed in cloud storage. Now the loader marks the block (storage.js), the
 * mark stays on this device (never synced, never compared), and an upload
 * fills a marked field from the cloud's own copy (firebaseClient.js) -- and
 * the merge keeps the other side's (folderMerge.js KEPT_WHEN_MISSING).
 */

export const MISSING_KEY = '__missingFields';

/** The block marked as missing `fields` on this device. */
export function markMissing(block, fields) {
  const known = new Set([...(Array.isArray(block?.[MISSING_KEY]) ? block[MISSING_KEY] : []), ...fields]);
  return { ...block, [MISSING_KEY]: [...known] };
}

/** Whether any block in the folder is missing something on this device. */
export function hasMissing(payload) {
  return (payload?.blocks || []).some(block => Array.isArray(block?.[MISSING_KEY]) && block[MISSING_KEY].length);
}

/**
 * The folder ready to go up: each marked field taken from the cloud's copy of
 * the same block where it has one, and every mark taken off. Returns
 * { payload, filled } -- how many fields came from the cloud.
 */
export function filledFromCloud(payload, cloud) {
  const cloudBlocks = new Map((cloud?.blocks || []).filter(b => b?.id).map(b => [b.id, b]));
  let filled = 0;
  const blocks = (payload?.blocks || []).map(block => {
    if (!block || !(MISSING_KEY in block)) return block;
    const { [MISSING_KEY]: missing, ...rest } = block;
    const there = cloudBlocks.get(block.id);
    for (const field of Array.isArray(missing) ? missing : []) {
      if (rest[field] === undefined && there?.[field] !== undefined) {
        rest[field] = there[field];
        filled += 1;
      }
    }
    return rest;
  });
  return { payload: { ...payload, blocks }, filled };
}
