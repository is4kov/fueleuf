import { supabase } from '../supabase/client.js';

/**
 * Throws the Supabase error, if any, so callers (and TanStack Query mutations) see a rejection.
 * @template T
 * @param {{ data: T, error: Error | null }} result - supabase-js result
 * @returns {T} the data
 */
function unwrap({ data, error }) {
  if (error) throw error;
  return data;
}

/**
 * Emails a 6-digit sign-in code. Signing in and registering are the same step: an unknown email
 * gets an account when the code is confirmed.
 * @param {string} email - the person's email
 * @returns {Promise<void>}
 */
export async function sendSignInCode(email) {
  unwrap(await supabase.auth.signInWithOtp({ email, options: { shouldCreateUser: true } }));
}

/**
 * Confirms the emailed code and starts the session.
 * @param {string} email - the email the code was sent to
 * @param {string} code - the 6 digits
 * @returns {Promise<import('@supabase/supabase-js').Session>} the new session
 */
export async function verifySignInCode(email, code) {
  return unwrap(await supabase.auth.verifyOtp({ email, token: code, type: 'email' })).session;
}

/**
 * Ends the session on this device.
 * @returns {Promise<void>}
 */
export async function signOut() {
  unwrap(await supabase.auth.signOut({ scope: 'local' }));
}
