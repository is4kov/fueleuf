import { use } from 'react';

import { AuthContext } from './authContext.js';

/**
 * Current auth state.
 * @returns {{ session: import('@supabase/supabase-js').Session | null, user: import('@supabase/supabase-js').User | null, isLoading: boolean }}
 *   `user` is a shortcut for `session.user`
 */
export function useAuth() {
  const context = use(AuthContext);
  if (!context) throw new Error('useAuth must be used inside <AuthProvider>');
  return { ...context, user: context.session?.user ?? null };
}
