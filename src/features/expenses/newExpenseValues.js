import { todayIsoDate } from '../../lib/date/isoDate.js';
import { EMPTY_EXPENSE_VALUES, toExpenseFormValues } from './expenseSchema.js';

/**
 * Starting values of a new expense. The car is, in order: the draft's, the one in the link
 * (`?car=`), the only car, or the car of the last saved expense; an archived or unknown car is
 * skipped. The date is today and the driver is the person adding it. A draft (later from a
 * receipt photo, #13) fills in what it knows and wins over these defaults.
 * @param {object} options
 * @param {import('../../lib/vehicles/vehicleApi.js').Vehicle[]} options.activeVehicles - cars that
 *   take new entries
 * @param {string | null} [options.carId] - car from the link
 * @param {string | null} [options.lastCarId] - car of the last saved expense
 * @param {string} options.memberId - the signed-in member
 * @param {Partial<import('../../lib/expenses/expenseApi.js').ExpenseValues>} [options.draft] - known values
 * @param {string} options.language - locale, for numbers in the draft
 * @param {string} [options.today] - today's ISO date (for tests)
 * @returns {import('./expenseSchema.js').ExpenseFormValues} the form values
 */
export function newExpenseValues({
  activeVehicles,
  carId,
  lastCarId,
  memberId,
  draft = {},
  language,
  today = todayIsoDate(),
}) {
  const isActive = (id) => Boolean(id) && activeVehicles.some((vehicle) => vehicle.id === id);
  const onlyCar = activeVehicles.length === 1 ? activeVehicles[0].id : null;
  const vehicleId = [draft.vehicleId, carId, onlyCar, lastCarId].find(isActive) ?? '';
  const { vehicleId: _ignored, ...draftValues } = toExpenseFormValues(draft, language);

  return {
    ...EMPTY_EXPENSE_VALUES,
    expenseDate: today,
    driverMemberId: memberId,
    ...draftValues,
    vehicleId,
  };
}
