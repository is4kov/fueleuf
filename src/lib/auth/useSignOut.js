import { useMutation, useQueryClient } from '@tanstack/react-query';

import { turnOffPush } from '../notifications/pushApi.js';
import { signOut } from './authApi.js';

/**
 * Signs out on this phone. Push notifications are turned off first (while the sign-in still
 * works), so the next person on the phone never gets this person's notifications; that step is
 * best effort and never stops the sign-out.
 * @returns {Promise<void>}
 */
async function signOutHere() {
  await turnOffPush().catch(() => {});
  await signOut();
}

/**
 * Signing out as a mutation. Afterwards every cached query is dropped, so nothing of this user's
 * family stays in memory; the route guards then show sign-in.
 * @returns {import('@tanstack/react-query').UseMutationResult<void, Error, void>}
 */
export function useSignOut() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: signOutHere,
    onSuccess: () => queryClient.clear(),
  });
}
