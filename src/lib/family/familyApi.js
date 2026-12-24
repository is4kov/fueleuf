import { supabase } from '../supabase/client.js';
import { unwrap, unwrapChanged } from '../supabase/unwrap.js';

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

/**
 * Changes the user's own name. The database refuses anyone else's row.
 * @param {string} memberId - the user's member row id
 * @param {string} displayName - the new name
 * @returns {Promise<string>} the name as saved (the database cleans it)
 */
export async function updateDisplayName(memberId, displayName) {
  const [row] = unwrapChanged(
    await supabase
      .from('family_members')
      .update({ display_name: displayName })
      .eq('id', memberId)
      .select('display_name'),
  );
  return row.display_name;
}

/**
 * The admin renames the family.
 * @param {string} familyId - the family
 * @param {string} name - the new name
 * @returns {Promise<string>} the name as saved (the database cleans it)
 */
export async function renameFamily(familyId, name) {
  const [row] = unwrapChanged(
    await supabase.from('families').update({ name }).eq('id', familyId).select('name'),
  );
  return row.name;
}

/**
 * @typedef {object} FamilyMember
 * @property {string} id - member row id
 * @property {string | null} userId - the member's account, null if it was removed
 * @property {string} displayName - the name the member chose
 * @property {'admin' | 'member'} role - role in the family
 */

/**
 * Active members of a family, the admin first, then by name.
 * @param {string} familyId - the family
 * @returns {Promise<FamilyMember[]>}
 */
export async function fetchFamilyMembers(familyId) {
  const rows = unwrap(
    await supabase
      .from('family_members')
      .select('id, user_id, display_name, role')
      .eq('family_id', familyId)
      .eq('is_active', true)
      .order('display_name'),
  );
  return rows
    .map((row) => ({
      id: row.id,
      userId: row.user_id,
      displayName: row.display_name,
      role: row.role,
    }))
    .sort((a, b) => Number(b.role === 'admin') - Number(a.role === 'admin'));
}

/**
 * @typedef {object} MemberName - a member as shown next to entries they added or changed
 * @property {string} displayName - the name the member chose
 * @property {boolean} isActive - false once the member left or was deactivated
 */

/**
 * Every member of a family with an account, former ones included, keyed by account id: for "added
 * by" and "edited by", which store the account, not the member.
 * @param {string} familyId - the family
 * @returns {Promise<Map<string, MemberName>>}
 */
export async function fetchMemberDirectory(familyId) {
  const rows = unwrap(
    await supabase
      .from('family_members')
      .select('user_id, display_name, is_active')
      .eq('family_id', familyId)
      .not('user_id', 'is', null),
  );
  return new Map(
    rows.map((row) => [row.user_id, { displayName: row.display_name, isActive: row.is_active }]),
  );
}

/**
 * The admin hands the admin role to another active member (`transfer_family_admin()`).
 * The caller becomes a regular member.
 * @param {string} memberId - the new admin's member id
 * @returns {Promise<void>}
 */
export async function transferAdmin(memberId) {
  unwrap(await supabase.rpc('transfer_family_admin', { p_member_id: memberId }));
}

/**
 * The admin deactivates a member: they lose access, their history stays.
 * @param {string} memberId - the member row id
 * @returns {Promise<void>}
 * @throws when the change was refused, also when RLS skipped the row (e.g. no longer the admin)
 */
export async function deactivateMember(memberId) {
  unwrapChanged(
    await supabase
      .from('family_members')
      .update({ is_active: false })
      .eq('id', memberId)
      .select('id'),
  );
}
