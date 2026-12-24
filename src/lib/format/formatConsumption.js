/** Digits after the point: one, like a car's own display. */
const FRACTION_DIGITS = 1;

/**
 * Formats the number of a fuel consumption figure in the given language, always with one digit
 * after the point. The unit is added by the caller from the locale files, because `Intl` has none
 * for "per 100 km".
 * @param {number} per100Km - fuel used per 100 km
 * @param {string} language - locale, e.g. `uk-UA` (`i18n.resolvedLanguage`)
 * @returns {string} the formatted number
 */
export function formatConsumption(per100Km, language) {
  return new Intl.NumberFormat(language, {
    minimumFractionDigits: FRACTION_DIGITS,
    maximumFractionDigits: FRACTION_DIGITS,
  }).format(per100Km);
}
