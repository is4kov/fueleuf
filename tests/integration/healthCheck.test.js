import { describe, expect, it } from 'vitest';
import { createPublicClient } from './supabaseClient.js';

describe('health_check()', () => {
  it('returns true with the publishable key', async () => {
    const { data, error } = await createPublicClient().rpc('health_check');

    expect(error).toBeNull();
    expect(data).toBe(true);
  });
});
