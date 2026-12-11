/** TanStack Query keys. Each takes the ids it depends on, so different users never share a cache entry. */
export const QUERY_KEYS = Object.freeze({
  /** The signed-in user's active membership with its family. */
  membership: (userId) => ['membership', userId],
  /** Members of a family. */
  familyMembers: (familyId) => ['familyMembers', familyId],
  /** Invite links of a family that still work. */
  activeInvites: (familyId) => ['activeInvites', familyId],
  /** The family and status behind an invite token. */
  invite: (token) => ['invite', token],
  /** Every fuel the app knows. */
  fuelTypes: () => ['fuelTypes'],
  /** Cars of a family, archived ones included. */
  vehicles: (familyId) => ['vehicles', familyId],
});
