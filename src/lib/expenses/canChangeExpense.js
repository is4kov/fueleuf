import { addHours, isBefore } from 'date-fns';

import { EXPENSE_CHANGE_HOURS } from '../../constants/limits.js';
import { MEMBER_ROLES } from '../../constants/family.js';

/**
 * Whether the user may change (edit, delete) an expense: the family admin always, its author within
 * `EXPENSE_CHANGE_HOURS` of adding it (#39). Mirrors `can_change_expense()`, which has the last
 * word.
 * @param {{ createdBy: string | null, createdAt: string }} expense - who added it and when (ISO)
 * @param {{ userId: string | undefined, role: string | undefined }} user - the signed-in user and
 *   their role in the expense's family
 * @param {Date} [now] - the moment to check at
 * @returns {boolean}
 */
export function canChangeExpense(expense, { userId, role }, now = new Date()) {
  if (role === MEMBER_ROLES.ADMIN) return true;
  if (!userId || expense.createdBy !== userId) return false;
  return isBefore(now, addHours(new Date(expense.createdAt), EXPENSE_CHANGE_HOURS));
}
