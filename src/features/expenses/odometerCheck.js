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
 * reading must sit between them (an equal reading is fine: the car may not have moved). With no
 * earlier entry, the car's starting odometer stands in for it; a start of 0 means "not given" (the
 * car form's default), so it is not compared. A jump over
 * {@link ODOMETER_JUMP_CONFIRM_KM} from the previous entry is allowed after a confirmation.
 * When the reading or the entry it is compared with is approximate, an out-of-order reading may be
 * saved after a confirmation too (`canConfirm`): rough numbers can overlap.
 * @param {number | null} odometerKm - the reading being saved; null skips the check
 * @param {{
 *   previous: import('../../lib/expenses/expenseApi.js').OdometerEntry | null,
 *   next: import('../../lib/expenses/expenseApi.js').OdometerEntry | null,
 * }} neighbors - the closest entries with a reading on each side of the date
 * @param {number} [startKm=0] - the car's starting odometer (`initialOdometerKm`)
 * @param {boolean} [isApprox=false] - the reading being saved is approximate
 * @returns {{ issue: string, entry?: { expenseDate: string | null, odometerKm: number },
 *   distanceKm?: number, canConfirm?: boolean } | null} the problem found, or null when the
 *   reading fits; `entry` is the record it was compared with, with a null date for the starting
 *   odometer; `canConfirm` when an out-of-order reading may be saved after a confirmation
 */
export function checkOdometer(odometerKm, { previous, next }, startKm = 0, isApprox = false) {
  if (odometerKm === null) return null;
  const before = previous ?? (startKm > 0 ? { expenseDate: null, odometerKm: startKm } : null);
  const isRough = (entry) => isApprox || entry.isApprox === true;
  // Both sides are checked: once rough entries exist, the neighbours themselves may overlap, and
  // an exact side that is out of order still blocks even when the other side could be confirmed.
  const outOfOrder = [
    before &&
      odometerKm < before.odometerKm && {
        issue: ODOMETER_ISSUES.BELOW_PREVIOUS,
        entry: before,
        canConfirm: isRough(before),
      },
    next &&
      odometerKm > next.odometerKm && {
        issue: ODOMETER_ISSUES.ABOVE_NEXT,
        entry: next,
        canConfirm: isRough(next),
      },
  ].filter(Boolean);
  if (outOfOrder.length > 0) return outOfOrder.find((found) => !found.canConfirm) ?? outOfOrder[0];
  if (before && odometerKm - before.odometerKm > ODOMETER_JUMP_CONFIRM_KM)
    return {
      issue: ODOMETER_ISSUES.BIG_JUMP,
      entry: before,
      distanceKm: odometerKm - before.odometerKm,
    };
  return null;
}

/**
 * What was really paid per unit of fuel, discounts included: total ÷ quantity. With bonuses, pass
 * the fuel's value ({@link fuelValueMinor}) as the total.
 * @param {number | null} amountMinor - total paid (with bonuses), in minor units
 * @param {number | null} quantity - fuel bought
 * @returns {number | null} minor units per unit, rounded; null unless both are positive numbers
 */
export function paidPerUnitMinor(amountMinor, quantity) {
  if (!(amountMinor > 0) || !(quantity > 0)) return null;
  return Math.round(amountMinor / quantity);
}

/**
 * What the fuel was worth: money paid plus the station bonuses spent on it.
 * @param {number | null} amountMinor - money paid, in minor units
 * @param {number | null} bonusMinor - bonuses spent, in minor units; null or NaN when none
 * @returns {number | null} minor units; null when the money paid is not a number
 */
export function fuelValueMinor(amountMinor, bonusMinor) {
  if (!Number.isFinite(amountMinor)) return null;
  return amountMinor + (Number.isFinite(bonusMinor) ? bonusMinor : 0);
}
