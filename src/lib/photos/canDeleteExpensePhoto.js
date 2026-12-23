import { MEMBER_ROLES } from '../../constants/family.js';
import { canChangeExpense } from '../expenses/canChangeExpense.js';

/**
 * Whether the user may delete a stored photo for good: the family admin any photo, a member only
 * a photo they added, while they may still change its expense (#60). Mirrors
 * `can_delete_expense_photo()`, which has the last word.
 * @param {{ createdBy: string | null }} photo - who added the photo
 * @param {{ createdBy: string | null, createdAt: string }} expense - the photo's expense
 * @param {{ userId: string | undefined, role: string | undefined }} user - the signed-in user and
 *   their role in the expense's family
 * @param {Date} [now] - the moment to check at
 * @returns {boolean}
 */
export function canDeleteExpensePhoto(photo, expense, user, now = new Date()) {
  if (user.role === MEMBER_ROLES.ADMIN) return true;
  return (
    Boolean(user.userId) && photo.createdBy === user.userId && canChangeExpense(expense, user, now)
  );
}
