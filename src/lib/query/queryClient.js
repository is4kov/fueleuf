import { QueryClient } from '@tanstack/react-query';

/**
 * The app's TanStack Query client: caches server data (family, members) and retries failed reads.
 * Mutations are not retried, so nothing is sent twice.
 */
export const queryClient = new QueryClient({
  defaultOptions: {
    queries: { staleTime: 60_000, retry: 2 },
    mutations: { retry: false },
  },
});
