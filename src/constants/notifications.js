/**
 * Push notifications (#55). Shared by the app and the `notify` Edge Function
 * (supabase/functions/notify), so both use the same names.
 */

/** Notification types; the same keys as `sent_notifications.kind` and the locale keys `push.<kind>`. */
export const NOTIFICATION_KINDS = Object.freeze({
  NEW_EXPENSE: 'new_expense',
});

/** The Edge Function that sends notifications. */
export const NOTIFY_FUNCTION = 'notify';

/** Whether a phone can get notifications at all (see `getPushSupport()`). */
export const PUSH_SUPPORT = Object.freeze({
  SUPPORTED: 'supported',
  /** iPhone or iPad in a browser tab: notifications work only in the app on the home screen. */
  NEEDS_INSTALL: 'needsInstall',
  UNSUPPORTED: 'unsupported',
});
