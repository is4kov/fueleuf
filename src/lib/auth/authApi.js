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
 * gets an account when the code is confirmed, but only with the access password or a working
 * invite link (`before_user_created_hook()`, #29). Both travel as user metadata; the database
 * removes them before the account is stored.
 * @param {string} email - the person's email
 * @param {{ accessPassword?: string, inviteToken?: string }} [access] - what lets a new email in
 * @returns {Promise<void>}
 */
export async function sendSignInCode(email, { accessPassword, inviteToken } = {}) {
  const data = {
    ...(accessPassword && { access_password: accessPassword }),
    ...(inviteToken && { invite_token: inviteToken }),
  };
  const options = { shouldCreateUser: true, ...(Object.keys(data).length > 0 && { data }) };
  unwrap(await supabase.auth.signInWithOtp({ email, options }));
}

/**
 * Asks the server whether the access password is right (the password screen before sign-in,
 * #63). Too many wrong tries reject with hint `access_password_too_many_tries`.
 * @param {string} password - what the person typed
 * @returns {Promise<boolean>} true when it is right
 */
export async function checkAccessPassword(password) {
  return unwrap(await supabase.rpc('check_access_password', { p_password: password })) === true;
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
