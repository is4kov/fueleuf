import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createFamily, must, PG, randomTokenHash, removeFamilies } from './fixtures.js';
import { createAdminClient, createPublicClient } from './supabaseClient.js';

describe('invites RLS', () => {
  let a;
  let b;

  beforeAll(async () => {
    a = await createFamily('inv-a');
    b = await createFamily('inv-b');
  });

  afterAll(() => removeFamilies([a, b]));

  it("the admin sees their family's invites only", async () => {
    const { data, error } = await a.as.admin.from('invites').select('id');

    expect(error).toBeNull();
    expect(data).toEqual([{ id: a.invite.id }]);
  });

  it('a member and a signed-out user see no invites', async () => {
    const member = await a.as.member.from('invites').select('id');
    const anon = await createPublicClient().from('invites').select('id');

    expect(member.error).toBeNull();
    expect(member.data).toEqual([]);
    expect(anon.error?.code).toBe(PG.INSUFFICIENT_PRIVILEGE);
  });

  it('the admin creates an invite that expires within 7 days', async () => {
    const { data, error } = await a.as.admin
      .from('invites')
      .insert({ family_id: a.family.id, token_hash: randomTokenHash() })
      .select('created_at, expires_at, created_by')
      .single();

    expect(error).toBeNull();
    expect(data.created_by).toBe(a.userIds.admin);
    expect(new Date(data.expires_at) - new Date(data.created_at)).toBe(7 * 24 * 60 * 60 * 1000);
  });

  it('an invite cannot live longer than 7 days', async () => {
    const { error } = await a.as.admin.from('invites').insert({
      family_id: a.family.id,
      token_hash: randomTokenHash(),
      expires_at: new Date(Date.now() + 8 * 24 * 60 * 60 * 1000).toISOString(),
    });

    expect(error?.code).toBe(PG.CHECK_VIOLATION);
  });

  it('the admin revokes an invite but cannot change its token', async () => {
    const revoke = await a.as.admin
      .from('invites')
      .update({ revoked_at: new Date().toISOString() })
      .eq('id', a.invite.id)
      .select('id');
    const retoken = await a.as.admin
      .from('invites')
      .update({ token_hash: randomTokenHash() })
      .eq('id', a.invite.id);

    expect(revoke.error).toBeNull();
    expect(revoke.data).toEqual([{ id: a.invite.id }]);
    expect(retoken.error?.code).toBe(PG.INSUFFICIENT_PRIVILEGE);
  });

  it('revoking is stamped by the server and is final', async () => {
    const invite = must(
      await createAdminClient()
        .from('invites')
        .insert({ family_id: b.family.id, token_hash: randomTokenHash() })
        .select('id')
        .single(),
    );
    const before = Date.now();
    const revoke = await b.as.admin
      .from('invites')
      .update({ revoked_at: '2099-01-01T00:00:00Z' })
      .eq('id', invite.id)
      .select('revoked_at')
      .single();
    const unrevoke = await b.as.admin
      .from('invites')
      .update({ revoked_at: null })
      .eq('id', invite.id);

    expect(revoke.error).toBeNull();
    // The client asked for 2099; the server stored its own clock instead.
    expect(new Date(revoke.data.revoked_at).getTime()).toBeLessThan(before + 60_000);
    expect(unrevoke.error?.code).toBe(PG.INVALID_PARAMETER_VALUE);
  });

  it('a member cannot create or revoke invites', async () => {
    const insert = await a.as.member
      .from('invites')
      .insert({ family_id: a.family.id, token_hash: randomTokenHash() });
    const revoke = await a.as.member
      .from('invites')
      .update({ revoked_at: new Date().toISOString() })
      .eq('id', a.invite.id)
      .select();

    expect(insert.error?.code).toBe(PG.INSUFFICIENT_PRIVILEGE);
    expect(revoke.error).toBeNull();
    expect(revoke.data).toEqual([]);
  });

  it("an admin cannot create or revoke another family's invites", async () => {
    const insert = await a.as.admin
      .from('invites')
      .insert({ family_id: b.family.id, token_hash: randomTokenHash() });
    const revoke = await a.as.admin
      .from('invites')
      .update({ revoked_at: new Date().toISOString() })
      .eq('id', b.invite.id)
      .select();

    expect(insert.error?.code).toBe(PG.INSUFFICIENT_PRIVILEGE);
    expect(revoke.error).toBeNull();
    expect(revoke.data).toEqual([]);
  });

  it('nobody deletes invites through the API', async () => {
    const { error } = await a.as.admin.from('invites').delete().eq('id', a.invite.id);

    expect(error?.code).toBe(PG.INSUFFICIENT_PRIVILEGE);
  });
});
