import { act, render, screen } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { supabase } from '../supabase/client.js';
import AuthProvider from './AuthProvider.jsx';
import { useAuth } from './useAuth.js';

/** Shows the auth state as text, so the test can read it. */
function Probe() {
  const { isLoading, user } = useAuth();
  return <p>{isLoading ? 'state-loading' : (user?.email ?? 'state-signed-out')}</p>;
}

describe('AuthProvider', () => {
  let emit;
  const unsubscribe = vi.fn();

  beforeEach(() => {
    vi.spyOn(supabase.auth, 'onAuthStateChange').mockImplementation((callback) => {
      emit = callback;
      return { data: { subscription: { unsubscribe } } };
    });
  });

  it('is loading until the saved session is read, then follows sign-in and sign-out', () => {
    render(
      <AuthProvider>
        <Probe />
      </AuthProvider>,
    );
    expect(screen.getByText('state-loading')).toBeInTheDocument();

    act(() => emit('INITIAL_SESSION', null));
    expect(screen.getByText('state-signed-out')).toBeInTheDocument();

    act(() => emit('SIGNED_IN', { user: { email: 'driver@example.com' } }));
    expect(screen.getByText('driver@example.com')).toBeInTheDocument();

    act(() => emit('SIGNED_OUT', null));
    expect(screen.getByText('state-signed-out')).toBeInTheDocument();
  });

  it('unsubscribes when unmounted', () => {
    const { unmount } = render(
      <AuthProvider>
        <Probe />
      </AuthProvider>,
    );
    unmount();
    expect(unsubscribe).toHaveBeenCalled();
  });

  it('useAuth fails loudly outside the provider', () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    expect(() => render(<Probe />)).toThrow('useAuth must be used inside <AuthProvider>');
  });
});
