import { ROUTES } from '../constants/routes.js';
import RouteErrorPage from '../features/errors/RouteErrorPage.jsx';
import RootLayout from './RootLayout.jsx';

/**
 * Turns a page module's default export into a lazy route component,
 * so every page is its own chunk.
 * @param {() => Promise<{ default: Function }>} load - dynamic import of the page
 * @returns {() => Promise<{ Component: Function }>} react-router `lazy` function
 */
const lazyPage = (load) => async () => ({ Component: (await load()).default });

/**
 * The route table: the single place where routes are declared.
 * Shared by the app's hash router and by tests (memory router).
 * @type {import('react-router').RouteObject[]}
 */
export const routes = [
  {
    path: ROUTES.HOME,
    element: <RootLayout />,
    errorElement: <RouteErrorPage />,
    children: [
      { index: true, lazy: lazyPage(() => import('../features/home/HomePage.jsx')) },
      {
        path: ROUTES.SIGN_IN,
        lazy: lazyPage(() => import('../features/auth/SignInPage.jsx')),
      },
      {
        path: ROUTES.INSTALL,
        lazy: lazyPage(() => import('../features/install/InstallPage.jsx')),
      },
      {
        path: ROUTES.NOT_FOUND,
        lazy: lazyPage(() => import('../features/errors/NotFoundPage.jsx')),
      },
    ],
  },
];
