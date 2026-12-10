/** TanStack Query keys. Each takes the ids it depends on, so different users never share a cache entry. */
export const QUERY_KEYS = Object.freeze({
  /** The signed-in user's active membership with its family. */
  membership: (userId) => ['membership', userId],
  /** Members of a family. */
  familyMembers: (familyId) => ['familyMembers', familyId],
});
