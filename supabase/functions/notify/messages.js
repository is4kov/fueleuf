/**
 * Notification texts (#55), built from the locale files: no UI text lives here. Plain JavaScript
 * without Deno APIs, so Vitest tests it next to the app code.
 */
import { DEFAULT_LANGUAGE } from '../../../src/constants/i18n.js';
import { HISTORY_PARAMS, HISTORY_PERIODS } from '../../../src/constants/expenses.js';
import { NOTIFICATION_KINDS } from '../../../src/constants/notifications.js';
import { ROUTES } from '../../../src/constants/routes.js';
import { formatMoney } from '../../../src/lib/format/formatMoney.js';

/**
 * @typedef {object} LanguageTexts - the namespaces one language needs
 * @property {object} notifications - `src/locales/<lng>/notifications.json`
 * @property {object} common - `src/locales/<lng>/common.json` (category names)
 */

/**
 * Fills `{{name}}` placeholders the way i18next does (no escaping: a notification is plain text).
 * @param {string} template - e.g. "{{car}}: new expense"
 * @param {Record<string, string>} values
 * @returns {string}
 */
export function interpolate(template, values) {
  return template.replace(/\{\{\s*(\w+)\s*\}\}/g, (match, name) => values[name] ?? match);
}

/**
 * The language a phone's notifications are written in: its own when the app has it, otherwise the
 * default.
 * @param {string} language - stored with the subscription, e.g. `uk-UA`
 * @param {Record<string, LanguageTexts>} texts - every supported language
 * @returns {string}
 */
export function pickLanguage(language, texts) {
  return Object.hasOwn(texts, language) ? language : DEFAULT_LANGUAGE;
}

/**
 * How much the expense cost, as the notification says it: "free", "paid with bonuses" (fuel paid
 * fully with bonuses) or the money paid in the phone's language.
 * @param {{ amount_minor: number, bonus_minor: number | null, is_free: boolean, currency: string }} row
 * @param {object} notifications - the language's notifications texts
 * @param {string} language
 * @returns {string}
 */
function amountText(row, notifications, language) {
  if (row.is_free) return notifications.push.free;
  if (Number(row.amount_minor) === 0 && Number(row.bonus_minor) > 0) {
    return notifications.push.bonuses;
  }
  return formatMoney(Number(row.amount_minor), row.currency, language);
}

/**
 * The app link a tap opens: the car's expenses, all time, so the new entry is there whatever its
 * date. Relative to the app's address (the service worker resolves it).
 * @param {string} vehicleId
 * @returns {string} e.g. `#/expenses?car=<id>&period=all`
 */
export function expensesLink(vehicleId) {
  const query = new URLSearchParams({
    [HISTORY_PARAMS.CAR]: vehicleId,
    [HISTORY_PARAMS.PERIOD]: HISTORY_PERIODS.ALL_TIME,
  });
  return `#${ROUTES.EXPENSES}?${query}`;
}

/**
 * The "new expense" push message for one phone, from a row of
 * `claim_new_expense_notification()`.
 * @param {object} row - the row (phone, car, author, category, amount)
 * @param {string} expenseId - the expense, so a second message about it replaces the first
 * @param {Record<string, LanguageTexts>} texts - every supported language
 * @returns {{ title: string, body: string, url: string, tag: string, lang: string }}
 */
export function newExpenseMessage(row, expenseId, texts) {
  const language = pickLanguage(row.language, texts);
  const { notifications, common } = texts[language];
  const kindTexts = notifications.push[NOTIFICATION_KINDS.NEW_EXPENSE];
  return {
    title: interpolate(kindTexts.title, { car: row.vehicle_name }),
    body: interpolate(kindTexts.body, {
      person: row.author_name || notifications.push.someone,
      category: common.expenseCategories[row.category_key] ?? row.category_key,
      amount: amountText(row, notifications, language),
    }),
    url: expensesLink(row.vehicle_id),
    tag: `${NOTIFICATION_KINDS.NEW_EXPENSE}-${expenseId}`,
    lang: language,
  };
}
