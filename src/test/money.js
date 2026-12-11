import { DEFAULT_CURRENCY } from '../constants/expenses.js';
import { DEFAULT_LANGUAGE } from '../constants/i18n.js';
import { currencySymbol } from '../lib/format/formatMoney.js';

/** The symbol of the default currency in the default language, as the app shows it. */
export const SIGN = currencySymbol(DEFAULT_CURRENCY, DEFAULT_LANGUAGE);
