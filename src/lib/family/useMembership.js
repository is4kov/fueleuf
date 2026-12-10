import { useQuery } from '@tanstack/react-query';

import { QUERY_KEYS } from '../../constants/queryKeys.js';
import { useAuth } from '../auth/useAuth.js';
import { fetchMembership } from './familyApi.js';

/**
 * The signed-in user's membership and family (cached). Only used under `RequireAuth`.
 * @returns {import('@tanstack/react-query').UseQueryResult<import('./familyApi.js').Membership | null>}
 *   `data` is null when the user is in no family yet
 */
export function useMembership() {
  const { user } = useAuth();
  return useQuery({
    queryKey: QUERY_KEYS.membership(user?.id),
    queryFn: () => fetchMembership(user.id),
    enabled: Boolean(user),
  });
}
