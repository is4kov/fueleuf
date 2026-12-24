import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createFamily, PG, removeFamilies } from './fixtures.js';
import { createAdminClient, createPublicClient } from './supabaseClient.js';

describe('family_members RLS', () => {
  let a;
  let b;

  beforeAll(async () => {
    a = await createFamily('mem-a');
    b = await createFamily('mem-b');
  });

  afterAll(() => removeFamilies([a, b]));

  it('a member sees every member of their own family and nobody else', async () => {
    const { data, error } = await a.as.member.from('family_members').select('id');

    expect(error).toBeNull();
    expect(data.map((row) => row.id).sort()).toEqual(Object.values(a.members).sort());
  });

  it('a deactivated member sees no members', async () => {
    const { data, error } = await a.as.inactive.from('family_members').select('id');

    expect(error).toBeNull();
    expect(data).toEqual([]);
  });

  it('a signed-out user cannot read members', async () => {
    const { error } = await createPublicClient().from('family_members').select('id');

    expect(error?.code).toBe(PG.INSUFFICIENT_PRIVILEGE);
  });

  it('the admin renames themselves but not another member, also together with deactivating', async () => {
    const own = await a.as.admin
      .from('family_members')
      .update({ display_name: 'name-a' })
      .eq('id', a.members.admin)
      .select('display_name');
    const other = await a.as.admin
      .from('family_members')
      .update({ display_name: 'name-b' })
      .eq('id', a.members.member);
    const both = await a.as.admin
      .from('family_members')
      .update({ display_name: 'name-b', is_active: false })
      .eq('id', a.members.member);

    expect(own.data).toEqual([{ display_name: 'name-a' }]);
    expect(other.error?.code).toBe(PG.INSUFFICIENT_PRIVILEGE);
    expect(both.error?.code).toBe(PG.INSUFFICIENT_PRIVILEGE);
  });

  it('the admin deactivates a member', async () => {
    const { data, error } = await a.as.admin
      .from('family_members')
      .update({ is_active: false })
      .eq('id', a.members.member)
      .select('is_active');

    expect(error).toBeNull();
    expect(data).toEqual([{ is_active: false }]);
  });

  it('the admin cannot deactivate themselves', async () => {
    const { error } = await a.as.admin
      .from('family_members')
      .update({ is_active: false })
      .eq('id', a.members.admin);

    expect(error?.code).toBe(PG.CHECK_VIOLATION);
  });

  it('a member renames themselves but cannot deactivate themselves', async () => {
    const rename = await b.as.member
      .from('family_members')
      .update({ display_name: 'name-n' })
      .eq('id', b.members.member)
      .select('display_name');
    const deactivate = await b.as.member
      .from('family_members')
      .update({ is_active: false })
      .eq('id', b.members.member);

    expect(rename.error).toBeNull();
    expect(rename.data).toEqual([{ display_name: 'name-n' }]);
    expect(deactivate.error?.code).toBe(PG.INSUFFICIENT_PRIVILEGE);
  });

  it('a deactivated member cannot rename themselves', async () => {
    const { data, error } = await b.as.inactive
      .from('family_members')
      .update({ display_name: 'member-r' })
      .eq('id', b.members.inactive)
      .select();

    expect(error).toBeNull();
    expect(data).toEqual([]);
  });

  it("the admin's user cannot be deleted while they hold the role", async () => {
    const { error } = await createAdminClient().auth.admin.deleteUser(b.userIds.admin);

    expect(error).not.toBeNull();
  });

  it('nobody changes a role through the API', async () => {
    const { error } = await a.as.admin
      .from('family_members')
      .update({ role: 'admin' })
      .eq('id', a.members.inactive);

    expect(error?.code).toBe(PG.INSUFFICIENT_PRIVILEGE);
  });

  it('a member cannot change other members', async () => {
    const { data, error } = await b.as.member
      .from('family_members')
      .update({ display_name: 'member-x' })
      .eq('id', b.members.admin)
      .select();

    expect(error).toBeNull();
    expect(data).toEqual([]);
  });

  it("an admin cannot change another family's members", async () => {
    const { data, error } = await a.as.admin
      .from('family_members')
      .update({ is_active: false })
      .eq('id', b.members.member)
      .select();

    expect(error).toBeNull();
    expect(data).toEqual([]);
  });

  it('nobody adds or deletes members through the API', async () => {
    const insert = await a.as.admin
      .from('family_members')
      .insert({ family_id: a.family.id, user_id: b.userIds.member, display_name: 'member-x' });
    const remove = await a.as.admin.from('family_members').delete().eq('id', a.members.inactive);

    expect(insert.error?.code).toBe(PG.INSUFFICIENT_PRIVILEGE);
    expect(remove.error?.code).toBe(PG.INSUFFICIENT_PRIVILEGE);
  });
});
