import AppLayout from '../components/layout/AppLayout.jsx';
import { ROUTES } from '../constants/routes.js';
import RouteErrorPage from '../features/errors/RouteErrorPage.jsx';
import RequireAdmin from './guards/RequireAdmin.jsx';
import RequireAuth from './guards/RequireAuth.jsx';
import RequireFamily from './guards/RequireFamily.jsx';
import RequireNoFamily from './guards/RequireNoFamily.jsx';
import RequireSignedOut from './guards/RequireSignedOut.jsx';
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
 * Access is checked by the layout routes (guards), never by the pages: see docs/ROUTES.md.
 * @type {import('react-router').RouteObject[]}
 */
export const routes = [
  {
    path: ROUTES.HOME,
    element: <RootLayout />,
    errorElement: <RouteErrorPage />,
    children: [
      {
        element: <RequireSignedOut />,
        children: [
          {
            path: ROUTES.SIGN_IN,
            lazy: lazyPage(() => import('../features/auth/SignInPage.jsx')),
          },
        ],
      },
      {
        path: ROUTES.INSTALL,
        lazy: lazyPage(() => import('../features/install/InstallPage.jsx')),
      },
      {
        element: <RequireAuth />,
        children: [
          {
            // Signed in, with or without a family: the page explains when someone already has one.
            path: ROUTES.INVITE,
            lazy: lazyPage(() => import('../features/invite/JoinFamilyPage.jsx')),
          },
          {
            element: <RequireNoFamily />,
            children: [
              {
                path: ROUTES.ONBOARDING,
                lazy: lazyPage(() => import('../features/onboarding/OnboardingPage.jsx')),
              },
            ],
          },
          {
            element: <RequireFamily />,
            children: [
              {
                element: <AppLayout />,
                children: [
                  { index: true, lazy: lazyPage(() => import('../features/home/HomePage.jsx')) },
                  {
                    path: ROUTES.CARS,
                    lazy: lazyPage(() => import('../features/cars/CarsPage.jsx')),
                  },
                  {
                    path: ROUTES.CAR,
                    lazy: lazyPage(() => import('../features/cars/CarPage.jsx')),
                  },
                  {
                    path: ROUTES.EXPENSES,
                    lazy: lazyPage(() => import('../features/expenses/ExpensesPage.jsx')),
                  },
                  {
                    path: ROUTES.EXPENSE_NEW,
                    lazy: lazyPage(() => import('../features/expenses/NewExpensePage.jsx')),
                  },
                  {
                    path: ROUTES.EXPENSE_EDIT,
                    lazy: lazyPage(() => import('../features/expenses/EditExpensePage.jsx')),
                  },
                  {
                    path: ROUTES.FAMILY,
                    lazy: lazyPage(() => import('../features/family/FamilyPage.jsx')),
                  },
                  {
                    path: ROUTES.SETTINGS,
                    lazy: lazyPage(() => import('../features/settings/SettingsPage.jsx')),
                  },
                  {
                    element: <RequireAdmin />,
                    children: [
                      {
                        path: ROUTES.CAR_NEW,
                        lazy: lazyPage(() => import('../features/cars/NewCarPage.jsx')),
                      },
                      {
                        path: ROUTES.CAR_EDIT,
                        lazy: lazyPage(() => import('../features/cars/EditCarPage.jsx')),
                      },
                      {
                        path: ROUTES.FAMILY_INVITE,
                        lazy: lazyPage(() => import('../features/family/InvitePage.jsx')),
                      },
                    ],
                  },
                ],
              },
            ],
          },
        ],
      },
      {
        path: ROUTES.NOT_FOUND,
        lazy: lazyPage(() => import('../features/errors/NotFoundPage.jsx')),
      },
    ],
  },
];
