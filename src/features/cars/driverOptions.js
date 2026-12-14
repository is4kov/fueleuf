/**
 * Tick box options of the car form's drivers section: one per active member, the admin first.
 * @param {import('../../lib/family/familyApi.js').FamilyMember[]} members - active members
 * @returns {Array<{ value: string, label: string }>} options for `ChoiceFieldset`
 */
export function toDriverOptions(members) {
  return members.map((member) => ({ value: member.id, label: member.displayName }));
}
