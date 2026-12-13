/**
 * Formats a timestamp as a date and time in the given language with `Intl`
 * (`dateStyle: 'medium'`, `timeStyle: 'short'`).
 * @param {string | Date} value - ISO timestamp or date
 * @param {string} language - locale, e.g. `uk-UA` (`i18n.resolvedLanguage`)
 * @returns {string} the formatted date and time
 */
export function formatDateTime(value, language) {
  return new Intl.DateTimeFormat(language, { dateStyle: 'medium', timeStyle: 'short' }).format(
    new Date(value),
  );
}
