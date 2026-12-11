import { useQuery } from '@tanstack/react-query';

import { QUERY_KEYS } from '../../constants/queryKeys.js';
import { fetchFamilyMembers, fetchMemberDirectory } from './familyApi.js';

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

/**
 * Every member of a family by account id, former ones included (cached), for "added by" names.
 * @param {string | undefined} familyId - the family; the query waits until it is known
 * @returns {import('@tanstack/react-query').UseQueryResult<Map<string, import('./familyApi.js').MemberName>>}
 */
export function useMemberDirectory(familyId) {
  return useQuery({
    queryKey: QUERY_KEYS.memberDirectory(familyId),
    queryFn: () => fetchMemberDirectory(familyId),
    enabled: Boolean(familyId),
  });
}
