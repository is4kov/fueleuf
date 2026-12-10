import { describe, expect, it, vi } from 'vitest';

import { supabase } from '../supabase/client.js';
import { createFamily, fetchMembership } from './familyApi.js';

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
        display_name: 'Driver',
        role: 'admin',
        family: { id: 'family-1', name: 'Test family' },
      },
      error: null,
    });

    await expect(fetchMembership('user-1')).resolves.toEqual({
      id: 'member-1',
      displayName: 'Driver',
      role: 'admin',
      family: { id: 'family-1', name: 'Test family' },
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

    await expect(createFamily({ familyName: 'Family', displayName: 'Driver' })).resolves.toBe(
      'family-1',
    );
    expect(supabase.rpc).toHaveBeenCalledWith('create_family', {
      p_family_name: 'Family',
      p_display_name: 'Driver',
    });
  });
});
