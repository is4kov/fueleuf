import { createClient } from '@supabase/supabase-js';

/**
 * The app's one Supabase client, with the public URL and publishable key from the environment
 * (`.env.local` locally, repository variables in the deploy workflow). Data is protected by RLS.
 * The session is kept in localStorage and refreshed automatically, so it survives app restarts.
 * `detectSessionInUrl` is off: sign-in uses a typed code, never a link, and the hash belongs to
 * the router.
 */
export const supabase = createClient(
  import.meta.env.VITE_SUPABASE_URL,
  import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY,
  {
    auth: {
      persistSession: true,
      autoRefreshToken: true,
      detectSessionInUrl: false,
    },
  },
);
