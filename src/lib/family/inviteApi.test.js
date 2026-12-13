import { describe, expect, it, vi } from 'vitest';

import { supabase } from '../supabase/client.js';
import {
  acceptInvite,
  createInvite,
  fetchActiveInvites,
  fetchInvite,
  revokeInvite,
} from './inviteApi.js';

describe('createInvite', () => {
  it('calls create_invite() and returns the id, token and expiry', async () => {
    vi.spyOn(supabase, 'rpc').mockResolvedValue({
      data: [{ id: 'invite-1', token: 'secret', expires_at: '2026-12-12T10:00:00Z' }],
      error: null,
    });

    await expect(createInvite('family-1')).resolves.toEqual({
      id: 'invite-1',
      token: 'secret',
      expiresAt: '2026-12-12T10:00:00Z',
    });
    expect(supabase.rpc).toHaveBeenCalledWith('create_invite', { p_family_id: 'family-1' });
  });

  it('throws the Supabase error', async () => {
    const error = { code: '42501' };
    vi.spyOn(supabase, 'rpc').mockResolvedValue({ data: null, error });
    await expect(createInvite('family-1')).rejects.toBe(error);
  });
});

describe('fetchActiveInvites', () => {
  it('reads invites with uses left, unrevoked and unexpired of the family, newest first', async () => {
    const query = {
      select: vi.fn(() => query),
      eq: vi.fn(() => query),
      is: vi.fn(() => query),
      gt: vi.fn(() => query),
      order: vi.fn().mockResolvedValue({
        data: [
          { id: 'i-1', created_at: '2026-12-11T10:00:00Z', expires_at: '2026-12-12T10:00:00Z' },
        ],
        error: null,
      }),
    };
    vi.spyOn(supabase, 'from').mockReturnValue(query);

    const invites = await fetchActiveInvites('family-1', new Date('2026-12-11T12:00:00Z'));

    expect(invites).toEqual([
      { id: 'i-1', createdAt: '2026-12-11T10:00:00Z', expiresAt: '2026-12-12T10:00:00Z' },
    ]);
    expect(supabase.from).toHaveBeenCalledWith('invites');
    expect(query.eq).toHaveBeenCalledWith('family_id', 'family-1');
    expect(query.eq).toHaveBeenCalledWith('is_used_up', false);
    expect(query.is).toHaveBeenCalledWith('revoked_at', null);
    expect(query.gt).toHaveBeenCalledWith('expires_at', '2026-12-11T12:00:00.000Z');
    expect(query.order).toHaveBeenCalledWith('created_at', { ascending: false });
  });
});

describe('revokeInvite', () => {
  /** An UPDATE chain ending in `select()` that returns `rows`. */
  const mockUpdate = (rows) => {
    const query = {
      update: vi.fn(() => query),
      eq: vi.fn(() => query),
      select: vi.fn().mockResolvedValue({ data: rows, error: null }),
    };
    vi.spyOn(supabase, 'from').mockReturnValue(query);
    return query;
  };

  it('fails when RLS skipped the row', async () => {
    mockUpdate([]);
    await expect(revokeInvite('i-1')).rejects.toMatchObject({ code: '42501' });
  });

  it('sets revoked_at on the invite', async () => {
    const query = mockUpdate([{ id: 'i-1' }]);

    await revokeInvite('i-1');

    expect(query.update).toHaveBeenCalledWith({ revoked_at: expect.any(String) });
    expect(query.eq).toHaveBeenCalledWith('id', 'i-1');
  });
});

describe('fetchInvite', () => {
  it('returns the family name and status', async () => {
    vi.spyOn(supabase, 'rpc').mockResolvedValue({
      data: [{ family_name: 'family-a', status: 'valid' }],
      error: null,
    });

    await expect(fetchInvite('secret')).resolves.toEqual({
      familyName: 'family-a',
      status: 'valid',
    });
    expect(supabase.rpc).toHaveBeenCalledWith('get_invite', { p_token: 'secret' });
  });

  it('returns null for an unknown token', async () => {
    vi.spyOn(supabase, 'rpc').mockResolvedValue({ data: [], error: null });
    await expect(fetchInvite('nope')).resolves.toBeNull();
  });
});

describe('acceptInvite', () => {
  it('calls accept_invite() and returns the family id', async () => {
    vi.spyOn(supabase, 'rpc').mockResolvedValue({ data: 'family-1', error: null });

    await expect(acceptInvite({ token: 'secret', displayName: 'member-b' })).resolves.toBe(
      'family-1',
    );
    expect(supabase.rpc).toHaveBeenCalledWith('accept_invite', {
      p_token: 'secret',
      p_display_name: 'member-b',
    });
  });
});
