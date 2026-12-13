import { randomBytes } from 'node:crypto';
import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import { must, PG } from './fixtures.js';
import { createAdminClient, createPublicClient } from './supabaseClient.js';

const TOO_MANY_TRIES = 'access_password_too_many_tries';
const PER_IP_LIMIT = 10;

/**
 * The password screen before sign-in (#63): `check_access_password()` answers right or wrong,
 * signed out, and limits wrong tries. All calls here come from one address (the local gateway).
 */
describe('check_access_password()', () => {
  const admin = createAdminClient();
  const password = randomBytes(18).toString('base64url');

  const check = (value) => createPublicClient().rpc('check_access_password', { p_password: value });

  /** Clears the recorded wrong tries, so each test starts under the limit. */
  const clearTries = async () =>
    must(await admin.from('access_password_attempts').delete().gte('id', 0));

  beforeEach(async () => {
    must(await admin.rpc('set_access_password', { p_password: password }));
    await clearTries();
  });

  afterAll(clearTries);

  it('answers true for the right password, signed out', async () => {
    expect(must(await check(password))).toBe(true);
  });

  it('answers false for a wrong or empty one and records the try', async () => {
    expect(must(await check(`${password}x`))).toBe(false);
    expect(must(await check(''))).toBe(false);
    const tries = must(await admin.from('access_password_attempts').select('ip'));
    expect(tries).toHaveLength(2);
    expect(tries[0].ip).not.toBe('');
  });

  it(`refuses every try after ${PER_IP_LIMIT} wrong ones, even the right password`, async () => {
    for (let i = 0; i < PER_IP_LIMIT; i += 1) expect(must(await check('wrong-pass'))).toBe(false);

    for (const value of ['wrong-pass', password]) {
      const { error } = await check(value);
      expect(error).toMatchObject({ code: PG.INVALID_PARAMETER_VALUE, hint: TOO_MANY_TRIES });
    }
  });

  it('keeps the tries out of reach of the API', async () => {
    const { error } = await createPublicClient().from('access_password_attempts').select('*');
    expect(error?.code).toBe(PG.INSUFFICIENT_PRIVILEGE);
  });
});
