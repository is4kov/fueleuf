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
 * the fuel's value ({@link fuelValueKop}) as the total.
 * @param {number | null} amountKop - total paid (with bonuses), in kopiyky
 * @param {number | null} quantity - fuel bought
 * @returns {number | null} kopiyky per unit, rounded; null unless both are positive numbers
 */
export function paidPerUnitKop(amountKop, quantity) {
  if (!(amountKop > 0) || !(quantity > 0)) return null;
  return Math.round(amountKop / quantity);
}

/**
 * What the fuel was worth: money paid plus the station bonuses spent on it.
 * @param {number | null} amountKop - money paid, in kopiyky
 * @param {number | null} bonusKop - bonuses spent, in kopiyky; null or NaN when none
 * @returns {number | null} kopiyky; null when the money paid is not a number
 */
export function fuelValueKop(amountKop, bonusKop) {
  if (!Number.isFinite(amountKop)) return null;
  return amountKop + (Number.isFinite(bonusKop) ? bonusKop : 0);
}
