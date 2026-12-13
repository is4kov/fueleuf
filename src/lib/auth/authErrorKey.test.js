import { describe, expect, it } from 'vitest';

import { ACCESS_PASSWORD_ERRORS } from '../../constants/auth.js';
import { authErrorKey } from './authErrorKey.js';

describe('authErrorKey', () => {
  it.each([
    ['otp_expired', 'errors.codeInvalid'],
    ['over_email_send_rate_limit', 'errors.tooManyEmails'],
    ['over_request_rate_limit', 'errors.tooManyAttempts'],
    ['email_address_invalid', 'errors.emailInvalid'],
  ])('maps %s to %s', (code, key) => {
    expect(authErrorKey({ code })).toBe(key);
  });

  it.each([
    [ACCESS_PASSWORD_ERRORS.REQUIRED, 'form.accessPasswordRequired'],
    [ACCESS_PASSWORD_ERRORS.WRONG, 'errors.accessPasswordWrong'],
  ])('maps the sign-up check refusal %s to %s', (message, key) => {
    expect(authErrorKey({ status: 403, message })).toBe(key);
  });

  it('reports a missing connection as a network error', () => {
    expect(authErrorKey({ name: 'AuthRetryableFetchError', status: 0 })).toBe('errors.network');
  });

  it('falls back to the general error', () => {
    expect(authErrorKey(new Error('boom'))).toBe('errors.unexpected');
    expect(authErrorKey(undefined)).toBe('errors.unexpected');
  });
});
