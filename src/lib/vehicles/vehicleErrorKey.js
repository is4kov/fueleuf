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
 * Hints the car functions add to `22023`, mapped to locale keys. `unknown_fuel_type`: the app's
 * cached fuel list is older than the database (a fuel was removed by a migration).
 */
const HINT_KEYS = Object.freeze({
  unknown_fuel_type: 'cars:errors.fuelListChanged',
});

/**
 * Picks the message for a failed car request.
 * @param {unknown} error - error from supabase-js (PostgREST errors carry the Postgres `code` and `hint`)
 * @returns {string} locale key with its namespace, e.g. `cars:errors.fuelInUse`
 */
export function vehicleErrorKey(error) {
  const { code, hint } = /** @type {{ code?: string, hint?: string }} */ (error ?? {});
  return HINT_KEYS[hint] ?? MESSAGE_KEYS[code] ?? 'common:errors.saveFailed';
}
