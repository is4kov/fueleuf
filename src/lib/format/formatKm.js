/**
 * Formats a distance in km in the given language, e.g. "120 000 км" or "120,000 km".
 * @param {number} km - distance in kilometers
 * @param {string} language - locale, e.g. `uk-UA` (`i18n.resolvedLanguage`)
 * @returns {string} the formatted distance
 */
export function formatKm(km, language) {
  return new Intl.NumberFormat(language, { style: 'unit', unit: 'kilometer' }).format(km);
}
