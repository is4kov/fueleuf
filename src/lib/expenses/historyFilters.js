import { format, isValid, parseISO, startOfMonth, startOfYear, subDays } from 'date-fns';

import {
  DEFAULT_HISTORY_PERIOD,
  HISTORY_PARAMS,
  HISTORY_PERIODS,
} from '../../constants/expenses.js';
import { HISTORY_RECENT_DAYS } from '../../constants/limits.js';

const ISO_DATE = 'yyyy-MM-dd';
const ISO_DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/;
const PERIOD_VALUES = new Set(Object.values(HISTORY_PERIODS));

/**
 * @typedef {object} HistoryFilters - what the Expenses tab shows, as kept in its link
 * @property {string | null} carId - one car, or null for all cars
 * @property {string} period - one of `HISTORY_PERIODS`
 * @property {string | null} from - first day of a custom period (ISO date), or null
 * @property {string | null} to - last day of a custom period (ISO date), or null
 */

/**
 * @typedef {object} DateRange - days to show, both included; null means open on that side
 * @property {string | null} from - ISO date
 * @property {string | null} to - ISO date
 */

/** The value if it is a real ISO date (`YYYY-MM-DD`), otherwise null. */
function isoDateOrNull(value) {
  if (!value || !ISO_DATE_PATTERN.test(value)) return null;
  return isValid(parseISO(value)) ? value : null;
}

/**
 * Reads the filters from the page link. Unknown or broken values fall back to the defaults, so an
 * old or hand-edited link still opens.
 * @param {URLSearchParams} params - the link's query
 * @returns {HistoryFilters}
 */
export function readHistoryFilters(params) {
  const period = params.get(HISTORY_PARAMS.PERIOD);
  const isCustom = period === HISTORY_PERIODS.CUSTOM;
  return {
    carId: params.get(HISTORY_PARAMS.CAR) || null,
    period: PERIOD_VALUES.has(period) ? period : DEFAULT_HISTORY_PERIOD,
    from: isCustom ? isoDateOrNull(params.get(HISTORY_PARAMS.FROM)) : null,
    to: isCustom ? isoDateOrNull(params.get(HISTORY_PARAMS.TO)) : null,
  };
}

/**
 * Writes the filters into a link query, leaving defaults out so the plain link stays short.
 * @param {HistoryFilters} filters
 * @returns {URLSearchParams}
 */
export function writeHistoryFilters({ carId, period, from, to }) {
  const params = new URLSearchParams();
  if (carId) params.set(HISTORY_PARAMS.CAR, carId);
  if (period !== DEFAULT_HISTORY_PERIOD) params.set(HISTORY_PARAMS.PERIOD, period);
  if (period === HISTORY_PERIODS.CUSTOM) {
    if (from) params.set(HISTORY_PARAMS.FROM, from);
    if (to) params.set(HISTORY_PARAMS.TO, to);
  }
  return params;
}

/**
 * The days a period covers, up to today. The last-30-days period includes today. A custom period may leave
 * either end empty (open range).
 * @param {HistoryFilters} filters
 * @param {string} today - today's ISO date on the phone
 * @returns {DateRange}
 */
export function historyDateRange({ period, from, to }, today) {
  const day = parseISO(today);
  switch (period) {
    case HISTORY_PERIODS.RECENT_DAYS:
      return { from: format(subDays(day, HISTORY_RECENT_DAYS - 1), ISO_DATE), to: today };
    case HISTORY_PERIODS.THIS_MONTH:
      return { from: format(startOfMonth(day), ISO_DATE), to: today };
    case HISTORY_PERIODS.THIS_YEAR:
      return { from: format(startOfYear(day), ISO_DATE), to: today };
    case HISTORY_PERIODS.CUSTOM:
      return { from, to };
    default:
      return { from: null, to: null };
  }
}

/**
 * Whether a range ends before it starts (custom dates in the wrong order).
 * @param {DateRange} range
 * @returns {boolean}
 */
export function isRangeReversed({ from, to }) {
  return Boolean(from && to && from > to);
}
