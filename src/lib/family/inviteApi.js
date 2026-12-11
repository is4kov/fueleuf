import { supabase } from '../supabase/client.js';
import { unwrap, unwrapChanged } from '../supabase/unwrap.js';

/**
 * @typedef {object} NewInvite
 * @property {string} id - invite id
 * @property {string} token - the secret part of the link; the server keeps only its hash
 * @property {string} expiresAt - ISO timestamp when the link stops working
 */

/**
 * The admin creates a single-use invite link for the family (`create_invite()`).
 * The token is returned only this once.
 * @param {string} familyId - the family
 * @returns {Promise<NewInvite>}
 */
export async function createInvite(familyId) {
  const [row] = unwrap(await supabase.rpc('create_invite', { p_family_id: familyId }));
  return { id: row.id, token: row.token, expiresAt: row.expires_at };
}

/**
 * @typedef {object} ActiveInvite
 * @property {string} id - invite id
 * @property {string} createdAt - ISO timestamp
 * @property {string} expiresAt - ISO timestamp
 */

/**
 * Invite links of a family that still work (uses left, not revoked, not expired), newest first.
 * Only the admin can read invites.
 * @param {string} familyId - the family
 * @param {Date} [now=new Date()] - current time, for the expiry filter
 * @returns {Promise<ActiveInvite[]>}
 */
export async function fetchActiveInvites(familyId, now = new Date()) {
  const rows = unwrap(
    await supabase
      .from('invites')
      .select('id, created_at, expires_at')
      .eq('family_id', familyId)
      .eq('is_used_up', false)
      .is('revoked_at', null)
      .gt('expires_at', now.toISOString())
      .order('created_at', { ascending: false }),
  );
  return rows.map((row) => ({ id: row.id, createdAt: row.created_at, expiresAt: row.expires_at }));
}

/**
 * The admin revokes an invite link; it stops working at once and for good.
 * @param {string} inviteId - the invite
 * @returns {Promise<void>}
 * @throws when the change was refused, also when RLS skipped the row (e.g. no longer the admin)
 */
export async function revokeInvite(inviteId) {
  // The server stamps its own time; the value sent only marks the link as revoked.
  unwrapChanged(
    await supabase
      .from('invites')
      .update({ revoked_at: new Date().toISOString() })
      .eq('id', inviteId)
      .select('id'),
  );
}

/**
 * @typedef {object} InviteInfo
 * @property {string} familyName - the family the link leads to
 * @property {'valid' | 'used' | 'revoked' | 'expired'} status - whether the link still works
 */

/**
 * What an invite link leads to (`get_invite()`), shown before joining.
 * @param {string} token - the token from the link
 * @returns {Promise<InviteInfo | null>} null when no such link exists
 */
export async function fetchInvite(token) {
  const [row] = unwrap(await supabase.rpc('get_invite', { p_token: token }));
  return row ? { familyName: row.family_name, status: row.status } : null;
}

/**
 * Joins the signed-in user to the family of an invite link (`accept_invite()`).
 * @param {{ token: string, displayName: string }} input - the link's token and the user's name
 * @returns {Promise<string>} the family id
 */
export async function acceptInvite({ token, displayName }) {
  return unwrap(
    await supabase.rpc('accept_invite', { p_token: token, p_display_name: displayName }),
  );
}
