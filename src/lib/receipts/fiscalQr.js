/**
 * Reads the QR code of a fiscal receipt. Newer Ukrainian receipts print one: a link to the tax
 * service's receipt check that carries the date and the total paid. Read on the phone only;
 * the link is never opened (no tax service lookup).
 */
import { DEFAULT_CURRENCY } from '../../constants/expenses.js';
import { FISCAL_QR_HOST, FISCAL_QR_PARAMS } from '../../constants/photos.js';
import { todayIsoDate } from '../date/isoDate.js';
import { parseMoney } from '../number/decimal.js';

/** Receipts older than this year are treated as a misread date. */
const RECEIPT_YEAR_MIN = 2000;

/** `yyyyMMdd`, as the fiscal link writes the date. */
const COMPACT_DATE = /^(\d{4})(\d{2})(\d{2})$/;

/**
 * Reads the date and total from the text of a fiscal receipt QR code.
 * @param {string} text - what the QR code holds
 * @param {string} [today] - today as an ISO date (for tests)
 * @returns {{ expenseDate: string | null, amountMinor: number | null } | null} null when the
 *   code is not a tax service link with a date or total
 */
export function parseFiscalQr(text, today = todayIsoDate()) {
  let url;
  try {
    url = new URL(text);
  } catch {
    return null;
  }
  const host = url.hostname;
  if (host !== FISCAL_QR_HOST && !host.endsWith(`.${FISCAL_QR_HOST}`)) return null;
  const params = url.searchParams;
  const [, year, month, day] = COMPACT_DATE.exec(params.get(FISCAL_QR_PARAMS.DATE) ?? '') ?? [];
  const date = year ? new Date(Date.UTC(Number(year), Number(month) - 1, Number(day))) : null;
  const iso = date && !Number.isNaN(date.getTime()) ? date.toISOString().slice(0, 10) : null;
  const expenseDate =
    iso === `${year}-${month}-${day}` && Number(year) >= RECEIPT_YEAR_MIN && iso <= today
      ? iso
      : null;

  const amountMinor = parseMoney(params.get(FISCAL_QR_PARAMS.TOTAL) ?? '', DEFAULT_CURRENCY);
  const total = Number.isInteger(amountMinor) && amountMinor > 0 ? amountMinor : null;

  return expenseDate || total ? { expenseDate, amountMinor: total } : null;
}

/**
 * Finds a QR code in a picture and reads it as a fiscal receipt link.
 * The QR reader is loaded only when the first photo is read.
 * @param {ImageData} image - pixels of the photo
 * @returns {Promise<ReturnType<typeof parseFiscalQr>>}
 */
export async function readFiscalQr(image) {
  const { default: jsQR } = await import('jsqr');
  const code = jsQR(image.data, image.width, image.height);
  return code ? parseFiscalQr(code.data) : null;
}
