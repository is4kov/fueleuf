import { createHash } from 'node:crypto';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createFamily, createSignedInUser, must, PG, removeFamilies } from './fixtures.js';
import { createAdminClient, createPublicClient } from './supabaseClient.js';

const DAY_MS = 24 * 60 * 60 * 1000;

/** Hex literal of a token's SHA-256, as PostgREST returns `bytea`. */
const hashOf = (token) => `\\x${createHash('sha256').update(token).digest('hex')}`;

describe('invite functions', () => {
  const admin = createAdminClient();
  const userIds = [];
  let a;
  let b;

  /** A new signed-in user with no family, removed after the tests. */
  const newUser = async (label) => {
    const user = await createSignedInUser(admin, label);
    userIds.push(user.userId);
    return user;
  };

  /** A fresh invite of family `a`, created by its admin. */
  const newInvite = async () =>
    must(await a.as.admin.rpc('create_invite', { p_family_id: a.family.id }))[0];

  beforeAll(async () => {
    a = await createFamily('if-a');
    b = await createFamily('if-b');
  });

  afterAll(async () => {
    await removeFamilies([a, b]);
    for (const id of userIds) must(await admin.auth.admin.deleteUser(id));
  });

  describe('create_invite()', () => {
    it('the admin gets a URL-safe token once; only its hash is stored, for 1 day', async () => {
      const { id, token, expires_at: expiresAt } = await newInvite();

      expect(token).toMatch(/^[A-Za-z0-9_-]{43}$/);
      const row = must(
        await admin
          .from('invites')
          .select('id, token_hash, created_at, expires_at, created_by, max_uses, use_count')
          .eq('token_hash', hashOf(token))
          .single(),
      );
      expect(row.id).toBe(id);
      expect(row.created_by).toBe(a.userIds.admin);
      expect(row).toMatchObject({ max_uses: 1, use_count: 0 });
      expect(new Date(row.expires_at) - new Date(row.created_at)).toBe(DAY_MS);
      expect(new Date(expiresAt).getTime()).toBe(new Date(row.expires_at).getTime());
    });

    it('a member, another family admin and a signed-out user cannot create one', async () => {
      const args = { p_family_id: a.family.id };
      const member = await a.as.member.rpc('create_invite', args);
      const otherAdmin = await b.as.admin.rpc('create_invite', args);
      const former = await a.as.inactive.rpc('create_invite', args);
      const anon = await createPublicClient().rpc('create_invite', args);

      for (const { error } of [member, otherAdmin, former, anon]) {
        expect(error?.code).toBe(PG.INSUFFICIENT_PRIVILEGE);
      }
    });
  });

  describe('get_invite()', () => {
    it('shows the family name and status of a working link', async () => {
      const { token } = await newInvite();
      const { client } = await newUser('if-peek');

      const { data, error } = await client.rpc('get_invite', { p_token: token });

      expect(error).toBeNull();
      expect(data).toEqual([{ family_name: 'family-if-a', status: 'valid' }]);
    });

    it('returns nothing for an unknown token and refuses signed-out users', async () => {
      const unknown = await a.as.member.rpc('get_invite', { p_token: 'no-such-token' });
      const anon = await createPublicClient().rpc('get_invite', { p_token: 'no-such-token' });

      expect(unknown.data).toEqual([]);
      expect(anon.error?.code).toBe(PG.INSUFFICIENT_PRIVILEGE);
    });
  });

  describe('accept_invite()', () => {
    it('joins a new person as a member, marks the link used, and they see the family cars', async () => {
      const { token } = await newInvite();
      const { userId, client } = await newUser('if-join');

      const { data: familyId, error } = await client.rpc('accept_invite', {
        p_token: token,
        p_display_name: '  member-n ',
      });

      expect(error).toBeNull();
      expect(familyId).toBe(a.family.id);
      const me = must(
        await client
          .from('family_members')
          .select('display_name, role, is_active, invite_id')
          .eq('user_id', userId)
          .single(),
      );
      const inviteRow = must(
        await admin.from('invites').select('id').eq('token_hash', hashOf(token)).single(),
      );
      expect(me).toEqual({
        display_name: 'member-n',
        role: 'member',
        is_active: true,
        invite_id: inviteRow.id,
      });
      expect(must(await client.from('vehicles').select('id'))).toEqual([{ id: a.vehicle.id }]);

      const invite = must(
        await a.as.admin
          .from('invites')
          .select('use_count, is_used_up')
          .eq('token_hash', hashOf(token))
          .single(),
      );
      expect(invite).toEqual({ use_count: 1, is_used_up: true });

      const status = await client.rpc('get_invite', { p_token: token });
      expect(status.data).toEqual([{ family_name: null, status: 'used' }]);
      must(await admin.from('family_members').delete().eq('user_id', userId));
    });

    it('a link works only once', async () => {
      const { token } = await newInvite();
      const first = await newUser('if-once-1');
      const second = await newUser('if-once-2');

      const ok = await first.client.rpc('accept_invite', {
        p_token: token,
        p_display_name: 'name-1',
      });
      const again = await second.client.rpc('accept_invite', {
        p_token: token,
        p_display_name: 'name-2',
      });

      expect(ok.error).toBeNull();
      expect(again.error?.code).toBe(PG.INVALID_PARAMETER_VALUE);
      expect(must(await second.client.from('family_members').select('id'))).toEqual([]);
      must(await admin.from('family_members').delete().eq('user_id', first.userId));
    });

    it('the use limit is data: a link with max_uses 2 lets two people join, then stops', async () => {
      const { token } = await newInvite();
      must(await admin.from('invites').update({ max_uses: 2 }).eq('token_hash', hashOf(token)));
      const users = [
        await newUser('if-multi-1'),
        await newUser('if-multi-2'),
        await newUser('if-multi-3'),
      ];

      const results = [];
      for (const { client } of users) {
        results.push(
          await client.rpc('accept_invite', { p_token: token, p_display_name: 'member-x' }),
        );
      }

      expect(results.map(({ error }) => error?.code ?? null)).toEqual([
        null,
        null,
        PG.INVALID_PARAMETER_VALUE,
      ]);
      for (const { userId } of users) {
        must(await admin.from('family_members').delete().eq('user_id', userId));
      }
    });

    it('two people opening the same link at once: one joins', async () => {
      const { token } = await newInvite();
      const users = [await newUser('if-race-1'), await newUser('if-race-2')];

      const results = await Promise.all(
        users.map(({ client }) =>
          client.rpc('accept_invite', { p_token: token, p_display_name: 'member-x' }),
        ),
      );

      expect(results.filter(({ error }) => !error)).toHaveLength(1);
      expect(results.find(({ error }) => error)?.error.code).toBe(PG.INVALID_PARAMETER_VALUE);
      for (const { userId } of users) {
        must(await admin.from('family_members').delete().eq('user_id', userId));
      }
    });

    it('refuses revoked, expired and unknown links', async () => {
      const revoked = await newInvite();
      must(
        await a.as.admin
          .from('invites')
          .update({ revoked_at: new Date().toISOString() })
          .eq('token_hash', hashOf(revoked.token)),
      );
      const expiredToken = 'expired-test-token';
      must(
        await admin.from('invites').insert({
          family_id: a.family.id,
          token_hash: hashOf(expiredToken),
          expires_at: new Date(Date.now() - 60_000).toISOString(),
        }),
      );
      const { client } = await newUser('if-dead');

      for (const token of [revoked.token, expiredToken, 'no-such-token']) {
        const { error } = await client.rpc('accept_invite', {
          p_token: token,
          p_display_name: 'member-x',
        });
        expect(error?.code).toBe(PG.INVALID_PARAMETER_VALUE);
      }
      const statuses = await Promise.all(
        [revoked.token, expiredToken].map((token) => client.rpc('get_invite', { p_token: token })),
      );
      expect(statuses.map(({ data }) => data[0])).toEqual([
        { family_name: null, status: 'revoked' },
        { family_name: null, status: 'expired' },
      ]);
    });

    it('refuses someone already in a family and leaves the link unused', async () => {
      const { token } = await newInvite();

      const { error } = await b.as.member.rpc('accept_invite', {
        p_token: token,
        p_display_name: 'member-x',
      });

      expect(error?.code).toBe(PG.UNIQUE_VIOLATION);
      const status = await b.as.member.rpc('get_invite', { p_token: token });
      expect(status.data[0].status).toBe('valid');
    });

    it('brings a former member back on their old row', async () => {
      const { token } = await newInvite();

      const { error } = await a.as.inactive.rpc('accept_invite', {
        p_token: token,
        p_display_name: 'member-r',
      });

      expect(error).toBeNull();
      const row = must(
        await admin
          .from('family_members')
          .select('id, display_name, is_active')
          .eq('user_id', a.userIds.inactive)
          .single(),
      );
      expect(row).toEqual({ id: a.members.inactive, display_name: 'member-r', is_active: true });
      must(
        await admin
          .from('family_members')
          .update({ is_active: false })
          .eq('id', a.members.inactive),
      );
    });

    it('rejects a blank name and keeps the link working', async () => {
      const { token } = await newInvite();
      const { client } = await newUser('if-blank');

      const { error } = await client.rpc('accept_invite', { p_token: token, p_display_name: '  ' });

      expect(error?.code).toBe(PG.CHECK_VIOLATION);
      const status = await client.rpc('get_invite', { p_token: token });
      expect(status.data[0].status).toBe('valid');
    });

    it('is not callable signed out', async () => {
      const { token } = await newInvite();

      const { error } = await createPublicClient().rpc('accept_invite', {
        p_token: token,
        p_display_name: 'member-x',
      });

      expect(error?.code).toBe(PG.INSUFFICIENT_PRIVILEGE);
    });
  });
});
