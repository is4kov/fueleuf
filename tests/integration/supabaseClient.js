import { createClient } from '@supabase/supabase-js';
import { inject } from 'vitest';

/**
 * A client for local Supabase with the publishable key, like the app uses.
 * No session is kept between tests.
 * @returns {import('@supabase/supabase-js').SupabaseClient}
 */
export function createPublicClient() {
  return createClient(inject('supabaseUrl'), inject('supabasePublishableKey'), {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}
