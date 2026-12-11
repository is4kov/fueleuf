/** Minor units in one major unit (e.g. cents in a dollar). */
const MINOR_PER_MAJOR = 100;

/**
 * How `Intl` shows the currency: the short symbol, the same in every language (e.g. `$`, not
 * `US$`). The sign is never written by hand: it always comes from the currency code.
 */
const CURRENCY_DISPLAY = 'narrowSymbol';

/**
 * Formats money stored in minor units in the given language, with the currency's symbol.
 * @param {number} minorUnits - amount in minor units
 * @param {string} currency - ISO 4217 code of the record, e.g. `USD`
 * @param {string} language - locale, e.g. `uk-UA` (`i18n.resolvedLanguage`)
 * @returns {string} the formatted amount, e.g. "$1,250.50" for 125050 USD in en-US
 */
export function formatMoney(minorUnits, currency, language) {
  return new Intl.NumberFormat(language, {
    style: 'currency',
    currency,
    currencyDisplay: CURRENCY_DISPLAY,
  }).format(minorUnits / MINOR_PER_MAJOR);
}

/**
 * The currency's symbol as `formatMoney()` shows it, for labels such as "Total paid, $".
 * @param {string} currency - ISO 4217 code, e.g. `USD`
 * @param {string} language - locale, e.g. `en-US`
 * @returns {string} the symbol, e.g. "$"
 */
export function currencySymbol(currency, language) {
  return new Intl.NumberFormat(language, {
    style: 'currency',
    currency,
    currencyDisplay: CURRENCY_DISPLAY,
  })
    .formatToParts(0)
    .find((part) => part.type === 'currency').value;
}
