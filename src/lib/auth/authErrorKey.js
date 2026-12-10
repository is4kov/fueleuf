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
 * Picks the message for a failed sign-in step.
 * @param {unknown} error - error thrown by supabase-js (`AuthError` has `code` and `status`)
 * @returns {string} key in the `auth` namespace
 */
export function authErrorKey(error) {
  const code = /** @type {{ code?: string }} */ (error)?.code;
  if (code && MESSAGE_KEYS[code]) return MESSAGE_KEYS[code];
  // supabase-js reports a failed request (no connection) as a retryable fetch error with status 0.
  if (/** @type {{ name?: string }} */ (error)?.name === 'AuthRetryableFetchError') {
    return 'errors.network';
  }
  return 'errors.unexpected';
}
