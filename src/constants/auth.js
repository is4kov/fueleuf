/**
 * Messages the sign-up check (`before_user_created_hook()`, #29) refuses a new account with.
 * They are stable keys, not text: the app shows its own message for each.
 */
export const ACCESS_PASSWORD_ERRORS = Object.freeze({
  /** The email has no account yet and no access password was sent. */
  REQUIRED: 'access_password_required',
  /** The access password sent is not the current one. */
  WRONG: 'access_password_wrong',
});
