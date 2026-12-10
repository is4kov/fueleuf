import { Navigate, Outlet, useLocation } from 'react-router';

import LoadingScreen from '../../components/feedback/LoadingScreen.jsx';
import { ROUTES } from '../../constants/routes.js';
import { useAuth } from '../../lib/auth/useAuth.js';

/**
 * Layout route: signed-in users only. Others go to sign-in, which brings them back here after.
 * @returns {JSX.Element} the child route, a loading state or a redirect
 */
export default function RequireAuth() {
  const { session, isLoading } = useAuth();
  const location = useLocation();

  if (isLoading) return <LoadingScreen />;
  if (!session) {
    const from = `${location.pathname}${location.search}`;
    return <Navigate to={ROUTES.SIGN_IN} replace state={{ from }} />;
  }
  return <Outlet />;
}
