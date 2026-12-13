/**
 * Short confirmations a page passes to the next one in the navigation state (`state.notice`),
 * e.g. `expenses:notices.saved` after saving. Values are locale keys with their namespace.
 */
export const NOTICES = Object.freeze({
  EXPENSE_SAVED: 'expenses:notices.saved',
  EXPENSE_DELETED: 'expenses:notices.deleted',
});
