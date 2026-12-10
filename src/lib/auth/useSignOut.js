import { useMutation, useQueryClient } from '@tanstack/react-query';

import { signOut } from './authApi.js';

/**
 * Signing out as a mutation. Afterwards every cached query is dropped, so nothing of this user's
 * family stays in memory; the route guards then show sign-in.
 * @returns {import('@tanstack/react-query').UseMutationResult<void, Error, void>}
 */
export function useSignOut() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: signOut,
    onSuccess: () => queryClient.clear(),
  });
}
