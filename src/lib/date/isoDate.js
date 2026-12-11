/**
 * Today's date on the phone as an ISO date, e.g. "2026-12-11". Uses the local calendar day,
 * not UTC, so an entry made just after midnight in Kyiv gets the new day.
 * @param {Date} [now=new Date()] - the moment to read (for tests)
 * @returns {string} `YYYY-MM-DD`
 */
export function todayIsoDate(now = new Date()) {
  const pad = (number) => String(number).padStart(2, '0');
  return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
}
