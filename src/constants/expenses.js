/** Category keys the app treats specially, as stored in `expense_categories.key`. */
export const EXPENSE_CATEGORY_KEYS = Object.freeze({
  FUEL: 'fuel',
});

/** Fuel keys the app treats specially, as stored in `fuel_types.key`. */
export const FUEL_TYPE_KEYS = Object.freeze({
  PETROL: 'petrol',
  LPG: 'lpg',
});

/** Fuel unit shown when the fuel's own unit is not known (yet), e.g. before a fuel is picked. */
export const DEFAULT_FUEL_UNIT = 'l';

/** Currency of new expenses. Only UAH for now (check `expenses_currency_supported`). */
export const DEFAULT_CURRENCY = 'UAH';

/** Periods of the Expenses tab, as written in the link (`?period=`). */
export const HISTORY_PERIODS = Object.freeze({
  RECENT_DAYS: 'last30',
  THIS_MONTH: 'month',
  THIS_YEAR: 'year',
  ALL_TIME: 'all',
  CUSTOM: 'custom',
});

/** The period the Expenses tab opens with. */
export const DEFAULT_HISTORY_PERIOD = HISTORY_PERIODS.RECENT_DAYS;

/** Query parameters of the Expenses tab link. */
export const HISTORY_PARAMS = Object.freeze({
  CAR: 'car',
  PERIOD: 'period',
  FROM: 'from',
  TO: 'to',
});
