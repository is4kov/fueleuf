/**
 * Formats a distance in km in the given language with `Intl` (unit `kilometer`): digit grouping
 * and the unit's short name follow the language.
 * @param {number} km - distance in kilometers
 * @param {string} language - locale, e.g. `uk-UA` (`i18n.resolvedLanguage`)
 * @returns {string} the formatted distance
 */
export function formatKm(km, language) {
  return new Intl.NumberFormat(language, { style: 'unit', unit: 'kilometer' }).format(km);
}
