import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render } from '@testing-library/react';
import { createMemoryRouter, RouterProvider } from 'react-router';

import { AuthContext } from '../lib/auth/authContext.js';

/**
 * Renders UI the way the app does: a fresh query cache (no retries), the given auth state and a
 * memory router. Pass `routes` to render a route table, or `ui` for a single element at `path`.
 * @param {object} options
 * @param {import('react').ReactElement} [options.ui] - element rendered at `path`
 * @param {import('react-router').RouteObject[]} [options.routes] - routes, instead of `ui`
 * @param {string | { pathname: string, state?: unknown }} [options.path='/'] - initial entry
 * @param {import('@supabase/supabase-js').Session | null} [options.session=null] - auth session
 * @param {boolean} [options.isLoading=false] - auth still loading
 * @returns {ReturnType<typeof render> & { router: ReturnType<typeof createMemoryRouter>, queryClient: QueryClient }}
 */
export function renderWithProviders({ ui, routes, path = '/', session = null, isLoading = false }) {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  });
  const router = createMemoryRouter(
    routes ?? [
      { path: typeof path === 'string' ? path : path.pathname, element: ui },
      { path: '*', element: null },
    ],
    { initialEntries: [path] },
  );
  const result = render(
    <QueryClientProvider client={queryClient}>
      <AuthContext value={{ session, isLoading }}>
        <RouterProvider router={router} />
      </AuthContext>
    </QueryClientProvider>,
  );
  return { ...result, router, queryClient };
}
