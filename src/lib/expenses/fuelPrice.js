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
