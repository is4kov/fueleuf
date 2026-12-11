/** Postgres error codes raised when saving a car, mapped to locale keys (with namespace). */
const MESSAGE_KEYS = Object.freeze({
  // update_vehicle(): a fuel the form removed is used by an expense of the car.
  23503: 'cars:errors.fuelInUse',
  // create_vehicle() / update_vehicle(): no fuel picked (the form checks this first).
  22023: 'cars:errors.fuelRequired',
  // RLS refused, e.g. the caller is no longer the admin.
  42501: 'common:errors.notAllowed',
});

/**
 * Picks the message for a failed car request.
 * @param {unknown} error - error from supabase-js (PostgREST errors carry the Postgres `code`)
 * @returns {string} locale key with its namespace, e.g. `cars:errors.fuelInUse`
 */
export function vehicleErrorKey(error) {
  const code = /** @type {{ code?: string }} */ (error)?.code;
  return MESSAGE_KEYS[code] ?? 'common:errors.saveFailed';
}
