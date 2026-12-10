import { createContext } from 'react';

/**
 * Auth state shared by the app: `session` (null when signed out) and `isLoading` (true until the
 * saved session has been read). Provided by `AuthProvider`, read with `useAuth()`.
 * @type {import('react').Context<{ session: import('@supabase/supabase-js').Session | null, isLoading: boolean } | null>}
 */
export const AuthContext = createContext(null);
