import { Outlet } from 'react-router';

import { useRouteFocus } from '../lib/useRouteFocus.js';

/**
 * Top-level layout for every route. Guards and app layouts (header, bottom tabs) nest
 * under it later, see docs/ROUTES.md.
 * @returns {JSX.Element} the current page
 */
export default function RootLayout() {
  useRouteFocus();
  return <Outlet />;
}
