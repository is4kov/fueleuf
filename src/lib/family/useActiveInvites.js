import { useQuery } from '@tanstack/react-query';

import { QUERY_KEYS } from '../../constants/queryKeys.js';
import { fetchActiveInvites } from './inviteApi.js';

/**
 * Invite links of a family that still work (cached). Admin only.
 * @param {string | undefined} familyId - the family; the query waits until it is known
 * @returns {import('@tanstack/react-query').UseQueryResult<import('./inviteApi.js').ActiveInvite[]>}
 */
export function useActiveInvites(familyId) {
  return useQuery({
    queryKey: QUERY_KEYS.activeInvites(familyId),
    queryFn: () => fetchActiveInvites(familyId),
    enabled: Boolean(familyId),
  });
}
