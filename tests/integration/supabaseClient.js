import { createClient } from '@supabase/supabase-js';
import { inject } from 'vitest';

const CLIENT_OPTIONS = { auth: { persistSession: false, autoRefreshToken: false } };

/**
 * A client for local Supabase with the publishable key, like the app uses.
 * No session is kept between tests.
 * @returns {import('@supabase/supabase-js').SupabaseClient}
 */
export function createPublicClient() {
  return createClient(inject('supabaseUrl'), inject('supabasePublishableKey'), CLIENT_OPTIONS);
}

/**
 * A client with the local secret key: bypasses RLS. Only for setting up and removing test data,
 * never for the checks themselves.
 * @returns {import('@supabase/supabase-js').SupabaseClient}
 */
export function createAdminClient() {
  return createClient(inject('supabaseUrl'), inject('supabaseSecretKey'), CLIENT_OPTIONS);
}
