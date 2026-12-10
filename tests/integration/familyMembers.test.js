import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createFamily, PG, removeFamilies } from './fixtures.js';
import { createPublicClient } from './supabaseClient.js';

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

  it('the admin renames and deactivates a member', async () => {
    const { data, error } = await a.as.admin
      .from('family_members')
      .update({ display_name: 'Renamed', is_active: false })
      .eq('id', a.members.member)
      .select('display_name, is_active');

    expect(error).toBeNull();
    expect(data).toEqual([{ display_name: 'Renamed', is_active: false }]);
  });

  it('the admin cannot deactivate themselves', async () => {
    const { error } = await a.as.admin
      .from('family_members')
      .update({ is_active: false })
      .eq('id', a.members.admin);

    expect(error?.code).toBe(PG.CHECK_VIOLATION);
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
      .update({ display_name: 'Hijacked' })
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
      .insert({ family_id: a.family.id, user_id: b.userIds.member, display_name: 'Intruder' });
    const remove = await a.as.admin.from('family_members').delete().eq('id', a.members.inactive);

    expect(insert.error?.code).toBe(PG.INSUFFICIENT_PRIVILEGE);
    expect(remove.error?.code).toBe(PG.INSUFFICIENT_PRIVILEGE);
  });
});
