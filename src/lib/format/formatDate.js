/**
 * Formats an ISO date (no time) in the given language, e.g. "5 груд. 2026 р." or "Dec 5, 2026".
 * The date is read as a calendar day, so no time zone can move it to the day before.
 * @param {string} isoDate - `YYYY-MM-DD`
 * @param {string} language - locale, e.g. `uk-UA` (`i18n.resolvedLanguage`)
 * @returns {string} the formatted date
 */
export function formatDate(isoDate, language) {
  return new Intl.DateTimeFormat(language, { dateStyle: 'medium', timeZone: 'UTC' }).format(
    new Date(`${isoDate}T00:00:00Z`),
  );
}
