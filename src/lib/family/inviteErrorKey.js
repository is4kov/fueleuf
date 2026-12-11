import { familyErrorKey } from './familyErrorKey.js';

/**
 * Picks the message for a failed invite request (`accept_invite()`).
 * @param {unknown} error - error from supabase-js (PostgREST errors carry the Postgres `code`)
 * @returns {string} key in the `common` namespace
 */
export function inviteErrorKey(error) {
  // 22023: the link is unknown, used, revoked or expired.
  if (/** @type {{ code?: string }} */ (error)?.code === '22023') return 'errors.inviteUnusable';
  return familyErrorKey(error);
}
