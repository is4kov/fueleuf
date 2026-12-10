import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import { createFamily, must, PG, removeFamilies } from './fixtures.js';
import { createAdminClient } from './supabaseClient.js';

/**
 * Roles of a fixture family's members, read with the secret key.
 * @param {Awaited<ReturnType<typeof createFamily>>} fixture
 */
async function roles(fixture) {
  const rows = must(
    await createAdminClient()
      .from('family_members')
      .select('id, role')
      .eq('family_id', fixture.family.id),
  );
  return Object.fromEntries(rows.map(({ id, role }) => [id, role]));
}

describe('transfer_family_admin()', () => {
  const created = [];
  let a;
  let b;

  beforeEach(async () => {
    a = await createFamily('tfa-a');
    b = await createFamily('tfa-b');
    created.push(a, b);
  });

  afterAll(() => removeFamilies(created));

  it('the admin hands the role to an active member; they swap roles', async () => {
    const { error } = await a.as.admin.rpc('transfer_family_admin', {
      p_member_id: a.members.member,
    });

    expect(error).toBeNull();
    expect(await roles(a)).toEqual({
      [a.members.admin]: 'member',
      [a.members.member]: 'admin',
      [a.members.inactive]: 'member',
    });

    // The former admin has lost the right to do it again.
    const again = await a.as.admin.rpc('transfer_family_admin', { p_member_id: a.members.admin });
    expect(again.error?.code).toBe(PG.INSUFFICIENT_PRIVILEGE);
  });

  it('two handovers at once: only one goes through, and one admin remains', async () => {
    const results = await Promise.all([
      a.as.admin.rpc('transfer_family_admin', { p_member_id: a.members.member }),
      a.as.admin.rpc('transfer_family_admin', { p_member_id: a.members.member }),
    ]);

    expect(results.filter(({ error }) => !error)).toHaveLength(1);
    expect(results.find(({ error }) => error)?.error.code).toBe(PG.INSUFFICIENT_PRIVILEGE);
    expect(Object.values(await roles(a)).filter((role) => role === 'admin')).toHaveLength(1);
    expect((await roles(a))[a.members.member]).toBe('admin');
  });

  it('a member cannot take the role', async () => {
    const { error } = await a.as.member.rpc('transfer_family_admin', {
      p_member_id: a.members.member,
    });

    expect(error?.code).toBe(PG.INSUFFICIENT_PRIVILEGE);
  });

  it("the admin cannot pass the role to another family's member", async () => {
    const { error } = await a.as.admin.rpc('transfer_family_admin', {
      p_member_id: b.members.member,
    });

    expect(error?.code).toBe(PG.INSUFFICIENT_PRIVILEGE);
    expect((await roles(b))[b.members.admin]).toBe('admin');
  });

  it('refuses a deactivated member or the admin themselves; nothing changes', async () => {
    const inactive = await a.as.admin.rpc('transfer_family_admin', {
      p_member_id: a.members.inactive,
    });
    const self = await a.as.admin.rpc('transfer_family_admin', { p_member_id: a.members.admin });

    expect(inactive.error?.code).toBe(PG.INVALID_PARAMETER_VALUE);
    expect(self.error?.code).toBe(PG.INVALID_PARAMETER_VALUE);
    expect((await roles(a))[a.members.admin]).toBe('admin');
  });

  it('refuses a member whose account was removed', async () => {
    must(await createAdminClient().auth.admin.deleteUser(a.userIds.member));
    delete a.userIds.member;

    const { error } = await a.as.admin.rpc('transfer_family_admin', {
      p_member_id: a.members.member,
    });

    expect(error?.code).toBe(PG.INVALID_PARAMETER_VALUE);
  });

  it('an unknown id gets the same answer as a foreign one', async () => {
    const { error } = await a.as.admin.rpc('transfer_family_admin', {
      p_member_id: '00000000-0000-4000-8000-000000000000',
    });

    expect(error?.code).toBe(PG.INSUFFICIENT_PRIVILEGE);
  });
});
