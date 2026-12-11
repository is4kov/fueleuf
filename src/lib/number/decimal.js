/**
 * Numbers typed by people: "1 250,50", "1250.50" and "45,67" all mean what they look like.
 * Parsing works on the text, never on floats, so money is exact to the minor unit.
 */

/** Spaces people or `Intl` put between digit groups; `\s` includes no-break and narrow no-break spaces. */
const GROUP_SPACES = /\s/g;

/** Minor units in one major unit (e.g. cents in a dollar). */
const MINOR_PER_MAJOR = 100;

/**
 * Cleans a typed number: drops group spaces and reads a comma as the decimal point.
 * @param {string} text - what was typed
 * @returns {string} e.g. "1 250,50" → "1250.50"
 */
function normalize(text) {
  return String(text).replace(GROUP_SPACES, '').replace(',', '.');
}

/**
 * Reads a positive or zero decimal typed with a comma or a dot.
 * @param {string} text - what was typed, e.g. "45,67"
 * @param {number} [maxFractionDigits=2] - most digits allowed after the point
 * @returns {number | null} the number; null when blank; NaN when it is not such a number
 *   (letters, a minus sign, two points, too many decimals)
 */
export function parseDecimal(text, maxFractionDigits = 2) {
  const value = normalize(text);
  if (value === '') return null;
  const pattern =
    maxFractionDigits > 0
      ? new RegExp(`^(\\d+(\\.\\d{0,${maxFractionDigits}})?|\\.\\d{1,${maxFractionDigits}})$`)
      : /^\d+$/;
  return pattern.test(value) ? Number(value) : NaN;
}

/**
 * Reads typed money into whole minor units, exactly: "1 250,5" → 125050.
 * @param {string} text - what was typed
 * @returns {number | null} minor units; null when blank; NaN when it is not an amount with at most
 *   two decimals
 */
export function parseMoney(text) {
  if (Number.isNaN(parseDecimal(text, 2))) return NaN;
  const value = normalize(text);
  if (value === '') return null;
  const [whole, fraction = ''] = value.split('.');
  return Number(whole || '0') * MINOR_PER_MAJOR + Number(fraction.padEnd(2, '0'));
}

/**
 * Writes minor units back as text for an input, in the language's style: 125050 → "1250,50"
 * (uk-UA) or "1250.50" (en-US); whole amounts without decimals: 120000 → "1200".
 * @param {number} minorUnits - amount in minor units
 * @param {string} language - locale, e.g. `uk-UA`
 * @returns {string} the text, without group spaces so it can be edited
 */
export function moneyToInput(minorUnits, language) {
  const digits = minorUnits % MINOR_PER_MAJOR === 0 ? 0 : 2;
  return decimalToInput(minorUnits / MINOR_PER_MAJOR, language, digits, digits);
}

/**
 * Writes a decimal as text for an input, in the language's style: 45.5 → "45,5" (uk-UA).
 * @param {number} value - the number
 * @param {string} language - locale, e.g. `uk-UA`
 * @param {number} [minFractionDigits=0] - fewest digits after the point
 * @param {number} [maxFractionDigits=2] - most digits after the point
 * @returns {string} the text, without group spaces
 */
export function decimalToInput(value, language, minFractionDigits = 0, maxFractionDigits = 2) {
  return new Intl.NumberFormat(language, {
    useGrouping: false,
    minimumFractionDigits: minFractionDigits,
    maximumFractionDigits: maxFractionDigits,
  }).format(value);
}
