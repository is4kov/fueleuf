import { Navigate, Outlet } from 'react-router';

import LoadingScreen from '../../components/feedback/LoadingScreen.jsx';
import { ROUTES } from '../../constants/routes.js';
import { useMembership } from '../../lib/family/useMembership.js';

/**
 * Layout route: members of a family only. Someone without a family goes to onboarding.
 * A failed load is thrown to the route's error page.
 * @returns {JSX.Element} the child route, a loading state or a redirect
 */
export default function RequireFamily() {
  const { data: membership, isPending, error } = useMembership();

  if (error) throw error;
  if (isPending) return <LoadingScreen />;
  if (!membership) return <Navigate to={ROUTES.ONBOARDING} replace />;
  return <Outlet />;
}
