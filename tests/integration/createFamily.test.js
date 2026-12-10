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
      p_family_name: '  Test family  ',
      p_display_name: ' Driver ',
    });
    expect(error).toBeNull();
    familyIds.push(familyId);

    const family = must(await client.from('families').select('name, created_by').single());
    expect(family).toEqual({ name: 'Test family', created_by: userId });

    const members = must(
      await client.from('family_members').select('user_id, display_name, role, is_active'),
    );
    expect(members).toEqual([
      { user_id: userId, display_name: 'Driver', role: 'admin', is_active: true },
    ]);
  });

  it('refuses a second family for the same person', async () => {
    const { client } = await newUser('cf-twice');
    const first = await client.rpc('create_family', { p_family_name: 'A', p_display_name: 'X' });
    familyIds.push(first.data);

    const { error } = await client.rpc('create_family', {
      p_family_name: 'B',
      p_display_name: 'X',
    });

    expect(error?.code).toBe(PG.UNIQUE_VIOLATION);
    expect(must(await client.from('families').select('id'))).toHaveLength(1);
  });

  it('refuses a member of an existing family', async () => {
    const { error } = await existing.as.member.rpc('create_family', {
      p_family_name: 'Other',
      p_display_name: 'X',
    });

    expect(error?.code).toBe(PG.UNIQUE_VIOLATION);
  });

  it('lets a deactivated member start a new family', async () => {
    const { data, error } = await existing.as.inactive.rpc('create_family', {
      p_family_name: 'Fresh start',
      p_display_name: 'Former',
    });

    expect(error).toBeNull();
    familyIds.push(data);
  });

  it('rejects blank names and creates nothing', async () => {
    const { client } = await newUser('cf-blank');

    const blankFamily = await client.rpc('create_family', {
      p_family_name: '   ',
      p_display_name: 'Driver',
    });
    const blankName = await client.rpc('create_family', {
      p_family_name: 'Family',
      p_display_name: '',
    });

    expect(blankFamily.error?.code).toBe(PG.CHECK_VIOLATION);
    expect(blankName.error?.code).toBe(PG.CHECK_VIOLATION);
    expect(must(await client.from('family_members').select('id'))).toEqual([]);
  });

  it('is not callable signed out', async () => {
    const { error } = await createPublicClient().rpc('create_family', {
      p_family_name: 'Family',
      p_display_name: 'Driver',
    });

    expect(error?.code).toBe(PG.INSUFFICIENT_PRIVILEGE);
  });
});
