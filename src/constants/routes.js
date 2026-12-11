/**
 * Every route path of the app. Never write a path by hand: use these, and
 * `generatePath(ROUTES.X, { param })` from react-router for paths with parameters.
 * The full page map, including routes not built yet, is in docs/ROUTES.md.
 */
export const ROUTES = Object.freeze({
  HOME: '/',
  SIGN_IN: '/sign-in',
  ONBOARDING: '/onboarding',
  SETTINGS: '/settings',
  CARS: '/cars',
  CAR_NEW: '/cars/new',
  CAR: '/cars/:carId',
  CAR_EDIT: '/cars/:carId/edit',
  EXPENSES: '/expenses',
  EXPENSE_NEW: '/expenses/new',
  EXPENSE_EDIT: '/expenses/:expenseId/edit',
  FAMILY: '/family',
  FAMILY_INVITE: '/family/invite',
  INVITE: '/invite/:token',
  INSTALL: '/install',
  NOT_FOUND: '*',
});
