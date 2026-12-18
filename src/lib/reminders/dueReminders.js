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
 * then by car name and category.
 * @param {import('./reminderApi.js').OpenReminder[]} reminders - reminders that still count
 * @param {import('./reminderApi.js').ReminderSettings} settings - how early they show
 * @param {string} today - today's ISO date
 * @returns {DueReminder[]}
 */
export function dueReminders(reminders, { leadDays, leadKm }, today) {
  return reminders
    .map((reminder) => withDue(reminder, today))
    .filter(
      ({ daysLeft, kmLeft }) =>
        (daysLeft !== null && daysLeft <= leadDays) || (kmLeft !== null && kmLeft <= leadKm),
    )
    .sort(
      (a, b) =>
        Number(b.isOverdue) - Number(a.isOverdue) ||
        a.vehicleName.localeCompare(b.vehicleName) ||
        a.categoryKey.localeCompare(b.categoryKey),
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
