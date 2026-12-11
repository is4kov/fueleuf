/** Minor units in one major unit (e.g. cents in a dollar). */
const MINOR_PER_MAJOR = 100;

/**
 * Formats money stored in minor units in the given language, e.g. "1 250,50 ₴" or "UAH 1,250.50".
 * @param {number} minorUnits - amount in minor units
 * @param {string} currency - ISO 4217 code of the record, e.g. `UAH`
 * @param {string} language - locale, e.g. `uk-UA` (`i18n.resolvedLanguage`)
 * @returns {string} the formatted amount
 */
export function formatMoney(minorUnits, currency, language) {
  return new Intl.NumberFormat(language, { style: 'currency', currency }).format(
    minorUnits / MINOR_PER_MAJOR,
  );
}
