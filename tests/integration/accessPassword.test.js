import { createHash, randomBytes, randomUUID } from 'node:crypto';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createFamily, must, PG, removeFamilies } from './fixtures.js';
import { createAdminClient, createPublicClient } from './supabaseClient.js';

/** Messages of `before_user_created_hook()`: stable keys, as in `src/constants/auth.js`. */
const REQUIRED = 'access_password_required';
const WRONG = 'access_password_wrong';

/** Hex literal of a token's SHA-256, as PostgREST takes `bytea`. */
const hashOf = (token) => `\\x${createHash('sha256').update(token).digest('hex')}`;

/**
 * The access password gate (#29). New accounts go through the Auth hook; `generateLink` makes the
 * same new account as a first code request (with the same metadata) but sends no email, which CI
 * has no server for. The refusals are also checked through `signInWithOtp`, as the app calls it:
 * the hook refuses before any email.
 */
describe('access password gate', () => {
  const admin = createAdminClient();
  const password = randomBytes(18).toString('base64url');
  const userIds = [];
  let family;

  const newEmail = (label) => `${label}-${randomUUID()}@example.com`;

  /** Asks for a code for a new email the way the server does for the app, with metadata. */
  async function signUp(email, data) {
    const result = await admin.auth.admin.generateLink({
      type: 'magiclink',
      email,
      options: { data },
    });
    if (result.data?.user) userIds.push(result.data.user.id);
    return result;
  }

  /** What is stored for an account: its metadata and the data of every identity. */
  async function stored(userId) {
    const { user } = must(await admin.auth.admin.getUserById(userId));
    return [user.user_metadata, ...user.identities.map((identity) => identity.identity_data)];
  }

  beforeAll(async () => {
    must(await admin.rpc('set_access_password', { p_password: password }));
    family = await createFamily('ap');
  });

  afterAll(async () => {
    await removeFamilies([family]);
    for (const id of userIds) must(await admin.auth.admin.deleteUser(id));
  });

  it('refuses a new email without the password, before any email is sent', async () => {
    const { error } = await createPublicClient().auth.signInWithOtp({
      email: newEmail('ap-none'),
      options: { shouldCreateUser: true },
    });
    expect(error).toMatchObject({ status: 403, message: REQUIRED });

    const viaLink = await signUp(newEmail('ap-none-link'), {});
    expect(viaLink.error).toMatchObject({ status: 403, message: REQUIRED });
  });

  it('refuses a wrong password', async () => {
    const { error } = await createPublicClient().auth.signInWithOtp({
      email: newEmail('ap-wrong'),
      options: { shouldCreateUser: true, data: { access_password: `${password}x` } },
    });
    expect(error).toMatchObject({ status: 403, message: WRONG });
  });

  it('lets a new email in with the right password and does not store it', async () => {
    const { data, error } = await signUp(newEmail('ap-right'), { access_password: password });

    expect(error).toBeNull();
    const saved = await stored(data.user.id);
    expect(saved.length).toBeGreaterThan(1);
    for (const values of saved) expect(values).not.toHaveProperty('access_password');
  });

  it('lets a new email in with a working invite link and does not store the token', async () => {
    const [invite] = must(
      await family.as.admin.rpc('create_invite', { p_family_id: family.family.id }),
    );

    const { data, error } = await signUp(newEmail('ap-invite'), { invite_token: invite.token });

    expect(error).toBeNull();
    const saved = await stored(data.user.id);
    expect(saved.length).toBeGreaterThan(1);
    for (const values of saved) expect(values).not.toHaveProperty('invite_token');
  });

  it('asks for the password when the invite link no longer works', async () => {
    const expiredToken = `expired-${randomUUID()}`;
    must(
      await admin.from('invites').insert({
        family_id: family.family.id,
        token_hash: hashOf(expiredToken),
        expires_at: new Date(Date.now() - 60_000).toISOString(),
      }),
    );

    for (const token of [expiredToken, 'no-such-token']) {
      const { error } = await signUp(newEmail('ap-dead'), { invite_token: token });
      expect(error).toMatchObject({ status: 403, message: REQUIRED });
    }
  });

  it('never asks an existing member for it', async () => {
    const email = newEmail('ap-member');
    const { user } = must(await admin.auth.admin.createUser({ email, email_confirm: true }));
    userIds.push(user.id);

    const { error } = await admin.auth.admin.generateLink({ type: 'magiclink', email });

    expect(error).toBeNull();
  });

  it('keeps the password out of reach of the API', async () => {
    for (const client of [createPublicClient(), family.as.member]) {
      const read = await client.from('access_password').select('*');
      expect(read.error?.code).toBe(PG.INSUFFICIENT_PRIVILEGE);
      const set = await client.rpc('set_access_password', { p_password: 'changed-password' });
      expect(set.error).not.toBeNull();
    }
    const adminRead = await admin.from('access_password').select('*');
    expect(adminRead.error?.code).toBe(PG.INSUFFICIENT_PRIVILEGE);
  });

  it.each([
    ['shorter than 12 characters', 'eleven-char', 'access_password_too_short'],
    ['with spaces at the ends', ` ${password} `, 'access_password_edge_spaces'],
  ])('refuses a password %s', async (_case, value, hint) => {
    const { error } = await admin.rpc('set_access_password', { p_password: value });
    expect(error).toMatchObject({ code: PG.INVALID_PARAMETER_VALUE, hint });
  });
});
