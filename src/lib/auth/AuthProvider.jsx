import { useEffect, useState } from 'react';

import { supabase } from '../supabase/client.js';
import { AuthContext } from './authContext.js';

/**
 * Tracks the Supabase session for the whole app. supabase-js restores the saved session on start
 * (the first `INITIAL_SESSION` event) and reports every sign-in, sign-out and token refresh.
 * @param {{ children: import('react').ReactNode }} props
 * @returns {JSX.Element} the provider
 */
export default function AuthProvider({ children }) {
  const [state, setState] = useState({ session: null, isLoading: true });

  useEffect(() => {
    const { data } = supabase.auth.onAuthStateChange((_event, session) => {
      setState({ session, isLoading: false });
    });
    return () => data.subscription.unsubscribe();
  }, []);

  return <AuthContext value={state}>{children}</AuthContext>;
}
