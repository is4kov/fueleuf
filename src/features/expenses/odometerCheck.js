import { ODOMETER_JUMP_CONFIRM_KM } from '../../constants/limits.js';

/** What the odometer check found. */
export const ODOMETER_ISSUES = Object.freeze({
  /** Lower than an earlier entry of the car: blocks saving. */
  BELOW_PREVIOUS: 'belowPrevious',
  /** Higher than a later entry of the car: blocks saving. */
  ABOVE_NEXT: 'aboveNext',
  /** Far above the previous entry: possible, so saving asks to confirm. */
  BIG_JUMP: 'bigJump',
});

/**
 * Checks an odometer reading against the car's entries just before and after its date. The
 * reading must sit between them (an equal reading is fine: the car may not have moved). A jump
 * over {@link ODOMETER_JUMP_CONFIRM_KM} from the previous entry is allowed after a confirmation.
 * @param {number | null} odometerKm - the reading being saved; null skips the check
 * @param {{
 *   previous: import('../../lib/expenses/expenseApi.js').OdometerEntry | null,
 *   next: import('../../lib/expenses/expenseApi.js').OdometerEntry | null,
 * }} neighbors - the closest entries with a reading on each side of the date
 * @returns {{ issue: string, entry?: import('../../lib/expenses/expenseApi.js').OdometerEntry,
 *   distanceKm?: number } | null} the problem found, or null when the reading fits
 */
export function checkOdometer(odometerKm, { previous, next }) {
  if (odometerKm === null) return null;
  if (previous && odometerKm < previous.odometerKm)
    return { issue: ODOMETER_ISSUES.BELOW_PREVIOUS, entry: previous };
  if (next && odometerKm > next.odometerKm)
    return { issue: ODOMETER_ISSUES.ABOVE_NEXT, entry: next };
  if (previous && odometerKm - previous.odometerKm > ODOMETER_JUMP_CONFIRM_KM)
    return { issue: ODOMETER_ISSUES.BIG_JUMP, distanceKm: odometerKm - previous.odometerKm };
  return null;
}

/**
 * What was really paid per unit of fuel, discounts included: total ÷ quantity.
 * @param {number | null} amountKop - total paid, in kopiyky
 * @param {number | null} quantity - fuel bought
 * @returns {number | null} kopiyky per unit, rounded; null unless both are positive numbers
 */
export function paidPerUnitKop(amountKop, quantity) {
  if (!(amountKop > 0) || !(quantity > 0)) return null;
  return Math.round(amountKop / quantity);
}
