import { describe, expect, it, vi } from 'vitest';

import { supabase } from '../supabase/client.js';
import {
  createFamily,
  deactivateMember,
  fetchFamilyMembers,
  fetchMemberDirectory,
  fetchMembership,
  renameFamily,
  transferAdmin,
  updateDisplayName,
} from './familyApi.js';

/** A chainable stand-in for a supabase-js query that ends in `maybeSingle()`. */
function mockQuery(result) {
  const query = {
    select: vi.fn(() => query),
    eq: vi.fn(() => query),
    maybeSingle: vi.fn().mockResolvedValue(result),
  };
  vi.spyOn(supabase, 'from').mockReturnValue(query);
  return query;
}

describe('fetchMembership', () => {
  it("reads the user's active membership with the family", async () => {
    const query = mockQuery({
      data: {
        id: 'member-1',
        display_name: 'member-a',
        role: 'admin',
        family: { id: 'family-1', name: 'family-a' },
      },
      error: null,
    });

    await expect(fetchMembership('user-1')).resolves.toEqual({
      id: 'member-1',
      displayName: 'member-a',
      role: 'admin',
      family: { id: 'family-1', name: 'family-a' },
    });
    expect(supabase.from).toHaveBeenCalledWith('family_members');
    expect(query.eq).toHaveBeenCalledWith('user_id', 'user-1');
    expect(query.eq).toHaveBeenCalledWith('is_active', true);
  });

  it('returns null when the user has no family', async () => {
    mockQuery({ data: null, error: null });
    await expect(fetchMembership('user-1')).resolves.toBeNull();
  });

  it('throws the Supabase error', async () => {
    const error = new Error('denied');
    mockQuery({ data: null, error });
    await expect(fetchMembership('user-1')).rejects.toBe(error);
  });
});

describe('createFamily', () => {
  it('calls create_family() and returns the new id', async () => {
    vi.spyOn(supabase, 'rpc').mockResolvedValue({ data: 'family-1', error: null });

    await expect(createFamily({ familyName: 'family-b', displayName: 'member-a' })).resolves.toBe(
      'family-1',
    );
    expect(supabase.rpc).toHaveBeenCalledWith('create_family', {
      p_family_name: 'family-b',
      p_display_name: 'member-a',
    });
  });
});

describe('fetchFamilyMembers', () => {
  it('reads active members of the family, the admin first', async () => {
    const query = {
      select: vi.fn(() => query),
      eq: vi.fn(() => query),
      order: vi.fn().mockResolvedValue({
        data: [
          { id: 'm-2', user_id: 'u-2', display_name: 'member-c', role: 'member' },
          { id: 'm-1', user_id: 'u-1', display_name: 'member-b', role: 'admin' },
          { id: 'm-3', user_id: null, display_name: 'member-d', role: 'member' },
        ],
        error: null,
      }),
    };
    vi.spyOn(supabase, 'from').mockReturnValue(query);

    const members = await fetchFamilyMembers('family-1');

    expect(members.map((member) => member.displayName)).toEqual([
      'member-b',
      'member-c',
      'member-d',
    ]);
    expect(members[2]).toEqual({
      id: 'm-3',
      userId: null,
      displayName: 'member-d',
      role: 'member',
    });
    expect(query.eq).toHaveBeenCalledWith('family_id', 'family-1');
    expect(query.eq).toHaveBeenCalledWith('is_active', true);
  });
});

describe('fetchMemberDirectory', () => {
  it('maps every member with an account to their name, former members included', async () => {
    const query = {
      select: vi.fn(() => query),
      eq: vi.fn(() => query),
      not: vi.fn().mockResolvedValue({
        data: [
          { user_id: 'u-1', display_name: 'member-b', is_active: true },
          { user_id: 'u-2', display_name: 'member-c', is_active: false },
        ],
        error: null,
      }),
    };
    vi.spyOn(supabase, 'from').mockReturnValue(query);

    const directory = await fetchMemberDirectory('family-1');

    expect(directory.get('u-2')).toEqual({ displayName: 'member-c', isActive: false });
    expect(directory.size).toBe(2);
    expect(query.eq).toHaveBeenCalledWith('family_id', 'family-1');
    expect(query.eq).not.toHaveBeenCalledWith('is_active', true);
    expect(query.not).toHaveBeenCalledWith('user_id', 'is', null);
  });
});

describe('transferAdmin', () => {
  it('calls transfer_family_admin() and throws its error', async () => {
    const error = { code: '42501' };
    vi.spyOn(supabase, 'rpc').mockResolvedValue({ data: null, error });

    await expect(transferAdmin('member-2')).rejects.toBe(error);
    expect(supabase.rpc).toHaveBeenCalledWith('transfer_family_admin', { p_member_id: 'member-2' });
  });
});

describe('deactivateMember', () => {
  it('sets is_active to false on the member row', async () => {
    const query = {
      update: vi.fn(() => query),
      eq: vi.fn(() => query),
      select: vi.fn().mockResolvedValue({ data: [{ id: 'member-2' }], error: null }),
    };
    vi.spyOn(supabase, 'from').mockReturnValue(query);

    await deactivateMember('member-2');

    expect(supabase.from).toHaveBeenCalledWith('family_members');
    expect(query.update).toHaveBeenCalledWith({ is_active: false });
    expect(query.eq).toHaveBeenCalledWith('id', 'member-2');
  });
});

it('deactivateMember fails when RLS skipped the row', async () => {
  const query = {
    update: vi.fn(() => query),
    eq: vi.fn(() => query),
    select: vi.fn().mockResolvedValue({ data: [], error: null }),
  };
  vi.spyOn(supabase, 'from').mockReturnValue(query);

  await expect(deactivateMember('member-2')).rejects.toMatchObject({ code: '42501' });
});

describe('renaming', () => {
  /** A chainable stand-in for an update that ends in `select()`. */
  const mockUpdate = (data) => {
    const query = {
      update: vi.fn(() => query),
      eq: vi.fn(() => query),
      select: vi.fn().mockResolvedValue({ data, error: null }),
    };
    vi.spyOn(supabase, 'from').mockReturnValue(query);
    return query;
  };

  it('updateDisplayName changes one member row and returns the saved name', async () => {
    const query = mockUpdate([{ display_name: 'member-b' }]);

    await expect(updateDisplayName('member-1', 'member-b')).resolves.toBe('member-b');
    expect(supabase.from).toHaveBeenCalledWith('family_members');
    expect(query.update).toHaveBeenCalledWith({ display_name: 'member-b' });
    expect(query.eq).toHaveBeenCalledWith('id', 'member-1');
  });

  it('renameFamily changes the family and returns the saved name', async () => {
    const query = mockUpdate([{ name: 'family-b' }]);

    await expect(renameFamily('family-1', 'family-b')).resolves.toBe('family-b');
    expect(supabase.from).toHaveBeenCalledWith('families');
    expect(query.update).toHaveBeenCalledWith({ name: 'family-b' });
    expect(query.eq).toHaveBeenCalledWith('id', 'family-1');
  });

  it('both fail when RLS skipped the row', async () => {
    mockUpdate([]);

    await expect(updateDisplayName('member-1', 'member-b')).rejects.toMatchObject({
      code: '42501',
    });
    await expect(renameFamily('family-1', 'family-b')).rejects.toMatchObject({ code: '42501' });
  });
});
