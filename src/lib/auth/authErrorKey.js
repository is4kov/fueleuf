import { ACCESS_PASSWORD_ERRORS, ACCESS_PASSWORD_TOO_MANY_TRIES } from '../../constants/auth.js';

/**
 * Supabase Auth error codes FueLeuf shows its own message for, mapped to `auth` locale keys.
 * Anything else shows the general error.
 */
const MESSAGE_KEYS = Object.freeze({
  otp_expired: 'errors.codeInvalid',
  over_email_send_rate_limit: 'errors.tooManyEmails',
  over_request_rate_limit: 'errors.tooManyAttempts',
  email_address_invalid: 'errors.emailInvalid',
  email_address_not_authorized: 'errors.emailInvalid',
});

/**
 * Refusals of the sign-up check (#29), which come as the error message (the code is empty).
 * Both send the person back to the password screen with the wrong-password message.
 */
const ACCESS_MESSAGE_KEYS = Object.freeze({
  [ACCESS_PASSWORD_ERRORS.REQUIRED]: 'errors.accessPasswordWrong',
  [ACCESS_PASSWORD_ERRORS.WRONG]: 'errors.accessPasswordWrong',
});

/**
 * Picks the message for a failed sign-in step.
 * @param {unknown} error - error thrown by supabase-js (`AuthError` has `code` and `status`)
 * @returns {string} key in the `auth` namespace
 */
export function authErrorKey(error) {
  const code = /** @type {{ code?: string }} */ (error)?.code;
  if (code && MESSAGE_KEYS[code]) return MESSAGE_KEYS[code];
  if (/** @type {{ hint?: string }} */ (error)?.hint === ACCESS_PASSWORD_TOO_MANY_TRIES) {
    return 'errors.accessPasswordTooManyTries';
  }
  const message = /** @type {{ message?: string }} */ (error)?.message;
  if (message && ACCESS_MESSAGE_KEYS[message]) return ACCESS_MESSAGE_KEYS[message];
  // supabase-js reports a failed request (no connection) as a retryable fetch error with status 0.
  if (/** @type {{ name?: string }} */ (error)?.name === 'AuthRetryableFetchError') {
    return 'errors.network';
  }
  return 'errors.unexpected';
}
