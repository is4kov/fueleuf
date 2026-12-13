import { ODOMETER_JUMP_CONFIRM_KM } from '../../constants/limits.js';

/** Form fields a photo can fill, in the order they are named in the "found" note. */
export const READ_FIELDS = Object.freeze([
  'expenseDate',
  'amount',
  'quantity',
  'pricePerUnit',
  'fuelType',
  'odometerKm',
]);

/**
 * Which form fields a photo's values can fill.
 * @param {import('../../lib/receipts/parseReceiptText.js').ReceiptValues} values - read from one photo
 * @returns {string[]} names from {@link READ_FIELDS}
 */
export function foundFields(values) {
  const found = {
    expenseDate: values.expenseDate !== null,
    amount: values.amountMinor !== null,
    quantity: values.quantity !== null,
    pricePerUnit: values.pricePerUnitMinor !== null,
    fuelType: values.fuelType !== null,
    odometerKm: values.odometerCandidates.length > 0,
  };
  return READ_FIELDS.filter((name) => found[name]);
}

/**
 * Joins the values of several photos: the first photo that found a value keeps it, later photos
 * only add what is still missing (e.g. a receipt first, then the dashboard).
 * @param {import('../../lib/receipts/parseReceiptText.js').ReceiptValues | null} current - joined so far
 * @param {import('../../lib/receipts/parseReceiptText.js').ReceiptValues} next - one more photo
 * @returns {import('../../lib/receipts/parseReceiptText.js').ReceiptValues}
 */
export function mergeReadValues(current, next) {
  if (!current) return next;
  const merged = { ...current };
  for (const [key, value] of Object.entries(next)) {
    if (key === 'odometerCandidates') {
      if (current.odometerCandidates.length === 0) merged.odometerCandidates = value;
    } else if (current[key] === null) merged[key] = value;
  }
  return merged;
}

/**
 * Picks the odometer reading among numbers read from a dashboard photo. Only a reading that fits
 * the car's history is taken: not below the previous entry (or the car's starting odometer) and at
 * most {@link ODOMETER_JUMP_CONFIRM_KM} above it. A car with no history and no starting odometer
 * takes any number. A reading above the car's next entry (an expense dated in the past) never
 * fits. Exactly one number must fit; otherwise nothing is filled.
 * @param {number[]} candidates - numbers that may be the odometer, in km
 * @param {number | null} previousKm - the car's entry before the date, if any
 * @param {number} startKm - the car's starting odometer (0 when not set)
 * @param {number | null} [nextKm] - the car's entry after the date, if any
 * @returns {number | null} the reading, or null
 */
export function pickOdometer(candidates, previousKm, startKm, nextKm = null) {
  const lowest = previousKm ?? startKm;
  const hasHistory = previousKm !== null || startKm > 0;
  const fitting = candidates.filter(
    (km) =>
      km >= lowest &&
      (!hasHistory || km <= lowest + ODOMETER_JUMP_CONFIRM_KM) &&
      (nextKm === null || km <= nextKm),
  );
  return fitting.length === 1 ? fitting[0] : null;
}
