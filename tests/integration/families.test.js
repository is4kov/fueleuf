import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createFamily, PG, removeFamilies } from './fixtures.js';
import { createPublicClient } from './supabaseClient.js';

describe('families RLS', () => {
  let a;
  let b;

  beforeAll(async () => {
    a = await createFamily('fam-a');
    b = await createFamily('fam-b');
  });

  afterAll(() => removeFamilies([a, b]));

  it('a member sees only their own family', async () => {
    const { data, error } = await a.as.member.from('families').select('id');

    expect(error).toBeNull();
    expect(data).toEqual([{ id: a.family.id }]);
  });

  it('a deactivated member sees no family', async () => {
    const { data, error } = await a.as.inactive.from('families').select('id');

    expect(error).toBeNull();
    expect(data).toEqual([]);
  });

  it('a signed-out user cannot read families', async () => {
    const { error } = await createPublicClient().from('families').select('id');

    expect(error?.code).toBe(PG.INSUFFICIENT_PRIVILEGE);
  });

  it('the admin renames their family', async () => {
    const { data, error } = await a.as.admin
      .from('families')
      .update({ name: 'Renamed family' })
      .eq('id', a.family.id)
      .select('name, updated_by');

    expect(error).toBeNull();
    expect(data).toEqual([{ name: 'Renamed family', updated_by: a.userIds.admin }]);
  });

  it('a member cannot rename their family', async () => {
    const { data, error } = await a.as.member
      .from('families')
      .update({ name: 'Hijacked' })
      .eq('id', a.family.id)
      .select();

    expect(error).toBeNull();
    expect(data).toEqual([]);
  });

  it('an admin cannot rename another family', async () => {
    const { data, error } = await a.as.admin
      .from('families')
      .update({ name: 'Hijacked' })
      .eq('id', b.family.id)
      .select();

    expect(error).toBeNull();
    expect(data).toEqual([]);
  });

  it('nobody creates or deletes families through the API', async () => {
    const insert = await a.as.admin.from('families').insert({ name: 'Second family' });
    const remove = await a.as.admin.from('families').delete().eq('id', a.family.id);

    expect(insert.error?.code).toBe(PG.INSUFFICIENT_PRIVILEGE);
    expect(remove.error?.code).toBe(PG.INSUFFICIENT_PRIVILEGE);
  });
});
