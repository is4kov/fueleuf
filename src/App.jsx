import { RouterProvider } from 'react-router';

import { router } from './app/router.js';

/**
 * Root component of FueLeuf.
 * @returns {JSX.Element} the app
 */
export default function App() {
  return <RouterProvider router={router} />;
}
