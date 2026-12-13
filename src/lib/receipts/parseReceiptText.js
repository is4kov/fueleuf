/**
 * Reads expense values from the text of a photo (a fuel receipt or a dashboard), without any
 * station template: every station prints its own layout, so the parser looks for patterns over
 * the whole text and uses one check to trust what it found: quantity × price per unit must equal
 * an amount printed on the receipt.
 *
 * The words it looks for (fuel names, "total" words, odometer marks) are receipt content, so they
 * live in a data file under src/locales/receipts/, never in this code.
 */
import { DEFAULT_CURRENCY } from '../../constants/expenses.js';
import { FUEL_QUANTITY_FRACTION_DIGITS } from '../../constants/limits.js';
import receiptWordsUA from '../../locales/receipts/UA.json';
import { todayIsoDate } from '../date/isoDate.js';
import { currencyDigits } from '../number/decimal.js';

/** Receipts older than this year are treated as a misread date. */
const RECEIPT_YEAR_MIN = 2000;

/** Odometer readings have 5 to 7 digits; shorter numbers on a dashboard are speed, range or time. */
const ODOMETER_DIGITS = Object.freeze({ min: 5, max: 7 });

/** Lines around the fuel line searched for the fuel name. */
const FUEL_NAME_LINE_RADIUS = 2;

/** Rounding left over from quantity × price on a receipt, in minor units. */
const PRODUCT_TOLERANCE_MINOR = 1;

/** Letters only, in any script: splits a line into words. */
const NOT_A_LETTER = /[^\p{L}]+/u;

/** Escapes text for use inside a regular expression. */
const escapeRegExp = (text) => text.replace(/[.*+?^${}()|[\]\\-]/g, '\\$&');

/**
 * Prepares the receipt words once: lowercased and with Latin look-alike letters turned into the
 * receipt language's letters, the same way the photo text is, so a word printed in Latin look-alike letters still matches.
 * @param {object} words - the receipt words file, e.g. src/locales/receipts/UA.json
 * @returns {object} matchers used by the parser
 */
function prepareWords(words) {
  const lookalikes = Object.entries(words.lookalikes);
  const fold = (text) =>
    lookalikes.reduce(
      (result, [latin, local]) => result.replaceAll(latin, local),
      text.toLowerCase(),
    );
  const folded = (list = []) => list.map(fold);
  return {
    fold,
    multiplySigns: words.multiplySigns.map(escapeRegExp).join('|'),
    quantityUnits: words.quantityUnits.map(escapeRegExp).join('|'),
    fuels: words.fuels.map((fuel) => ({
      key: fuel.key,
      stems: folded(fuel.stems),
      words: folded(fuel.words),
      phrases: folded(fuel.phrases),
    })),
    totalPhrases: folded(words.totalPhrases),
    ignoredLineStems: [...folded(words.ignoredLineStems), ...folded(words.bonusStems)],
    bonusStems: folded(words.bonusStems),
    odometerStems: folded(words.odometerStems),
  };
}

const PREPARED = new WeakMap();
const prepared = (words) => {
  if (!PREPARED.has(words)) PREPARED.set(words, prepareWords(words));
  return PREPARED.get(words);
};

/**
 * A line of the photo text with its folded form and words.
 * @typedef {{ text: string, folded: string, words: string[] }} Line
 */

/** Does the line hold a word starting with one of the stems, a whole word or a phrase? */
const hasWord = (line, { stems = [], words = [], phrases = [] }) =>
  line.words.some((word) => stems.some((stem) => word.startsWith(stem)) || words.includes(word)) ||
  phrases.some((phrase) => line.folded.includes(phrase));

/**
 * Amounts printed on a line, e.g. "1000.20", "1542,87" or "2 205,97", with their positions.
 * @param {string} text - one line
 * @param {number} digits - digits after the point in the currency
 * @returns {Array<{ minor: number, index: number, end: number }>}
 */
function findAmounts(text, digits) {
  const pattern = new RegExp(
    `(?<![\\d.,])(\\d{1,3}(?: \\d{3})+|\\d+)[.,](\\d{${digits}})(?![.,]?\\d)`,
    'g',
  );
  return [...text.matchAll(pattern)].map((match) => ({
    minor: Number(match[1].replaceAll(' ', '')) * 10 ** digits + Number(match[2]),
    index: match.index,
    end: match.index + match[0].length,
  }));
}

/** Reads "26,610" as thousandths (26610) and "26,61" as 26610 too. */
const toThousandths = (whole, fraction) => Number(whole) * 1000 + Number(fraction.padEnd(3, '0'));

/**
 * Finds the fuel line: "quantity × price" whose product is an amount printed on the receipt.
 * @returns {{ quantity: number, pricePerUnitMinor: number, amountMinor: number, lineIndex: number } | null}
 */
function findFuelLine(lines, matchers, digits) {
  const pair = new RegExp(
    `(?<![\\d.,])(\\d{1,3})[.,](\\d{2,3})\\s*(?:(?:${matchers.quantityUnits})\\.?\\s*)?(?:${matchers.multiplySigns})\\s*(\\d{1,4})[.,](\\d{${digits}})(?!\\d)`,
    'giu',
  );
  const amounts = lines.flatMap((line, lineIndex) =>
    findAmounts(line.text, digits).map((amount) => ({ ...amount, lineIndex })),
  );
  for (const [lineIndex, line] of lines.entries()) {
    for (const match of line.text.matchAll(pair)) {
      const thousandths = toThousandths(match[1], match[2]);
      const priceMinor = Number(match[3]) * 10 ** digits + Number(match[4]);
      const productMinor = Math.round((thousandths * priceMinor) / 1000);
      const end = match.index + match[0].length;
      const total = amounts.find(
        (amount) =>
          Math.abs(amount.minor - productMinor) <= PRODUCT_TOLERANCE_MINOR &&
          // Not one of the pair's own two numbers.
          !(amount.lineIndex === lineIndex && amount.index < end && amount.end > match.index),
      );
      if (total) {
        const step = 10 ** (3 - FUEL_QUANTITY_FRACTION_DIGITS);
        return {
          quantity: Math.round(thousandths / step) / (1000 / step),
          pricePerUnitMinor: priceMinor,
          amountMinor: total.minor,
          lineIndex: total.lineIndex,
          pairLineIndex: lineIndex,
        };
      }
    }
  }
  return null;
}

/** The fuel named nearest to the fuel line (the line itself first). */
function findFuelType(lines, matchers, fuelLine) {
  const near = [fuelLine.lineIndex, fuelLine.pairLineIndex];
  for (let distance = 0; distance <= FUEL_NAME_LINE_RADIUS; distance += 1) {
    for (const center of near) {
      for (const index of new Set([center - distance, center + distance])) {
        const line = lines[index];
        if (!line || isIgnored(line, matchers)) continue;
        const fuel = matchers.fuels.find((candidate) => hasWord(line, candidate));
        if (fuel) return fuel.key;
      }
    }
  }
  return null;
}

/** Lines about taxes, bonuses, discounts or change hold amounts that are not the total. */
const isIgnored = (line, matchers) => hasWord(line, { stems: matchers.ignoredLineStems });

/** The amount on the first "total" line, by the order of the total words (most certain first). */
function findTotal(lines, matchers, digits) {
  for (const phrase of matchers.totalPhrases) {
    for (const [index, line] of lines.entries()) {
      if (!line.folded.includes(phrase) || isIgnored(line, matchers)) continue;
      const next = lines[index + 1];
      const amount =
        findAmounts(line.text, digits).at(-1) ??
        (next && !isIgnored(next, matchers) ? findAmounts(next.text, digits).at(-1) : undefined);
      if (amount) return amount.minor;
    }
  }
  return null;
}

/** Dates such as 13.12.2026, 14-11-18, 10/05/18 or 2026-12-13. */
const DAY_FIRST = /(?<!\d)(\d{1,2})[./-](\d{1,2})[./-](\d{4}|\d{2})(?!\d)/g;
const YEAR_FIRST = /(?<!\d)(\d{4})[./-](\d{1,2})[./-](\d{1,2})(?!\d)/g;

/** The first real calendar date on the receipt that is not in the future. */
function findDate(text, today) {
  const candidates = [
    ...[...text.matchAll(YEAR_FIRST)].map((match) => ({
      index: match.index,
      y: match[1],
      m: match[2],
      d: match[3],
    })),
    ...[...text.matchAll(DAY_FIRST)].map((match) => ({
      index: match.index,
      d: match[1],
      m: match[2],
      y: match[3],
    })),
  ].sort((a, b) => a.index - b.index);
  for (const { y, m, d } of candidates) {
    const year = y.length === 2 ? 2000 + Number(y) : Number(y);
    const date = new Date(Date.UTC(year, Number(m) - 1, Number(d)));
    const isReal =
      date.getUTCFullYear() === year &&
      date.getUTCMonth() === Number(m) - 1 &&
      date.getUTCDate() === Number(d);
    const iso = date.toISOString().slice(0, 10);
    if (isReal && year >= RECEIPT_YEAR_MIN && iso <= today) return iso;
  }
  return null;
}

/** Numbers that may be the odometer: 5 to 7 digits on a line with an odometer mark, or the next line. */
function findOdometerCandidates(lines, matchers) {
  const number = new RegExp(
    `(?<![\\d.,])\\d{${ODOMETER_DIGITS.min},${ODOMETER_DIGITS.max}}(?![\\d.,])`,
    'g',
  );
  const found = lines.flatMap((line, index) =>
    hasWord(line, { stems: matchers.odometerStems })
      ? [line, lines[index + 1]]
          .filter(Boolean)
          .flatMap((near) => [...near.text.matchAll(number)].map(Number))
      : [],
  );
  return [...new Set(found)];
}

/**
 * Values read from a photo, in the app's own units. Each is null (or empty) when not found.
 * @typedef {object} ReceiptValues
 * @property {string | null} expenseDate - ISO date
 * @property {number | null} amountMinor - total paid, minor units of DEFAULT_CURRENCY
 * @property {number | null} quantity - fuel quantity, only when quantity × price matches an amount
 * @property {number | null} pricePerUnitMinor - pump price per unit, same condition
 * @property {string | null} fuelType - fuel type key, e.g. `petrol`
 * @property {number[]} odometerCandidates - numbers that may be the odometer, in km
 * @property {boolean} hasBonusLine - the receipt mentions bonuses (the printed total may then
 *   differ from the money paid)
 */

/**
 * Reads expense values from the text of one photo.
 * @param {string} text - text read from the photo
 * @param {object} [options]
 * @param {string} [options.today] - today as an ISO date (for tests)
 * @param {object} [options.words] - receipt words file (default: Ukrainian receipts)
 * @returns {ReceiptValues}
 */
export function parseReceiptText(text, { today = todayIsoDate(), words = receiptWordsUA } = {}) {
  const matchers = prepared(words);
  const digits = currencyDigits(DEFAULT_CURRENCY);
  const lines = String(text)
    .split(/\r?\n/)
    .map((raw) => raw.trim())
    .filter(Boolean)
    .map((raw) => {
      const folded = matchers.fold(raw);
      return { text: raw, folded, words: folded.split(NOT_A_LETTER).filter(Boolean) };
    });

  const fuelLine = findFuelLine(lines, matchers, digits);
  return {
    expenseDate: findDate(String(text), today),
    amountMinor: findTotal(lines, matchers, digits) ?? fuelLine?.amountMinor ?? null,
    quantity: fuelLine?.quantity ?? null,
    pricePerUnitMinor: fuelLine?.pricePerUnitMinor ?? null,
    fuelType: fuelLine ? findFuelType(lines, matchers, fuelLine) : null,
    odometerCandidates: findOdometerCandidates(lines, matchers),
    hasBonusLine: lines.some((line) => hasWord(line, { stems: matchers.bonusStems })),
  };
}
