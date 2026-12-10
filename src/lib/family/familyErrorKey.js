/** Postgres error codes raised by the family functions, mapped to `common` locale keys. */
const MESSAGE_KEYS = Object.freeze({
  // create_family(): the caller is already an active member of a family.
  23505: 'errors.alreadyInFamily',
  // A rule refused the change, e.g. the caller is no longer the admin.
  42501: 'errors.notAllowed',
});

/**
 * Picks the message for a failed family request.
 * @param {unknown} error - error from supabase-js (PostgREST errors carry the Postgres `code`)
 * @returns {string} key in the `common` namespace
 */
export function familyErrorKey(error) {
  const code = /** @type {{ code?: string }} */ (error)?.code;
  return MESSAGE_KEYS[code] ?? 'errors.saveFailed';
}
