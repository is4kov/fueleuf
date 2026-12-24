import { EXPENSE_CATEGORY_KEYS } from '../../constants/expenses.js';
import { EXPENSE_HISTORY_PAGE_SIZE } from '../../constants/limits.js';
import { supabase } from '../supabase/client.js';
import { unwrap, unwrapChanged } from '../supabase/unwrap.js';

/**
 * @typedef {object} ExpenseValues - what the expense form saves
 * @property {string} vehicleId - the car
 * @property {string} categoryKey - category key, e.g. `fuel`, `repair`
 * @property {string} expenseDate - ISO date, `YYYY-MM-DD`
 * @property {number} amountMinor - money paid, in minor units; the truth (0 only for a free entry or when bonuses paid it all)
 * @property {number | null} bonusMinor - value of station bonuses spent, in minor units; fuel only
 * @property {boolean} isFree - the expense cost nothing (`amountMinor` 0, no bonuses)
 * @property {number | null} odometerKm - odometer, in km
 * @property {boolean} odometerIsApprox - the odometer is a rough number
 * @property {string | null} fuelType - fuel key; fuel expenses only
 * @property {number | null} quantity - fuel bought, in the fuel's unit; fuel expenses only
 * @property {boolean} quantityIsApprox - the quantity is a rough number; fuel only
 * @property {number | null} pricePerUnitMinor - pump price per unit, before discounts; fuel only
 * @property {boolean | null} isFullTank - filled until the pump clicked off; fuel only
 * @property {string | null} description - what was done
 * @property {string} driverMemberId - member responsible for the expense
 * @property {number | null} remindAfterMonths - remind this many months later; never on fuel
 * @property {number | null} remindAfterKm - remind this many km later; never on fuel
 * @property {number | null} latitude - where it happened, in degrees; null with `longitude`
 * @property {number | null} longitude - where it happened, in degrees; null with `latitude`
 */

/**
 * @typedef {ExpenseValues & {
 *   id: string,
 *   currency: string,
 *   driverName: string,
 *   isDriverActive: boolean,
 *   createdAt: string,
 *   createdBy: string | null,
 *   updatedAt: string,
 *   updatedBy: string | null,
 *   photoCount: number,
 * }} Expense - a saved expense, with the driver's name for display; `created*` and `updated*`
 *   are who added and who last changed it (account ids, null when the account was removed);
 *   `photoCount` is how many photos it has
 */

/**
 * @typedef {object} OdometerEntry - an expense with an odometer reading, for the order check
 * @property {string} expenseDate - ISO date
 * @property {number} odometerKm - odometer, in km
 * @property {boolean} isApprox - the reading is a rough number
 */

/**
 * @typedef {object} LatestExpense - the newest expense of one category of a car
 * @property {string} id
 * @property {string} categoryKey
 * @property {string} expenseDate - ISO date
 * @property {number | null} odometerKm
 * @property {boolean} odometerIsApprox - the odometer is a rough number
 * @property {number} amountMinor - money paid
 * @property {number | null} bonusMinor - bonuses spent (fuel only), null when none
 * @property {boolean} isFree - the expense cost nothing
 * @property {string} currency
 */

/**
 * @typedef {object} FuelFill - a fill-up, for the consumption maths
 * @property {string} expenseDate - ISO date
 * @property {number} odometerKm - odometer, in km
 * @property {boolean} odometerIsApprox - the odometer is a rough number
 * @property {string} fuelType - fuel key
 * @property {number} quantity - fuel bought, in the fuel's unit
 * @property {boolean} quantityIsApprox - the quantity is a rough number
 * @property {boolean} isFullTank - filled until the pump clicked off
 */

const EXPENSE_COLUMNS =
  'id, vehicle_id, category_key, expense_date, amount_minor, bonus_minor, is_free, currency, odometer_km, odometer_is_approx, ' +
  'fuel_type, quantity, quantity_is_approx, price_per_unit_minor, is_full_tank, description, driver_member_id, ' +
  'remind_after_months, remind_after_km, latitude, longitude, ' +
  'created_at, created_by, updated_at, updated_by, ' +
  'driver:family_members!expenses_driver_fkey (display_name, is_active), ' +
  'photos:expense_photos (count)';

/** Maps {@link ExpenseValues} to the columns of `expenses`. */
function toRow(values) {
  return {
    vehicle_id: values.vehicleId,
    category_key: values.categoryKey,
    expense_date: values.expenseDate,
    amount_minor: values.amountMinor,
    bonus_minor: values.bonusMinor,
    is_free: values.isFree,
    odometer_km: values.odometerKm,
    odometer_is_approx: values.odometerIsApprox,
    fuel_type: values.fuelType,
    quantity: values.quantity,
    quantity_is_approx: values.quantityIsApprox,
    price_per_unit_minor: values.pricePerUnitMinor,
    is_full_tank: values.isFullTank,
    description: values.description,
    driver_member_id: values.driverMemberId,
    remind_after_months: values.remindAfterMonths,
    remind_after_km: values.remindAfterKm,
    latitude: values.latitude,
    longitude: values.longitude,
  };
}

/** Maps an `expenses` row with its driver to an {@link Expense}. */
function toExpense(row) {
  return {
    id: row.id,
    vehicleId: row.vehicle_id,
    categoryKey: row.category_key,
    expenseDate: row.expense_date,
    amountMinor: row.amount_minor,
    bonusMinor: row.bonus_minor,
    isFree: row.is_free,
    currency: row.currency,
    odometerKm: row.odometer_km,
    odometerIsApprox: row.odometer_is_approx,
    fuelType: row.fuel_type,
    // PostgREST returns numeric as a number; Number() keeps a string from older clients safe.
    quantity: row.quantity === null ? null : Number(row.quantity),
    quantityIsApprox: row.quantity_is_approx,
    pricePerUnitMinor: row.price_per_unit_minor,
    isFullTank: row.is_full_tank,
    description: row.description,
    driverMemberId: row.driver_member_id,
    driverName: row.driver.display_name,
    isDriverActive: row.driver.is_active,
    remindAfterMonths: row.remind_after_months,
    remindAfterKm: row.remind_after_km,
    latitude: row.latitude === null ? null : Number(row.latitude),
    longitude: row.longitude === null ? null : Number(row.longitude),
    createdAt: row.created_at,
    createdBy: row.created_by,
    updatedAt: row.updated_at,
    updatedBy: row.updated_by,
    photoCount: row.photos?.[0]?.count ?? 0,
  };
}

/**
 * Every expense category key, in display order.
 * @returns {Promise<string[]>}
 */
export async function fetchExpenseCategories() {
  const rows = unwrap(await supabase.from('expense_categories').select('key').order('sort_order'));
  return rows.map((row) => row.key);
}

/**
 * One expense of the family, or null when there is no such expense or it was deleted.
 * @param {string} expenseId - the expense
 * @returns {Promise<Expense | null>}
 */
export async function fetchExpense(expenseId) {
  const row = unwrap(
    await supabase
      .from('expenses')
      .select(EXPENSE_COLUMNS)
      .eq('id', expenseId)
      .is('deleted_at', null)
      .maybeSingle(),
  );
  return row && toExpense(row);
}

/**
 * Adds an expense. Who added it is stamped by the database.
 * @param {string} familyId - the family
 * @param {ExpenseValues} values - the checked form values
 * @returns {Promise<string>} the new expense's id
 */
export async function createExpense(familyId, values) {
  const row = unwrap(
    await supabase
      .from('expenses')
      .insert({ family_id: familyId, ...toRow(values) })
      .select('id')
      .single(),
  );
  return row.id;
}

/**
 * Saves changes to an expense. Who changed it is stamped by the database.
 * @param {string} expenseId - the expense
 * @param {ExpenseValues} values - the checked form values
 * @returns {Promise<void>}
 * @throws when the change was refused, also when the expense is gone (deleted meanwhile)
 */
export async function updateExpense(expenseId, values) {
  unwrapChanged(
    await supabase
      .from('expenses')
      .update(toRow(values))
      .eq('id', expenseId)
      .is('deleted_at', null)
      .select('id'),
  );
}

/**
 * Deletes an expense (soft delete): it is hidden, but stays in the database. The database stamps
 * the time and who deleted it.
 * @param {string} expenseId - the expense
 * @returns {Promise<void>}
 */
export async function deleteExpense(expenseId) {
  unwrapChanged(
    await supabase
      .from('expenses')
      .update({ deleted_at: new Date().toISOString() })
      .eq('id', expenseId)
      .is('deleted_at', null)
      .select('id'),
  );
}

/** One odometer entry of a car on the given side of a date, closest first. */
async function fetchOdometerNeighbor(vehicleId, date, excludeId, side) {
  const isBefore = side === 'before';
  let query = supabase
    .from('expenses')
    .select('expense_date, odometer_km, odometer_is_approx')
    .eq('vehicle_id', vehicleId)
    .is('deleted_at', null)
    .not('odometer_km', 'is', null);
  query = isBefore ? query.lt('expense_date', date) : query.gt('expense_date', date);
  if (excludeId) query = query.neq('id', excludeId);
  const rows = unwrap(
    await query
      .order('expense_date', { ascending: !isBefore })
      .order('odometer_km', { ascending: !isBefore })
      .limit(1),
  );
  const [row] = rows;
  return row
    ? {
        expenseDate: row.expense_date,
        odometerKm: row.odometer_km,
        isApprox: row.odometer_is_approx,
      }
    : null;
}

/**
 * The odometer readings of a car just before and just after a date, for the order check. Entries
 * of the same day are left out: their order within the day is unknown. Of several entries on the
 * nearest day, the highest reading before and the lowest after count.
 * @param {string} vehicleId - the car
 * @param {string} date - ISO date of the expense being saved
 * @param {string} [excludeId] - the expense being edited, so it is not compared with itself
 * @returns {Promise<{ previous: OdometerEntry | null, next: OdometerEntry | null }>}
 */
export async function fetchOdometerNeighbors(vehicleId, date, excludeId) {
  const [previous, next] = await Promise.all([
    fetchOdometerNeighbor(vehicleId, date, excludeId, 'before'),
    fetchOdometerNeighbor(vehicleId, date, excludeId, 'after'),
  ]);
  return { previous, next };
}

/**
 * The newest expense of each category of a car (`latest_expenses_by_category()`).
 * @param {string} vehicleId - the car
 * @returns {Promise<LatestExpense[]>} one per category that has an entry
 */
export async function fetchLatestExpenses(vehicleId) {
  const rows = unwrap(
    await supabase.rpc('latest_expenses_by_category', { p_vehicle_id: vehicleId }),
  );
  return rows.map((row) => ({
    id: row.id,
    categoryKey: row.category_key,
    expenseDate: row.expense_date,
    odometerKm: row.odometer_km,
    odometerIsApprox: row.odometer_is_approx,
    amountMinor: row.amount_minor,
    bonusMinor: row.bonus_minor,
    isFree: row.is_free,
    currency: row.currency,
  }));
}

/**
 * The fill-ups of a car, every fuel, newest first. The API returns at most 1,000 rows, so of a
 * longer history the newest ones count.
 * @param {string} vehicleId - the car
 * @returns {Promise<FuelFill[]>}
 */
export async function fetchFuelFills(vehicleId) {
  const rows = unwrap(
    await supabase
      .from('expenses')
      .select(
        'expense_date, odometer_km, odometer_is_approx, fuel_type, quantity, quantity_is_approx, is_full_tank',
      )
      .eq('vehicle_id', vehicleId)
      .eq('category_key', EXPENSE_CATEGORY_KEYS.FUEL)
      .is('deleted_at', null)
      .order('expense_date', { ascending: false })
      .order('odometer_km', { ascending: false }),
  );
  return rows.map((row) => ({
    expenseDate: row.expense_date,
    odometerKm: row.odometer_km,
    odometerIsApprox: row.odometer_is_approx,
    fuelType: row.fuel_type,
    quantity: Number(row.quantity),
    // The form always asks for the quantity; the database allows none, so such a gap is rough.
    quantityIsApprox: row.quantity_is_approx || row.quantity === null,
    isFullTank: row.is_full_tank === true,
  }));
}

/**
 * @typedef {object} HistoryQuery - which expenses the Expenses tab shows
 * @property {string | null} vehicleId - one car, or null for all cars
 * @property {string | null} from - first day (ISO date), or null for no limit
 * @property {string | null} to - last day (ISO date), or null for no limit
 */

/** Adds the car and date filters of a {@link HistoryQuery} to a query on `expenses`. */
function withHistoryFilters(query, { vehicleId, from, to }) {
  let filtered = query;
  if (vehicleId) filtered = filtered.eq('vehicle_id', vehicleId);
  if (from) filtered = filtered.gte('expense_date', from);
  if (to) filtered = filtered.lte('expense_date', to);
  return filtered;
}

/**
 * One page of the family's expenses, newest first (by date, then by when they were added).
 * Deleted entries are left out.
 * @param {HistoryQuery} filters - car and days
 * @param {number} page - page number, from 0
 * @returns {Promise<{ expenses: Expense[], hasMore: boolean }>} `hasMore` when a next page exists
 */
export async function fetchExpenseHistory(filters, page) {
  const offset = page * EXPENSE_HISTORY_PAGE_SIZE;
  const rows = unwrap(
    await withHistoryFilters(
      supabase.from('expenses').select(EXPENSE_COLUMNS).is('deleted_at', null),
      filters,
    )
      .order('expense_date', { ascending: false })
      .order('created_at', { ascending: false })
      .order('id', { ascending: false })
      // One row more than a page tells whether there is a next page; `range` includes both ends.
      .range(offset, offset + EXPENSE_HISTORY_PAGE_SIZE),
  );
  return {
    expenses: rows.slice(0, EXPENSE_HISTORY_PAGE_SIZE).map(toExpense),
    hasMore: rows.length > EXPENSE_HISTORY_PAGE_SIZE,
  };
}

/**
 * Spending per car, year and category for the Expenses tab (`expense_totals()`).
 * @param {HistoryQuery} filters - car and days
 * @returns {Promise<import('./expenseTotals.js').TotalsRow[]>}
 */
export async function fetchExpenseTotals({ vehicleId, from, to }) {
  const rows = unwrap(
    await supabase.rpc('expense_totals', { p_vehicle_id: vehicleId, p_from: from, p_to: to }),
  );
  return rows.map((row) => ({
    vehicleId: row.vehicle_id,
    year: row.year,
    categoryKey: row.category_key,
    currency: row.currency,
    amountMinor: row.amount_minor,
    bonusMinor: row.bonus_minor,
    entryCount: row.entry_count,
  }));
}
