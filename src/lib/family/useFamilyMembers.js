import { useQuery } from '@tanstack/react-query';

import { QUERY_KEYS } from '../../constants/queryKeys.js';
import { fetchFamilyMembers } from './familyApi.js';

/**
 * Active members of a family (cached).
 * @param {string | undefined} familyId - the family; the query waits until it is known
 * @returns {import('@tanstack/react-query').UseQueryResult<import('./familyApi.js').FamilyMember[]>}
 */
export function useFamilyMembers(familyId) {
  return useQuery({
    queryKey: QUERY_KEYS.familyMembers(familyId),
    queryFn: () => fetchFamilyMembers(familyId),
    enabled: Boolean(familyId),
  });
}
