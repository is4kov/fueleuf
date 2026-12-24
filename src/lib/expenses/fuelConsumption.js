/**
 * @typedef {object} Consumption
 * @property {number} per100Km - fuel used per 100 km, in the fuel's unit
 * @property {boolean} isApprox - a rough quantity, or a rough first or last odometer, went into it
 */

/** Distance the figures are given for, in km. */
const REFERENCE_KM = 100;

/** Fill-ups oldest first; those of one day in the order of their odometer. */
const byDateThenOdometer = (a, b) =>
  a.expenseDate.localeCompare(b.expenseDate) || a.odometerKm - b.odometerKm;

/**
 * Whether a rough reading is proved wrong by a later exact one below it. Such a full tank is no
 * boundary: its fuel counts, its odometer does not.
 */
const isDisproved = (fill, later) =>
  fill.odometerIsApprox &&
  later.some((next) => !next.odometerIsApprox && next.odometerKm < fill.odometerKm);

/** What was used between two full tanks. */
function toConsumption(start, end, quantity, isQuantityApprox) {
  return {
    per100Km: (quantity * REFERENCE_KM) / (end.odometerKm - start.odometerKm),
    isApprox: isQuantityApprox || start.odometerIsApprox || end.odometerIsApprox,
  };
}

/**
 * Fuel consumption by the full-to-full method. Between two full tanks the car used exactly what
 * was filled after the first one, partial fill-ups included. Fill-ups before the first full tank
 * and after the last one are left out: how much of them was used is unknown.
 *
 * A full tank ends no interval, and its fuel counts towards the next one, when its odometer is not
 * above the previous full tank's (two on one reading, or a rough reading too low) or when it is a
 * rough reading too high, above a later exact one.
 * @param {import('./expenseApi.js').FuelFill[]} fills - fill-ups of one car and one fuel, in any order
 * @returns {{ average: Consumption, lastTank: Consumption } | null} the average from the first full
 *   tank to the last, and the newest full-to-full interval; null when there is no such interval
 */
export function calculateConsumption(fills) {
  let firstFull = null;
  let previousFull = null;
  let lastTank = null;
  let average = null;
  const total = { quantity: 0, isApprox: false };
  let interval = { quantity: 0, isApprox: false };

  const sorted = [...fills].sort(byDateThenOdometer);
  for (const [index, fill] of sorted.entries()) {
    const isBoundary = fill.isFullTank && !isDisproved(fill, sorted.slice(index + 1));
    if (!previousFull) {
      if (isBoundary) {
        firstFull = fill;
        previousFull = fill;
      }
      continue;
    }

    interval.quantity += fill.quantity;
    interval.isApprox ||= fill.quantityIsApprox;
    if (!isBoundary || fill.odometerKm <= previousFull.odometerKm) continue;

    total.quantity += interval.quantity;
    total.isApprox ||= interval.isApprox;
    lastTank = toConsumption(previousFull, fill, interval.quantity, interval.isApprox);
    average = toConsumption(firstFull, fill, total.quantity, total.isApprox);
    previousFull = fill;
    interval = { quantity: 0, isApprox: false };
  }

  return lastTank && { average, lastTank };
}
