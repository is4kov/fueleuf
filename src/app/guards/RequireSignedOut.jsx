import { Navigate, Outlet, useLocation } from 'react-router';

import LoadingScreen from '../../components/feedback/LoadingScreen.jsx';
import { ROUTES } from '../../constants/routes.js';
import { useAuth } from '../../lib/auth/useAuth.js';

/**
 * Layout route for sign-in: a signed-in user goes on to the page they came for, or home.
 * @returns {JSX.Element} the child route, a loading state or a redirect
 */
export default function RequireSignedOut() {
  const { session, isLoading } = useAuth();
  const location = useLocation();

  if (isLoading) return <LoadingScreen />;
  if (session) return <Navigate to={location.state?.from ?? ROUTES.HOME} replace />;
  return <Outlet />;
}
