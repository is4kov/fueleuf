import { Outlet } from 'react-router';

import { MEMBER_ROLES } from '../../constants/family.js';
import NoAccessPage from '../../features/errors/NoAccessPage.jsx';
import { useMembership } from '../../lib/family/useMembership.js';

/**
 * Layout route: the family admin only; other members see a "no access" page.
 * Sits under `RequireFamily`, so the membership is already loaded.
 * @returns {JSX.Element} the child route or the "no access" page
 */
export default function RequireAdmin() {
  const { data: membership } = useMembership();

  if (membership?.role !== MEMBER_ROLES.ADMIN) return <NoAccessPage />;
  return <Outlet />;
}
