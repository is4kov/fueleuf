import { supabase } from '../supabase/client.js';
import { unwrap, unwrapChanged } from '../supabase/unwrap.js';

/**
 * @typedef {object} OpenReminder - a reminder that still counts, due or not
 * @property {string} expenseId - the expense it was set on
 * @property {string} vehicleId - the car
 * @property {string} vehicleName - the car's name
 * @property {string} categoryKey - category key, e.g. `maintenance`
 * @property {number} categorySortOrder - the category's place in the app's category order
 * @property {string} expenseDate - ISO date the months are counted from
 * @property {number | null} odometerKm - reading the km are counted from
 * @property {number | null} remindAfterMonths - months after the expense, or null
 * @property {number | null} remindAfterKm - km after the expense, or null
 * @property {number | null} currentOdometerKm - the car's highest reading so far
 */

/**
 * @typedef {object} ReminderSettings - how early a family's reminders show
 * @property {number} leadDays - days before the date
 * @property {number} leadKm - km before the mileage
 */

/**
 * The family's reminders that still count (`open_reminders()`): not dismissed, not cleared by a
 * newer entry, of active cars.
 * @returns {Promise<OpenReminder[]>}
 */
export async function fetchOpenReminders() {
  const rows = unwrap(await supabase.rpc('open_reminders'));
  return rows.map((row) => ({
    expenseId: row.expense_id,
    vehicleId: row.vehicle_id,
    vehicleName: row.vehicle_name,
    categoryKey: row.category_key,
    categorySortOrder: row.category_sort_order,
    expenseDate: row.expense_date,
    odometerKm: row.odometer_km,
    remindAfterMonths: row.remind_after_months,
    remindAfterKm: row.remind_after_km,
    currentOdometerKm: row.current_odometer_km,
  }));
}

/**
 * Dismisses a reminder for the whole family (`dismiss_reminder()`). The database stamps the time;
 * the expense does not count as edited.
 * @param {string} expenseId - the expense it was set on
 * @returns {Promise<void>}
 * @throws when it was refused, also when the expense is gone (deleted meanwhile)
 */
export async function dismissReminder(expenseId) {
  unwrap(await supabase.rpc('dismiss_reminder', { p_expense_id: expenseId }));
}

/**
 * How early the family's reminders show.
 * @param {string} familyId - the family
 * @returns {Promise<ReminderSettings>}
 */
export async function fetchReminderSettings(familyId) {
  const row = unwrap(
    await supabase
      .from('families')
      .select('reminder_lead_days, reminder_lead_km')
      .eq('id', familyId)
      .single(),
  );
  return { leadDays: row.reminder_lead_days, leadKm: row.reminder_lead_km };
}

/**
 * The admin changes how early the family's reminders show.
 * @param {string} familyId - the family
 * @param {ReminderSettings} settings - the new settings
 * @returns {Promise<void>}
 * @throws when the change was refused, also when RLS skipped the row (no longer the admin)
 */
export async function updateReminderSettings(familyId, { leadDays, leadKm }) {
  unwrapChanged(
    await supabase
      .from('families')
      .update({ reminder_lead_days: leadDays, reminder_lead_km: leadKm })
      .eq('id', familyId)
      .select('id'),
  );
}
