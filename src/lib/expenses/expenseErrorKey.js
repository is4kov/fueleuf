/** Hints the database adds to refused expense changes, mapped to locale keys (with namespace). */
const HINT_KEYS = Object.freeze({
  // Trigger expenses_need_active_vehicle: the car was archived while the form was open.
  vehicle_archived: 'expenses:errors.carArchived',
  // Trigger expenses_date_not_future: the date is after today in Kyiv (e.g. the phone's clock is off).
  expense_date_in_future: 'expenses:errors.dateInFuture',
  // Triggers expenses_change_allowed and expense_photos_delete_allowed: not the admin, and not the
  // author (of the entry and the photo) within 24 hours (#39, #60).
  expense_change_closed: 'expenses:errors.changeClosed',
  // Trigger expenses_driver_on_car: the driver does not drive the car (e.g. unticked meanwhile, #57).
  driver_not_on_car: 'expenses:errors.driverNotOnCar',
});

/** Postgres error codes raised when saving an expense, mapped to locale keys (with namespace). */
const MESSAGE_KEYS = Object.freeze({
  // A foreign key: the car no longer takes the fuel, or the car or driver left the family.
  23503: 'expenses:errors.dataChanged',
  // RLS refused (no longer a member), or the expense was deleted meanwhile.
  42501: 'expenses:errors.notSaved',
});

/**
 * Picks the message for a failed expense request.
 * @param {unknown} error - error from supabase-js (PostgREST errors carry the Postgres `code` and `hint`)
 * @returns {string} locale key with its namespace, e.g. `expenses:errors.carArchived`
 */
export function expenseErrorKey(error) {
  const { code, hint } = /** @type {{ code?: string, hint?: string }} */ (error ?? {});
  return HINT_KEYS[hint] ?? MESSAGE_KEYS[code] ?? 'common:errors.saveFailed';
}

/**
 * Picks the message for a photo that could not be deleted.
 * @param {unknown} error - error from supabase-js
 * @returns {string} locale key with its namespace
 */
export function photoDeleteErrorKey(error) {
  const { hint } = /** @type {{ hint?: string }} */ (error ?? {});
  return HINT_KEYS[hint] ?? 'expenses:photos.errors.deleteFailed';
}
