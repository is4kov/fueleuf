import { beforeEach, describe, expect, it, vi } from 'vitest';

import { supabase } from '../supabase/client.js';
import { checkAccessPassword, sendSignInCode, signOut, verifySignInCode } from './authApi.js';

describe('authApi', () => {
  beforeEach(() => {
    vi.spyOn(supabase.auth, 'signInWithOtp').mockResolvedValue({ data: {}, error: null });
    vi.spyOn(supabase.auth, 'signOut').mockResolvedValue({ error: null });
  });

  it('sends a code and lets a new email register', async () => {
    await sendSignInCode('driver@example.com');
    expect(supabase.auth.signInWithOtp).toHaveBeenCalledWith({
      email: 'driver@example.com',
      options: { shouldCreateUser: true },
    });
  });

  it('sends the access password and the invite token as metadata when given', async () => {
    await sendSignInCode('driver@example.com', { accessPassword: 'pass-1', inviteToken: 'tok-1' });
    expect(supabase.auth.signInWithOtp).toHaveBeenCalledWith({
      email: 'driver@example.com',
      options: {
        shouldCreateUser: true,
        data: { access_password: 'pass-1', invite_token: 'tok-1' },
      },
    });
  });

  it('checks the access password on the server', async () => {
    vi.spyOn(supabase, 'rpc').mockResolvedValue({ data: true, error: null });
    await expect(checkAccessPassword('pass-1')).resolves.toBe(true);
    expect(supabase.rpc).toHaveBeenCalledWith('check_access_password', { p_password: 'pass-1' });
  });

  it('confirms the code as an email OTP and returns the session', async () => {
    const session = { access_token: 'token' };
    vi.spyOn(supabase.auth, 'verifyOtp').mockResolvedValue({ data: { session }, error: null });

    await expect(verifySignInCode('driver@example.com', '123456')).resolves.toBe(session);
    expect(supabase.auth.verifyOtp).toHaveBeenCalledWith({
      email: 'driver@example.com',
      token: '123456',
      type: 'email',
    });
  });

  it('rejects with the Supabase error', async () => {
    const error = Object.assign(new Error('Token has expired or is invalid'), {
      code: 'otp_expired',
    });
    vi.spyOn(supabase.auth, 'verifyOtp').mockResolvedValue({ data: {}, error });

    await expect(verifySignInCode('driver@example.com', '000000')).rejects.toBe(error);
  });

  it('signs out on this device only', async () => {
    await signOut();
    expect(supabase.auth.signOut).toHaveBeenCalledWith({ scope: 'local' });
  });
});
