import { useState } from 'react';
import { Navigate, Outlet } from 'react-router';

import LoadingScreen from '../../components/feedback/LoadingScreen.jsx';
import { ROUTES } from '../../constants/routes.js';
import { useMembership } from '../../lib/family/useMembership.js';

/**
 * Layout route for onboarding: someone who already has a family when they arrive goes home.
 * A family created on the page itself does not trigger the redirect: the page then navigates on by
 * itself (to the invite step), and a redirect racing it would send the new admin home instead.
 * @returns {JSX.Element} the child route, a loading state or a redirect
 */
export default function RequireNoFamily() {
  const { data: membership, isPending, error } = useMembership();
  // Decided once, on the first loaded render (state set during render: React re-renders at once).
  const [arrivedWithFamily, setArrivedWithFamily] = useState(null);
  if (!isPending && !error && arrivedWithFamily === null) setArrivedWithFamily(Boolean(membership));

  if (error) throw error;
  if (isPending || arrivedWithFamily === null) return <LoadingScreen />;
  if (arrivedWithFamily) return <Navigate to={ROUTES.HOME} replace />;
  return <Outlet />;
}
