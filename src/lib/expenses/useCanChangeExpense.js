import { useAuth } from '../auth/useAuth.js';
import { useMembership } from '../family/useMembership.js';
import { canChangeExpense } from './canChangeExpense.js';

/**
 * The edit rule of #39 for the signed-in user.
 * @returns {(expense: { createdBy: string | null, createdAt: string }, now?: Date) => boolean}
 *   true when the user may change the expense (at `now`, by default the moment of the call)
 */
export function useCanChangeExpense() {
  const { user } = useAuth();
  const { data: membership } = useMembership();
  return (expense, now) =>
    canChangeExpense(expense, { userId: user?.id, role: membership?.role }, now);
}
