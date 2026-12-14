/** Postgres error codes raised when saving a car, mapped to locale keys (with namespace). */
const MESSAGE_KEYS = Object.freeze({
  // update_vehicle(): a fuel the form removed is used by an expense of the car.
  23503: 'cars:errors.fuelInUse',
  // create_vehicle() / update_vehicle(): a value the form checks first, see the hints below.
  22023: 'common:errors.saveFailed',
  // RLS refused, e.g. the caller is no longer the admin.
  42501: 'common:errors.notAllowed',
});

/** Hint of `22023` when a ticked driver is no longer an active member of the family. */
export const DRIVER_LIST_CHANGED_HINT = 'unknown_driver';

/**
 * Hints the car functions add to `22023`, mapped to locale keys. `unknown_fuel_type`: the app's
 * cached fuel list is older than the database (a fuel was removed by a migration).
 * `unknown_driver`: a ticked driver was removed from the family while the form was open.
 */
const HINT_KEYS = Object.freeze({
  vehicle_without_fuel: 'cars:errors.fuelRequired',
  unknown_fuel_type: 'cars:errors.fuelListChanged',
  vehicle_without_driver: 'cars:errors.driverRequired',
  [DRIVER_LIST_CHANGED_HINT]: 'cars:errors.driverListChanged',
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
