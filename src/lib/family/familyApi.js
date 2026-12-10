import { supabase } from '../supabase/client.js';

/**
 * Throws the Supabase error, if any, so TanStack Query sees a failed request.
 * @template T
 * @param {{ data: T, error: Error | null }} result - supabase-js result
 * @returns {T} the data
 */
function unwrap({ data, error }) {
  if (error) throw error;
  return data;
}

/**
 * @typedef {object} Membership
 * @property {string} id - the member row id
 * @property {string} displayName - the name the member chose
 * @property {'admin' | 'member'} role - role in the family
 * @property {{ id: string, name: string }} family - the family
 */

/**
 * The user's active membership with its family, or null when they are in no family yet.
 * One family per person for now (`create_family()` refuses a second one).
 * @param {string} userId - the signed-in user's id
 * @returns {Promise<Membership | null>}
 */
export async function fetchMembership(userId) {
  const row = unwrap(
    await supabase
      .from('family_members')
      .select('id, display_name, role, family:families (id, name)')
      .eq('user_id', userId)
      .eq('is_active', true)
      .maybeSingle(),
  );
  return row && { id: row.id, displayName: row.display_name, role: row.role, family: row.family };
}

/**
 * Creates a family with the caller as its admin (`create_family()`).
 * @param {{ familyName: string, displayName: string }} names - the family's and the caller's name
 * @returns {Promise<string>} the new family's id
 */
export async function createFamily({ familyName, displayName }) {
  return unwrap(
    await supabase.rpc('create_family', { p_family_name: familyName, p_display_name: displayName }),
  );
}
