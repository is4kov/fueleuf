import { QueryClientProvider } from '@tanstack/react-query';
import { RouterProvider } from 'react-router';

import { router } from './app/router.js';
import AuthProvider from './lib/auth/AuthProvider.jsx';
import { queryClient } from './lib/query/queryClient.js';

/**
 * Root component of FueLeuf: server data cache, auth state and the router.
 * @returns {JSX.Element} the app
 */
export default function App() {
  return (
    <QueryClientProvider client={queryClient}>
      <AuthProvider>
        <RouterProvider router={router} />
      </AuthProvider>
    </QueryClientProvider>
  );
}
