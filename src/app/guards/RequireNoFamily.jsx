import { Navigate, Outlet } from 'react-router';

import LoadingScreen from '../../components/feedback/LoadingScreen.jsx';
import { ROUTES } from '../../constants/routes.js';
import { useMembership } from '../../lib/family/useMembership.js';

/**
 * Layout route for onboarding: someone who already has a family goes home.
 * @returns {JSX.Element} the child route, a loading state or a redirect
 */
export default function RequireNoFamily() {
  const { data: membership, isPending, error } = useMembership();

  if (error) throw error;
  if (isPending) return <LoadingScreen />;
  if (membership) return <Navigate to={ROUTES.HOME} replace />;
  return <Outlet />;
}
