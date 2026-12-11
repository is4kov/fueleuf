/**
 * Formats a timestamp as a short date and time in the given language, e.g. "11 груд. 2026 р., 14:05".
 * @param {string | Date} value - ISO timestamp or date
 * @param {string} language - locale, e.g. `uk-UA` (`i18n.resolvedLanguage`)
 * @returns {string} the formatted date and time
 */
export function formatDateTime(value, language) {
  return new Intl.DateTimeFormat(language, { dateStyle: 'medium', timeStyle: 'short' }).format(
    new Date(value),
  );
}
