import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createFamily, createSignedInUser, must, PG, removeFamilies } from './fixtures.js';
import { createAdminClient, createPublicClient } from './supabaseClient.js';

describe('create_family()', () => {
  const admin = createAdminClient();
  const userIds = [];
  const familyIds = [];
  let existing;

  /** A new signed-in user with no family, removed after the tests. */
  const newUser = async (label) => {
    const user = await createSignedInUser(admin, label);
    userIds.push(user.userId);
    return user;
  };

  beforeAll(async () => {
    existing = await createFamily('cf');
  });

  afterAll(async () => {
    for (const id of familyIds) must(await admin.from('families').delete().eq('id', id));
    for (const id of userIds) must(await admin.auth.admin.deleteUser(id));
    await removeFamilies([existing]);
  });

  it('creates the family and makes the caller its admin, with trimmed names', async () => {
    const { userId, client } = await newUser('cf-new');

    const { data: familyId, error } = await client.rpc('create_family', {
      p_family_name: '  family-a  ',
      p_display_name: ' member-a ',
    });
    expect(error).toBeNull();
    familyIds.push(familyId);

    const family = must(await client.from('families').select('name, created_by').single());
    expect(family).toEqual({ name: 'family-a', created_by: userId });

    const members = must(
      await client.from('family_members').select('user_id, display_name, role, is_active'),
    );
    expect(members).toEqual([
      { user_id: userId, display_name: 'member-a', role: 'admin', is_active: true },
    ]);
  });

  it('refuses a second family for the same person', async () => {
    const { client } = await newUser('cf-twice');
    const first = await client.rpc('create_family', {
      p_family_name: 'family-x',
      p_display_name: 'member-x',
    });
    familyIds.push(first.data);

    const { error } = await client.rpc('create_family', {
      p_family_name: 'family-y',
      p_display_name: 'member-x',
    });

    expect(error?.code).toBe(PG.UNIQUE_VIOLATION);
    expect(must(await client.from('families').select('id'))).toHaveLength(1);
  });

  it('refuses a member of an existing family', async () => {
    const { error } = await existing.as.member.rpc('create_family', {
      p_family_name: 'family-o',
      p_display_name: 'member-x',
    });

    expect(error?.code).toBe(PG.UNIQUE_VIOLATION);
  });

  it('the database itself refuses a second active membership, for any writer', async () => {
    const { userId, client } = await newUser('cf-index');
    const { data: familyId } = await client.rpc('create_family', {
      p_family_name: 'family-f',
      p_display_name: 'member-x',
    });
    familyIds.push(familyId);

    const { error } = await admin.from('family_members').insert({
      family_id: existing.family.id,
      user_id: userId,
      display_name: 'member-x',
      role: 'member',
      is_active: true,
    });

    expect(error?.code).toBe(PG.UNIQUE_VIOLATION);
  });

  it('two calls at once create one family', async () => {
    const { client } = await newUser('cf-race');
    const results = await Promise.all(
      ['name-1', 'name-2'].map((name) =>
        client.rpc('create_family', { p_family_name: name, p_display_name: 'member-x' }),
      ),
    );
    results.filter(({ data }) => data).forEach(({ data }) => familyIds.push(data));

    expect(results.filter(({ error }) => !error)).toHaveLength(1);
    expect(results.find(({ error }) => error)?.error.code).toBe(PG.UNIQUE_VIOLATION);
    expect(must(await client.from('families').select('id'))).toHaveLength(1);
  });

  it('lets a deactivated member start a new family', async () => {
    const { data, error } = await existing.as.inactive.rpc('create_family', {
      p_family_name: 'family-n',
      p_display_name: 'member-f',
    });

    expect(error).toBeNull();
    familyIds.push(data);
  });

  it('rejects blank names and creates nothing', async () => {
    const { client } = await newUser('cf-blank');

    const blankFamily = await client.rpc('create_family', {
      p_family_name: '   ',
      p_display_name: 'member-a',
    });
    const blankName = await client.rpc('create_family', {
      p_family_name: 'family-b',
      p_display_name: '',
    });

    expect(blankFamily.error?.code).toBe(PG.CHECK_VIOLATION);
    expect(blankName.error?.code).toBe(PG.CHECK_VIOLATION);
    expect(must(await client.from('family_members').select('id'))).toEqual([]);
  });

  it('is not callable signed out', async () => {
    const { error } = await createPublicClient().rpc('create_family', {
      p_family_name: 'family-b',
      p_display_name: 'member-a',
    });

    expect(error?.code).toBe(PG.INSUFFICIENT_PRIVILEGE);
  });
});
