import { z } from 'zod';

import { DEFAULT_CURRENCY, EXPENSE_CATEGORY_KEYS } from '../../constants/expenses.js';
import {
  EXPENSE_AMOUNT_MAX_MINOR,
  EXPENSE_DESCRIPTION_MAX_LENGTH,
  FUEL_PRICE_PER_UNIT_MAX_MINOR,
  FUEL_QUANTITY_FRACTION_DIGITS,
  FUEL_QUANTITY_MAX,
  ODOMETER_MAX_KM,
  REMINDER_KM_MAX,
  REMINDER_MONTHS_MAX,
} from '../../constants/limits.js';
import { todayIsoDate } from '../../lib/date/isoDate.js';
import {
  decimalToInput,
  moneyToInput,
  parseDecimal,
  parseMoney,
} from '../../lib/number/decimal.js';

/**
 * @typedef {object} ExpenseFormValues - what the form holds: text as typed, before checking
 * @property {string} vehicleId
 * @property {string} categoryKey
 * @property {string} expenseDate - `YYYY-MM-DD` from the date picker
 * @property {string} amount - money paid, e.g. "1250,50"
 * @property {boolean} isFree - the expense cost nothing: no money, no bonuses
 * @property {boolean} paidWithBonuses - fuel paid partly or fully with station bonuses
 * @property {string} bonus - value of the bonuses spent, e.g. "320"
 * @property {string} odometerKm - e.g. "120 500"
 * @property {boolean} odometerIsApprox - the odometer is a rough number
 * @property {string} driverMemberId
 * @property {string} description
 * @property {string} fuelType
 * @property {string} quantity - e.g. "45,5"
 * @property {boolean} quantityIsApprox - the quantity is a rough number
 * @property {string} pricePerUnit - pump price, e.g. "52,99"
 * @property {boolean} isFullTank
 * @property {boolean} remind - remind about the same work later (not on fuel)
 * @property {string} remindAfterMonths - e.g. "12"
 * @property {string} remindAfterKm - e.g. "10 000"
 * @property {import('../../lib/location/geolocation.js').GeoPoint | null} location - where it
 *   happened (rounded already), or null
 */

/** An empty form. */
export const EMPTY_EXPENSE_VALUES = Object.freeze({
  vehicleId: '',
  categoryKey: '',
  expenseDate: '',
  amount: '',
  isFree: false,
  paidWithBonuses: false,
  bonus: '',
  odometerKm: '',
  odometerIsApprox: false,
  driverMemberId: '',
  description: '',
  fuelType: '',
  quantity: '',
  quantityIsApprox: false,
  pricePerUnit: '',
  isFullTank: false,
  remind: false,
  remindAfterMonths: '',
  remindAfterKm: '',
  location: null,
});

const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/;

/** Reads a typed whole number ("120 500"); null when blank, NaN when not such a number. */
function parseWhole(text) {
  const value = text.replace(/\s/g, '');
  if (value === '') return null;
  return /^\d+$/.test(value) ? Number(value) : NaN;
}

/** True when `value` is a number in (0, max]. */
const isPositiveUpTo = (value, max) => Number.isFinite(value) && value > 0 && value <= max;

/**
 * Finds what is wrong with the money paid and, on fuel paid with bonuses, the bonuses.
 * @param {ExpenseFormValues} form - the typed values of an entry that is not free
 * @param {boolean} isFuel - the entry is a fill-up
 * @returns {Array<[keyof ExpenseFormValues, string]>} field and message key
 */
function findPaymentErrors(form, isFuel) {
  const errors = [];
  const withBonuses = isFuel && form.paidWithBonuses;
  const amountMinor = parseMoney(form.amount, DEFAULT_CURRENCY);
  if (amountMinor === null) errors.push(['amount', 'form.errors.amountRequired']);
  else if (amountMinor === 0 && !withBonuses)
    errors.push(['amount', isFuel ? 'form.errors.amountZero' : 'form.errors.amountZeroNotFree']);
  else if (withBonuses && !(amountMinor >= 0 && amountMinor <= EXPENSE_AMOUNT_MAX_MINOR))
    errors.push(['amount', 'form.errors.amountWithBonusesInvalid']);
  else if (!withBonuses && !isPositiveUpTo(amountMinor, EXPENSE_AMOUNT_MAX_MINOR))
    errors.push(['amount', 'form.errors.amountInvalid']);

  if (withBonuses) {
    const bonusMinor = parseMoney(form.bonus, DEFAULT_CURRENCY);
    if (bonusMinor === null || bonusMinor === 0)
      errors.push(['bonus', 'form.errors.bonusRequired']);
    else if (!isPositiveUpTo(bonusMinor, EXPENSE_AMOUNT_MAX_MINOR))
      errors.push(['bonus', 'form.errors.bonusInvalid']);
  }
  return errors;
}

/**
 * Finds what is wrong with the reminder: at least one of months and km, and km need the odometer
 * they are counted from.
 * @param {ExpenseFormValues} form - the typed values of an entry with a reminder
 * @returns {Array<[keyof ExpenseFormValues, string]>} field and message key
 */
function findReminderErrors(form) {
  const errors = [];
  const months = parseWhole(form.remindAfterMonths);
  const km = parseWhole(form.remindAfterKm);
  if (months === null && km === null)
    errors.push(['remindAfterMonths', 'form.errors.reminderRequired']);
  if (months !== null && !isPositiveUpTo(months, REMINDER_MONTHS_MAX))
    errors.push(['remindAfterMonths', 'form.errors.reminderMonthsInvalid']);
  if (km !== null && !isPositiveUpTo(km, REMINDER_KM_MAX))
    errors.push(['remindAfterKm', 'form.errors.reminderKmInvalid']);
  else if (km !== null && parseWhole(form.odometerKm) === null)
    errors.push(['remindAfterKm', 'form.errors.reminderNeedsOdometer']);
  return errors;
}

/**
 * Finds what is wrong with the form, field by field. Pure, so every rule is unit-tested.
 * The odometer order against other entries needs the database: see `checkOdometer`.
 * Messages are `expenses` locale keys.
 * @param {ExpenseFormValues} form - the typed values
 * @param {string} [today] - today's ISO date (for tests)
 * @returns {Array<[keyof ExpenseFormValues, string]>} field and message key, in form order
 */
export function findExpenseErrors(form, today = todayIsoDate()) {
  const errors = [];
  const isFuel = form.categoryKey === EXPENSE_CATEGORY_KEYS.FUEL;

  if (!form.vehicleId) errors.push(['vehicleId', 'form.errors.carRequired']);
  if (!form.categoryKey) errors.push(['categoryKey', 'form.errors.categoryRequired']);

  if (!ISO_DATE.test(form.expenseDate)) errors.push(['expenseDate', 'form.errors.dateRequired']);
  else if (form.expenseDate > today) errors.push(['expenseDate', 'form.errors.dateInFuture']);

  // A free entry has no money and no bonuses to check. With bonuses (fuel only), the money paid
  // may be 0: the bonuses paid for it all.
  if (!form.isFree) errors.push(...findPaymentErrors(form, isFuel));

  if (isFuel) {
    if (!form.fuelType) errors.push(['fuelType', 'form.errors.fuelTypeRequired']);

    const quantity = parseDecimal(form.quantity, FUEL_QUANTITY_FRACTION_DIGITS);
    if (quantity === null) errors.push(['quantity', 'form.errors.quantityRequired']);
    else if (!isPositiveUpTo(quantity, FUEL_QUANTITY_MAX))
      errors.push(['quantity', 'form.errors.quantityInvalid']);

    // A free fill-up has no price: the pump price is neither asked for nor saved.
    const priceMinor = form.isFree ? null : parseMoney(form.pricePerUnit, DEFAULT_CURRENCY);
    if (priceMinor !== null && !isPositiveUpTo(priceMinor, FUEL_PRICE_PER_UNIT_MAX_MINOR))
      errors.push(['pricePerUnit', 'form.errors.priceInvalid']);
  }

  const odometerKm = parseWhole(form.odometerKm);
  if (odometerKm === null) {
    if (isFuel) errors.push(['odometerKm', 'form.errors.odometerRequired']);
  } else if (!(odometerKm >= 0 && odometerKm <= ODOMETER_MAX_KM)) {
    errors.push(['odometerKm', 'form.errors.odometerInvalid']);
  }

  if (!form.driverMemberId) errors.push(['driverMemberId', 'form.errors.driverRequired']);
  if (form.description.trim().length > EXPENSE_DESCRIPTION_MAX_LENGTH)
    errors.push(['description', 'form.errors.descriptionTooLong']);
  if (form.remind && !isFuel) errors.push(...findReminderErrors(form));

  return errors;
}

/**
 * Turns checked form values into what is saved. Fuel fields are kept only for fuel expenses
 * (the database refuses them elsewhere).
 * @param {ExpenseFormValues} form - values that passed {@link findExpenseErrors}
 * @returns {import('../../lib/expenses/expenseApi.js').ExpenseValues}
 */
export function toExpenseValues(form) {
  const isFuel = form.categoryKey === EXPENSE_CATEGORY_KEYS.FUEL;
  const description = form.description.trim();
  const odometerKm = parseWhole(form.odometerKm);
  const hasReminder = form.remind && !isFuel;
  return {
    vehicleId: form.vehicleId,
    categoryKey: form.categoryKey,
    expenseDate: form.expenseDate,
    amountMinor: form.isFree ? 0 : parseMoney(form.amount, DEFAULT_CURRENCY),
    bonusMinor:
      isFuel && form.paidWithBonuses && !form.isFree
        ? parseMoney(form.bonus, DEFAULT_CURRENCY)
        : null,
    isFree: form.isFree,
    odometerKm,
    // Only a value that is there can be rough (the database refuses it otherwise).
    odometerIsApprox: odometerKm !== null && form.odometerIsApprox,
    fuelType: isFuel ? form.fuelType : null,
    quantity: isFuel ? parseDecimal(form.quantity, FUEL_QUANTITY_FRACTION_DIGITS) : null,
    quantityIsApprox: isFuel && form.quantityIsApprox,
    pricePerUnitMinor:
      isFuel && !form.isFree ? parseMoney(form.pricePerUnit, DEFAULT_CURRENCY) : null,
    isFullTank: isFuel ? form.isFullTank : null,
    description: description === '' ? null : description,
    driverMemberId: form.driverMemberId,
    remindAfterMonths: hasReminder ? parseWhole(form.remindAfterMonths) : null,
    remindAfterKm: hasReminder ? parseWhole(form.remindAfterKm) : null,
    latitude: form.location?.latitude ?? null,
    longitude: form.location?.longitude ?? null,
  };
}

/**
 * The expense form's schema: {@link findExpenseErrors} for the checks, {@link toExpenseValues}
 * for the output. The rules live in those pure functions; Zod only connects them to the form.
 */
export const expenseSchema = z
  .object({
    vehicleId: z.string(),
    categoryKey: z.string(),
    expenseDate: z.string(),
    amount: z.string(),
    isFree: z.boolean(),
    paidWithBonuses: z.boolean(),
    bonus: z.string(),
    odometerKm: z.string(),
    odometerIsApprox: z.boolean(),
    driverMemberId: z.string(),
    description: z.string(),
    fuelType: z.string(),
    quantity: z.string(),
    quantityIsApprox: z.boolean(),
    pricePerUnit: z.string(),
    isFullTank: z.boolean(),
    remind: z.boolean(),
    remindAfterMonths: z.string(),
    remindAfterKm: z.string(),
    location: z.object({ latitude: z.number(), longitude: z.number() }).nullable(),
  })
  .superRefine((form, ctx) => {
    for (const [path, message] of findExpenseErrors(form)) {
      ctx.addIssue({ code: 'custom', path: [path], message });
    }
  })
  .transform(toExpenseValues);

/**
 * Turns saved (or recognized, later from a photo) values into form text in the language's style.
 * Missing values stay empty, so a partial draft pre-fills only what it knows.
 * @param {Partial<import('../../lib/expenses/expenseApi.js').ExpenseValues>} values - the values
 * @param {string} language - locale, e.g. `uk-UA`
 * @returns {Partial<ExpenseFormValues>} form values for the fields the draft has
 */
export function toExpenseFormValues(values, language) {
  const form = {};
  const has = (key) => values[key] !== undefined && values[key] !== null;
  // The form works in the default currency only (it saves none; the database accepts only that one).
  const currency = DEFAULT_CURRENCY;
  for (const key of [
    'vehicleId',
    'categoryKey',
    'expenseDate',
    'driverMemberId',
    'description',
    'fuelType',
  ]) {
    if (has(key)) form[key] = values[key];
  }
  if (has('amountMinor') && !values.isFree)
    form.amount = moneyToInput(values.amountMinor, currency, language);
  if (has('isFree')) form.isFree = values.isFree;
  if (has('bonusMinor')) {
    form.paidWithBonuses = true;
    form.bonus = moneyToInput(values.bonusMinor, currency, language);
  }
  if (has('odometerKm')) form.odometerKm = String(values.odometerKm);
  if (has('quantity'))
    form.quantity = decimalToInput(values.quantity, language, 0, FUEL_QUANTITY_FRACTION_DIGITS);
  if (has('pricePerUnitMinor'))
    form.pricePerUnit = moneyToInput(values.pricePerUnitMinor, currency, language);
  if (has('isFullTank')) form.isFullTank = values.isFullTank;
  if (has('odometerIsApprox')) form.odometerIsApprox = values.odometerIsApprox;
  if (has('quantityIsApprox')) form.quantityIsApprox = values.quantityIsApprox;
  for (const key of ['remindAfterMonths', 'remindAfterKm']) {
    if (!has(key)) continue;
    form.remind = true;
    form[key] = String(values[key]);
  }
  if (has('latitude') && has('longitude'))
    form.location = { latitude: values.latitude, longitude: values.longitude };
  return form;
}
