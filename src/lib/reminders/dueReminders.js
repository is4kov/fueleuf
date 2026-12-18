import { addMonths, differenceInCalendarDays, formatISO, parseISO } from 'date-fns';

/**
 * @typedef {import('./reminderApi.js').OpenReminder & {
 *   dueDate: string | null,
 *   daysLeft: number | null,
 *   dueKm: number | null,
 *   kmLeft: number | null,
 *   isOverdue: boolean,
 * }} DueReminder - a reminder to show: when it is due and how much is left (negative once past)
 */

/**
 * Works out when a reminder is due and how far away that is. Months end on the last day of a
 * shorter month (31 August + 6 months is the end of February).
 * @param {import('./reminderApi.js').OpenReminder} reminder - the reminder
 * @param {string} today - today's ISO date
 * @returns {DueReminder}
 */
function withDue(reminder, today) {
  const { expenseDate, odometerKm, remindAfterMonths, remindAfterKm, currentOdometerKm } = reminder;
  const dueDay =
    remindAfterMonths === null ? null : addMonths(parseISO(expenseDate), remindAfterMonths);
  const daysLeft = dueDay && differenceInCalendarDays(dueDay, parseISO(today));
  const dueKm = remindAfterKm === null ? null : odometerKm + remindAfterKm;
  const kmLeft = dueKm === null ? null : dueKm - currentOdometerKm;
  return {
    ...reminder,
    dueDate: dueDay && formatISO(dueDay, { representation: 'date' }),
    daysLeft,
    dueKm,
    kmLeft,
    isOverdue: (daysLeft !== null && daysLeft < 0) || (kmLeft !== null && kmLeft < 0),
  };
}

/**
 * The reminders to show now: those within the family's number of days before their date or km
 * before their mileage, whichever comes first, and those already past. Overdue ones come first,
 * then by car name (in the app language) and the app's category order.
 * @param {import('./reminderApi.js').OpenReminder[]} reminders - reminders that still count
 * @param {import('./reminderApi.js').ReminderSettings} settings - how early they show
 * @param {string} today - today's ISO date
 * @param {string} [language] - app language, for sorting car names
 * @returns {DueReminder[]}
 */
export function dueReminders(reminders, { leadDays, leadKm }, today, language) {
  const collator = new Intl.Collator(language);
  return reminders
    .map((reminder) => withDue(reminder, today))
    .filter(
      ({ daysLeft, kmLeft }) =>
        (daysLeft !== null && daysLeft <= leadDays) || (kmLeft !== null && kmLeft <= leadKm),
    )
    .sort(
      (a, b) =>
        Number(b.isOverdue) - Number(a.isOverdue) ||
        collator.compare(a.vehicleName, b.vehicleName) ||
        a.categorySortOrder - b.categorySortOrder,
    );
}

/**
 * The newer entry of the same car and category that keeps a reminder set on this entry from ever
 * showing: only the newest entry of a car and category counts. Compares dates only, so two rare
 * cases get no warning: another entry of the same day added later (`open_reminders()` breaks ties
 * by when an entry was added), and the newest entry edited to a date before the second-newest one
 * (`latest` then holds only the entry itself).
 * @param {import('../expenses/expenseApi.js').LatestExpense[]} latest - newest entry of each category
 * @param {{ categoryKey: string, expenseDate: string, expenseId?: string }} entry - the entry
 * @returns {import('../expenses/expenseApi.js').LatestExpense | undefined}
 */
export function newerEntryThan(latest, { categoryKey, expenseDate, expenseId }) {
  return latest.find(
    (expense) =>
      expense.categoryKey === categoryKey &&
      expense.id !== expenseId &&
      expense.expenseDate > expenseDate,
  );
}

/**
 * The reminder a new entry would clear: the one of the same car and category, unless the entry is
 * dated before it.
 * @param {import('./reminderApi.js').OpenReminder[]} reminders - reminders that still count
 * @param {{ vehicleId: string, categoryKey: string, expenseDate: string }} entry - the new entry
 * @returns {import('./reminderApi.js').OpenReminder | undefined}
 */
export function reminderClearedBy(reminders, { vehicleId, categoryKey, expenseDate }) {
  return reminders.find(
    (reminder) =>
      reminder.vehicleId === vehicleId &&
      reminder.categoryKey === categoryKey &&
      expenseDate >= reminder.expenseDate,
  );
}
