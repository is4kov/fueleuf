import { randomUUID } from 'node:crypto';
import { afterAll, describe, expect, it } from 'vitest';
import { must } from './fixtures.js';
import { createAdminClient, createPublicClient } from './supabaseClient.js';

/**
 * Sign-in with the emailed 6-digit code, as the app does it (`verifyOtp` with type `email`).
 * The code is taken from `generateLink`, which creates the same one-time code the email carries,
 * so no mail server is needed (CI does not start one).
 */
describe('sign-in code', () => {
  const admin = createAdminClient();
  const userIds = [];

  afterAll(async () => {
    for (const id of userIds) must(await admin.auth.admin.deleteUser(id));
  });

  /**
   * Makes a code for an email. The account is made first with the secret key, so the access
   * password gate (#29, tested in accessPassword.test.js) does not stand in the way.
   */
  async function codeFor(email) {
    must(await admin.auth.admin.createUser({ email, email_confirm: true }));
    const { user, properties } = must(
      await admin.auth.admin.generateLink({ type: 'magiclink', email }),
    );
    if (!userIds.includes(user.id)) userIds.push(user.id);
    return properties.email_otp;
  }

  it('a code has six digits and starts a session', async () => {
    const email = `code-${randomUUID()}@example.com`;
    const code = await codeFor(email);
    expect(code).toMatch(/^\d{6}$/);

    const client = createPublicClient();
    const { data, error } = await client.auth.verifyOtp({ email, token: code, type: 'email' });

    expect(error).toBeNull();
    expect(data.session?.user.email).toBe(email);
  });

  it('a wrong code is refused as expired or invalid', async () => {
    const email = `wrong-${randomUUID()}@example.com`;
    const code = await codeFor(email);
    const wrong = code === '000000' ? '111111' : '000000';

    const { data, error } = await createPublicClient().auth.verifyOtp({
      email,
      token: wrong,
      type: 'email',
    });

    expect(data.session).toBeNull();
    expect(error?.code).toBe('otp_expired');
  });

  it('a code works only once', async () => {
    const email = `once-${randomUUID()}@example.com`;
    const code = await codeFor(email);
    must(await createPublicClient().auth.verifyOtp({ email, token: code, type: 'email' }));

    const { error } = await createPublicClient().auth.verifyOtp({
      email,
      token: code,
      type: 'email',
    });

    expect(error?.code).toBe('otp_expired');
  });
});
